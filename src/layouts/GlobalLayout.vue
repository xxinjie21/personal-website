<script setup>
// 纯阅读站点：不取进度、不连 Worker
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { prefetchRoute } from '../router'

// 顶栏：页面一滚就加投影，跟内容分层（阅读区内部滚动也要算，用捕获阶段接）
const lifted = ref(false)
// 笔记库整页是自带的滚动容器，顶栏不需要投影来分层，直接压平
const route = useRoute()
const flatTopbar = computed(() => route.path.startsWith('/notes'))
const scrubEl = ref(null)
const scrubThumb = ref(null)
let scrubTimer = 0
// .reader 在笔记页是固定高度的滚动容器，位置不随窗口滚动变化：
// 每帧都去拿 getBoundingClientRect 会强制同步布局，缓存一份，resize 时再重测
let readerRect = null
function measureReaderRect() {
  const r = document.querySelector('.reader')
  readerRect = r ? { top: r.getBoundingClientRect().top, h: r.getBoundingClientRect().height } : null
}
// 滚动条零宽后，用右侧一条 3px 悬浮条交代进度：滚动时浮出，鼠标贴近右缘也能看到
const drawScrub = (scroller) => {
  const el = scrubEl.value
  const thumb = scrubThumb.value
  if (!el || !thumb) return
  // 笔记页的正文和大纲已经有了真正的滑杆，右侧这条悬浮进度条会跟大纲滑杆并排成两条，直接不出
  if (route.path.startsWith('/notes')) return
  let sh = document.documentElement.scrollHeight
  let vh = window.innerHeight
  let st = window.scrollY || 0
  let top = 0
  let box = vh
  if (scroller && scroller.scrollHeight - scroller.clientHeight > 8) {
    let h = window.innerHeight
    if (scroller.classList.contains('reader')) {
      if (!readerRect) measureReaderRect()
      if (readerRect) {
        top = readerRect.top
        h = readerRect.h
      }
    } else {
      const r = scroller.getBoundingClientRect()
      top = r.top
      h = r.height
    }
    sh = scroller.scrollHeight
    vh = scroller.clientHeight
    st = scroller.scrollTop
    box = Math.min(h, window.innerHeight)
  }
  if (sh - vh < 8) {
    el.classList.remove('on')
    return
  }
  const th = Math.max(28, (box * box) / sh)
  thumb.style.height = th + 'px'
  thumb.style.top = top + (st / (sh - vh)) * (box - th) + 'px'
  el.classList.add('on')
  clearTimeout(scrubTimer)
  scrubTimer = setTimeout(() => el.classList.remove('on'), 900)
}
// 全局滚动监听：长文滚动时这个回调每帧都在跑，内部还要读 scrollHeight（会触发重排），
// 所以合并到一帧一次，并把 .reader 的查找提到回调外缓存
let scrollRaf = 0
let scrollTarget = null
const onScroll = (e) => {
  // 笔记页：窗口本身不滚，顶栏压平且右侧悬浮进度条停用；正文滚动由阅读器自己处理。
  // 这里直接跳过，省掉滚动时每帧一次 querySelector / scrollTop 读取
  if (flatTopbar.value) return
  const t = e && e.target
  if (t && t !== document && t !== document.documentElement && t !== window) scrollTarget = t
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    const reader = document.querySelector('.reader')
    const y = Math.max(window.scrollY || 0, reader ? reader.scrollTop : 0)
    lifted.value = y > 8
    const t2 = scrollTarget
    scrollTarget = null
    drawScrub(t2 && t2.scrollTop !== undefined ? t2 : reader && reader.scrollTop > 0 ? reader : null)
  })
}
let scrubRaf = 0
const onMove = (e) => {
  if (window.innerWidth - e.clientX > 20) return
  if (scrubRaf) return
  scrubRaf = requestAnimationFrame(() => {
    scrubRaf = 0
    const reader = document.querySelector('.reader')
    const inner = reader && reader.scrollHeight - reader.clientHeight > 8 ? reader : null
    drawScrub(inner)
  })
}
onMounted(() => {
  onScroll()
  document.addEventListener('scroll', onScroll, { passive: true, capture: true })
  window.addEventListener('mousemove', onMove, { passive: true })
  window.addEventListener('resize', measureReaderRect, { passive: true })
})
onBeforeUnmount(() => {
  document.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('mousemove', onMove)
  window.removeEventListener('resize', measureReaderRect)
  clearTimeout(scrubTimer)
})

const links = [
  { to: '/', label: '首页' },
  { to: '/notes', label: '笔记库' },
  { to: '/custom-pages', label: '自定义页' },
]

