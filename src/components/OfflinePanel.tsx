import {
  CheckCircle2,
  Cpu,
  Download,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useId, useState } from 'react';
import type { SwState } from '../services/offlineManager';
import { useApp } from '../state/useApp';

type OfflinePanelProps = {
  compact?: boolean;
};

function formatKb(usedKb: number): string {
  if (usedKb >= 1024 * 1024) return `${(usedKb / (1024 * 1024)).toFixed(2)} GB`;
  if (usedKb >= 1024) return `${(usedKb / 1024).toFixed(1)} MB`;
  return `${Math.max(0, Math.round(usedKb))} KB`;
}

function formatQuota(quotaMb: number | null): string {
  if (quotaMb === null) return 'browser quota unavailable';
  if (quotaMb >= 1024) return `of ${(quotaMb / 1024).toFixed(1)} GB`;
  return `of ${quotaMb} MB`;
}

function describeSwState(swState: SwState): { label: string; detail: string; tone: 'sage' | 'amber' | 'neutral' } {
  switch (swState) {
    case 'ready':
      return {
        label: 'Ready for offline',
        detail: 'Service worker is active and serves cached app assets without signal.',
        tone: 'sage',
      };
    case 'update_available':
      return {
        label: 'Update available',
        detail: 'A refreshed version of Stillform is waiting locally.',
        tone: 'amber',
      };
    case 'dev_mode':
      return {
        label: 'Dev server preview (SW activates in production build)',
        detail: 'Direct browser caches and IndexedDB offline packs still work here.',
        tone: 'neutral',
      };
    case 'registering':
      return {
        label: 'Checking offline service worker…',
        detail: 'Inspecting local caches and storage permissions.',
        tone: 'neutral',
      };
    case 'error':
      return {
        label: 'Unsupported',
        detail: 'Service worker could not register in this context; IndexedDB packs still work.',
        tone: 'neutral',
      };
    case 'unsupported':
      return {
        label: 'Unsupported',
        detail: 'This browser does not expose Service Workers; saved packs remain in IndexedDB.',
        tone: 'neutral',
      };
  }
}

