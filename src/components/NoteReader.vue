<script setup>
// 单篇笔记正文：Markdown + KaTeX 渲染、图片灯箱、双链点击、关键词高亮
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { enhanceRendered } from '../lib/markdown-enhance.js'
import { renderMermaidBlocks } from '../lib/mermaid.js'

const props = defineProps({
  note: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  highlight: { type: String, default: '' },
  prev: { type: Object, default: null },
  next: { type: Object, default: null },
  resolveNote: { type: Function, default: null },
})
const emit = defineEmits(['open', 'lightbox', 'rendered', 'prefetch'])

// 面包屑：只保留 rel 的目录层级（排除文件名，避免与标题重复）
const crumbs = computed(() => {
  const rel = props.note?.rel || ''
  const parts = rel
    .replace(/\.md$/i, '')
    .split('/')
    .filter(Boolean)
  return parts.length > 1 ? parts.slice(0, -1) : []
})
// 元信息：词数 / 字符数（与 Obsidian 状态栏同口径） / 阅读时长 / 源文件更新时间
const wordsText = computed(() => (props.note?.words || 0).toLocaleString('en-US'))
const charsText = computed(() => (props.note?.chars || 0).toLocaleString('en-US'))
const updatedText = computed(() => {
  const m = props.note?.mtime
  if (!m) return ''
  const d = new Date(m)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})

const bodyRef = ref(null)
const html = ref('')
const rendering = ref(false)
const showTop = ref(false)
const barEl = ref(null)

// 长文渲染挪到 Worker：几十万字的笔记在主线程里解析要好几秒，页面会整个僵住。
// 短文仍走同步（Worker 启动 + 往返反而更慢）。
const LONG_DOC_CHARS = 24000
let mdWorker = null
let renderSeq = 0
let pendingWorker = null
// KaTeX + marked（约 180KB gzip）只在短笔记真正需要主线程渲染时才加载；
// 长文走 Worker，主线程完全不用下载渲染器
let rendererPromise = null
function loadRenderer() {
  if (!rendererPromise) {
    rendererPromise = import('../lib/markdown.js').catch((err) => {
      rendererPromise = null
      throw err
    })
  }
  return rendererPromise
}
// 渲染结果按笔记缓存：切回已读过的标签页直接复用 HTML，不再让 Worker / KaTeX 重算一遍
const HTML_CACHE_MAX = 8
const htmlCache = new Map()

function rememberHtml(key, out) {
  if (!key) return
  htmlCache.delete(key)
  htmlCache.set(key, out)
  while (htmlCache.size > HTML_CACHE_MAX) htmlCache.delete(htmlCache.keys().next().value)
}

function getWorker() {
  if (mdWorker !== null) return mdWorker
  try {
    mdWorker = new Worker(new URL('../lib/markdown.worker.js', import.meta.url), { type: 'module' })
    mdWorker.onmessage = (e) => {
      const p = pendingWorker
      if (!p || !e.data || e.data.id !== p.id) return
      pendingWorker = null
      p.resolve(typeof e.data.html === 'string' ? e.data.html : '')
    }
    mdWorker.onerror = () => {
      const p = pendingWorker
      if (!p) return
      pendingWorker = null
      p.resolve('')
    }
  } catch {
    mdWorker = false
  }
  return mdWorker
}

function sendWorker(worker, id, content) {
  return new Promise((resolve) => {
    // 上一次请求还没回来就被新笔记顶掉：先放掉它，别让旧 Promise 永远挂着
    if (pendingWorker) {
      const old = pendingWorker
      pendingWorker = null
      old.resolve('')
    }
    pendingWorker = { id, resolve }
    worker.postMessage({ id, content })
  })
}

