export const MODEL_CACHE_NAME = 'stillform-models-v1';
export const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type SwState = 'unsupported' | 'dev_mode' | 'registering' | 'ready' | 'update_available' | 'error';

export type OfflineDiagnostics = {
  online: boolean;
  swState: SwState;
  canInstall: boolean;
  isStandalone: boolean;
  isIos: boolean;
  persisted: boolean;
  cachedShellCount: number;
  modelCached: boolean;
  modelApproxMb: number;
  usedKb: number;
  quotaMb: number | null;
};

class OfflineManager {
  private registration: ServiceWorkerRegistration | null = null;
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private swState: SwState = 'registering';
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.emit);
      window.addEventListener('offline', this.emit);
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        this.deferredPrompt = e as BeforeInstallPromptEvent;
        this.emit();
      });
      window.addEventListener('appinstalled', () => {
        this.deferredPrompt = null;
        this.emit();
      });
    }
  }

  private emit = () => {
    for (const fn of this.listeners) fn();
  };

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public isOnline(): boolean {
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine;
  }

  public canInstall(): boolean {
    return this.deferredPrompt !== null;
  }

  public isStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
    );
  }

  public isIos(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  }

  public async registerServiceWorker(): Promise<void> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      this.swState = 'unsupported';
      this.emit();
      return;
    }
    if (!import.meta.env.PROD) {
      this.swState = 'dev_mode';
      this.emit();
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      this.registration = reg;
      if (reg.waiting) {
        this.swState = 'update_available';
      } else {
        this.swState = 'ready';
      }
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            this.swState = 'update_available';
            this.emit();
          }
        });
      });
      this.emit();
    } catch {
      this.swState = 'error';
      this.emit();
    }
  }

  public applyUpdate(): void {
    if (this.registration?.waiting) {
      this.registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(() => window.location.reload(), 250);
    } else {
      window.location.reload();
    }
  }

  public async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!this.deferredPrompt) return 'unavailable';
    await this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.emit();
    return outcome;
  }

  public async requestPersistentStorage(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
    try {
      const granted = await navigator.storage.persist();
      this.emit();
      return granted;
    } catch {
      return false;
    }
  }

  public async getCachedShellCount(): Promise<number> {
    if (typeof window === 'undefined' || !('caches' in window)) return 0;
    try {
      let total = 0;
      const keys = await window.caches.keys();
      for (const k of keys) {
        if (k === MODEL_CACHE_NAME) continue;
        const c = await window.caches.open(k);
        total += (await c.keys()).length;
      }
      return total;
    } catch {
      return 0;
    }
  }

  public async isVisionModelCached(): Promise<boolean> {
    if (typeof window === 'undefined' || !('caches' in window)) return false;
    try {
      const cache = await window.caches.open(MODEL_CACHE_NAME);
      const match = (await cache.match(FACE_LANDMARKER_MODEL_URL)) || (await cache.match('./models/face_landmarker.task'));
      return Boolean(match);
    } catch {
      return false;
    }
  }

  public async getDiagnostics(): Promise<OfflineDiagnostics> {
    let persisted = false;
    let usedKb = 0;
    let quotaMb: number | null = null;
    if (typeof navigator !== 'undefined' && navigator.storage) {
      try {
        persisted = (await navigator.storage.persisted?.()) ?? false;
      } catch {
        persisted = false;
      }
      try {
        const est = await navigator.storage.estimate?.();
        usedKb = Math.round((est?.usage ?? 0) / 1024);
        quotaMb = est?.quota ? Math.round(est.quota / (1024 * 1024)) : null;
      } catch {
        // ignore
      }
    }
    const [cachedShellCount, modelCached] = await Promise.all([
      this.getCachedShellCount(),
      this.isVisionModelCached(),
    ]);
    return {
      online: this.isOnline(),
      swState: this.swState,
      canInstall: this.canInstall(),
      isStandalone: this.isStandalone(),
      isIos: this.isIos(),
      persisted,
      cachedShellCount,
      modelCached,
      modelApproxMb: 3.7,
      usedKb,
      quotaMb,
    };
  }

  public async precacheFullApp(
    onProgress?: (cached: number, total: number) => void,
  ): Promise<{ cached: number; total: number }> {
    if (typeof window === 'undefined' || !('caches' in window)) {
      return { cached: 0, total: 0 };
    }

    // Prefer delegating to the active service worker in production
    const controller = navigator.serviceWorker?.controller;
    if (controller) {
      return await new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (ev) => {
          const { cached, total, done } = ev.data ?? {};
          if (onProgress && typeof cached === 'number' && typeof total === 'number') {
            onProgress(cached, total);
          }
          if (done) {
            this.emit();
            resolve({ cached: cached ?? 0, total: total ?? 0 });
          }
        };
        controller.postMessage({ type: 'PRECACHE_ALL' }, [channel.port2]);
      });
    }

    // Direct Cache Storage fallback (works in dev server or before first SW claim)
    let urls = ['./', './index.html', './manifest.webmanifest'];
    try {
      const resp = await fetch('./precache-manifest.json', { cache: 'no-store' });
      if (resp.ok) {
        const data = (await resp.json()) as { assets?: string[] };
        if (Array.isArray(data.assets) && data.assets.length > 0) {
          urls = data.assets.filter((u) => !u.endsWith('.wasm'));
        }
      }
    } catch {
      // keep base list
    }
    const cache = await window.caches.open('stillform-shell-v4');
    let cached = 0;
    let processed = 0;
    for (const u of urls) {
      try {
        const res = await fetch(u, { credentials: 'same-origin' });
        if (res.ok) {
          await cache.put(u, res);
          cached++;
        }
      } catch {
        // skip unreachable asset
      }
      processed++;
      onProgress?.(processed, urls.length);
    }
    this.emit();
    return { cached, total: urls.length };
  }

  public async downloadVisionModel(): Promise<{ ok: boolean; reason?: string }> {
    if (typeof window === 'undefined' || !('caches' in window)) {
      return { ok: false, reason: 'Cache Storage is unavailable in this browser.' };
    }
    try {
      const cache = await window.caches.open(MODEL_CACHE_NAME);
      for (const url of ['./models/face_landmarker.task', FACE_LANDMARKER_MODEL_URL]) {
        try {
          const res = await fetch(url);
          if (res.ok) {
            await cache.put(FACE_LANDMARKER_MODEL_URL, res.clone());
            this.emit();
            return { ok: true };
          }
        } catch {
          // try next
        }
      }
      return { ok: false, reason: 'Could not reach the model file while offline or restricted. Camera Alignment Mode still works offline.' };
    } catch {
      return { ok: false, reason: 'Failed to save landmark model into local cache.' };
    }
  }

  public async removeVisionModel(): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    await window.caches.delete(MODEL_CACHE_NAME).catch(() => undefined);
    this.emit();
  }

  public async clearAllAppCaches(): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    const keys = await window.caches.keys();
    await Promise.all(keys.map((k) => window.caches.delete(k)));
    this.emit();
  }
}

export const offlineManager = new OfflineManager();
