import { expect, test } from '../support/test';

test('on a small phone, a player sees everything on the table without scrolling', async ({ room }) => {
  const [, alice] = await room.start('Wei', 'Alice', 'Bob', 'Charlie', 'Dan', 'Eve');
  // An iPhone SE, minus the browser's own bars.
  await alice.page.setViewportSize({ width: 375, height: 548 });
  const height = () => alice.page.evaluate(() => document.documentElement.scrollHeight);
  await alice.setBet('$50');
  expect(await height()).toBe(548);
  await alice.taps('Won', '7x');
  await alice.sees(/^Waiting for/);
  expect(await height()).toBe(548);
});

test('long names and big amounts stay on the screen', async ({ room }) => {
  const [banker, player] = await room.start('Bartholomew Tan', 'W'.repeat(16));
  await player.setBet('$50');
  await player.taps('Won', '7x');
  await player.sees(/^Last round: won \$350$/);
  for (const phone of [banker, player]) {
    await phone.page.setViewportSize({ width: 320, height: 568 });
    for (const tab of ['Table', 'Rounds', 'Settle up']) {
      await phone.tap(tab);
      await expect(phone.button(tab)).toHaveAttribute('aria-current', 'page');
      await phone.fitsTheScreen();
    }
    await phone.tap(/^Room/);
    await phone.sees('Players (2)');
    await phone.fitsTheScreen();
  }
});