async function renderNote() {
  const note = props.note
  showTop.value = false
  if (barEl.value) barEl.value.style.transform = 'scaleX(0)'
  if (!note) {
    renderSeq++
    rendering.value = false
    html.value = ''
    return
  }
  const content = note.content || ''
  const cacheKey = `${note.slug || ''}@${note.mtime || ''}`
  if (htmlCache.has(cacheKey)) {
    // 覆盖掉可能还在跑的旧渲染，直接把缓存贴回来
    renderSeq++
    html.value = htmlCache.get(cacheKey)
    rendering.value = false
    return
  }
  const seq = ++renderSeq
  rendering.value = true

  try {
    let out
    if (content.length < LONG_DOC_CHARS) {
      const { renderMarkdown } = await loadRenderer()
      if (seq !== renderSeq) return
      out = await renderMarkdown(content)
    } else {
      const worker = getWorker()
      if (worker) {
        out = await sendWorker(worker, seq, content)
      } else {
        const { renderMarkdown } = await loadRenderer()
        if (seq !== renderSeq) return
        out = await renderMarkdown(content)
      }
    }

    // 期间已经切到别的笔记：这份结果直接丢掉
    if (seq !== renderSeq) return
    out = out || ''
    rememberHtml(cacheKey, out)
    html.value = out
  } catch (err) {
    if (seq !== renderSeq) return
    console.warn('[markdown]', err)
    html.value = ''
  } finally {
    if (seq === renderSeq) rendering.value = false
  }
}

let observer = null

// 笔记里指向别的 md 的相对链接：换成站内路由，否则点开就是 404
function bindMdLink(a) {
  if (a.dataset.mdLink) return
  a.dataset.mdLink = '1'
  if (!props.resolveNote) return
  const href = a.getAttribute('href') || ''
  if (/^(https?:|mailto:|javascript:|#|\/)/i.test(href)) return
  const slug = props.resolveNote(href, props.note?.rel || '')
  if (!slug) {
    // 指向仓库外的笔记（比如被排除的 labs/）：留着链接只会点出 404
    if (/\.md$/i.test(href.split('#')[0])) {
      a.removeAttribute('href')
      a.classList.add('md-link-missing')
      a.title = '这篇笔记不在站点内'
    }
    return
  }
  a.setAttribute('href', `${import.meta.env.BASE_URL || '/'}notes?note=${encodeURIComponent(slug)}`)
  a.classList.add('note-link')
  a.addEventListener('click', (e) => {
    // 中键 / Ctrl 点击留给浏览器开新标签
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
    e.preventDefault()
    emit('open', slug)
  })
}

// 图片提前一小段距离开始加载并异步解码：滚到图时已经解码完成，不会出现空白再“刷”出来
let imgIO = null
function ensureImgIO() {
  if (imgIO || typeof IntersectionObserver === 'undefined') return
  imgIO = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue
        const img = en.target
        imgIO.unobserve(img)
        if (img.loading === 'lazy') img.loading = 'eager'
        if (img.complete) continue
        if (typeof img.decode === 'function') img.decode().catch(() => {})
      }
    },
    { root: readerEl.value || null, rootMargin: '1600px 0px 1600px 0px' }
  )
}

function loadImagesAhead(root = bodyRef.value) {
  if (!root) return
  const imgs = root.querySelectorAll('.md-img[loading="lazy"]')
  if (!imgs.length) return
  if (typeof IntersectionObserver === 'undefined') {
    imgs.forEach((img) => (img.loading = 'eager'))
    return
  }
  ensureImgIO()
  imgs.forEach((img) => {
    if (img.dataset.lazyWatch) return
    img.dataset.lazyWatch = '1'
    imgIO.observe(img)
  })
}

function bindBody() {
  const el = bodyRef.value
  if (!el) return
  enhanceRendered(el)

  el.querySelectorAll('a[href]').forEach(bindMdLink)

  el.querySelectorAll('.wiki-link').forEach((a) => {
    if (a.dataset.wikiBound) return
    a.dataset.wikiBound = '1'
    a.addEventListener('click', (e) => {
      e.preventDefault()
      emit('open', a.dataset.target)
    })
  })
  el.querySelectorAll('.md-img').forEach((img) => {
    if (img.dataset.zoomBound) return
    img.dataset.zoomBound = '1'
    img.addEventListener('click', () => emit('lightbox', { src: img.src, alt: img.dataset.alt || '' }))
  })
  applyHighlight()
  fitMathBlocks(el)
  loadImagesAhead(el)
  // 有 ```mermaid 块时先把代码块换成占位，真正滚到附近才下载图表库并绘制，不阻塞正文
  renderMermaidBlocks(el).catch((e) => console.warn('[mermaid]', e))
}

