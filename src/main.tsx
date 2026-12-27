import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { StoreProvider } from './lib/store';
import { ToastProvider } from './lib/toast';
import { LegalPage } from './screens/Legal';
import { LEGAL_META, type LegalKind } from './data/legal';

// Reload once when a new app version takes over, so old cached files do not stay.
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    if (hadController) window.location.reload();
  });
  navigator.serviceWorker.ready
    .then((reg) => reg.update().catch(() => {}))
    .catch(() => {});
}

function StatusBar() {
  return (
    <div className="statusbar" aria-hidden="true">
      <span className="sb-time">9:41</span>
      <span className="sb-island" />
      <span className="sb-icons">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" />
          <rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <svg width="17" height="12" viewBox="0 0 17 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d="M1.2 4.2a10.4 10.4 0 0 1 14.6 0" />
          <path d="M3.9 6.9a6.5 6.5 0 0 1 9.2 0" />
          <circle cx="8.5" cy="10" r="1.15" fill="currentColor" stroke="none" />
        </svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none">
          <rect x="0.7" y="0.7" width="22" height="11.6" rx="3.6" stroke="currentColor" strokeOpacity=".4" strokeWidth="1" />
          <rect x="2.5" y="2.5" width="18" height="8" rx="2" fill="currentColor" />
          <path d="M24.4 4.3v4.4c1-.3 1.6-1 1.6-2.2s-.6-1.9-1.6-2.2z" fill="currentColor" fillOpacity=".5" />
        </svg>
      </span>
    </div>
  );
}

// Public legal pages: /privacy and /terms render outside the app shell.
const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
const legalKind: LegalKind | null = cleanPath === '/privacy' ? 'privacy' : cleanPath === '/terms' ? 'terms' : null;
const root = createRoot(document.getElementById('root')!);

if (legalKind) {
  document.title = LEGAL_META[legalKind].title;
  root.render(
    <StrictMode>
      <div className="legal-standalone" data-theme="light">
        <LegalPage kind={legalKind} />
      </div>
    </StrictMode>,
  );
} else {
  root.render(
    <StrictMode>
      <StoreProvider>
        <div className="app-frame">
          <div className="phone">
            <StatusBar />
            <div className="shell">
              <ToastProvider>
                <App />
              </ToastProvider>
            </div>
            <div className="home-bar" aria-hidden="true">
              <span />
            </div>
          </div>
        </div>
      </StoreProvider>
    </StrictMode>,
  );
}