// 点击品牌：文字补扫一次光；已在首页时顺手回顶部（给一个“到站了”的反馈）
const sweeping = ref(false)
let sweepTimer = null
const onBrandClick = () => {
  sweeping.value = false
  requestAnimationFrame(() => {
    sweeping.value = true
    clearTimeout(sweepTimer)
    sweepTimer = setTimeout(() => (sweeping.value = false), 1500)
  })
  if (window.location.pathname === '/') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}
</script>

<template>
  <header class="topbar" :class="{ lift: lifted, flat: flatTopbar }">
    <router-link
      to="/"
      class="brand"
      :class="{ sweeping: sweeping }"
      title="回首页"
      @click="onBrandClick"
    >
      <span class="mark"><i></i></span>
      <span class="brand-text">
        <!-- 描线生长动效参考 Uiverse.io by SelfMadeSystem (https://uiverse.io/SelfMadeSystem/pretty-treefrog-77, MIT)；字形与配色为本站自绘 -->
        <svg class="wordmark" viewBox="0 0 100 30" role="img" aria-label="XXJ">
          <defs>
            <linearGradient id="xxj-grad" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#d9571a" />
              <stop offset="1" stop-color="#ffb067" />
            </linearGradient>
          </defs>
          <path class="stroke s1" pathLength="100" d="M4 6 L18 24" />
          <path class="stroke s1" pathLength="100" d="M18 6 L4 24" />
          <path class="stroke s2" pathLength="100" d="M28 6 L42 24" />
          <path class="stroke s2" pathLength="100" d="M42 6 L28 24" />
          <path class="stroke s3" pathLength="100" d="M58 6 V18 C58 25 54 27.5 51 24" />
        </svg>
      </span>
    </router-link>

    <nav class="nav">
      <router-link
        v-for="l in links"
        :key="l.to"
        :to="l.to"
        class="nav-link"
        @mouseenter="prefetchRoute(l.to)"
        @focus="prefetchRoute(l.to)"
      >
        <span>{{ l.label }}</span>
      </router-link>
    </nav>
  </header>

  <main class="content">
    <slot />
  </main>

  <!-- 零宽滚动条的替代：右侧悬浮进度条，鼠标靠近或滚动才出现 -->
  <div ref="scrubEl" class="scrub" aria-hidden="true"><i ref="scrubThumb"></i></div>
</template>

<style scoped>
/* 悬浮进度条：不占宽度，只在需要时浮现 */
.scrub {
  position: fixed;
  right: 3px;
  top: 0;
  bottom: 0;
  width: 4px;
  z-index: 90;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.28s var(--ease);
}
.scrub.on {
  opacity: 1;
}
.scrub i {
  position: absolute;
  left: 0;
  width: 4px;
  border-radius: 4px;
  background: rgba(126, 84, 46, 0.3);
}
.topbar {
  position: sticky;
  top: 0;
  z-index: 100;
  height: var(--nav-height);
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 18px;
  background: rgba(255, 253, 250, 0.94);
  border-bottom: 1px solid var(--line);
  box-shadow: 0 6px 16px -20px rgba(85, 53, 28, 0.26);
  transition: background 0.3s var(--ease), box-shadow 0.3s var(--ease),
    border-color 0.3s var(--ease);
}
/* 笔记库：顶栏和内容之间已有分隔线，不再叠阴影 */
.topbar.flat,
.topbar.flat.lift {
  box-shadow: none;
  /* 不参与阴影过渡，切到笔记库时立刻就是平的 */
  transition: background 0.3s var(--ease), border-color 0.3s var(--ease);
}
/* 页面往下滚一点：顶栏底色更实、投影略微加深，和内容分层 */
.topbar.lift {
  background: rgba(255, 253, 250, 0.985);
  border-color: rgba(126, 84, 46, 0.22);
  box-shadow: 0 8px 20px -16px rgba(85, 53, 28, 0.34);
}

/* 品牌 */
.brand {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
  transition: transform 0.35s var(--ease);
}
.brand:active {
  transform: scale(0.985);
}
.mark {
  --breathe: 0.075;
  position: relative;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: conic-gradient(from 140deg, #ff5e22, #ffb067, #7a3d1d, #ff5e22);
  box-shadow: 0 0 14px -5px rgba(217, 87, 26, 0.5);
  /* 环在转 + 整体随呼吸缩放（3.9s 一呼一吸）；只动 transform/scale，不逐帧重绘阴影 */
  animation: mark-spin 9s linear infinite, mark-breathe 3.9s ease-in-out infinite;
}
@keyframes mark-spin {
  to {
    transform: rotate(1turn);
  }
}
/* 用独立的 scale 属性做呼吸，不和旋转用的 transform 打架 */
@keyframes mark-breathe {
  0%,
  100% {
    scale: 1;
  }
  50% {
    scale: calc(1 + var(--breathe));
  }
}
/* 指针停上来：呼吸幅度加深，像人注意到你 */
.brand:hover .mark {
  --breathe: 0.13;
  animation-duration: 2.4s, 2.2s;
}
.mark::after {
  content: '';
  position: absolute;
  inset: 2px;
  border-radius: 50%;
  background: var(--bg);
}
/* 外圈呼吸环：从中心向外扩散一圈再消失 */
.mark::before {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: 50%;
  border: 1.5px solid rgba(217, 87, 26, 0.6);
  animation: mark-pulse 3.9s var(--ease) infinite;
}
@keyframes mark-pulse {
  0% {
    transform: scale(0.78);
    opacity: 0.85;
  }
  70% {
    transform: scale(1.5);
    opacity: 0;
  }
  100% {
    transform: scale(1.5);
    opacity: 0;
  }
}
.mark i {
  position: relative;
  z-index: 1;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent-cream);
  box-shadow: 0 0 8px rgba(196, 118, 46, 0.9);
  animation: core-breathe 3.9s var(--ease) infinite;
}
@keyframes core-breathe {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.78;
  }
  50% {
    transform: scale(1.5);
    opacity: 1;
  }
}
/* 品牌字占满原来两行的高度：单行放大，垂直居中 */
.brand-text {
  display: flex;
  align-items: center;
  align-self: stretch;
  line-height: 1;
}
/* 品牌字：三笔描线，像手写一样一笔笔长出来，6 秒一轮；线条本身有暖橙渐变 */
.wordmark {
  display: block;
  width: 50px;
  height: 15px;
  overflow: visible;
}
.wordmark .stroke {
  fill: none;
  stroke: url(#xxj-grad);
  stroke-width: 2.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 100;
  /* 基础态保持完整可见：减少动效关掉动画时也不会变成空字 */
  stroke-dashoffset: 0;
  opacity: 1;
  animation: xxj-draw 6s cubic-bezier(0.22, 0.9, 0.28, 1) infinite,
    brand-breathe 3.9s ease-in-out infinite;
}
/* 三笔错峰：X、X、J 依次落笔 */
.wordmark .s1 {
  animation-delay: 0s, 0s;
}
.wordmark .s2 {
  animation-delay: 0.26s, 0s;
}
.wordmark .s3 {
  animation-delay: 0.52s, 0s;
}
@keyframes xxj-draw {
  0% {
    stroke-dashoffset: 100;
    opacity: 0;
  }
  4% {
    opacity: 1;
  }
  26% {
    stroke-dashoffset: 0;
  }
  86% {
    stroke-dashoffset: 0;
  }
  94% {
    stroke-dashoffset: -100;
    opacity: 1;
  }
  96.5%,
  100% {
    stroke-dashoffset: -100;
    opacity: 0;
  }
}
/* 字也跟着同一口气起伏：从 88% 到不透明的极轻变化，和圆环同频 */
@keyframes brand-breathe {
  0%,
  100% {
    opacity: 0.88;
  }
  50% {
    opacity: 1;
  }
}
/* 悬停 / 点击用独立的关键帧名，确保从第一笔重新下笔，收笔后停在完整可见状态 */
@keyframes xxj-redraw {
  0% {
    stroke-dashoffset: 100;
    opacity: 0;
  }
  8% {
    opacity: 1;
  }
  100% {
    stroke-dashoffset: 0;
    opacity: 1;
  }
}
/* 指针停在品牌上：重新描一遍三笔，让人知道这里可以点 */
.brand:hover .wordmark .stroke {
  animation: xxj-redraw 1.4s cubic-bezier(0.22, 0.9, 0.28, 1) both;
}
.brand:hover .wordmark .s2 {
  animation-delay: 0.12s;
}
.brand:hover .wordmark .s3 {
  animation-delay: 0.24s;
}
/* 点击触发：整字快速重写一遍，作为“回首页”的动作反馈 */
.brand.sweeping .wordmark .stroke {
  animation: xxj-redraw 1.1s ease-out 1 both;
  animation-delay: 0s;
}
.brand.sweeping .wordmark .s2 {
  animation-delay: 0.18s;
}
.brand.sweeping .wordmark .s3 {
  animation-delay: 0.36s;
}
/* 核心点：hover 时更亮更实，点击回收 */
.brand:hover .mark i {
  animation-duration: 1.6s;
}
/* 导航 */
.nav {
  display: flex;
  align-items: center;
  gap: 4px;
}
.nav {
  display: flex;
  align-items: center;
  gap: 2px;
}
.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 4px 9px;
  border-radius: 999px;
  color: var(--text-dim);
  transition: color 0.24s var(--ease), background 0.24s var(--ease),
    box-shadow 0.24s var(--ease);
}
.nav-link span {
  font-size: 12.5px;
  line-height: 1.2;
}
.nav-link:hover {
  color: var(--accent-cream);
  background: rgba(217, 87, 26, 0.07);
}
/* 当前页：一枚浅暖橙胶囊，和全站按钮 / 芯片同一套圆角语言 */
.nav-link.router-link-active {
  color: var(--accent-cream);
  font-weight: 600;
  background: rgba(217, 87, 26, 0.11);
  box-shadow: inset 0 0 0 1px rgba(217, 87, 26, 0.16);
}

