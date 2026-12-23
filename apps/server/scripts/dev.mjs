// Runs the room server locally on port 8787. A script instead of a one-liner so it works on
// Windows too, and so flags meant for Vite (pnpm dev --host) don't reach Wrangler.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

// Wrangler insists the built app's folder exists, even though Vite serves the app in dev.
mkdirSync(new URL('../../web/dist', import.meta.url), { recursive: true });

const wrangler = spawn('pnpm exec wrangler dev --port 8787 --show-interactive-dev-session=false', {
  cwd: new URL('..', import.meta.url),
  stdio: 'inherit',
  shell: true,
});
wrangler.on('exit', (code) => process.exit(code ?? 0));
