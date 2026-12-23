import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Reachable from phones on the same Wi-Fi.
    host: true,
    // The room server (apps/server) runs next to the app. `pnpm dev` starts both.
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } },
  },
});
