import { readFile } from 'node:fs/promises';
import { expect, type Locator, type Page, type WebSocketRoute } from '@playwright/test';
import { scanPayNow, type PayNowCode } from './qr';

export type Result = 'Won' | 'Lost' | 'Draw';
/** What a special hand pays. */
export type Times = '2x' | '3x' | '7x';

/** `cannot send` and `cannot hear` are the sneaky ones: the phone still thinks it's connected. */
type Signal = 'good' | 'cannot send' | 'cannot hear' | 'none';

/** One person's phone: a browser of its own, and a line to the room that a test can spoil. */
export class Phone {
  signal: Signal = 'good';
  /** Live messages, as they went over the line. */
  readonly received: string[] = [];
  readonly sent: string[] = [];
  /** Messages this phone sent that never arrived. */
  readonly lost: string[] = [];
  /** Problems the page ran into. The test fails if there are any at the end. */
  readonly errors: string[] = [];

  private expected: RegExp | null = null;
  private line: { phone: WebSocketRoute; room: WebSocketRoute } | null = null;

  private constructor(
    readonly name: string,
    readonly page: Page,
  ) {}

  static async turnOn(name: string, page: Page): Promise<Phone> {
    const phone = new Phone(name, page);
    page.on('pageerror', (error) => phone.report(error.message));
    page.on('console', (message) => message.type() === 'error' && phone.report(message.text()));
    await page.routeWebSocket(/\/live$/, (socket) => phone.connect(socket));
    return phone;
  }

  // --- Finding and tapping things -------------------------------------------

  button(name: string | RegExp): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  async tap(name: string | RegExp): Promise<void> {
    await this.button(name).click();
  }

  async sees(text: string | RegExp): Promise<void> {
    await expect(this.page.getByText(text)).toBeVisible();
  }

  /** The panel that slides up from the bottom. */
  get sheet(): Locator {
    return this.page.getByRole('dialog');
  }

  async tapInSheet(name: string | RegExp): Promise<void> {
    await this.sheet.getByRole('button', { name, exact: true }).click();
  }

  async closeSheet(): Promise<void> {
    await this.page.keyboard.press('Escape');
    await expect(this.sheet).toBeHidden();
  }

  /** Someone else's row on the table. */
  row(name: string): Locator {
    return this.page.getByRole('listitem').filter({ hasText: name });
  }

  /** One round on the Rounds page. */
  round(number: number): Locator {
    const title = this.page.getByRole('heading', { name: `Round ${number}`, exact: true });
    return this.page.getByRole('listitem').filter({ has: title });
  }

  /** What this phone's own character is saying. */
  get bubble(): Locator {
    return this.page.getByRole('status').locator('p');
  }

  /** From now on every roll of the dice on this phone comes out the same: 0 to 1, where 0 always talks. */
  async rolls(value: number): Promise<void> {
    await this.page.evaluate((value) => void (Math.random = () => value), value);
  }

  // --- Joining --------------------------------------------------------------

  /** Open a new room and return its code. */
  async createRoom(): Promise<string> {
    await this.page.goto('/#/create');
    await this.page.getByLabel('Player name').fill(this.name);
    await this.tap('Create');
    const invite = await this.page.getByRole('img', { name: 'QR code to join room' }).getAttribute('aria-label');
    return invite!.slice(-4);
  }

  async joinRoom(code: string): Promise<void> {
    await this.page.goto(`/#/r/${code}`);
    await this.page.getByLabel('Player name').fill(this.name);
    await this.tap('Join');
    await expect(this.page.getByRole('heading', { name: `Join room ${code}` })).toBeHidden();
  }

  // --- Playing --------------------------------------------------------------

  /** Change your own bet, and wait until the room has it: a result coming in would fix the old one. */
  async setBet(bet: string): Promise<void> {
    const current = this.button(`Change ${this.name}'s bet`);
    await current.click();
    await this.tapInSheet(bet);
    await expect(current).toContainText(bet);
  }

