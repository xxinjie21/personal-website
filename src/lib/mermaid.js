// Mermaid 图表：按需加载（只有正文里真的出现 ```mermaid 才会下载这块代码）
// 站点是米纸底 + 赭红强调色，图表跟着这套配色走，不要出现默认的蓝紫
let mermaidPromise = null
let seq = 0

const INK = '#3a2e24'
const MUTED = '#7a6252'
const PAPER = '#fffdfa'
const LINE = '#b9a48d'
const ACCENT = '#d9571a'

// Mermaid v12 默认全局布局是 elk（额外 1.5MB 的独立分包 + 首次加载明显卡顿），
// 笔记里绝大多数是 flowchart，所以默认用 dagre，更轻也更接近 Obsidian 的排版。
// mindmap 例外：Mermaid 自带的 cose-bilkent 是力导向布局，节点会挤成一团杂乱的放射状，
// 和 Obsidian 的整洁左右分叉树差别很大；这里按官方方式懒加载并注册 tidy-tree 布局，
// 只在遇到 mindmap 时才下载这份布局代码（约 11KB），其余图表不受影响。
const BASE_CONFIG = {
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'base',
  fontFamily: "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  themeVariables: {
    background: PAPER,
    primaryColor: '#f6ece0',
    primaryTextColor: INK,
    primaryBorderColor: LINE,
    secondaryColor: '#f1e6d8',
    tertiaryColor: '#fbf5ec',
    lineColor: LINE,
    textColor: INK,
    mainBkg: '#f6ece0',
    nodeBorder: LINE,
    clusterBkg: '#fbf5ec',
    clusterBorder: LINE,
    titleColor: INK,
    edgeLabelBackground: PAPER,
    nodeTextColor: INK,
    labelColor: INK,
    defaultLinkColor: LINE,
    actorBkg: '#f6ece0',
    actorBorder: LINE,
    actorTextColor: INK,
    signalColor: MUTED,
    signalTextColor: INK,
    noteBkgColor: '#fdf3e4',
    noteBorderColor: ACCENT,
    noteTextColor: INK,
    pie1: '#d9571a',
    pie2: '#c98a3c',
    pie3: '#8a9a6b',
    pie4: '#a8734a',
    pie5: '#cfae86',
    pie6: '#6f7f8c',
    pieTitleTextColor: INK,
    pieSectionTextColor: '#fffdfa',
    pieLegendTextColor: INK,
    pieStrokeColor: PAPER,
  },
  // 笔记里的标签常用 <br/> 换行，保留 HTML 标签才能断行（strict 模式会做消毒）
  flowchart: { curve: 'basis', htmlLabels: true, padding: 12 },
  sequence: { useMaxWidth: true, mirrorActors: false, messageMargin: 32 },
  state: { useMaxWidth: true, layout: 'dagre' },
  gantt: { useMaxWidth: true, barHeight: 20, barGap: 6 },
  er: { useMaxWidth: true },
  class: { useMaxWidth: true },
  mindmap: { useMaxWidth: true },
  timeline: { useMaxWidth: true },
}

let appliedLayout = 'dagre'
let tidyTreePromise = null

function applyMermaidLayout(mermaid, layout) {
  if (appliedLayout === layout) return
  mermaid.initialize({ ...BASE_CONFIG, layout })
  appliedLayout = layout
}

// tidy-tree 是官方独立的思维导图布局包，按需加载一次并注册到当前 mermaid 实例
function ensureTidyTree(mermaid) {
  if (!tidyTreePromise) {
    tidyTreePromise = import('@mermaid-js/layout-tidy-tree')
      .then(({ default: tidyTreeLayout }) => {
        mermaid.registerLayoutLoaders(tidyTreeLayout)
      })
      .catch((err) => {
        tidyTreePromise = null
        throw err
      })
  }
  return tidyTreePromise
}

function isMindmapSource(src = '') {
  return /(^|\n)\s*mindmap\s*(?:\r?\n|$)/.test(src)
}

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({ ...BASE_CONFIG, layout: 'dagre' })
      appliedLayout = 'dagre'
      return mermaid
    })
  }
  return mermaidPromise
}

