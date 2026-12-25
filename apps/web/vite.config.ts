import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Where the live site is. Chat apps only show a link's picture if they get its full address. */
const SITE = 'https://whochng.nicholasyap0805.workers.dev';

const siteAddress: Plugin = {
  name: 'site-address',
  transformIndexHtml: (html) => html.replaceAll('%SITE%', SITE),
};

/** Tell src/sw.js which files make up the app, so it can keep a copy of them on the phone. */
const offlineCopy: Plugin = {
  name: 'offline-copy',
  apply: 'build',
  enforce: 'post',
  async generateBundle(_, bundle) {
    // The .woff fonts are for browsers too old to have a service worker.
    const built = Object.keys(bundle).filter((file) => /\.(js|css|woff2)$/.test(file));
    const files = ['/', '/favicon.svg', '/app.webmanifest', ...built.map((file) => `/${file}`)];
    const page = bundle['index.html'];
    if (page?.type !== 'asset') this.error('Expected index.html to be built by now');
    const version = createHash('sha256')
      .update(files.join() + String(page.source))
      .digest('hex')
      .slice(0, 8);
    const source = (await readFile(new URL('src/sw.js', import.meta.url), 'utf8'))
      .replace('__VERSION__', version)
      .replace("['__FILES__']", JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), siteAddress, offlineCopy],
  server: {
    // Reachable from phones on the same Wi-Fi.
    host: true,
    // The room server (apps/server) runs next to the app. `pnpm dev` starts both.
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } },
  },
});
