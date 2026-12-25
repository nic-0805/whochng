import { expect, test } from '../support/test';

test('leaving after a few rounds: the others play on, and you can come back', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.taps('Won');
  await bob.taps('Lost');
  await alice.sees('Round 1 · You won $1');

  // Not by accident.
  await alice.tap('Leave room');
  await expect(alice.sheet).toContainText('Your +$1 stays in the tally');
  await alice.tapInSheet('Cancel');
  await expect(alice.sheet).toBeHidden();

  await alice.tap('Leave room');
  await alice.tapInSheet('Leave');
  await alice.sees(`You left room ${room.code}`);
  await expect(alice.button('Create a room')).toBeVisible();
  await bob.sees('Alice left');
  await expect(wei.row('Alice')).toContainText('Sitting out');

  // Nobody waits for Alice.
  await bob.taps('Won');
  await bob.sees('Round 2 · You won $1');

  await alice.tap(`Back to room ${room.code}`);
  await alice.hasTotal('+$1');
  await alice.tap("I'm back in");
  await expect(alice.button(/^Won/)).toBeVisible();
});

test('leaving before playing gives up your seat', async ({ room }) => {
  const [wei, alice] = await room.open('Wei', 'Alice', 'Bob');
  await alice.tap('Leave room');
  await expect(alice.sheet).toContainText('You can join again with the code');
  await alice.tapInSheet('Leave');
  await alice.sees(`You left room ${room.code}`);
  await expect(alice.button(`Back to room ${room.code}`)).toBeHidden();
  await wei.sees('Players (2)');
});

test('the banker can leave halfway through a round, and the bank moves on after it', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.taps('Won');
  await wei.sees('1 of 2 in');
  await wei.tap('Leave room');
  await expect(wei.sheet).toContainText('Alice gets the bank after this round.');
  await wei.tapInSheet('Leave');
  await wei.sees(`You left room ${room.code}`);

  // Bob is still to go, so leaving now would lose his result.
  await bob.tap('Leave room');
  await expect(bob.sheet).toContainText("You haven't tapped your result for this round yet.");
  await bob.tapInSheet('Cancel');
  await bob.taps('Lost');
  await bob.sees('Round 1 · You lost $1');
  await alice.sees("You're the banker");
  await expect(alice.row('Wei')).toContainText('Sitting out');
});

test('leaving works without a connection, and says the table may not know', async ({ room }) => {
  const [, alice] = await room.start('Wei', 'Alice', 'Bob');
  await alice.losesConnection();
  await alice.tap('Leave room');
  await alice.tapInSheet('Leave');
  await alice.sees('You left, but the table may not know');
  await alice.getsSignalBack();
  await alice.tap(`Back to room ${room.code}`);
  await expect(alice.button(/^Won/)).toBeVisible();
});

test('the door is on every page of a room, and there is none without a room', async ({ room, newPhone }) => {
  const [, alice] = await room.start('Wei', 'Alice');
  await alice.page.setViewportSize({ width: 320, height: 568 });
  for (const page of ['Rounds', 'Settle up', 'Table', `Room ${room.code}`]) {
    await alice.tap(page);
    await expect(alice.button('Leave room')).toBeInViewport();
    await alice.fitsTheScreen();
  }

  const shared = await newPhone('Dan');
  await shared.page.goto('/');
  await shared.tap('Play on one phone instead');
  for (const name of ['Dan', 'Eve']) {
    await shared.page.getByLabel('Player name').fill(name);
    await shared.tap('Add');
  }
  await shared.tap('Start playing');
  await expect(shared.button('Players & rules')).toBeVisible();
  await expect(shared.button('Leave room')).toBeHidden();
});