// 长公式：先按容器宽度等比缩一点，尽量一屏看全；缩到 0.8 倍仍放不下的才留给横向滚动
// 单块测量：一次 layout 读 + 一次写，避免几千个公式块交替读写把主线程堵死
function fitMathBlock(mb) {
  mb.style.fontSize = ''
  const base = parseFloat(getComputedStyle(mb).fontSize)
  if (!base) return
  const cw = mb.clientWidth
  const sw = mb.scrollWidth
  if (sw <= cw + 1) return
  const k = cw / sw
  if (k < 0.7) return
  let size = base * k * 0.99
  mb.style.fontSize = `${size.toFixed(2)}px`
  const sw2 = mb.scrollWidth
  if (sw2 > cw + 1) {
    size = parseFloat(mb.style.fontSize) * (cw / sw2)
    mb.style.fontSize = `${size.toFixed(2)}px`
  }
}

// 公式只在快滚到眼前时才量一次：31 万字的笔记有 1600+ 个公式块，
// 一次性全量测量会触发上千次强制重排（首屏实测 11 秒、滚动 6 帧）
let mathIO = null
function ensureMathIO() {
  if (mathIO || typeof IntersectionObserver === 'undefined') return
  mathIO = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue
        fitMathBlock(en.target)
        mathIO.unobserve(en.target)
      }
    },
    { rootMargin: '400px 0px 400px 0px' }
  )
}

function fitMathBlocks(root = bodyRef.value) {
  if (!root) return
  const blocks = root.querySelectorAll('.md-math-block')
  if (!blocks.length) return
  ensureMathIO()
  if (!mathIO) {
    blocks.forEach(fitMathBlock)
    return
  }
  blocks.forEach((mb) => mathIO.observe(mb))
}

let fitTimer = 0
function onResize() {
  clearTimeout(fitTimer)
  fitTimer = setTimeout(() => {
    const root = bodyRef.value
    if (!root) return
    // 只重算已经量过、确实缩过的那些，其余交给滚动时的观察器
    root.querySelectorAll('.md-math-block').forEach((mb) => {
      if (mb.style.fontSize) fitMathBlock(mb)
    })
  }, 200)
}

// 关键词高亮：只在文本节点上包裹，不破坏代码块结构
function applyHighlight() {
  const el = bodyRef.value
  if (!el) return
  const kw = props.highlight.trim()
  const old = el.querySelectorAll('.kw-hit')
  // 没有关键词也没有残留高亮：直接跳过，别对几十万节点跑 normalize
  if (!kw && !old.length) return
  old.forEach((node) => {
    node.replaceWith(document.createTextNode(node.textContent))
  })
  el.normalize()
  if (!kw) return
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const hits = []
  const lower = kw.toLowerCase()
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (!node.nodeValue || node.nodeValue.toLowerCase().indexOf(lower) === -1) continue
    const tag = node.parentElement?.tagName
    if (['SCRIPT', 'STYLE', 'SVG'].includes(tag)) continue
    hits.push(node)
  }
  for (const node of hits) {
    const text = node.nodeValue
    const frag = document.createDocumentFragment()
    let idx = text.toLowerCase().indexOf(lower)
    let last = 0
    while (idx !== -1) {
      if (idx > last) frag.appendChild(document.createTextNode(text.slice(last, idx)))
      const mark = document.createElement('mark')
      mark.className = 'kw-hit'
      mark.textContent = text.slice(idx, idx + kw.length)
      frag.appendChild(mark)
      last = idx + kw.length
      idx = text.toLowerCase().indexOf(lower, last)
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)))
    node.replaceWith(frag)
  }
}

watch(
  () => props.note?.slug,
  async () => {
    await nextTick()
    emit('rendered', props.note?.slug)
  }
)

// 正文一变就把增强补齐：图片灯箱、双链、md 相对链接、公式缩放、Mermaid
// （直接带 note 参数打开时 slug 监听不触发，所以这里必须兜到底）
// 长文分片挂载：31 万字的笔记一次塞进 DOM，光布局就要 3 秒（实测），页面白屏等到以为卡死。
// 先挂前 140 块让人马上能读，其余按帧补，视觉上就是「下面还在往下铺」。
let mountRaf = 0

