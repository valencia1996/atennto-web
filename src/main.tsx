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
  let hadController = Boolean(navigator.serviceWorker?.controller);
  const swReloadGuardKey = 'atennto_sw_controller_reload_ts';

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      try {
        const lastReload = Number(window.sessionStorage.getItem(swReloadGuardKey) || '0');
        const now = Date.now();
        if (!Number.isFinite(lastReload) || now - lastReload > 30_000) {
          window.sessionStorage.setItem(swReloadGuardKey, String(now));
          window.location.reload();
        }
      } catch {
        window.location.reload();
      }
    });
  }

  let lastSwCheckTs = 0;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => {
        const now = Date.now();
        if (now - lastSwCheckTs < 60_000) return;
        lastSwCheckTs = now;
        registration.update().catch(() => {});
      };
      window.setInterval(checkUpdate, 15 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkUpdate();
        }
      });
      window.addEventListener('focus', checkUpdate);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

