import { expect, test } from '../support/test';

test('your character has something to say about your own hand, and then shuts up', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.rolls(0);
  await bob.rolls(0.99);
  await alice.page.setViewportSize({ width: 375, height: 548 });

  await alice.taps('Won');
  await expect(alice.bubble).toBeVisible();
  await expect(alice.bubble).toHaveText(/\w/);
  await alice.fitsTheScreen();
  expect(await alice.page.evaluate(() => document.documentElement.scrollHeight)).toBe(548);
  // It never gets in the way of a wrong tap.
  await alice.tap('Tapped wrongly? Change');
  await alice.closeSheet();
  await expect(alice.bubble).toBeHidden();

  // Bob's character isn't in the mood, and nobody hears what Alice's said.
  await bob.taps('Lost');
  await bob.sees('Round 1 · You lost $1');
  await bob.page.waitForTimeout(1500);
  for (const phone of [wei, bob]) await expect(phone.bubble).toBeHidden();
});

test('big moments always get a comment: a 7x, a new banker, four losses in a row', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice');
  await wei.rolls(0.99);
  await alice.rolls(0.99);
  await alice.taps('Won', '7x');
  await expect(alice.bubble).toHaveText("I'm never playing again. Okay, one more.");

  await wei.tap('Pass the bank to Alice');
  await expect(alice.bubble).toHaveText("I'm the boss now. Sit properly.");

  // Wei had the bank when Alice won, so that's one already.
  for (let round = 2; round <= 4; round++) {
    await expect(wei.bubble).toBeHidden();
    await wei.taps('Lost');
    await wei.sees(`Round ${round} · You lost $1`);
  }
  await expect(wei.bubble).toHaveText('Tomorrow I start a new life.');
});

test('the last person gets a nudge, but only after a while', async ({ room }) => {
  const [, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await bob.rolls(0);
  await alice.taps('Won');
  await bob.sees('Won $1');
  await bob.page.waitForTimeout(3000);
  await expect(bob.bubble).toBeHidden();
  await expect(bob.bubble).toHaveText('Eh, whole table waiting for you leh.');
});

test('on a shared phone, only the banker talks', async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  await phone.page.goto('/');
  await phone.tap('Play on one phone instead');
  for (const name of ['Wei', 'Alice', 'Bob']) {
    await phone.page.getByLabel('Player name').fill(name);
    await phone.tap('Add');
    await expect(phone.row(name)).toBeVisible();
  }
  await phone.tap('Start playing');
  await phone.rolls(0);
  await phone.tap('Alice lost');
  await phone.page.waitForTimeout(1200);
  await expect(phone.bubble).toBeHidden();
  await phone.tap('Bob lost');
  await phone.sees('Round 1 · Wei won $2');
  await expect(phone.bubble).toHaveText(/\w/);
  await expect(phone.bubble).toHaveCount(1);
});