function mountBody() {
  const el = bodyRef.value
  if (!el) return
  if (mountRaf) {
    cancelAnimationFrame(mountRaf)
    mountRaf = 0
  }
  const src = html.value || ''
  el.textContent = ''
  if (!src) return

  const tpl = document.createElement('div')
  tpl.innerHTML = src
  const kids = Array.from(tpl.childNodes)
  if (!kids.length) return

  const FIRST = 300
  const first = document.createDocumentFragment()
  kids.slice(0, FIRST).forEach((n) => first.appendChild(n))
  el.appendChild(first)
  bindBody()
  emit('rendered', props.note?.slug)

  let i = FIRST
  if (i >= kids.length) return
  // 剩下的按约 300 块一批分帧铺：超大长文不让单帧一次性塞进上千块造成长卡顿
  const CHUNK = 300
  const step = () => {
    mountRaf = 0
    if (!el.isConnected) return
    const frag = document.createDocumentFragment()
    const end = Math.min(i + CHUNK, kids.length)
    while (i < end) frag.appendChild(kids[i++])
    el.appendChild(frag)
    if (i < kids.length) {
      mountRaf = requestAnimationFrame(step)
    } else {
      // 全部铺完再补一次：后段的双链、图片、公式、Mermaid 才能接上
      bindBody()
      emit('rendered', props.note?.slug)
    }
  }
  mountRaf = requestAnimationFrame(step)
}

watch(
  () => props.note,
  () => renderNote(),
  { immediate: true }
)

watch(
  [html, () => props.note?.slug],
  async () => {
    await nextTick()
    mountBody()
  },
  { immediate: true, flush: 'post' }
)

// 左栏目录筛选复用同一个关键词：打字时先让目录筛选即时响应，
// 正文全文高亮（树遍历 + 包裹节点）防抖 180ms，清空时立刻清除
let highlightTimer = 0
watch(
  () => props.highlight,
  (kw) => {
    clearTimeout(highlightTimer)
    if (!String(kw || '').trim()) {
      nextTick().then(applyHighlight)
      return
    }
    highlightTimer = setTimeout(() => {
      highlightTimer = 0
      applyHighlight()
    }, 180)
  }
)

onBeforeUnmount(() => {
  clearTimeout(highlightTimer)
  observer?.disconnect()
  if (mountRaf) cancelAnimationFrame(mountRaf)
  if (imgIO) {
    imgIO.disconnect()
    imgIO = null
  }
  if (pendingWorker) {
    const p = pendingWorker
    pendingWorker = null
    p.resolve('')
  }
  if (mdWorker) {
    try {
      mdWorker.terminate()
    } catch {}
    mdWorker = null
  }
})

defineExpose({ bindBody })

// 阅读进度：容器滚动比例，喂给顶部那条 2px 暖橙细线。
// 进度条直接改 DOM 的 transform，不把每帧都写成响应式数据，避免滚动时整块阅读器跟着重渲染
const readerEl = ref(null)
let scrollTick = false
function updateProgress(el) {
  const total = el.scrollHeight - el.clientHeight
  const p = total > 8 ? Math.min(1, Math.max(0, el.scrollTop / total)) : 0
  if (barEl.value) barEl.value.style.transform = `scaleX(${p.toFixed(4)})`
  const top = p > 0.1
  if (showTop.value !== top) showTop.value = top
}
function onScroll(e) {
  const el = e.currentTarget
  if (scrollTick) return
  scrollTick = true
  requestAnimationFrame(() => {
    scrollTick = false
    updateProgress(el)
  })
}
function toTop() {
  readerEl.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

// 公式放大：点整行公式，把同一段 KaTeX 复制到灯箱里按 1.45 倍看，长公式不用再横着拖
const zoomMath = ref('')
function onMathClick(e) {
  const mb = e.target.closest('.md-math-block')
  if (!mb) return
  zoomMath.value = mb.innerHTML
}
function closeMath() {
  zoomMath.value = ''
}
onMounted(() => {
  document.addEventListener('keydown', onMathKey)
  window.addEventListener('resize', onResize)
  if (document.fonts?.ready) document.fonts.ready.then(() => fitMathBlocks())
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onMathKey)
  window.removeEventListener('resize', onResize)
  clearTimeout(fitTimer)
  if (mathIO) {
    mathIO.disconnect()
    mathIO = null
  }
})
function onMathKey(e) {
  if (e.key === 'Escape') closeMath()
}
</script>

