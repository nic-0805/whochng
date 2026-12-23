import type { Phone } from '../support/phone';
import { scanPayNow } from '../support/qr';
import { expect, test, type Room } from '../support/test';

/** Jia Hui is up $10: Wei owes them $9 and Marcus owes them $1. Everyone is on the Settle up page. */
async function jiaHuiWins(room: Room): Promise<[wei: Phone, jiaHui: Phone, marcus: Phone]> {
  const [wei, jiaHui, marcus] = await room.start('Wei', 'Jia Hui', 'Marcus');
  await jiaHui.setBet('$5');
  await expect(wei.row('Jia Hui')).toContainText('Bet $5');
  await jiaHui.taps('Won', '2x');
  await marcus.taps('Lost');
  await jiaHui.sees('Round 1 · You won $10');
  for (const phone of [wei, jiaHui, marcus]) await phone.tap('Settle up');
  return [wei, jiaHui, marcus];
}

/** Jia Hui adds a number from the row of someone who owes them, which then shows that person's QR. */
async function addsNumber(jiaHui: Phone): Promise<void> {
  await jiaHui.row('Wei').getByRole('button', { name: 'Add your PayNow number' }).click();
  await jiaHui.savesPayNow('9123 4567');
  await expect(jiaHui.sheet).toContainText('Wei pays you');
}

test("the payer is told when the winner hasn't added a PayNow number", async ({ room }) => {
  const [wei] = await jiaHuiWins(room);
  await wei.sees("Jia Hui hasn't added a PayNow number yet");
  await expect(wei.button('Pay with PayNow')).toBeHidden();
});

test('a landline is refused, and a mobile number gives the winner a QR that scans', async ({ room }) => {
  const [, jiaHui] = await jiaHuiWins(room);
  await jiaHui.row('Wei').getByRole('button', { name: 'Add your PayNow number' }).click();
  await jiaHui.savesPayNow('6123 4567');
  await jiaHui.sees('Enter a Singapore mobile number');

  await jiaHui.savesPayNow('+65 9123 4567');
  await expect(jiaHui.sheet).toContainText('Wei pays you');
  expect(await jiaHui.scanScreen()).toMatchObject({ mobile: '+6591234567', amount: '9.00' });
});

test('the payer gets a QR for the exact amount, and the saved image scans the same', async ({ room }) => {
  const [wei, jiaHui, marcus] = await jiaHuiWins(room);
  await addsNumber(jiaHui);

  await marcus.tap('Pay with PayNow');
  expect(await marcus.scanScreen()).toMatchObject({ mobile: '+6591234567', amount: '1.00' });
  await marcus.fitsTheScreen();

  await wei.tap('Pay with PayNow');
  const onScreen = await wei.scanScreen();
  expect(onScreen).toMatchObject({ mobile: '+6591234567', amount: '9.00' });
  const saved = await wei.downloads('Save QR image');
  expect(scanPayNow(saved.contents)).toEqual(onScreen);
});

test('an open QR changes when a round is fixed', async ({ room }) => {
  const [wei, jiaHui, marcus] = await jiaHuiWins(room);
  await addsNumber(jiaHui);
  await marcus.tap('Pay with PayNow');
  expect(await marcus.scanScreen()).toMatchObject({ amount: '1.00' });

  await wei.tap('Rounds');
  await wei.round(1).getByRole('button', { name: "Fix Marcus's result" }).click();
  await wei.tapInSheet('Change bet');
  await wei.tapInSheet('$5');
  await marcus.sees("Wei changed Marcus's round 1 result: lost $5");
  expect(await marcus.scanScreen()).toMatchObject({ mobile: '+6591234567', amount: '5.00' });
});

test('a PayNow number only reaches the people who owe that person', async ({ room }) => {
  const [wei, jiaHui, marcus] = await jiaHuiWins(room);
  const bystander = await room.join('Priya');
  await bystander.tap('Settle up');
  await bystander.sees('Who pays whom');
  const before = bystander.received.length;

  await addsNumber(jiaHui);
  // Everyone hears that something changed…
  await expect.poll(() => bystander.received.length).toBeGreaterThan(before);
  await expect(wei.button('Pay with PayNow')).toBeVisible();
  await expect(marcus.button('Pay with PayNow')).toBeVisible();
  // …but only those who owe Jia Hui get the number, even if you look at the raw messages.
  expect(wei.received.join()).toContain('91234567');
  expect(marcus.received.join()).toContain('91234567');
  expect(bystander.received.join()).not.toContain('91234567');
  await expect(bystander.button(/PayNow QR|Pay with PayNow/)).toBeHidden();
  await bystander.fitsTheScreen();
});

test('a PayNow number is still there after a refresh', async ({ room }) => {
  const [, jiaHui] = await jiaHuiWins(room);
  await addsNumber(jiaHui);
  await jiaHui.page.reload();
  await jiaHui.sees('9123 4567');
});

test("a new room doesn't get your PayNow number by itself", async ({ room }) => {
  const [, jiaHui] = await jiaHuiWins(room);
  await addsNumber(jiaHui);
  const old = { sent: jiaHui.sent.length, received: jiaHui.received.length };

  room.code = await jiaHui.createRoom();
  // Wait for someone to join, so a number sent on arrival would have shown up by now.
  await room.join('Priya');
  await jiaHui.sees('Players (2)');
  expect(jiaHui.sent.slice(old.sent).join()).not.toContain('91234567');
  expect(jiaHui.received.slice(old.received).join()).not.toContain('91234567');
  expect(JSON.parse(jiaHui.received.at(-1)!)).toMatchObject({ type: 'snapshot', payNow: {} });
});

test('results are shared as an image or as text, never with a phone number', async ({ room }) => {
  const [wei, jiaHui] = await jiaHuiWins(room);
  await addsNumber(jiaHui);
  await expect(wei.button('Pay with PayNow')).toBeVisible();

  await wei.tap('Share results');
  await expect(wei.page.getByRole('img', { name: 'Final totals and who pays whom' })).toBeVisible();
  await wei.fitsTheScreen();
  const image = await wei.downloads('Share image');
  expect(image.filename).toBe('whochng-results.png');

  await wei.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await wei.tap('Copy as text');
  await wei.sees('Copied!');
  const text = await wei.page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Wei → Jia Hui $9');
  expect(text).not.toMatch(/9123/);
});
