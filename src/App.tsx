import {
  Archive,
  BookOpen,
  Compass,
  Download,
  Moon,
  PenTool,
  RefreshCw,
  ScanFace,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { lazy, Suspense, useState, type ComponentType } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LegalModal } from './components/LegalModal';
import { OnboardingModal } from './components/OnboardingModal';
import { SessionPlayer } from './components/SessionPlayer';
import { TodayPage } from './pages/TodayPage';
import { useApp } from './state/useApp';
import type { NavTab } from './types/domain';

function lazyWithRetry<T extends ComponentType<object>>(loader: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await loader();
    } catch {
      await new Promise((r) => window.setTimeout(r, 250));
      return await loader();
    }
  });
}

const PracticePage = lazyWithRetry(() => import('./pages/PracticePage').then((m) => ({ default: m.PracticePage })));
const WorkoutMakerPage = lazyWithRetry(() => import('./pages/WorkoutMakerPage').then((m) => ({ default: m.WorkoutMakerPage })));
const ArchivePage = lazyWithRetry(() => import('./pages/ArchivePage').then((m) => ({ default: m.ArchivePage })));
const MirrorPage = lazyWithRetry(() => import('./pages/MirrorPage').then((m) => ({ default: m.MirrorPage })));
const JournalPage = lazyWithRetry(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const CommunityPage = lazyWithRetry(() => import('./pages/CommunityPage').then((m) => ({ default: m.CommunityPage })));
const SettingsPage = lazyWithRetry(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const DESKTOP_NAV_ITEMS: { id: NavTab; label: string; icon: typeof Sun }[] = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'practice', label: 'Practice', icon: Compass },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'mirror', label: 'Mirror AI', icon: ScanFace },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'community', label: 'Community', icon: Users },
];

const MOBILE_NAV_ITEMS: { id: NavTab; label: string; icon: typeof Sun }[] = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'practice', label: 'Practice', icon: Compass },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'mirror', label: 'Mirror', icon: ScanFace },
  { id: 'journal', label: 'Journal', icon: BookOpen },
];

function RouteFallback() {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <div className="page-loader-dot" aria-hidden="true" />
      <span>Preparing studio…</span>
    </div>
  );
}