/* 右侧导航推到最右 */
.nav {
  margin-left: auto;
}
.sync {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  color: var(--text-dim);
  background: rgba(86, 56, 36, 0.03);
  font-variant-numeric: tabular-nums;
  transition: color 0.4s var(--ease), border-color 0.4s var(--ease), background 0.4s var(--ease);
}
.sync-text {
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.02em;
}
.syncfade-enter-active,
.syncfade-leave-active {
  transition: opacity 0.28s var(--ease), transform 0.28s var(--ease);
}
.syncfade-enter-from {
  opacity: 0;
  transform: translateY(3px);
}
.syncfade-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}
.sync .dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--muted);
  transition: background 0.4s var(--ease), box-shadow 0.4s var(--ease);
}
/* 已同步：小点常亮 + 一圈缓慢呼吸，和品牌环呼应 */
.sync.online .dot {
  background: var(--status-mastered);
  box-shadow: 0 0 8px rgba(255, 94, 44, 0.9);
  animation: syncbreathe 2.6s var(--ease) infinite;
}
@keyframes syncbreathe {
  0%,
  100% {
    box-shadow: 0 0 8px rgba(255, 94, 44, 0.9), 0 0 0 0 rgba(217, 87, 26, 0.45);
  }
  70% {
    box-shadow: 0 0 8px rgba(255, 94, 44, 0.9), 0 0 0 7px rgba(217, 87, 26, 0);
  }
}
.sync.error {
  color: #e0746b;
  border-color: rgba(224, 116, 107, 0.35);
}
.sync.error .dot {
  background: #e0746b;
}
.sync.online {
  color: var(--status-mastered);
  border-color: rgba(255, 94, 44, 0.3);
}
.sync.offline {
  color: var(--accent-soft);
  border-color: rgba(196, 118, 46, 0.3);
}
.sync.guest {
  color: var(--muted);
  border-color: var(--line);
}
.sync.offline .dot {
  background: var(--accent-soft);
}
.sync.syncing .dot {
  background: var(--accent);
  animation: blink 1s infinite;
}
@keyframes blink {
  50% {
    opacity: 0.2;
  }
}

