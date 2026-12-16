import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/player.css';
import './styles/pages.css';
import './styles/maker.css';
import './styles/archive.css';
import App from './App.tsx';
import { offlineManager } from './services/offlineManager.ts';
import { AppProvider } from './state/AppContext.tsx';

window.addEventListener('load', () => {
  offlineManager.registerServiceWorker().catch(() => undefined);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
);