export function OfflinePanel({ compact = false }: OfflinePanelProps) {
  const {
    offlineDiag,
    offlineProgress,
    offlinePacks,
    photos,
    precacheAppOffline,
    downloadVisionModelOffline,
    removeVisionModelOffline,
    clearCachesOffline,
    installAppPrompt,
    applyAppUpdate,
    requestPersistStorage,
    refreshOfflineDiagnostics,
  } = useApp();

  const headingId = useId();
  const [localBusy, setLocalBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const busy = localBusy || Boolean(offlineProgress?.active);
  const swInfo = describeSwState(offlineDiag.swState);

  const runAction = async (fn: () => Promise<void>) => {
    setLocalBusy(true);
    try {
      await fn();
    } finally {
      setLocalBusy(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshOfflineDiagnostics();
    } finally {
      setRefreshing(false);
    }
  };

  const progressPct =
    offlineProgress && offlineProgress.active
      ? offlineProgress.total > 1
        ? Math.min(100, Math.max(4, Math.round((offlineProgress.completed / offlineProgress.total) * 100)))
        : offlineProgress.completed > 0
          ? 100
          : 38
      : 0;
  const isIndeterminate = Boolean(offlineProgress?.active && offlineProgress.total <= 1 && offlineProgress.completed === 0);

  return (
    <section
      className={`surface surface-pad offline-panel ${compact ? 'offline-panel-compact' : ''}`}
      aria-labelledby={headingId}
    >
      <div className="offline-head">
        <div className="offline-head-copy">
          <p className="eyebrow">Offline readiness &amp; PWA</p>
          {compact ? (
            <h3 id={headingId} className="offline-title">Offline &amp; airplane mode</h3>
          ) : (
            <h2 id={headingId} className="offline-title">Offline &amp; airplane mode</h2>
          )}
        </div>

        <div className="offline-head-status">
          {offlineDiag.online ? (
            <span className="tag tag-sage offline-conn-pill">
              <Wifi size={14} aria-hidden="true" />
              Online · ready to sync caches
            </span>
          ) : (
            <span className="tag tag-amber offline-conn-pill">
              <WifiOff size={14} aria-hidden="true" />
              Offline mode · running locally
            </span>
          )}
          <button
            type="button"
            className="icon-btn offline-refresh-btn"
            aria-label="Refresh offline diagnostics"
            title="Refresh offline diagnostics"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
          >
            <RefreshCw size={16} className={refreshing ? 'offline-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Service Worker Status */}
      <div className="offline-sw-row">
        <div className="offline-sw-info">
          <span className={`offline-sw-dot is-${swInfo.tone}`} aria-hidden="true" />
          <div>
            <span className="offline-sw-label">{swInfo.label}</span>
            {!compact && <p className="offline-sw-detail">{swInfo.detail}</p>}
          </div>
        </div>
        {offlineDiag.swState === 'update_available' && (
          <button type="button" className="btn btn-primary btn-sm" onClick={applyAppUpdate}>
            <RefreshCw size={14} aria-hidden="true" />
            Reload to update
          </button>
        )}
      </div>

      {/* Storage & Persistence Metric Row */}
      <div className="offline-metrics" aria-label="Local storage diagnostics">
        <div className="offline-metric-cell">
          <span className="offline-metric-val tabular">{offlineDiag.cachedShellCount}</span>
          <span className="offline-metric-label">Cached shell files</span>
        </div>
        <div className="offline-metric-cell">
          <span className="offline-metric-val tabular">{offlinePacks.length}</span>
          <span className="offline-metric-label">Offline packs</span>
        </div>
        <div className="offline-metric-cell">
          <span className="offline-metric-val tabular">{photos.length}</span>
          <span className="offline-metric-label">Local photos</span>
        </div>
        <div className="offline-metric-cell">
          <span className="offline-metric-val tabular">{formatKb(offlineDiag.usedKb)}</span>
          <span className="offline-metric-label">{`Approx storage ${formatQuota(offlineDiag.quotaMb)}`}</span>
        </div>
        <div className="offline-metric-cell offline-metric-persist">
          <span className="offline-metric-label">Persistent storage</span>
          {offlineDiag.persisted ? (
            <span className="tag tag-sage offline-persist-tag">
              <ShieldCheck size={13} aria-hidden="true" />
              Protected
            </span>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm offline-persist-btn"
              disabled={busy}
              onClick={() => void runAction(requestPersistStorage)}
            >
              Request protection
            </button>
          )}
        </div>
      </div>

      {/* Active Offline Progress Bar */}
      {offlineProgress?.active && (
        <div className="offline-progress-box" role="status" aria-live="polite">
          <div className="row-between">
            <span className="offline-progress-label">{offlineProgress.label}</span>
            <span className="offline-progress-count tabular">
              {offlineProgress.total > 1
                ? `${offlineProgress.completed} / ${offlineProgress.total} (${progressPct}%)`
                : 'Working…'}
            </span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill sage ${isIndeterminate ? 'offline-progress-pulse' : ''}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Primary Actions */}
      <div className="offline-actions-row">
        <button
          id="offline-precache-btn"
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void runAction(precacheAppOffline)}
        >
          <Download size={16} aria-hidden="true" />
          Pre-cache entire app
        </button>

        {offlineDiag.canInstall && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => void runAction(installAppPrompt)}
          >
            <Smartphone size={16} aria-hidden="true" />
            Install Stillform app
          </button>
        )}

        {offlineDiag.isStandalone && (
          <span className="tag tag-sage offline-installed-badge">
            <CheckCircle2 size={14} aria-hidden="true" />
            Installed as app
          </span>
        )}
      </div>

      {offlineDiag.isIos && !offlineDiag.isStandalone && (
        <p className="offline-ios-note">
          On iPhone/iPad: tap Share → Add to Home Screen
        </p>
      )}

      {/* Optional AI Landmark Model */}
      <div className="offline-model-row">
        <div className="offline-model-copy">
          <div className="row">
            <Cpu size={16} className="offline-model-icon" aria-hidden="true" />
            <strong className="offline-model-title">Optional AI landmark model</strong>
            <span className="tag tabular">{`face_landmarker.task · ~${offlineDiag.modelApproxMb} MB`}</span>
          </div>
          <p className="offline-model-desc">
            Cache the 478-point landmark weights for full Mirror AI tracking in airplane mode. Camera Alignment Mode works offline even without the model.
          </p>
        </div>

        <div className="offline-model-actions">
          {offlineDiag.modelCached ? (
            <>
              <span className="tag tag-sage">
                <CheckCircle2 size={13} aria-hidden="true" />
                Cached for airplane mode
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => void runAction(removeVisionModelOffline)}
              >
                <Trash2 size={14} aria-hidden="true" />
                Remove
              </button>
            </>
          ) : (
            <button
              id="offline-model-btn"
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => void runAction(downloadVisionModelOffline)}
            >
              <Download size={15} aria-hidden="true" />
              {`Download AI model (~${offlineDiag.modelApproxMb} MB)`}
            </button>
          )}
        </div>
      </div>

      {/* Subtle Clear Cache Footer */}
      <div className="offline-foot">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => void runAction(clearCachesOffline)}
        >
          <Trash2 size={14} aria-hidden="true" />
          Clear app cache
        </button>
        <span className="offline-foot-note">
          Keeps your saved IndexedDB workouts, history, and photos safe.
        </span>
      </div>
    </section>
  );
}
