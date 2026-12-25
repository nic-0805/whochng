import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Not while developing: an old copy of the app would only get in the way.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // It's an extra. Without it (some private windows refuse) everything still works online.
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