function isMermaidCode(el) {
  if (!el || el.tagName !== 'CODE') return false
  const cls = el.className || ''
  return /(^|\s)(language-mermaid|lang-mermaid|mermaid)(\s|$)/.test(cls)
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

// mermaid 输出的 svg 是 width=100%，铺满正文会把整张图放大三四倍（字比正文大一倍）。
// 按它自己的 viewBox 尺寸出图：小图最多放 1.5 倍，大图只缩，最高到七成多屏高。
function fitMermaid(svg, holder) {
  const vb = svg.viewBox && svg.viewBox.baseVal
  if (!vb || !vb.width || !vb.height) {
    svg.style.height = 'auto'
    return
  }
  // 基准取正文列宽，不能量卡片自己：卡片是 fit-content，会跟着图一起缩，量出来永远是上一轮的缩小值
  const host = holder.parentElement || holder
  const availW = Math.max(240, (host.clientWidth || 1080) - 32)
  // 高度上限按一屏留点余量：图要能整张看完，不能在框里滚
  const maxH = Math.max(320, window.innerHeight * 0.78)
  const scale = Math.min(1.5, availW / vb.width, maxH / vb.height)
  svg.style.width = `${Math.round(vb.width * scale)}px`
  svg.style.height = `${Math.round(vb.height * scale)}px`
  // 不再用 max-width 把图夹到容器宽度：浏览器缩放时图要保持 CSS 尺寸、跟着页面一起放大，
  // 放不下就在卡片里横向滚动（样式见 markdown.css）
  svg.style.maxWidth = 'none'
}

let resizeBound = false
let resizeTimer = 0
let lastDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
let zoomGuardUntil = 0
function bindMermaidResize() {
  if (resizeBound) return
  resizeBound = true
  window.addEventListener(
    'resize',
    () => {
      // 浏览器页面缩放（Ctrl +/-）会同时改变视口 CSS 尺寸和 devicePixelRatio。
      // 缩放时 resize 可能先于 devicePixelRatio 更新触发，所以统一延迟到去抖回调里再判断：
      // 发现 dpr 变了就保留当前 CSS 像素尺寸，让 SVG 像正文一样随页面整体放大/缩小，
      // 不再按变窄的视口重新 fit 把图缩回去。
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        const currentDpr = window.devicePixelRatio || 1
        if (Math.abs(currentDpr - lastDpr) > 0.001) {
          lastDpr = currentDpr
          zoomGuardUntil = performance.now() + 500
          return
        }
        if (performance.now() < zoomGuardUntil) return
        document.querySelectorAll('.md-mermaid svg').forEach((svg) => {
          const holder = svg.closest('.md-mermaid')
          if (holder) fitMermaid(svg, holder)
        })
      }, 120)
    },
    { passive: true }
  )
}

// 同一条图渲染过就记住：切笔记再切回来、同篇里重复的图直接复用，不再重画。
// 再落一份到 localStorage：下次刷新/再开这篇时直接贴现成 SVG，连 679KB 的图表库都不用下载
const svgCache = new Map()
const SVG_STORE_KEY = 'xxj:mermaid-svg:v3'
const SVG_STORE_MAX_ENTRIES = 80
const SVG_STORE_MAX_CHARS = 2_400_000
let svgStoreLoaded = false
let svgStoreTimer = 0

function loadSvgStore() {
  if (svgStoreLoaded) return
  svgStoreLoaded = true
  try {
    const raw = localStorage.getItem(SVG_STORE_KEY)
    if (!raw) return
    const obj = JSON.parse(raw)
    if (!obj || typeof obj !== 'object') return
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && v.length < 400000) svgCache.set(k, v)
    }
  } catch {
    /* 隐私模式 / 配额满：退回内存缓存 */
  }
}

function saveSvgStore() {
  clearTimeout(svgStoreTimer)
  svgStoreTimer = setTimeout(() => {
    try {
      const picked = {}
      let total = 0
      let count = 0
      const entries = [...svgCache.entries()]
      for (let i = entries.length - 1; i >= 0 && count < SVG_STORE_MAX_ENTRIES; i--) {
        const [k, v] = entries[i]
        if (total + v.length > SVG_STORE_MAX_CHARS) continue
        picked[k] = v
        total += v.length
        count++
      }
      localStorage.setItem(SVG_STORE_KEY, JSON.stringify(picked))
    } catch {
      /* 写不进去也不影响本次渲染 */
    }
  }, 1200)
}

function rememberSvg(src, svg) {
  svgCache.delete(src)
  svgCache.set(src, svg)
  saveSvgStore()
}

