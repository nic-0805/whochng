import { expect, test } from '../support/test';

test('anyone can take over as host, but only while the host is disconnected', async ({ room }) => {
  const [wei, alice] = await room.open('Wei', 'Alice');
  await wei.sees('Players (2)');
  await alice.sees('Waiting for Wei to start');
  await expect(alice.button('Take over as host')).toBeHidden();

  await wei.dies();
  await alice.tap('Take over as host');
  await expect(alice.button('Start the game')).toBeVisible();
});

test('a player can sit out and come back from their own phone', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice', 'Bob');
  await alice.tap("Change Alice's bet");
  await alice.tapInSheet('Sit out for now');
  await expect(wei.row('Alice')).toContainText('Sitting out');

  await alice.tap("I'm back in");
  await expect(alice.button(/^Won/)).toBeVisible();
  await expect(wei.row('Alice')).not.toContainText('Sitting out');
});

test('the banker can enter a result for someone whose phone died', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await bob.taps('Won');
  await alice.dies();
  await expect(wei.row('Alice')).toContainText('Disconnected');

  await wei.entersFor('Alice', 'Lost');
  await bob.sees('Round 1 · You won $1');
  await wei.hasTotal('$0');
});

test('the host can sit out someone who left, so the round can end', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.dies();
  await bob.taps('Won');
  await bob.sees('Waiting for Alice');

  await wei.tap("Enter Alice's result");
  await wei.tapInSheet('Alice is sitting out');
  await bob.sees('Round 1 · You won $1');
  await expect(wei.row('Alice')).toContainText('Sitting out');
});

test("someone who joins halfway through a round isn't waited for", async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.taps('Won');
  await wei.sees('1 of 2 in');

  const dan = await room.join('Dan');
  await dan.sees("You're in from the next one");
  await expect(wei.row('Dan')).toBeVisible();
  await wei.sees('1 of 2 in');

  await bob.taps('Won');
  await wei.sees('Round 1 · You lost $2');
  await expect(dan.button(/^Won/)).toBeVisible();
  await wei.tap('Rounds');
  await expect(wei.round(1)).toContainText('Not in this round: Dan');
});

test('someone who joins between rounds goes straight to the table', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice');
  await alice.taps('Won');
  await wei.sees('Round 1 · You lost $1');

  const dan = await room.join('Dan');
  await expect(dan.button(/^Won/)).toBeEnabled();
});

test('the host can enter results while someone else has the bank', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await wei.tap('Pass the bank to Alice');
  await alice.sees("You're the banker");

  await wei.entersFor('Bob', 'Lost');
  await wei.taps('Won');
  await bob.sees('Round 1 · You lost $1');
  await wei.sees('Round 1 · You won $1');
  await alice.sees('Round 1 · No change for you');
});

test('the host can end the round for whoever has the bank', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await wei.tap('Pass the bank to Alice');
  await alice.sees("You're the banker");

  await wei.tap('Help Alice');
  await expect(wei.sheet).toContainText('As the host');
  await wei.entersForEveryone('Lost');
  await alice.sees('Round 1 · You won $2');
  await bob.sees('Round 1 · You lost $1');
});

test('someone the host removes is told, and sent home', async ({ room }) => {
  const [wei] = await room.start('Wei', 'Alice');
  const dan = await room.join('Dan');

  await wei.tap(`Room ${room.code}`);
  await wei.tap('Manage Dan');
  await wei.tapInSheet('Remove Dan');
  await wei.tapInSheet('Remove');
  await dan.sees(`You're no longer in room ${room.code}`);
  await expect(dan.button('Create a room')).toBeVisible();
  await expect(dan.button(`Back to room ${room.code}`)).toBeHidden();
  await expect(wei.row('Dan')).toBeHidden();
});

test("someone who has played can't be removed", async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice');
  await alice.taps('Won');
  await alice.sees('Round 1 · You won $1');

  await wei.tap(`Room ${room.code}`);
  await wei.tap('Manage Alice');
  await expect(wei.sheet).toContainText("they can't leave the ledger");
  await expect(wei.button('Remove Alice')).toBeHidden();
});

test('an old invite says the room no longer exists', async ({ newPhone }) => {
  const dan = await newPhone('Dan');
  // The browser logs the server's "not found" answer as an error.
  dan.expectError(/404/);
  await dan.page.goto('/#/r/ZZZZ');
  await dan.sees("That room doesn't exist");
  await expect(dan.button('Join')).toBeHidden();
});
