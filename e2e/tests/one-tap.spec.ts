import { expect, test } from '../support/test';

test('a changed bet is announced to the table', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');

  await alice.setBet('$5');
  await wei.sees('Alice changed their bet to $5');
  await bob.sees('Alice changed their bet to $5');
  await expect(wei.row('Alice')).toContainText('Bet $5');
});

// The example the whole design started from.
test('the banker opens Charlie (lost), opens Bob (won), then draws and busts so Alice wins: the banker taps nothing and ends at -$5', async ({
  room,
}) => {
  const [banker, alice, bob, charlie] = await room.start('Wei', 'Alice', 'Bob', 'Charlie');
  await Promise.all([alice.setBet('$5'), bob.setBet('$5'), charlie.setBet('$5')]);

  await charlie.taps('Lost');
  await charlie.sees('Waiting for Alice, Bob');
  await banker.sees('1 of 3 in');
  await banker.hasTotal('+$5');

  await bob.taps('Won');
  await banker.sees('2 of 3 in');
  await banker.hasTotal('$0');

  await alice.taps('Won');
  await alice.sees('Round 1 · You won $5');
  await banker.sees('Round 1 · You lost $5');
  await banker.hasTotal('-$5');
  await alice.hasTotal('+$5');
  await bob.hasTotal('+$5');
  await charlie.hasTotal('-$5');
});

test('bets are fixed once the first result is in', async ({ room }) => {
  const [, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await expect(alice.button("Change Alice's bet")).toBeVisible();

  await bob.taps('Lost');
  await expect(alice.row('Bob')).toContainText('Lost $1');
  await expect(alice.button("Change Alice's bet")).toBeHidden();
});

test('a double tap on the last result counts once', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice');

  await alice.button(/^Won/).dblclick();
  await alice.sees('Round 1 · You won $1');
  // By the time the buttons wake up, a second result would have shown.
  await expect(alice.button(/^Won/)).toBeEnabled();
  await alice.hasTotal('+$1');
  await wei.hasTotal('-$1');
  await wei.tap('Rounds');
  await expect(wei.page.getByRole('heading', { name: /^Round \d+$/ })).toHaveText(['Round 1']);
  await expect(wei.round(1)).not.toContainText('edited');
});

test('a double tap on a 2x win stays 2x, however slow the room is to answer', async ({ room }) => {
  const [, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  alice.signal = 'cannot hear';
  await alice.taps('Won', '2x');
  await alice.taps('Won');
  await expect.poll(() => alice.sent.filter((message) => message.includes('setResults'))).toHaveLength(2);

  await alice.losesConnection();
  await alice.getsSignalBack();
  await bob.taps('Won');
  await alice.sees('Round 1 · You won $2');
  // The payout was only for that round: the next one starts at 1x again.
  await expect(alice.button(/^Won/)).toContainText('+$1');
});

test("a second tap just after the round ends doesn't land in the next one", async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice');
  const won = alice.button(/^Won/);
  const button = (await won.boundingBox())!;
  // A finger doesn't wait for a button to be ready, unlike the usual tap in these tests.
  const tapThere = () => alice.page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);

  await tapThere();
  // The next round is open, with its buttons in the same place but resting.
  await alice.sees('Last round: won $1');
  await expect(won).toBeDisabled();
  await tapThere();
  // By the time they wake up, a second result would have shown.
  await expect(won).toBeEnabled();
  await alice.hasTotal('+$1');
  await wei.hasTotal('-$1');
});

test('a wrong tap that ended the round can be fixed, and the table is told', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice');
  await alice.taps('Won');
  await alice.sees('Round 1 · You won $1');

  await alice.tap("Change last round's result");
  await alice.picks('Lost', '2x');
  await wei.sees('Alice changed their round 1 result: lost $2');
  await alice.hasTotal('-$2');
  await wei.hasTotal('+$2');
});

test("the banker's special settles everyone who isn't in yet, and leaves a draw alone", async ({ room }) => {
  const [wei, alice, bob, charlie] = await room.start('Wei', 'Alice', 'Bob', 'Charlie');
  await alice.setBet('$5');
  await bob.taps('Draw');
  await wei.sees('1 of 3 in');

  await wei.tap('Same result for everyone else');
  await expect(wei.sheet).toContainText('Alice, Charlie.');
  await wei.picks('Lost', '2x');
  await alice.sees('Round 1 · You lost $10');
  await charlie.sees('Round 1 · You lost $2');
  await bob.sees('Round 1 · No change for you');
  await wei.hasTotal('+$12');
});

test('the "everyone else" sheet closes when the last person taps in, so it can\'t fill in the next round', async ({
  room,
}) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.taps('Won');
  await wei.tap('Same result for everyone else');
  await expect(wei.sheet).toBeVisible();

  await bob.taps('Won');
  await wei.sees('Round 1 · You lost $2');
  await expect(wei.sheet).toBeHidden();
  await expect(wei.page.getByText(/of 2 in/)).toBeHidden();
});

test('a flagged round is fixed by the banker, which clears the flag', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await wei.entersForEveryone('Won');
  await bob.sees('Round 1 · You won $1');
  await wei.tap('Pass the bank to Alice');
  await alice.entersForEveryone('Lost');
  await bob.sees('Round 2 · You lost $1');

  await bob.tap('Rounds');
  await bob.round(1).getByRole('button', { name: 'Something wrong?' }).click();
  await alice.sees('Bob flagged round 1');
  await expect(bob.round(1)).toContainText('Flagged by Bob');

  // Alice didn't bank round 1, but has the bank now.
  await alice.tap(/^Rounds.*1 flagged$/);
  await alice.round(1).getByRole('button', { name: "Fix Bob's result" }).click();
  await alice.tapInSheet('Change bet');
  await alice.tapInSheet('$10');
  await bob.sees("Alice changed Bob's round 1 result: won $10");
  await expect(bob.page.getByText('Flagged by')).toBeHidden();
});

test('every phone shows the same totals, and they add up to $0', async ({ room }) => {
  const [wei, alice, bob, charlie] = await room.start('Wei', 'Alice', 'Bob', 'Charlie');
  await Promise.all([alice.setBet('$5'), bob.setBet('$2')]);

  // A normal win, a loss and a Ban Ban, with Wei as the banker…
  await alice.taps('Won');
  await bob.taps('Lost');
  await charlie.taps('Won', '3x');
  await wei.sees('Round 1 · You lost $6');

  // …then a round against Alice, with a draw…
  await wei.tap('Pass the bank to Alice');
  await wei.taps('Lost');
  await bob.taps('Won');
  await charlie.taps('Draw');
  await alice.sees('Round 2 · You lost $1');

  // …and a fix to the first round.
  await wei.tap('Rounds');
  await wei.round(1).getByRole('button', { name: "Fix Bob's result" }).click();
  await wei.picks('Won', '2x');
  await bob.sees("Wei changed Bob's round 1 result: won $4");

  for (const phone of [wei, alice, bob, charlie]) {
    await phone.tap('Settle up');
    await phone.sees('Who pays whom');
    await expect.poll(() => phone.finalTotals()).toEqual({ Bob: '+$6', Alice: '+$4', Charlie: '+$3', Wei: '-$13' });
    await phone.fitsTheScreen();
  }
  const dollars = Object.values(await wei.finalTotals()).map((total) => Number(total.replace('$', '')));
  expect(dollars.reduce((sum, amount) => sum + amount, 0)).toBe(0);
});
