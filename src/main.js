import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './style/theme.css'
import './style/markdown.css'
import 'katex/dist/katex.min.css'
import './lib/ripple.js'

createApp(App).use(router).mount('#app')

// 页面自己的东西全部画完、load 之后再在后台拉 Google Fonts：
// 字体文件放在国内经常很慢，写在 HTML 里会让浏览器等它、整站白屏或转圈好几秒；
// 先用系统字体把内容显示出来，字体到了再换（display=swap），不挡任何首屏
const FONT_CSS =
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Noto+Serif+SC:wght@400;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&family=JetBrains+Mono:wght@400;500&display=swap'
function loadWebFonts() {
  if (document.querySelector('link[data-webfonts]')) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = FONT_CSS
  link.dataset.webfonts = '1'
  document.head.appendChild(link)
}
if (document.readyState === 'complete') setTimeout(loadWebFonts, 350)
else window.addEventListener('load', () => setTimeout(loadWebFonts, 350), { once: true })
