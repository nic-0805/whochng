import { expect, test } from '../support/test';

test('awards are given out one by one, the biggest winner last, and can be shared', async ({ room }) => {
  const [, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.setBet('$5');
  await alice.taps('Won');
  await bob.taps('Lost');
  await alice.sees(/^Last round: won/);

  await alice.tap('Settle up');
  await alice.tap(/^Tonight's awards 2 awards/);
  await alice.sees('Award 1 of 2');
  await expect(alice.page.getByRole('heading', { name: 'Walking ATM' })).toBeVisible();
  await alice.sees('Down $4 after 1 round');
  await alice.sees('Please take your cash.');
  await expect(alice.page.getByText("That's you!")).toBeHidden();

  await alice.tap('Next award');
  await expect(alice.page.getByRole('heading', { name: 'Cai Shen of the Night' })).toBeVisible();
  await alice.sees('Up $5 after 1 round');
  await alice.sees("That's you!");
  await alice.tap('Back');
  await alice.sees('Award 1 of 2');
  await alice.tap('Skip');

  const list = alice.page.getByRole('listitem');
  await expect(list).toHaveText([/Cai Shen of the NightAliceUp \$5/, /Walking ATMWeiDown \$4/]);
  const image = await alice.downloads('Share awards');
  expect(image.filename).toBe('whochng-awards.png');
  expect(image.contents.length).toBeGreaterThan(20_000);
  await alice.tap('Back to Settle up');
  await expect(alice.page.getByRole('heading', { name: 'Who pays whom' })).toBeVisible();
});

test("a round fixed during the show doesn't change it, only the list at the end", async ({ room }) => {
  const [, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.taps('Won');
  await bob.taps('Lost');
  await alice.sees(/^Last round: won/);
  await alice.tap('Settle up');
  await alice.tap(/^Tonight's awards/);
  await alice.sees('Down $1 after 1 round');

  // Oops, it was the other way round.
  await bob.tap("Change last round's result");
  await bob.picks('Won');
  await alice.sees('Bob changed their round 1 result: won $1');
  await alice.sees('Award 1 of 2');
  await expect(alice.page.getByRole('main')).toContainText('BobDown $1');
  await alice.tap('Skip');
  await expect(alice.page.getByRole('listitem').last()).toHaveText(/Walking ATMWeiDown \$2/);
});

test('no awards before anyone has won anything, even with a link to them', async ({ room }) => {
  const [, alice] = await room.start('Wei', 'Alice', 'Bob');
  await alice.tap('Settle up');
  await alice.sees('Play a round first.');
  await expect(alice.button(/^Tonight's awards/)).toBeHidden();
  await alice.page.goto(`/#/r/${room.code}/awards`);
  await alice.sees('No awards yet.');
  await alice.tap('Back to Settle up');
  await alice.sees('Play a round first.');
});

test('the back button leaves the awards, and everything fits on the smallest phone', async ({ room }) => {
  const [, player] = await room.start('Bartholomew Tan', 'W'.repeat(16));
  await player.setBet('$50');
  await player.taps('Won', '7x');
  await player.sees(/^Last round: won \$350$/);
  await player.page.setViewportSize({ width: 320, height: 568 });
  await player.tap('Settle up');
  await player.tap(/^Tonight's awards/);
  for (const [i, next] of ['Next award', 'Next award', 'See all the awards'].entries()) {
    await player.sees(`Award ${i + 1} of 3`);
    await player.fitsTheScreen();
    // Nobody should have to scroll to see who it is, or to go on.
    expect(await player.page.evaluate(() => document.documentElement.scrollHeight)).toBe(568);
    await player.tap(next);
  }
  await expect(player.button('Share awards')).toBeEnabled();
  await player.fitsTheScreen();
  await player.page.goBack();
  await expect(player.page.getByRole('heading', { name: 'Who pays whom' })).toBeVisible();
});
