'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => void r.unregister()))
        .catch(() => undefined);

      if ('caches' in window) {
        caches
          .keys()
          .then((keys) =>
            keys
              .filter((key) => key.startsWith('eventgo-cache-'))
              .forEach((key) => void caches.delete(key))
          )
          .catch(() => undefined);
      }
      return;
    }

    if (process.env.NODE_ENV === 'production') {
      const handleLoad = () => {
        navigator.serviceWorker.register('/sw.js').catch((error) => {
          console.warn('[PWA] Service Worker registration failed:', error);
        });
      };

      if (document.readyState === 'complete') {
        handleLoad();
      } else {
        window.addEventListener('load', handleLoad);
        return () => window.removeEventListener('load', handleLoad);
      }
    }
  }, []);

  return null;
}
