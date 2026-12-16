import React from 'react';
import ReactDOM from 'react-dom/client';

import '@fontsource/syne/latin-700.css';
import '@fontsource/syne/latin-800.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';

import App from './App';
import './styles/website.css';

if (typeof window !== 'undefined') {
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
}

function preloadLogo(): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => undefined).finally(resolve);
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = './assets/logo.png';
  });
}

async function mount() {
  const readyTasks: Array<Promise<unknown>> = [preloadLogo()];
  if (typeof document !== 'undefined' && document.fonts) {
    readyTasks.push(
      document.fonts.load('700 24px "Syne"'),
      document.fonts.load('800 48px "Syne"'),
      document.fonts.load('600 24px "Plus Jakarta Sans"'),
      document.fonts.load('700 32px "Plus Jakarta Sans"'),
      document.fonts.load('400 16px "DM Sans"'),
      document.fonts.load('500 16px "DM Sans"'),
      document.fonts.load('600 16px "DM Sans"'),
      document.fonts.load('400 12px "JetBrains Mono"'),
      document.fonts.load('600 12px "JetBrains Mono"'),
      document.fonts.ready,
    );
  }

  await Promise.race([
    Promise.all(readyTasks).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]);

  const rootEl = document.getElementById('root')!;
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
  requestAnimationFrame(() => {
    rootEl.style.opacity = '1';
  });
}

void mount();
