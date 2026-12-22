import { createApp } from 'vue'
import App from './App.vue'
import './base.css'
import './desktop.css'
import './theme.css'
createApp(App).mount('#app')
if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {})
}
