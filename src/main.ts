import { createApp } from 'vue'
import App from './App.vue'
import { syncWorker } from './worker.ts'
import './base.css'
import './desktop.css'
import './theme.css'
createApp(App).mount('#app')
if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext) {
  const install = async () => {
    try {
      await syncWorker(navigator.serviceWorker, document.baseURI)
    } catch {
      // The network UI also works without offline support.
    }
  }
  if (navigator.onLine) void install()
  window.addEventListener('online', install)
}
