import { expect, test } from '../support/test';
import type { Phone } from '../support/phone';

/** Open the app, and wait until this phone has its own copy. */
async function openAndKeep(phone: Phone): Promise<void> {
  await phone.page.goto('/');
  await phone.page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
  });
}

test('a one-phone game goes on without internet', async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  phone.expectError(/ERR_INTERNET_DISCONNECTED/);
  await openAndKeep(phone);
  await phone.tap('Play on one phone instead');
  for (const name of ['Wei', 'Alice']) {
    await phone.page.getByLabel('Player name').fill(name);
    await phone.tap('Add');
    await expect(phone.row(name)).toBeVisible();
  }
  await phone.tap('Start playing');

  await phone.page.context().setOffline(true);
  await phone.page.reload();
  await phone.tap('Alice lost');
  await phone.sees('Round 1 · Wei won $1');
  // The letters are part of the copy too.
  expect(await phone.page.evaluate(() => document.fonts.check("20px 'Bagel Fat One'"))).toBe(true);

  // A room does need internet, and says so.
  await phone.tap('Home');
  await phone.tap('Create a room');
  await phone.page.getByLabel('Player name').fill('Wei');
  await phone.tap('Create');
  await phone.sees("Can't reach WhoChng");
});

test('with internet you never get an old version', async ({ newPhone }) => {
  const phone = await newPhone('Wei');
  phone.expectError(/ERR_INTERNET_DISCONNECTED/);
  await openAndKeep(phone);
  await phone.page.evaluate(async () => {
    const [name] = await caches.keys();
    const old = new Response('<p>Old version</p>', { headers: { 'Content-Type': 'text/html' } });
    await (await caches.open(name!)).put('/', old);
  });

  await phone.page.reload();
  await expect(phone.button('Create a room')).toBeVisible();
  await phone.page.context().setOffline(true);
  await phone.page.reload();
  await phone.sees('Old version');
});

test('a shared link has a picture that chat apps accept', async ({ request, baseURL }) => {
  const page = await (await request.get('/')).text();
  const tag = (name: string) => new RegExp(`<meta property="${name}" content="([^"]+)"`).exec(page)?.[1];
  const picture = new URL(tag('og:image')!);
  expect(picture.protocol).toBe('https:');
  expect(tag('og:url')).toBe(`${picture.origin}/`);

  const file = await (await request.get(baseURL + picture.pathname)).body();
  expect(sizeOfPng(file)).toBe(`${tag('og:image:width')}x${tag('og:image:height')}`);
  // WhatsApp leaves out anything much bigger.
  expect(file.length).toBeLessThan(300_000);
});

test('it can go on the home screen, with its own icon', async ({ request }) => {
  const page = await (await request.get('/')).text();
  const manifest = await (await request.get(/rel="manifest" href="([^"]+)"/.exec(page)![1]!)).json();
  expect(manifest).toMatchObject({ name: 'WhoChng?', display: 'standalone', start_url: '/' });
  for (const { src, sizes } of manifest.icons) {
    expect(sizeOfPng(await (await request.get(src)).body())).toBe(sizes);
  }
  const apple = /rel="apple-touch-icon" href="([^"]+)"/.exec(page)![1]!;
  expect(sizeOfPng(await (await request.get(apple)).body())).toBe('180x180');
});

/** "1200x630", from the first bytes of the file. */
function sizeOfPng(file: Buffer): string {
  expect(file.toString('latin1', 1, 4)).toBe('PNG');
  return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
}
