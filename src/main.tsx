import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// 글꼴은 사이트에 직접 올려요 (font-display: swap). DESIGN.md 3절
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/700.css'
import '@fontsource/ibm-plex-sans-kr/700.css'
import './index.css'
import App from './App.tsx'
import { autoOpenExternal, listenInstallPrompt } from './lib/platform'

autoOpenExternal()
listenInstallPrompt()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 홈 화면 앱(PWA): 배포된 사이트에서만 서비스 워커를 켜요.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {})
  })
}