// 渲染任务分高/低两档：滚到跟前的图（IntersectionObserver 命中）先画，
// 附近 2 屏内的图在空闲时提前画好；更远的图保持占位，等滚近再画，避免长文一打开就把
// 几十张图全在后台画完、把主线程长时间占住
const highQueue = []
const lowQueue = []
let pumping = false
let warmList = []
let warmScheduled = false
let lastScrollAt = 0
let scrollBound = false
let activeRoot = null
const rootObservers = new Set()

function onAnyScroll() {
  lastScrollAt = performance.now()
}

function scheduleIdle(cb) {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(cb, { timeout: 2500 })
  else setTimeout(() => cb({ timeRemaining: () => 8 }), 180)
}

function pump() {
  if (pumping) return
  pumping = true
  ;(async () => {
    for (;;) {
      let job = null
      while (highQueue.length) {
        const j = highQueue.shift()
        if (!j.holder.isConnected) {
          j.state = 'done'
          j.resolve()
          continue
        }
        job = j
        break
      }
      if (!job) {
        while (lowQueue.length) {
          const j = lowQueue.shift()
          if (!j.holder.isConnected) {
            j.state = 'done'
            j.resolve()
            continue
          }
          job = j
          break
        }
      }
      if (!job) break
      job.state = 'running'
      try {
        await renderOne(job)
      } catch (e) {
        console.warn('[mermaid]', e)
      }
      job.state = 'done'
      job.resolve()
    }
    pumping = false
  })()
}

function enqueue(job, urgent) {
  if (job.state === 'done' || job.state === 'running') return
  if (job.state === 'queued') {
    if (urgent && lowQueue.includes(job)) {
      lowQueue.splice(lowQueue.indexOf(job), 1)
      if (!highQueue.includes(job)) highQueue.push(job)
    }
    return
  }
  job.state = 'queued'
  if (urgent) highQueue.push(job)
  else lowQueue.push(job)
  pump()
}

// 换到另一篇笔记时，把上一篇还没画的占位和观察器丢掉，别让它们继续占着队列
function dropDisconnected() {
  for (const q of [highQueue, lowQueue, warmList]) {
    for (let i = q.length - 1; i >= 0; i--) {
      const j = q[i]
      if (j.holder.isConnected) continue
      q.splice(i, 1)
      if (j.state !== 'running' && j.state !== 'done') {
        j.state = 'done'
        j.resolve()
      }
    }
  }
  warmScheduled = false
}

function warmStep() {
  warmScheduled = false
  while (warmList.length) {
    const job = warmList[0]
    if (!job.holder.isConnected || job.state !== 'pending') {
      warmList.shift()
      continue
    }
    // 用户正在滚动时先让路，别跟滚动抢主线程
    if (performance.now() - lastScrollAt < 180) {
      warmScheduled = true
      scheduleIdle(warmStep)
      return
    }
    warmList.shift()
    enqueue(job, false)
    job.done.then(() => {
      if (warmList.length && !warmScheduled) {
        warmScheduled = true
        scheduleIdle(warmStep)
      }
    })
    return
  }
}

/**
 * 把正文里的 ```mermaid 代码块换成真图。
 * 语法错误时不炸页面：退回源码展示，并标一句提示。
 * 图表库本身 700KB 起，所以发现 mermaid 块就立刻开始下载（不等滚到附近），
 * 首屏附近的先画，其余在浏览器空闲时逐张提前画好，滚过去就是现成的。
 */