  /** Tap your own result. Waits for the buttons, which rest for a second after a round ends. */
  async taps(result: Result, times?: Times): Promise<void> {
    if (times) await this.tap(startingWith(times));
    await this.tap(startingWith(result));
  }

  /** Pick a result in the sheet that's open. */
  async picks(result: Result, times?: Times): Promise<void> {
    if (times) await this.tapInSheet(startingWith(times));
    await this.tapInSheet(startingWith(result));
  }

  /** As the banker or host, enter someone else's result. */
  async entersFor(name: string, result: Result): Promise<void> {
    await this.tap(`Enter ${name}'s result`);
    await this.picks(result);
  }

  /** As the banker, end the round for everyone who isn't in yet. */
  async entersForEveryone(result: Result, times?: Times): Promise<void> {
    await this.tap(startingWith('Same result for everyone'));
    await this.picks(result, times);
  }

  async hasTotal(total: string): Promise<void> {
    await expect(this.page.getByRole('group', { name: 'Your total' }).getByText(total, { exact: true })).toBeVisible();
  }

  // --- Settling up ----------------------------------------------------------

  /** Name → total, from the Settle up page. */
  async finalTotals(): Promise<Record<string, string>> {
    const list = this.page.getByRole('list', { name: 'Final totals' });
    await expect(list).toBeVisible();
    // Each row reads "1", mascot, "Wei", "-$5".
    const rows = await list.getByRole('listitem').allInnerTexts();
    return Object.fromEntries(rows.map((row) => row.split('\n').slice(-2)));
  }

  async savesPayNow(mobile: string): Promise<void> {
    await this.page.getByLabel('PayNow mobile number').fill(mobile);
    await this.tap('Save');
  }

  /** Scan the PayNow QR on this phone's screen. */
  async scanScreen(): Promise<PayNowCode> {
    // Without this, the picture could be taken while the sheet is still sliding up.
    const picture = await this.page.getByRole('img', { name: 'PayNow QR' }).screenshot({ animations: 'disabled' });
    return scanPayNow(picture);
  }

  /** Tap a button that saves a file, and return the file. */
  async downloads(button: string): Promise<{ filename: string; contents: Buffer }> {
    const [download] = await Promise.all([this.page.waitForEvent('download'), this.tap(button)]);
    return { filename: download.suggestedFilename(), contents: await readFile(await download.path()) };
  }

  /** Nothing sticks out past the side of the screen. */
  async fitsTheScreen(): Promise<void> {
    const width = await this.page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, `page width on ${this.name}'s phone`).toBe(this.page.viewportSize()!.width);
  }

  // --- When things go wrong -------------------------------------------------

  /** This test causes an error on purpose, so errors like it are fine. */
  expectError(pattern: RegExp): void {
    this.expected = pattern;
  }

  /** The battery dies. */
  async dies(): Promise<void> {
    await this.page.close();
  }

  async losesConnection(): Promise<void> {
    this.signal = 'none';
    // 1011 is a server error, which the app treats like any other drop.
    await this.line?.phone.close({ code: 1011 });
    await this.line?.room.close();
    await this.sees('Reconnecting…');
  }

  async getsSignalBack(): Promise<void> {
    this.signal = 'good';
    await expect(this.page.getByText('Reconnecting…')).toBeHidden();
  }

  private report(problem: string): void {
    if (!this.expected?.test(problem)) this.errors.push(problem);
  }

  /** Stand between the phone and the room, passing messages along while there's signal. */
  private connect(phone: WebSocketRoute): void {
    if (this.signal === 'none') return void phone.close({ code: 1011 });
    const room = phone.connectToServer();
    this.line = { phone, room };
    phone.onMessage((message) => {
      const text = String(message);
      this.sent.push(text);
      if (this.signal === 'cannot send') this.lost.push(text);
      else room.send(message);
    });
    room.onMessage((message) => {
      if (this.signal === 'cannot hear') return;
      this.received.push(String(message));
      phone.send(message);
    });
  }
}

/** Buttons like "Won +$5" and "2x Ban Luck" are found by how they start. */
function startingWith(text: string): RegExp {
  return new RegExp(`^${text}`);
}
