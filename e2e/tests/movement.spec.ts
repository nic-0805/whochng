import type { Phone } from '../support/phone';
import { expect, test } from '../support/test';

test.use({ contextOptions: { reducedMotion: 'no-preference' } });

/** Keep a list of how your own character reacts, from now on. */
async function watchReactions(phone: Phone): Promise<() => Promise<string[]>> {
  await phone.page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    document.addEventListener('animationstart', (event) => {
      const mine = (event.target as Element).classList.contains('alive');
      if (mine && ['jump', 'splat', 'shrug'].includes(event.animationName)) seen.push(event.animationName);
    });
  });
  return () => phone.page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

test('characters jump for a win and go splat for a loss, once per result', async ({ room }) => {
  const [wei, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  const [weis, alices, bobs] = [await watchReactions(wei), await watchReactions(alice), await watchReactions(bob)];

  await alice.taps('Won');
  await expect.poll(alices).toEqual(['jump']);
  // Wei has the bank, so Alice's win is Wei's loss, until Bob loses and evens it out.
  await expect.poll(weis).toEqual(['splat']);
  await bob.taps('Lost');
  await expect.poll(bobs).toEqual(['splat']);
  await expect.poll(weis).toEqual(['splat', 'shrug']);

  // The round ending, or coming back to the table, is nothing new.
  await alice.sees(/^Last round: won/);
  await alice.tap('Rounds');
  await alice.tap('Table');
  await alice.sees(/^Last round: won/);
  expect(await alices()).toEqual(['jump']);

  // Winning again is.
  await alice.taps('Won');
  await expect.poll(alices).toEqual(['jump', 'jump']);
});

test('nothing moves for people who asked their phone for less motion', async ({ room }) => {
  const [, alice] = await room.start('Wei', 'Alice', 'Bob');
  const moving = () => alice.page.evaluate(() => document.getAnimations().length);
  expect(await moving()).toBeGreaterThan(0);
  await alice.page.emulateMedia({ reducedMotion: 'reduce' });
  await alice.taps('Won');
  await alice.sees(/^Waiting for/);
  await expect.poll(moving).toBe(0);
});

test('a reaction never makes the page wider or longer than the phone', async ({ room }) => {
  const [wei, alice] = await room.start('Wei', 'Alice', 'Bob');
  const small = { width: 375, height: 548 };
  await alice.page.setViewportSize(small);
  await wei.page.setViewportSize(small);
  // Totals as wide as the screen, because those move too.
  await alice.setBet('$50');
  await alice.taps('Won', '7x');

  // The winner jumps while the banker goes splat. Look at both, moment by moment.
  for (const phone of [alice, wei]) {
    await expect(phone.page.locator('.alive.reacts')).toBeVisible();
    for (let time = 0; time <= 950; time += 50) {
      const size = await phone.page.evaluate((time) => {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
        const { scrollWidth, scrollHeight } = document.documentElement;
        return { width: scrollWidth, height: scrollHeight };
      }, time);
      expect(size.width, `${phone.name}'s page width after ${time} ms`).toBe(small.width);
      if (phone === alice) expect(size.height, `Alice's page height after ${time} ms`).toBe(small.height);
    }
  }
});

test("a double tap on Next award doesn't skip anyone, and the winner stays a secret at first", async ({ room }) => {
  const [, alice, bob] = await room.start('Wei', 'Alice', 'Bob');
  await alice.taps('Won');
  await bob.taps('Lost');
  await alice.sees(/^Last round: won/);
  await alice.tap('Settle up');
  await alice.tap(/^Tonight's awards/);

  await expect(alice.page.getByRole('heading', { name: 'Walking ATM' })).toBeVisible();
  await expect(alice.page.getByText('Bob', { exact: true })).toBeHidden();
  await expect(alice.page.getByText('Bob', { exact: true })).toBeVisible();

  // Two taps in the same place, as fast as a thumb can.
  const next = alice.button('Next award');
  await next.click({ trial: true });
  const box = (await next.boundingBox())!;
  await alice.page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 40 });
  await alice.sees('Award 2 of 2');
  await alice.sees("That's you!");
  await alice.sees('Award 2 of 2');
});
