import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CatMascot } from './components/CatMascot';
import { applyEdgeMargin } from './state/edgeMargin';
import { isStandalone } from './state/platform';
import './styles/main.css';

applyEdgeMargin();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <div className="rotate">
      <CatMascot coat="tuxedo" mood="excited" />
      Turn me upright to play!
    </div>
  </StrictMode>,
);

// The mobile apps bring all files along, so there is nothing to cache.
if (import.meta.env.PROD && !isStandalone() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('Service worker registration failed', error);
    });
  });
}