.content {
  min-height: calc(100vh - var(--nav-height));
}

@media (max-width: 900px) {
  .topbar {
    gap: 10px;
    padding: 0 12px;
    height: var(--nav-height);
    /* 移动端不叠实时模糊：顶栏改实底，滚动不再整条重绘 */
    background: #fdfaf6;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .topbar.lift {
    background: #fffdfa;
  }
  .brand {
    gap: 6px;
    min-width: 40px;
    min-height: 40px;
    margin-left: -6px;
    justify-content: center;
  }
  .mark {
    width: 21px;
    height: 21px;
  }
  .wordmark {
    width: 46px;
    height: 14px;
  }
  .nav-link {
    padding: 8px 10px;
    min-height: 40px;
  }
  .sync {
    display: none;
  }
}
@media (max-width: 620px) {
  .brand-text {
    display: none;
  }
  .topbar {
    padding: 0 10px;
    gap: 6px;
  }
  .nav {
    gap: 0;
    margin-left: auto;
  }
  .nav-link {
    padding: 8px;
  }
  .nav-link span {
    font-size: 12px;
  }
  .brand {
    padding: 4px;
    margin-left: -5px;
  }
}
/* 触屏：补点击反馈，保持当前页胶囊高亮 */
@media (hover: none) {
  .nav-link:hover {
    background: rgba(217, 87, 26, 0.07);
  }
  .nav-link:active {
    background: rgba(217, 87, 26, 0.12);
  }
  .nav-link.router-link-active:hover {
    background: rgba(217, 87, 26, 0.11);
  }
}
</style>