export async function renderMermaidBlocks(root) {
  if (!root) return
  loadSvgStore()
  const codes = Array.from(root.querySelectorAll('pre > code')).filter(isMermaidCode)
  if (!codes.length) return

  const jobs = []
  for (const code of codes) {
    const pre = code.parentElement
    if (!pre || pre.dataset.mermaidDone) continue
    pre.dataset.mermaidDone = '1'

    const holder = document.createElement('div')
    holder.className = 'md-mermaid md-mermaid-pending'
    holder.innerHTML = '<div class="md-mermaid-hold">图表待显示</div>'
    pre.replaceWith(holder)
    let resolve
    const done = new Promise((r) => (resolve = r))
    jobs.push({ holder, src: code.textContent || '', state: 'pending', done, resolve })
  }
  if (!jobs.length) return

  // 换了正文根节点：断开上一篇残留的观察器，清掉已经脱离文档的旧任务
  if (activeRoot !== root) {
    activeRoot = root
    rootObservers.forEach((o) => o.disconnect())
    rootObservers.clear()
    dropDisconnected()
  }

  if (!scrollBound) {
    scrollBound = true
    window.addEventListener('scroll', onAnyScroll, { passive: true, capture: true })
  }

  if (typeof IntersectionObserver === 'undefined') {
    jobs.forEach((j) => enqueue(j, true))
    return
  }

  const byHolder = new Map(jobs.map((j) => [j.holder, j]))
  // 正文是 .reader 内部滚动容器：观察器的 root 必须是它，rootMargin 才会按滚动窗口生效
  // （root 用视口时，会被 .reader 的 overflow 裁剪，提前量等于没有）
  const scrollRoot = root.closest('.reader') || null

  // 近处：进入视口前后 1 屏以内，按离视口中心从近到远立刻排进高优队列
  const nearIO = new IntersectionObserver(
    (entries) => {
      const hits = entries.filter((en) => en.isIntersecting)
      hits.sort((a, b) => {
        const da = Math.abs(a.boundingClientRect.top + a.boundingClientRect.height / 2 - window.innerHeight / 2)
        const db = Math.abs(b.boundingClientRect.top + b.boundingClientRect.height / 2 - window.innerHeight / 2)
        return da - db
      })
      for (const en of hits) {
        nearIO.unobserve(en.target)
        const job = byHolder.get(en.target)
        if (job) enqueue(job, true)
      }
    },
    { root: scrollRoot, rootMargin: '800px 0px 800px 0px' }
  )

  // 预热：已经算过、缓存里有现成 SVG 的图，空闲时提前贴到 3 屏外占位上（纯 DOM 填充，很便宜）；
  // 没画过的图不在这里后台渲染，避免用户刚开始读/滑动时被 100~300ms 的图表计算卡一下
  const warmIO = new IntersectionObserver(
    (entries) => {
      let added = false
      for (const en of entries) {
        if (!en.isIntersecting) continue
        warmIO.unobserve(en.target)
        const job = byHolder.get(en.target)
        if (!job || job.state !== 'pending' || !svgCache.has(job.src)) continue
        warmList.push(job)
        added = true
      }
      if (added && !warmScheduled) {
        warmScheduled = true
        scheduleIdle(warmStep)
      }
    },
    { root: scrollRoot, rootMargin: '2400px 0px 2400px 0px' }
  )

  rootObservers.add(nearIO)
  rootObservers.add(warmIO)
  jobs.forEach((j) => {
    nearIO.observe(j.holder)
    warmIO.observe(j.holder)
  })
}

async function renderOne({ holder, src }) {
  if (!holder.isConnected) return
  const cached = svgCache.get(src)
  if (cached) {
    mountSvg(holder, cached)
    return
  }
  const mermaid = await loadMermaid()
  if (!holder.isConnected) return
  const mindmap = isMindmapSource(src)
  if (mindmap) await ensureTidyTree(mermaid)
  if (!holder.isConnected) return
  applyMermaidLayout(mermaid, mindmap ? 'tidy-tree' : 'dagre')
  const id = `mmd-${Date.now().toString(36)}-${seq++}`

  try {
    // mermaid.render 内部自带解析，不再单独 parse 一遍（长文里几十张图能省一半时间）
    const { svg } = await mermaid.render(id, src)
    rememberSvg(src, svg)
    if (!holder.isConnected) return
    mountSvg(holder, svg)
  } catch (err) {
    // 渲染/解析失败：清掉 mermaid 临时塞进 body 的节点，退回源码
    document.getElementById(id)?.remove()
    document.getElementById(`d${id}`)?.remove()
    holder.classList.remove('md-mermaid-pending')
    holder.classList.add('md-mermaid-error')
    const msg = /parse|syntax|expecting/i.test(String(err?.message || err || ''))
      ? '图表语法有问题，先按源码显示'
      : '图表渲染失败，先按源码显示'
    holder.innerHTML = `<p class="md-mermaid-tip">${msg}</p><pre><code>${escapeHtml(src)}</code></pre>`
    console.warn('[mermaid]', err)
  }
}

function mountSvg(holder, svg) {
  holder.classList.remove('md-mermaid-pending')
  holder.innerHTML = svg
  const svgEl = holder.querySelector('svg')
  if (!svgEl) return
  svgEl.removeAttribute('height')
  // 先进 DOM 才量得到容器宽度
  fitMermaid(svgEl, holder)
  bindMermaidResize()
}