<template>
  <div class="reader" ref="readerEl" @scroll="onScroll">
    <button
      v-if="showTop"
      type="button"
      class="to-top"
      title="回到顶部"
      @click="toTop"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </button>
    <span ref="barEl" class="read-bar" style="transform: scaleX(0)" aria-hidden="true"></span>
    <div v-if="loading || rendering" class="skeleton" aria-hidden="true">
      <div class="sk-dots"><i></i><i></i><i></i></div>
      <span class="sk-line sk-title"></span>
      <span class="sk-line"></span>
      <span class="sk-line w80"></span>
      <span class="sk-line w60"></span>
    </div>
    <div v-else-if="!note" class="state">
      <p class="state-title">还没有打开任何笔记</p>
      <p class="state-hint">从左侧目录选一篇，或回到笔记库按专题浏览。</p>
    </div>
    <article v-else :key="note.slug" class="article">
      <header class="head">
        <p v-if="crumbs.length" class="crumb">
          <template v-for="(c, i) in crumbs" :key="i">
            <span v-if="i" class="crumb-sep">/</span><span class="crumb-part">{{ c }}</span>
          </template>
        </p>
        <h1 class="title">{{ note.title }}</h1>
        <p class="stats mono">
          <span>{{ wordsText }} 个词</span>
          <span class="dot">·</span>
          <span>{{ charsText }} 个字符</span>
          <template v-if="updatedText">
            <span class="dot">·</span>
            <span>更新 {{ updatedText }}</span>
          </template>
        </p>
        <div class="meta">
          <span v-for="tag in note.tags" :key="tag" class="tag">#{{ tag }}</span>
          <span v-for="alias in note.aliases" :key="alias" class="alias">别名：{{ alias }}</span>
        </div>
      </header>
      <div ref="bodyRef" class="markdown" @click="onMathClick"></div>

      <nav v-if="prev || next" class="pager">
        <button v-if="prev" type="button" class="pager-btn prev" @click="emit('open', prev.slug)" @mouseenter="emit('prefetch', prev.slug)" @focus="emit('prefetch', prev.slug)">
          <span class="pager-dir">← 上一篇</span>
          <span class="pager-name">{{ prev.title }}</span>
        </button>
        <span v-else class="pager-gap"></span>
        <button v-if="next" type="button" class="pager-btn next" @click="emit('open', next.slug)" @mouseenter="emit('prefetch', next.slug)" @focus="emit('prefetch', next.slug)">
          <span class="pager-dir">下一篇 →</span>
          <span class="pager-name">{{ next.title }}</span>
        </button>
      </nav>
    </article>
  </div>

  <Teleport to="body">
    <Transition name="mathzoom">
      <div v-if="zoomMath" class="math-zoom" @click="closeMath">
        <div class="math-card" role="dialog" aria-label="公式放大">
          <div class="math-body" v-html="zoomMath"></div>
          <p class="math-hint">点击任意处或按 Esc 关闭</p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.reader {
  min-height: 0;
  overflow-y: auto;
  /* 进度条比正文宽 44px，锁死横向滚动，避免底部出现一条假的横向滑条 */
  overflow-x: hidden;
  /* 不要写 scroll-behavior: smooth：它会让长文的每一帧滚动都走插值，鼠标滚轮也变黏 */
  padding: 0 40px 64px;
  overscroll-behavior: contain;
}
/* 阅读进度线：贴住阅读区顶边，随滚动从左往右长 */
.read-bar {
  position: sticky;
  top: 0;
  z-index: 6;
  display: block;
  width: calc(100% + 80px);
  margin-left: -40px;
  height: 2px;
  margin-bottom: -2px;
  border-radius: 2px;
  background: linear-gradient(90deg, rgba(217, 87, 26, 0), var(--accent) 45%, var(--accent-cream));
  transform-origin: 0 50%;
  box-shadow: 0 0 10px rgba(217, 87, 26, 0.5);
  pointer-events: none;
}
/* 换笔记：正文淡入 + 轻微上浮，切篇不“闪” */
/* 宽屏别把正文挤成窄条，两侧留大片空白：跟着视口走，1080px 封顶 */
.article {
  max-width: min(100%, clamp(760px, 58vw, 1080px));
  margin: 0 auto;
  padding-top: 34px;
  animation: article-in 0.28s var(--ease);
}
@keyframes article-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
/* 正文块依次浮现：只给头 12 块做入场，长文几千块全挂动画会把主线程压死 */
.markdown > * {
  /* 屏外块跳过样式计算/布局/绘制，靠占位高度撑住滚动条（长文滚动流畅的关键） */
  content-visibility: auto;
  contain-intrinsic-size: auto 320px;
}
.markdown > *:nth-child(-n + 12) {
  /* 不用 both 填充：动画播完就交还默认样式，别让这几个块长期占着合成层 */
  animation: block-in 0.4s var(--ease);
}
@keyframes block-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.state {
  padding: 60px 0;
  color: var(--text-muted);
  text-align: center;
  animation: article-in 0.3s var(--ease) both;
}
/* 加载骨架：几道灰条从左往右扫一道光，比“加载中…”更像在等东西 */
.skeleton {
  max-width: min(100%, clamp(760px, 58vw, 1080px));
  margin: 0 auto;
  padding-top: 40px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sk-line {
  height: 12px;
  border-radius: 4px;
  background: linear-gradient(
    90deg,
    rgba(126, 84, 46, 0.08) 0%,
    rgba(126, 84, 46, 0.16) 40%,
    rgba(126, 84, 46, 0.08) 80%
  );
  background-size: 220% 100%;
  animation: sk-sweep 1.5s ease-in-out infinite;
}
/* 骨架屏上的三点跳动：告诉人正文在读，而不是卡住 */
.sk-dots {
  display: flex;
  gap: 7px;
  height: 8px;
  margin-bottom: 2px;
}
.sk-dots i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: linear-gradient(160deg, #f6a468, #d9571a);
  animation: sk-hop 0.42s cubic-bezier(0.22, 0.8, 0.2, 1) infinite;
  opacity: 0.6;
}
.sk-dots i:nth-child(2) {
  animation-delay: 0.085s;
}
.sk-dots i:nth-child(3) {
  animation-delay: 0.17s;
}
@keyframes sk-hop {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.55;
  }
  38% {
    transform: translateY(-6px);
    opacity: 1;
  }
  68% {
    transform: translateY(0);
    opacity: 0.75;
  }
}
.sk-title {
  height: 26px;
  width: 46%;
}
.w80 {
  width: 80%;
}
.w60 {
  width: 60%;
}
@keyframes sk-sweep {
  0% {
    background-position: 130% 0;
  }
  100% {
    background-position: -60% 0;
  }
}
.state-title {
  color: var(--text);
  font-size: 15px;
  margin-bottom: 6px;
}
.crumb {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text-muted);
  letter-spacing: 0.04em;
}
.crumb-sep {
  margin: 0 5px;
  color: rgba(138, 115, 101, 0.55);
}
.crumb-part:last-child {
  color: var(--text-dim);
}
/* 元信息：字数 / 时长 / 更新时间，弱化但不隐形 */
.stats {
  display: flex;
  align-items: center;
  gap: 0;
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text-muted);
  letter-spacing: 0.02em;
}
.stats .dot {
  margin: 0 7px;
  opacity: 0.6;
}
/* 底部翻页 */
.pager {
  display: flex;
  align-items: stretch;
  gap: 10px;
  margin: 36px 0 8px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}
