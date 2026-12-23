import { randomInt } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { Phone } from './phone';

type NewPhone = (name: string) => Promise<Phone>;

/** A room of friends, each on their own phone. */
export class Room {
  code = '';

  constructor(private newPhone: NewPhone) {}

  /** Everyone sits down in this order. The first person is the host and the first banker. */
  async open<Names extends string[]>(...names: Names): Promise<{ [Name in keyof Names]: Phone }> {
    const [host, ...guests] = await Promise.all(names.map(this.newPhone));
    this.code = await host!.createRoom();
    for (const guest of guests) await guest.joinRoom(this.code);
    return [host, ...guests] as { [Name in keyof Names]: Phone };
  }

  /** The same, with the game started and the table on every screen. */
  async start<Names extends string[]>(...names: Names): Promise<{ [Name in keyof Names]: Phone }> {
    const phones = await this.open(...names);
    await phones[0]!.tap('Start the game');
    for (const phone of phones) await expect(phone.button('Table')).toBeVisible();
    return phones;
  }

  /** Someone turns up later. */
  async join(name: string): Promise<Phone> {
    const phone = await this.newPhone(name);
    await phone.joinRoom(this.code);
    return phone;
  }
}

export const test = base.extend<{ newPhone: NewPhone; room: Room }>({
  newPhone: async ({ browser }, use) => {
    // The server limits how many rooms one address can open in a minute. In real life each group of
    // friends has its own address, so each test gets one too. (On Cloudflare nobody can fake this.)
    const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
    const phones: Phone[] = [];
    await use(async (name) => {
      const context = await browser.newContext({ extraHTTPHeaders: { 'CF-Connecting-IP': address } });
      const phone = await Phone.turnOn(name, await context.newPage());
      phones.push(phone);
      return phone;
    });
    const errors = phones.flatMap((phone) => phone.errors.map((error) => `${phone.name}: ${error}`));
    await Promise.all(phones.map((phone) => phone.page.context().close()));
    expect(errors, 'errors on the phones').toEqual([]);
  },
  room: async ({ newPhone }, use) => use(new Room(newPhone)),
});

export { expect };
