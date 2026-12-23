import type { Phone } from '../support/phone';
import { expect, test } from '../support/test';

/** Add everyone on the one phone. The first person is the banker. */
async function setUp(phone: Phone, ...names: string[]): Promise<void> {
  await phone.page.goto('/');
  await phone.tap('Play on one phone instead');
  for (const name of names) {
    await phone.page.getByLabel('Player name').fill(name);
    await phone.tap('Add');
    await expect(phone.row(name)).toBeVisible();
  }
}

/** A finished round where Wei owes Bartholomew $7. */
async function weiLoses(phone: Phone): Promise<void> {
  await setUp(phone, 'Wei', 'Bartholomew 3rd');
  await phone.tap('Start playing');
  await phone.tap('More results for Bartholomew 3rd');
  await phone.picks('Won', '7x');
  await phone.sees('Round 1 · Wei lost $7');
  await phone.tap('Settle up');
}

test('a game saved by an older version of the app is skipped', async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  await phone.page.addInitScript(() => {
    localStorage.setItem('whochng:local-game:v1', JSON.stringify({ version: 1, players: [{ id: 'x' }], rounds: [] }));
  });
  await phone.page.goto('/');
  // It would say "New one-phone game" if it had found one to continue.
  await expect(phone.button('Play on one phone instead')).toBeVisible();
  await expect(phone.button(/Continue one-phone game/)).toBeHidden();
});

test('one phone can keep score for the whole table, and a refresh loses nothing', async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  await setUp(phone, 'Wei', 'Jia Hui', 'Marcus', 'Priya');
  await phone.tap('Edit');
  await phone.tapInSheet('Save rules');
  await expect(phone.sheet).toBeHidden();
  await phone.tap('Start playing');

  await phone.tap('Jia Hui lost');
  await phone.tap('More results for Marcus');
  await phone.picks('Won', '7x');
  await phone.sees('2 of 3 in');
  await phone.tap('Priya won');
  await phone.sees('Round 1 · Wei lost $7');

  await phone.entersForEveryone('Won');
  await phone.sees('Round 2 · Wei lost $3');

  await phone.page.reload();
  await phone.tap('Settle up');
  expect(await phone.finalTotals()).toEqual({ Marcus: '+$8', Priya: '+$2', 'Jia Hui': '$0', Wei: '-$10' });

  await phone.tap(/^Tonight's awards/);
  await phone.tap('Skip');
  await expect(phone.row('Cai Shen of the Night')).toContainText('MarcusUp $8 after 2 rounds');
});

test('PayNow numbers on one phone survive a refresh and can be removed', async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  await weiLoses(phone);
  await phone.tap('PayNow QR for Wei to pay Bartholomew 3rd');
  await expect(phone.sheet).toContainText("Bartholomew 3rd's PayNow number");
  await phone.savesPayNow('8123 4567');
  expect(await phone.scanScreen()).toMatchObject({ mobile: '+6581234567', amount: '7.00' });

  await phone.page.reload();
  await phone.tap('PayNow QR for Wei to pay Bartholomew 3rd');
  expect(await phone.scanScreen()).toMatchObject({ mobile: '+6581234567', amount: '7.00' });

  await phone.tapInSheet("Change Bartholomew 3rd's number");
  await phone.tapInSheet('Remove this number');
  await expect(phone.sheet).toBeHidden();
  // Asks for a number again instead of showing a QR.
  await phone.tap('PayNow QR for Wei to pay Bartholomew 3rd');
  await expect(phone.page.getByLabel('PayNow mobile number')).toHaveValue('');
});

test("ending the game wipes everyone's PayNow numbers from the phone", async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  const storage = () => phone.page.evaluate(() => JSON.stringify(localStorage));
  await weiLoses(phone);
  await phone.tap('PayNow QR for Wei to pay Bartholomew 3rd');
  await phone.savesPayNow('8123 4567');
  await expect(phone.page.getByRole('img', { name: 'PayNow QR' })).toBeVisible();
  expect(await storage()).toContain('81234567');

  await phone.closeSheet();
  await phone.tap('End game');
  await phone.tapInSheet('End game');
  await expect(phone.button('Create a room')).toBeVisible();
  expect(await storage()).not.toContain('81234567');
});