.pager-gap {
  flex: 1 1 0;
}
.pager-btn {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(255, 253, 250, 0.6);
  text-align: left;
  transition: background 0.25s var(--ease), border-color 0.25s var(--ease),
    transform 0.25s var(--ease);
}
.pager-btn.next {
  text-align: right;
}
.pager-btn:hover {
  background: var(--bg-panel);
  border-color: rgba(217, 87, 26, 0.32);
  transform: translateY(-1px);
}
.pager-dir {
  font-size: 10.5px;
  color: var(--accent-soft);
  letter-spacing: 0.06em;
}
.pager-name {
  font-size: 12.5px;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.title {
  margin: 0 0 12px;
  font-family: var(--font-serif);
  font-size: 30px;
  font-weight: 600;
  line-height: 1.32;
  letter-spacing: 0;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 18px;
}
.tag {
  font-size: 12px;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(217, 87, 26, 0.09);
  border: 1px solid rgba(217, 87, 26, 0.18);
  color: var(--accent-cream);
}
.alias {
  font-size: 12px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  color: var(--text-muted);
}

/* 正文链接：悬停时下划线从左长到右（动效手册 · 悬停下划线生长） */
.reader :deep(.markdown a) {
  color: var(--accent-cream);
  background-image: linear-gradient(90deg, var(--accent), rgba(217, 87, 26, 0.3));
  background-repeat: no-repeat;
  background-size: 0 1px;
  background-position: 0 100%;
  transition: background-size 0.34s var(--ease);
  padding-bottom: 1px;
}
.reader :deep(.markdown a:hover) {
  background-size: 100% 1px;
}
/* 正文图片：悬停轻微推近，点开进灯箱 */
.reader :deep(.markdown .md-img) {
  transition: transform 0.34s var(--ease), box-shadow 0.34s var(--ease);
}
.reader :deep(.markdown .md-img:hover) {
  transform: scale(1.012);
  box-shadow: 0 18px 36px -26px rgba(85, 53, 28, 0.6);
}

/* 回到顶部：只在窄屏出现，浮在右下角 */
.to-top {
  display: none;
}

/* ===== 公式放大：点整行公式，按 1.45 倍看，长推导不用横向来回拖 ===== */
.math-zoom {
  position: fixed;
  inset: 0;
  z-index: 9990;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(36, 26, 18, 0.52);
  cursor: zoom-out;
}
.math-card {
  max-width: min(92vw, 1040px);
  max-height: 86vh;
  overflow: auto;
  padding: 26px 30px 18px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: #fffdfa;
  box-shadow: 0 34px 70px -34px rgba(36, 26, 18, 0.62);
  cursor: default;
  animation: mathing 0.24s var(--ease) both;
}
.math-body {
  font-size: 1.45em;
  line-height: 1.5;
  overflow-x: auto;
}
.math-hint {
  margin: 14px 0 0;
  font-size: 12px;
  color: var(--text-muted);
  text-align: center;
}
@keyframes mathing {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.mathzoom-enter-active,
.mathzoom-leave-active {
  transition: opacity 0.2s ease;
}
.mathzoom-enter-from,
.mathzoom-leave-to {
  opacity: 0;
}

@media (max-width: 900px) {
  .to-top {
    position: fixed;
    right: 14px;
    bottom: calc(18px + env(safe-area-inset-bottom));
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--bg-panel);
    color: var(--text-muted);
    box-shadow: 0 8px 18px -10px rgba(60, 38, 18, 0.5);
  }
  .to-top:active {
    color: var(--accent);
    border-color: rgba(217, 87, 26, 0.35);
  }
}

/* 手机：收窄到 18px 边距，标题降一档，正文行宽更适合竖屏 */
@media (max-width: 640px) {
  .reader {
    padding: 0 18px calc(64px + env(safe-area-inset-bottom));
  }
  .read-bar {
    width: calc(100% + 36px);
    margin-left: -18px;
  }
  .article {
    padding-top: 22px;
  }
  .title {
    font-size: 23px;
    line-height: 1.34;
    margin-bottom: 10px;
  }
  .meta {
    gap: 5px;
    margin-bottom: 14px;
  }
  /* 底部翻页按钮留够触控高度，方向标签和标题抬一点可读性 */
  .pager-btn {
    min-height: 48px;
    padding: 10px 12px;
  }
  .pager-dir {
    font-size: 11.5px;
  }
  .pager-name {
    font-size: 13px;
  }
}

/* 系统要求减少动效时，三点加载只留静止的点 */
@media (prefers-reduced-motion: reduce) {
  .sk-dots i {
    animation: none;
    opacity: 0.8;
  }
}
</style>
