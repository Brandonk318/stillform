import {
  BookOpen,
  Compass,
  Moon,
  ScanFace,
  Settings,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { OnboardingModal } from './components/OnboardingModal';
import { SessionPlayer } from './components/SessionPlayer';
import { CommunityPage } from './pages/CommunityPage';
import { JournalPage } from './pages/JournalPage';
import { MirrorPage } from './pages/MirrorPage';
import { PracticePage } from './pages/PracticePage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { useApp } from './state/AppContext';
import type { NavTab } from './types/domain';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Sun }[] = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'practice', label: 'Practice', icon: Compass },
  { id: 'mirror', label: 'Mirror AI', icon: ScanFace },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'community', label: 'Community', icon: Users },
];

export default function App() {
  const {
    user,
    activeTab,
    setActiveTab,
    activeRoutine,
    activeRoutineEyesFree,
    closeRoutine,
    updateAccessibility,
    toast,
  } = useApp();

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: user.accessibility.reducedMotion ? 'auto' : 'smooth' });
  };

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
            {NAV_ITEMS.map((item) => {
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
                  <Icon size={16} aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="header-actions">
            {user.contraindications.length > 0 && (
              <button
                type="button"
                className="safety-status-btn"
                title="View active injury & contraindication guardrails"
                onClick={() => navigate('settings')}
              >
                <ShieldCheck size={15} aria-hidden="true" />
                <span className="safety-status-text">{user.contraindications.length} safety</span>
              </button>
            )}
            <button
              id="header-dim-toggle"
              type="button"
              className={`icon-btn ${user.accessibility.bedtimeDim ? 'active' : ''}`}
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
      </header>

      <main id="main-content" className="main-content">
        {activeTab === 'today' && <TodayPage />}
        {activeTab === 'practice' && <PracticePage />}
        {activeTab === 'mirror' && <MirrorPage />}
        {activeTab === 'journal' && <JournalPage />}
        {activeTab === 'community' && <CommunityPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>Stillform · Privacy-first facial sculpting &amp; gentle movement · 0 bytes camera video uploaded</span>
          <span>Local-first build · Not medical advice</span>
        </div>
      </footer>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => {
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
