import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './style/theme.css'
import './style/markdown.css'
import 'katex/dist/katex.min.css'
import './lib/ripple.js'

createApp(App).use(router).mount('#app')

// 生产环境注册 Service Worker：首次打开后把站点壳与读过的文档缓存到本机，
// 之后再次打开直接命中本地缓存，不再受线上慢网络影响。延迟到首屏正文完成后再装，避免抢带宽。
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register = () => {
    setTimeout(() => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          const urls = performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .filter((u) => u.startsWith(location.origin))
          const target = reg.active || navigator.serviceWorker.controller
          if (target && urls.length) target.postMessage({ type: 'CACHE_URLS', urls })
        })
        .catch(() => {})
    }, 3200)
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