export default function App() {
  const {
    user,
    activeTab,
    setActiveTab,
    makerDraft,
    openMakerNew,
    activeRoutine,
    activeRoutineEyesFree,
    closeRoutine,
    offlineDiag,
    offlineProgress,
    installAppPrompt,
    applyAppUpdate,
    updateAccessibility,
    toast,
  } = useApp();

  const [dismissedUpdate, setDismissedUpdate] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: user.accessibility.reducedMotion ? 'auto' : 'smooth' });
  };

  const progressPct =
    offlineProgress && offlineProgress.total > 0
      ? Math.round((offlineProgress.completed / offlineProgress.total) * 100)
      : 0;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="site-header-inner">
          <button
            id="brand-home-btn"
            type="button"
            className="brand-mark"
            aria-label="Stillform — Go to Today"
            onClick={() => navigate('today')}
          >
            <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect width="64" height="64" rx="18" fill="var(--ink-primary)" />
              <path
                d="M32 13C23.5 13 18 19.8 18 29.2C18 40.2 24.4 51 32 51C39.6 51 46 40.2 46 29.2C46 19.8 40.5 13 32 13Z"
                stroke="var(--bg-surface)"
                strokeWidth="2.4"
              />
              <path d="M23.5 31C26 35.5 28.8 38.2 32 38.2C35.2 38.2 38 35.5 40.5 31" stroke="#D78B73" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M32 19V25" stroke="#8FA995" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <span>Stillform</span>
          </button>

          <nav className="desktop-nav" aria-label="Primary navigation">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  type="button"
                  className="nav-btn"
                  aria-current={activeTab === item.id ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="header-actions">
            {!offlineDiag.online && (
              <span className="offline-pill" role="status" title="Running offline from local storage & cache">
                <WifiOff size={13} aria-hidden="true" />
                <span className="hide-xs">Offline</span>
              </span>
            )}
            {offlineDiag.canInstall && !offlineDiag.isStandalone && (
              <button
                id="header-install-btn"
                type="button"
                className="icon-btn"
                aria-label="Install Stillform app"
                title="Install Stillform app"
                onClick={() => installAppPrompt()}
              >
                <Download size={18} />
              </button>
            )}
            <button
              id="nav-maker"
              type="button"
              className={`maker-nav-btn ${activeTab === 'maker' ? 'active' : ''}`}
              aria-current={activeTab === 'maker' ? 'page' : undefined}
              aria-label="Open Custom Workout Maker"
              title="Custom Workout Maker"
              onClick={() => {
                if (activeTab === 'maker') return;
                if (makerDraft) navigate('maker');
                else openMakerNew();
              }}
            >
              <PenTool size={15} aria-hidden="true" />
              <span className="maker-nav-label">Maker</span>
            </button>
            {user.contraindications.length > 0 && (
              <button
                type="button"
                className="safety-status-btn"
                title="View active injury & contraindication guardrails"
                onClick={() => navigate('settings')}
              >
                <ShieldCheck size={15} aria-hidden="true" />
                <span className="safety-status-text">{`${user.contraindications.length} safety`}</span>
              </button>
            )}
            <button
              id="header-community-mobile"
              type="button"
              className={`icon-btn mobile-only-btn ${activeTab === 'community' ? 'active' : ''}`}
              aria-label="Community, live classes, and coach"
              aria-current={activeTab === 'community' ? 'page' : undefined}
              onClick={() => navigate('community')}
            >
              <Users size={18} />
            </button>
            <button
              id="header-dim-toggle"
              type="button"
              className={`icon-btn hide-xs ${user.accessibility.bedtimeDim ? 'active' : ''}`}
              aria-label={user.accessibility.bedtimeDim ? 'Switch to warm daylight theme' : 'Switch to bedtime dim theme'}
              title={user.accessibility.bedtimeDim ? 'Daylight theme' : 'Bedtime dim theme'}
              onClick={() => updateAccessibility({ bedtimeDim: !user.accessibility.bedtimeDim })}
            >
              {user.accessibility.bedtimeDim ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              id="nav-settings"
              type="button"
              className={`icon-btn ${activeTab === 'settings' ? 'active' : ''}`}
              aria-label="Settings, safety guardrails, and billing"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              onClick={() => navigate('settings')}
            >
              <Settings size={19} />
            </button>
          </div>
        </div>

        {offlineProgress?.active && (
          <div className="global-offline-bar" role="status" aria-live="polite">
            <div className="global-offline-bar-fill" style={{ width: `${Math.max(8, progressPct)}%` }} />
            <span className="sr-only">{`${offlineProgress.label} ${progressPct}%`}</span>
          </div>
        )}
      </header>

      {offlineDiag.swState === 'update_available' && !dismissedUpdate && (
        <div className="update-banner" role="status">
          <div className="update-banner-inner">
            <span>A refreshed version of Stillform is cached and ready.</span>
            <div className="row">
              <button type="button" className="btn btn-primary btn-sm" onClick={applyAppUpdate}>
                <RefreshCw size={14} aria-hidden="true" /> Reload now
              </button>
              <button type="button" className="icon-btn" aria-label="Dismiss update notice" onClick={() => setDismissedUpdate(true)}>
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className="main-content">
        <ErrorBoundary resetKey={activeTab} onGoHome={() => navigate('today')}>
          <Suspense fallback={<RouteFallback />}>
            {activeTab === 'today' && <TodayPage />}
            {activeTab === 'practice' && <PracticePage />}
            {activeTab === 'maker' && <WorkoutMakerPage key={makerDraft?.id ?? 'default-maker'} />}
            {activeTab === 'archive' && <ArchivePage />}
            {activeTab === 'mirror' && <MirrorPage />}
            {activeTab === 'journal' && <JournalPage />}
            {activeTab === 'community' && <CommunityPage />}
            {activeTab === 'settings' && <SettingsPage />}
          </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>Stillform · Privacy-first facial sculpting &amp; gentle movement · Zero camera video uploaded</span>
          <div className="site-footer-links">
            <button id="footer-privacy-btn" type="button" className="footer-link-btn" onClick={() => setLegalDoc('privacy')}>
              Privacy Policy
            </button>
            <span aria-hidden="true">·</span>
            <button id="footer-terms-btn" type="button" className="footer-link-btn" onClick={() => setLegalDoc('terms')}>
              Terms &amp; Disclaimer
            </button>
            <span aria-hidden="true">·</span>
            <span>Works offline · Not medical advice</span>
          </div>
        </div>
      </footer>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="mobile-nav-btn"
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {!user.onboardingDone && <OnboardingModal />}

      {legalDoc && <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />}

      {activeRoutine && (
        <SessionPlayer
          routine={activeRoutine}
          initialEyesFree={activeRoutineEyesFree}
          onClose={closeRoutine}
        />
      )}

      {toast && (
        <div className={`toast ${toast.tone ?? 'neutral'}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      )}
    </div>
  );
}
