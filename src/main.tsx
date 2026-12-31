import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// The app is installed on a phone, so the service worker will happily serve last
// week's build until the app is force closed. Check for a new version on every
// open, then reload once when it takes over, so a fix is actually seen.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    void registration.update()
    setInterval(() => void registration.update(), 60 * 60 * 1000)
  },
})

if ('serviceWorker' in navigator) {
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return
    reloaded = true
    window.location.reload()
  })
}
