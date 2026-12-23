import { expect, test } from '../support/test';

test('a tap lost on the way out can be tapped again', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice', 'Bob');
  alice.signal = 'cannot send';
  await alice.taps('Won');
  await expect.poll(() => alice.lost).toHaveLength(1);
  await alice.losesConnection();
  await alice.getsSignalBack();

  await alice.taps('Won');
  await alice.sees('Waiting for Bob');
  await wei.sees('1 of 2 in');
  await wei.hasTotal('-$1');
});

test('a result saved just before the signal went is there on reconnecting', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice', 'Bob');
  alice.signal = 'cannot hear';
  await alice.taps('Won');
  await wei.sees('1 of 2 in');
  await expect(alice.button(/^Won/)).toBeVisible();
  await alice.losesConnection();
  await alice.getsSignalBack();

  await alice.sees('Waiting for Bob');
  await alice.hasTotal('+$1');
  await wei.hasTotal('-$1');
});

test("the banker's result for everyone, lost on the way out, can be sent again", async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice', 'Bob');
  wei.signal = 'cannot send';
  await wei.entersForEveryone('Lost');
  await expect.poll(() => wei.lost).toHaveLength(1);
  await wei.losesConnection();
  await wei.getsSignalBack();

  await wei.entersForEveryone('Lost');
  await alice.sees('Round 1 · You lost $1');
  await wei.hasTotal('+$2');
});

test("the banker's result for everyone is recorded once when only the answer is lost", async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice', 'Bob');
  wei.signal = 'cannot hear';
  await wei.entersForEveryone('Won');
  await alice.sees('Round 1 · You won $1');
  await wei.losesConnection();
  await wei.getsSignalBack();

  await wei.hasTotal('-$2');
  await alice.tap('Rounds');
  await expect(alice.page.getByRole('heading', { name: /^Round \d+$/ })).toHaveText(['Round 1']);
});
