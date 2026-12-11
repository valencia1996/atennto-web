import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';
import { isNativeCapacitorApp } from './utils/platformBridge';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      const storageKey = 'atennto_vite_preload_reload_ts';
      const lastReloadTs = Number(window.sessionStorage.getItem(storageKey) || '0');
      const now = Date.now();
      if (!Number.isFinite(lastReloadTs) || now - lastReloadTs > 30_000) {
        window.sessionStorage.setItem(storageKey, String(now));
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

if (typeof window !== 'undefined' && !isNativeCapacitorApp()) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        window.setInterval(() => {
          registration.update().catch(() => {});
        }, 60 * 60 * 1000);
      }
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

