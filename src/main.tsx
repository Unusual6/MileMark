import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';
import App from './App';
import { startCloudSync } from './store/cloudSync';
import { completeGitHubLogin } from './store/githubLogin';

startCloudSync();
void completeGitHubLogin();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 离线能力在非安全上下文或浏览器不支持时静默降级
    });
  });
}
