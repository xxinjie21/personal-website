<script setup>
// 阶段 3：三栏阅读视图 —— 左文件树 / 中多标签正文 / 右大纲 + 反向链接。
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import manifest from '../data/site-manifest.json'
import NoteTree from '../components/NoteTree.vue'
// 正文渲染器（KaTeX + marked）单独成块：目录树先出来，正文模块随后到
const NoteReader = defineAsyncComponent(() => import('../components/NoteReader.vue'))
import Icon from '../components/Icon.vue'
import { slugifyHeading } from '../lib/slug.js'
import { registerPageMeta } from '../lib/page-meta.js'
import { sortForPager } from '../lib/notes.js'

const route = useRoute()
const router = useRouter()

const notes = manifest.notes || []
const noteBySlug = new Map(notes.map((n) => [n.slug, n]))

// 双链目标 → slug（与 parse / graph 规则一致）
const bySlug = new Map(notes.map((n) => [n.slug, n.slug]))
const byBase = new Map(notes.map((n) => [n.rel.replace(/\.md$/, '').split('/').pop(), n.slug]))
const byTitle = new Map(notes.map((n) => [n.title.toLowerCase(), n.slug]))
const byAlias = new Map()
for (const n of notes) for (const a of n.aliases || []) byAlias.set(a.toLowerCase(), n.slug)

function resolveTarget(target) {
  const t = (target || '').trim().replace(/\.md$/, '')
  const base = t.split('/').pop()
  return bySlug.get(t) || bySlug.get(t.replace(/\//g, '-')) || byBase.get(base) || byTitle.get(t.toLowerCase()) || byAlias.get(t.toLowerCase()) || null
}

// 正文里的相对链接（[标题](02-python/xx.md)）在网站上会 404，改成站内路由
const relMap = new Map(notes.map((n) => [n.rel.replace(/\.md$/i, '').replace(/\\/g, '/'), n.slug]))

function resolveRelPath(href, baseRel) {
  const raw = String(href || '').split('#')[0].split('?')[0]
  let clean
  try {
    clean = decodeURI(raw)
  } catch {
    clean = raw
  }
  clean = clean.replace(/\\/g, '/')
  if (!/\.md$/i.test(clean)) return null
  const base = String(baseRel || '').replace(/\\/g, '/').replace(/\/[^/]*$/, '')
  const stack = clean.startsWith('/') ? [] : base.split('/').filter(Boolean)
  for (const seg of clean.replace(/^\//, '').split('/')) {
    if (seg === '..') stack.pop()
    else if (seg && seg !== '.') stack.push(seg)
  }
  const rel = stack.join('/').replace(/\.md$/i, '')
  return relMap.get(rel) || null
}

// 正文懒加载 + 按需预取：鼠标移到目录项 / 空闲时先拉下一篇的 JSON，点开不再等 chunk
const noteModules = import.meta.glob('../data/notes/*.json')
const loaded = ref(null)
const loading = ref(false)
const cache = new Map()
const fetching = new Map()
let loadToken = 0

// 阅读页只认路由里的 slug：不做“自动打开上次/第一篇”的静默兜底
const routeSlug = computed(() => String(route.params.slug || ''))
const missingSlug = computed(() => Boolean(routeSlug.value) && !noteBySlug.has(routeSlug.value))

function pickInitialSlug() {
  const slug = routeSlug.value
  return slug && noteBySlug.has(slug) ? slug : ''
}

const initialSlug = pickInitialSlug()
const tabs = ref(initialSlug ? [initialSlug] : [])
const activeSlug = ref(initialSlug)
const keyword = ref(String(route.query.q || ''))
const lightbox = ref(null)

// 从首页文件夹卡片进来时带的目录：树照常显示全部，只把它展开、滚到它，并打开里面第一篇
const focusDir = computed(() => String(route.query.dir || ''))

function firstInDir(dir) {
  if (!dir) return ''
  const hit = notes.find((n) => n.rel === dir || n.rel.startsWith(`${dir}/`))
  return hit ? hit.slug : ''
}

// 切换目录时把该目录第一篇带进正文；当前笔记已在该目录下就不动
watch(focusDir, (dir, prev) => {
  if (!dir || dir === prev) return
  const slug = firstInDir(dir)
  if (slug && !(noteBySlug.get(activeSlug.value)?.rel || '').startsWith(`${dir}/`)) openNote(slug, { addTab: false })
})

function noteTitle(slug) {
  return noteBySlug.get(slug)?.title || slug
}

function fetchNoteData(slug) {
  const entry = noteBySlug.get(slug)
  if (!entry) return Promise.resolve(null)
  if (cache.has(slug)) return Promise.resolve(cache.get(slug))
  if (fetching.has(slug)) return fetching.get(slug)
  const key = `../data/notes/${entry.file}.json`
  const importer = noteModules[key]
  if (!importer) return Promise.resolve(null)
  const p = importer()
    .then((mod) => {
      cache.set(slug, mod.default)
      fetching.delete(slug)
      return mod.default
    })
    .catch((err) => {
      fetching.delete(slug)
      console.warn('[notes] 读取失败', slug, err)
      return null
    })
  fetching.set(slug, p)
  return p
}

function prefetchNote(slug) {
  if (!slug || cache.has(slug) || fetching.has(slug)) return
  fetchNoteData(slug)
}

async function loadNote(slug) {
  const token = ++loadToken
  if (!slug) {
    loaded.value = null
    loading.value = false
    return
  }
  if (!noteBySlug.get(slug)) return
  if (cache.has(slug)) {
    loaded.value = cache.get(slug)
    loading.value = false
    return
  }
  loading.value = true
  try {
    const data = await fetchNoteData(slug)
    // 期间已经切到别的笔记：旧结果直接丢掉，别把上上篇内容盖回来
    if (token !== loadToken) return
    loaded.value = data
  } finally {
    if (token === loadToken) loading.value = false
  }
}

function readerQuery() {
  const query = {}
  for (const key of ['topic', 'q', 'sort', 'dir']) {
    const v = route.query[key]
    if (typeof v === 'string' && v) query[key] = v
  }
  return query
}

function indexQuery() {
  const query = {}
  for (const key of ['topic', 'q', 'sort']) {
    const v = route.query[key]
    if (typeof v === 'string' && v) query[key] = v
  }
  return query
}

function noteHref(slug) {
  return router.resolve({ name: 'note-reader', params: { slug } }).href
}

function openNote(slug, { addTab = true } = {}) {
  if (!slug || !noteBySlug.has(slug)) return
  if (addTab && !tabs.value.includes(slug)) {
    tabs.value = [...tabs.value, slug].slice(-8)
  }
  const prev = activeSlug.value
  const switching = prev !== slug
  // 必须赶在 loadNote 换掉正文前，把上一篇的位置存准
  if (switching) saveScroll(prev)
  activeSlug.value = slug
  router.replace({ name: 'note-reader', params: { slug }, query: readerQuery() })
  loadNote(slug)
  if (switching) restoreScroll(slug)
  // 手机上目录是浮层：选完就收起来，把正文让出来
  if (narrowScreen()) leftOpen.value = false
}

function leaveReader() {
  activeSlug.value = ''
  loaded.value = null
  loading.value = false
  router.push({ path: '/notes', query: indexQuery() })
}

function closeTab(slug) {
  const idx = tabs.value.indexOf(slug)
  tabs.value = tabs.value.filter((s) => s !== slug)
  scrollMemory.delete(slug)
  if (activeSlug.value === slug) {
    const next = tabs.value[Math.max(0, idx - 1)]
    if (next) openNote(next, { addTab: false })
    else leaveReader()
  }
}
// 滚动发生在正文自己的容器 .reader 上，不是 window
const scrollMemory = new Map()

function readerBox() {
  return document.querySelector('.reader')
}

// 记进度不能只记像素：正文里的图片、公式、图表、分片挂载都会陆续把后面的内容往下推，
// 同一个 scrollTop 在不同时刻对应的段落并不一样。改记"第几块 + 块顶相对视口的偏移"，
// 切回来才能落回同一段落
function saveScroll(slug) {
  if (!slug) return
  const el = readerBox()
  if (!el) return
  const y = el.scrollTop || 0
  const md = el.querySelector('.markdown')
  if (y <= 4 || !md || !md.children.length) {
    scrollMemory.delete(slug)
    return
  }
  const top = el.getBoundingClientRect().top
  const blocks = md.children
  let idx = -1
  // 块按纵向顺序排列，用二分找第一个还在视口里的块；长文几千块不用逐个量
  let lo = 0
  let hi = blocks.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const r = blocks[mid].getBoundingClientRect()
    if (r.bottom > top + 4) {
      idx = mid
      hi = mid - 1
    } else {
      lo = mid + 1
    }
  }
  let dy = 0
  if (idx > -1) {
    const r = blocks[idx].getBoundingClientRect()
    dy = Math.round(r.top - top)
  }
  scrollMemory.set(slug, {
    y,
    idx,
    dy,
    count: blocks.length,
    // 留一段文字当指纹：序号只在本轮 DOM 里有效，靠文字兜底才能确保落在同一段
    key: idx > -1 ? (blocks[idx].textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) : '',
  })
}

let restoreToken = 0
let restoreObserver = null
let watchedMd = null
let restoreTimers = []
function clearRestoreTimers() {
  for (const id of restoreTimers) clearTimeout(id)
  restoreTimers = []
}

function restoreScroll(slug) {
  const mem = scrollMemory.get(slug)
  const token = ++restoreToken
  clearRestoreTimers()
  if (restoreObserver) {
    restoreObserver.disconnect()
    restoreObserver = null
    watchedMd = null
  }
  if (!mem) {
    // 第一次打开这篇：回到顶部，别沿用上一篇的滚动位置
    const box = readerBox()
    if (box && box.scrollTop > 0) box.scrollTop = 0
    return
  }

  let done = false
  let guarding = false
  let stableTimer = 0
  let hardTimer = 0
  let guardTimer = 0
  let targetEl = null

  function normText(el) {
    return (el.textContent || '').replace(/\s+/g, ' ').trim()
  }
  // 同一个 slug 的块结构不变，但图片/图表晚到会把目标段上方撑高几万像素；
  // 找到目标块后认准它本身，别因为序号错位或像素漂移就放弃
  function locateBlock(md) {
    if (targetEl && targetEl.parentElement === md) return targetEl
    const blocks = md.children
    const key = mem.key ? mem.key.slice(0, 60) : ''
    let b = mem.idx >= 0 && mem.idx < blocks.length ? blocks[mem.idx] : null
    if (b && key && !normText(b).startsWith(key)) b = null
    if (!b && key) {
      for (let i = 0; i < blocks.length; i++) {
        if (normText(blocks[i]).startsWith(key)) {
          b = blocks[i]
          break
        }
      }
    }
    if (b && key) targetEl = b
    return b
  }

  // 用户自己一动（滚轮 / 触摸 / 键盘）就收工，别把人拽回去
  function finish() {
    if (done) return
    done = true
    clearTimeout(stableTimer)
    clearTimeout(hardTimer)
    clearInterval(guardTimer)
    guardTimer = 0
    clearRestoreTimers()
    if (restoreObserver) {
      restoreObserver.disconnect()
      restoreObserver = null
      watchedMd = null
    }
    document.removeEventListener('wheel', onUser, true)
    document.removeEventListener('touchmove', onUser, true)
    document.removeEventListener('keydown', onUser, true)
    document.removeEventListener('pointerdown', onUser, true)
    // 校正期间关掉浏览器的 scroll anchoring（两套锚点会互相打架），收工后交还给它，
    // 这样平时看图文懒得管的图片插入跳动，浏览器还会帮忙兜
    const cur = readerBox()
    if (cur) cur.style.removeProperty('overflow-anchor')
  }
  function onUser() {
    finish()
  }
  document.addEventListener('wheel', onUser, { capture: true, passive: true })
  document.addEventListener('touchmove', onUser, { capture: true, passive: true })
  document.addEventListener('keydown', onUser, true)
  document.addEventListener('pointerdown', onUser, true)

  // 贴准之后先别撒手：长文里的图表、图片还会陆续撑高，隔几百毫秒瞄一眼，
  // 段落被推走了就轻轻拉回来。用户一动或过了守护期就彻底放手
  function startGuard() {
    if (guarding || done) return
    guarding = true
    clearTimeout(stableTimer)
    const startedAt = performance.now()
    guardTimer = setInterval(() => {
      if (done || token !== restoreToken) return
      if (loaded.value?.slug !== slug) return finish()
      const cur = readerBox()
      const md = cur && cur.querySelector('.markdown')
      if (!cur || !md || !md.children.length) return finish()
      if (performance.now() - startedAt > 9000) return finish()
      const b = locateBlock(md)
      if (!b) return finish()
      const top = cur.getBoundingClientRect().top
      const diff = b.getBoundingClientRect().top - top - mem.dy
      // 指纹确认过是同一段，就算上方几十张图把内容撑高几万像素也要拉回来；
      // 没指纹（图片块等）才保守限制在小范围
      const limit = mem.key ? 300000 : 6000
      if (Math.abs(diff) > limit) return finish()
      if (Math.abs(diff) > 16) cur.scrollTop += diff
    }, 280)
  }

  let settled = false

  function align() {
    if (done || guarding || token !== restoreToken) return
    // 旧笔记的正文还没换下去时别在旧 DOM 上定位（否则会误把旧笔记的块当成目标）
    if (loaded.value?.slug !== slug) return
    const el = readerBox()
    if (!el) return
    if (el.style.overflowAnchor !== 'none') el.style.overflowAnchor = 'none'
    const md = el.querySelector('.markdown')
    if (!md || !md.children.length) return
    const blocks = md.children
    // 分片挂载期间只挂了前几百块，这时按块定位会越算越偏，先按像素粗定位，
    // 等整篇补齐了再做精确对齐
    const complete = !mem.count || blocks.length >= mem.count
    const block = complete ? locateBlock(md) : null
    if (!block) {
      const max = Math.max(0, el.scrollHeight - el.clientHeight)
      const y = Math.min(mem.y, max)
      if (Math.abs(el.scrollTop - y) > 2) el.scrollTop = y
      return
    }
    // 先把目标块滚进视口，让它的真实尺寸定下来（屏外的块是按 contain-intrinsic-size
    // 估算的，坐标会差出几万像素），再按"块顶 - 视口顶 = 当初的偏移"做精确修正。
    // 修正本身会再渲染一批块，所以反复几轮直到不再动
    for (let i = 0; i < 6; i++) {
      try {
        block.scrollIntoView({ block: 'start', behavior: 'instant' })
      } catch {
        block.scrollIntoView(true)
      }
      const top = el.getBoundingClientRect().top
      const diff = block.getBoundingClientRect().top - top - mem.dy
      if (Math.abs(diff) <= 1) {
        // 第一次贴准就进守护期，不用等第二次：长文里正文一变高，机会就没了
        settled = true
        startGuard()
        break
      }
      el.scrollTop += diff
    }
  }

  // 长文是 Worker 渲染 + 分片挂载来的，正文会一波一波变高：每波都补一次
  function observe() {
    if (done || token !== restoreToken) return
    if (loaded.value?.slug !== slug) return
    const md = readerBox()?.querySelector('.markdown')
    if (!md || md === watchedMd) return
    if (restoreObserver) restoreObserver.disconnect()
    watchedMd = md
    let settle = 0
    restoreObserver = new ResizeObserver(() => {
      if (done || token !== restoreToken) return
      // 等这一批 DOM 更新排完再量，别在中间态对齐
      clearTimeout(settle)
      settle = setTimeout(align, 100)
      clearTimeout(stableTimer)
      // 高度连续一段时间不再变，说明这波内容已经排完，转入守护期
      stableTimer = setTimeout(startGuard, 1400)
    })
    restoreObserver.observe(md)
    align()
  }

  // loadNote 是异步的，先按几拍贴，正文挂上来之后交给 ResizeObserver 跟着补
  restoreTimers = [0, 50, 110, 200, 320, 500, 700, 950, 1250, 1600, 2000].map((ms) =>
    setTimeout(() => {
      observe()
      align()
    }, ms)
  )
  hardTimer = setTimeout(finish, 12000)
}

// 标签页右键菜单：关闭 / 关闭其他 / 关闭全部 / 复制链接 / 打开新窗口
const tabMenu = ref(null)
const MENU_W = 172
const MENU_H = 168

function openTabMenu(e, slug) {
  const x = Math.min(e.clientX, window.innerWidth - MENU_W - 8)
  const y = Math.min(e.clientY, window.innerHeight - MENU_H - 8)
  tabMenu.value = { x, y, slug }
}

function closeMenu(e) {
  if (e && e.target && e.target.closest && e.target.closest('.tab-menu')) return
  tabMenu.value = null
}

function menuCloseOthers() {
  const slug = tabMenu.value?.slug
  closeMenu()
  if (!slug) return
  tabs.value = [slug]
  if (activeSlug.value !== slug) openNote(slug, { addTab: false })
}

function menuCloseAll() {
  closeMenu()
  tabs.value = []
  leaveReader()
}

function absoluteNoteUrl(slug) {
  return new URL(noteHref(slug), location.origin).href
}

async function menuCopyLink() {
  const slug = tabMenu.value?.slug
  closeMenu()
  if (!slug) return
  const url = absoluteNoteUrl(slug)
  try {
    await navigator.clipboard.writeText(url)
    toast.value = '链接已复制'
  } catch (err) {
    window.prompt('复制这个链接：', url)
  }
}

function menuOpenWindow() {
  const slug = tabMenu.value?.slug
  closeMenu()
  if (!slug) return
  window.open(absoluteNoteUrl(slug), '_blank', 'noopener')
}

const toast = ref('')
let toastTimer = null
watch(toast, (v) => {
  clearTimeout(toastTimer)
  if (v) toastTimer = setTimeout(() => (toast.value = ''), 1600)
})

onMounted(() => {
  window.addEventListener('pointerdown', closeMenu, true)
  window.addEventListener('keydown', menuKey)
  window.addEventListener('scroll', closeMenu, true)
  window.addEventListener('resize', closeMenu)
  document.addEventListener('scroll', onOutlineScroll, true)
  // 笔记页窗口本身不滚，滚动都发生在 .reader 里：
  // 根背景再挂 background-attachment: fixed 就等于每帧重合成一张全屏底图，2K 屏上很贵
  document.documentElement.classList.add('note-fixed-bg-off')
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', closeMenu, true)
  window.removeEventListener('keydown', menuKey)
  window.removeEventListener('scroll', closeMenu, true)
  window.removeEventListener('resize', closeMenu)
  document.removeEventListener('scroll', onOutlineScroll, true)
  document.documentElement.classList.remove('note-fixed-bg-off')
  clearTimeout(toastTimer)
})

function menuKey(e) {
  if (e.key === 'Escape') closeMenu()
}

// 双链跳转：未解析到的目标只给提示，不在公开站点里提供“新建”入口
function followLink(target) {
  const slug = resolveTarget(target)
  if (slug) return openNote(slug)
  toast.value = '这篇笔记不在站点内'
}

// 大纲：按标题的编号语义重排层级，去掉书名重复项与“✅/❌/方式一”这类注脚噪声
const CN_SECTION = /^([一二三四五六七八九十]+)、/
const CHAPTER = /^第\s*[0-9一二三四五六七八九十百]+\s*章/
const NUM_SECTION = /^(\d+)[.、]\s*/
const NUM_SUB = /^(\d+(?:\.\d+)+)/
const NOTE_LIKE = /^(方式|方案|做法|✅|❌|注意|示例|对比|优点|缺点|小结)/

// 层级不能只看标题自己的编号：章 = 1 级，N.N = 2 级，“1.” 这类条目跟随父级下一层
function outlineDepth(text, rawLevel, prev) {
  if (CHAPTER.test(text) || CN_SECTION.test(text)) return 1
  const sub = text.match(NUM_SUB)
  if (sub) return Math.min(Math.min(3, sub[1].split('.').length), prev + 1)
  if (NUM_SECTION.test(text) || NOTE_LIKE.test(text)) return Math.min(3, prev + 1)
  return Math.min(3, Math.max(1, Math.min(rawLevel || 1, prev + 1)))
}

const outline = computed(() => {
  const items = loaded.value?.headings || []
  const title = (loaded.value?.title || '').replace(/^\s*\d+\s*[-–]\s*/, '').replace(/\s+/g, '')
  const ids = new Map()
  const out = []
  let prev = 1
  items.forEach((h, i) => {
    const text = (h.text || '').trim()
    if (!text) return
    if (i === 0 && text.replace(/\s+/g, '').includes(title.slice(0, 8))) return
    if (out.length && out[out.length - 1].text === text) return
    const level = Math.min(outlineDepth(text, h.level, prev), prev + 1)
    prev = level
    const base = slugifyHeading(h.text)
    const n = (ids.get(base) || 0) + 1
    ids.set(base, n)
    out.push({ text, level, id: n === 1 ? base : `${base}-${n}` })
  })
  return out
})

// 大纲跳转：长文里屏外标题的高度是估算的，smooth 一边滚一边渲染，滚到半路目标就挪了，
// 所以不走动画，直接落点，再反复几轮把标题顶回视口顶（每次落地都会让一批块真正渲染），
// 最后守几秒，等图表图片撑高正文时继续钉住
let jumpToken = 0
let jumpTimer = 0
let jumpObserver = null

function stopJump() {
  jumpToken++
  clearInterval(jumpTimer)
  jumpTimer = 0
  if (jumpObserver) {
    jumpObserver.disconnect()
    jumpObserver = null
  }
  const box = readerBox()
  if (box) box.style.removeProperty('overflow-anchor')
  document.removeEventListener('wheel', onJumpUser, true)
  document.removeEventListener('touchmove', onJumpUser, true)
  document.removeEventListener('keydown', onJumpUser, true)
  document.removeEventListener('pointerdown', onJumpUser, true)
}
function onJumpUser() {
  stopJump()
}

function scrollTo(id) {
  const box = readerBox()
  if (!box || !document.getElementById(id)) return
  // 手机上的大纲是覆盖式抽屉：点完标题就收起，让目标段落直接露出来
  if (narrowScreen()) rightOpen.value = false
  // 正在恢复阅读进度的话，先让它停下，别两边抢滚动
  restoreToken++
  if (restoreObserver) {
    restoreObserver.disconnect()
    restoreObserver = null
    watchedMd = null
  }
  stopJump()
  const token = jumpToken
  box.style.overflowAnchor = 'none'

  // 每次都按 id 重新取：正文重排时标题节点会被换掉
  function pin(offset) {
    const t = document.getElementById(id)
    const cur = readerBox()
    if (!t || !cur) return 0
    const diff = t.getBoundingClientRect().top - cur.getBoundingClientRect().top - offset
    if (Math.abs(diff) > 1 && Math.abs(diff) < 6000) cur.scrollTop += diff
    return diff
  }

  for (let i = 0; i < 4; i++) {
    const t = document.getElementById(id)
    if (!t) break
    try {
      t.scrollIntoView({ block: 'start', behavior: 'instant' })
    } catch {
      t.scrollIntoView(true)
    }
    if (Math.abs(pin(8)) <= 1) break
  }

  // 正文之后还会陆续撑高（图片、图表），高度一变就把标题顶回原位。
  // 用 ResizeObserver 而不是只看定时器：后台标签页里定时器会被节流
  const md = box.querySelector('.markdown')
  if (md) {
    jumpObserver = new ResizeObserver(() => {
      if (token !== jumpToken) return
      pin(8)
    })
    jumpObserver.observe(md)
  }

  const startedAt = performance.now()
  jumpTimer = setInterval(() => {
    if (token !== jumpToken) {
      clearInterval(jumpTimer)
      return
    }
    if (performance.now() - startedAt > 6000) return stopJump()
    pin(8)
  }, 280)

  document.addEventListener('wheel', onJumpUser, { capture: true, passive: true })
  document.addEventListener('touchmove', onJumpUser, { capture: true, passive: true })
  document.addEventListener('keydown', onJumpUser, true)
  document.addEventListener('pointerdown', onJumpUser, true)
}

// Obsidian 式折叠大纲：有子标题的层级可展开/收起，收起后整枝隐藏
const collapsed = ref(new Set())
const outlineRows = computed(() => {
  const items = outline.value
  const stack = []
  const rows = items.map((h, i) => {
    const parent = stack[h.level - 1] ?? -1
    let hidden = false
    let p = parent
    while (p >= 0) {
      if (collapsed.value.has(items[p].id)) {
        hidden = true
        break
      }
      p = items[p].parent
    }
    stack[h.level] = i
    stack.length = h.level + 1
    return { ...h, parent, hidden }
  })
  rows.forEach((r, i) => {
    const next = rows[i + 1]
    r.hasChildren = !!next && next.level > r.level
  })
  return rows.filter((r) => !r.hidden)
})

function isCollapsed(id) {
  return collapsed.value.has(id)
}

function toggleCollapse(id) {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}

// 当前阅读位置：按标题离阅读区顶部的距离算，整行高亮跟着滚动走
const activeHeading = ref('')
let outlineTick = 0
// 标题节点缓存：滚动时不再反复 querySelectorAll 全篇标题，也不对每个标题做 O(n) 的 rows.some
let headingRoot = null
let headingEls = []
const outlineIdSet = computed(() => new Set(outline.value.map((h) => h.id)))
function refreshHeadings() {
  const md = document.querySelector('.reader .markdown')
  headingRoot = md
  headingEls = md ? Array.from(md.querySelectorAll('h1, h2, h3, h4, h5, h6')) : []
}
function trackHeading() {
  const reader = readerBox()
  if (!reader) return
  const md = reader.querySelector('.markdown')
  if (!md) return
  if (md !== headingRoot) refreshHeadings()
  const heads = headingEls
  const line = reader.getBoundingClientRect().top + 100
  const rows = outline.value
  const allowed = outlineIdSet.value
  let cur = ''
  if (heads.length) {
    let lo = 0
    let hi = heads.length - 1
    let pos = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const top = heads[mid].getBoundingClientRect().top
      if (top <= line) {
        pos = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    // 只认大纲里真实存在的标题（书名那层 h1 会被过滤掉，不能算当前项）
    for (let i = pos; i >= 0; i--) {
      if (allowed.has(heads[i].id)) {
        cur = heads[i].id
        break
      }
    }
  }
  if (!cur && rows.length) cur = rows[0].id
  if (activeHeading.value !== cur) activeHeading.value = cur
}
function onRendered() {
  refreshHeadings()
  trackHeading()
}
function onOutlineScroll() {
  if (outlineTick) return
  outlineTick = setTimeout(() => {
    outlineTick = 0
    trackHeading()
  }, 60)
}
watch(activeSlug, () => {
  headingRoot = null
  headingEls = []
  setTimeout(() => {
    refreshHeadings()
    trackHeading()
  }, 200)
  setTimeout(() => {
    refreshHeadings()
    trackHeading()
  }, 700)
}, { flush: 'post' })
// 正文渲染完（大纲有内容）后再标一次，避免阅读区还没挂上元素
watch(outline, () => {
  if (outline.value.length) setTimeout(() => {
    refreshHeadings()
    trackHeading()
  }, 160)
}, { flush: 'post' })

// 大纲左侧的橙色指示条：跟着当前项滑，滚动时右栏不是“跳色块”而是“一条线在走”
const outlineListEl = ref(null)
const indicatorTop = ref(-1)
function syncIndicator() {
  const ul = outlineListEl.value
  if (!ul) {
    indicatorTop.value = -1
    return
  }
  const li = ul.querySelector('.outline-item.active')
  indicatorTop.value = li ? li.offsetTop + li.offsetHeight / 2 - 7 : -1
}
watch([activeHeading, outlineRows], () => nextTick(syncIndicator), { flush: 'post' })

// 三栏：左右两栏都能拖宽、能收起；宽度只活在本次会话里，不落盘
const leftW = ref(250)
const rightW = ref(272)
// 窄屏默认收起两侧栏，正文独占一屏；桌面仍按原来的双栏打开
const narrowScreen = () => (typeof window !== 'undefined' ? window.innerWidth <= 900 : false)
// 从首页搜索/目录进来时，手机上先把目录抽屉拉出来，直接看到筛选结果
const wantsTree = Boolean(String(route.query.q || '').trim() || String(route.query.dir || '').trim())
const leftOpen = ref(!narrowScreen() || wantsTree)
const rightOpen = ref(!narrowScreen())
const dragging = ref('')

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

function togglePane(side) {
  if (side === 'left') leftOpen.value = !leftOpen.value
  else rightOpen.value = !rightOpen.value
}

const paneLeftEl = ref(null)

// 窄屏：点工具栏放大镜，拉开目录抽屉并把光标放进筛选框
async function openSearch() {
  leftOpen.value = true
  await nextTick()
  paneLeftEl.value?.querySelector('.tree-search input')?.focus()
}

function closeDrawers() {
  leftOpen.value = false
  rightOpen.value = false
}

// 拖动：按住分隔条横向拉，拉到很窄就吸附收起，从收起处往回拖就重新展开
const MIN_LEFT = 190
const MAX_LEFT = 460
const MIN_RIGHT = 200
const MAX_RIGHT = 480
const SNAP_CLOSE = 110

function startDrag(side, e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  e.preventDefault()
  const startX = e.clientX
  const isLeft = side === 'left'
  const startW = isLeft ? (leftOpen.value ? leftW.value : 0) : rightOpen.value ? rightW.value : 0
  // 从收起状态起手：先把栏打开到 0 宽，跟着手指长出来
  if (isLeft) {
    leftOpen.value = true
    leftW.value = startW
  } else {
    rightOpen.value = true
    rightW.value = startW
  }
  dragging.value = side
  let current = startW
  const max = isLeft ? MAX_LEFT : MAX_RIGHT
  const min = isLeft ? MIN_LEFT : MIN_RIGHT
  const move = (ev) => {
    const dx = ev.clientX - startX
    current = Math.max(0, Math.min(max, (isLeft ? startW + dx : startW - dx)))
    if (isLeft) leftW.value = current
    else rightW.value = current
  }
  const stop = () => {
    dragging.value = ''
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
    // 松手判定：没过吸附线就收起来，过了就落在一个可用的宽度上
    const open = current >= SNAP_CLOSE
    if (isLeft) {
      leftOpen.value = open
      leftW.value = open ? clamp(current, min, max) : Math.max(min, leftW.value)
    } else {
      rightOpen.value = open
      rightW.value = open ? clamp(current, min, max) : Math.max(min, rightW.value)
    }
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', stop)
  window.addEventListener('pointercancel', stop)
}

// 右栏两块（大纲 / 链接）可拖拽分高、可折叠，默认大纲 2/3、链接 1/3
const railEl = ref(null)
const outlinePct = ref(66.67)
const outlineCollapsed = ref(false)
const linksCollapsed = ref(false)
const railDragging = ref(false)

function startRailDrag(e) {
  if (outlineCollapsed.value || linksCollapsed.value) return
  const rail = railEl.value
  if (!rail) return
  railDragging.value = true
  const rect = rail.getBoundingClientRect()
  const padTop = 16
  const usable = Math.max(1, rect.height - padTop - 20)
  const move = (ev) => {
    const y = ev.clientY - rect.top - padTop
    outlinePct.value = Math.min(88, Math.max(12, (y / usable) * 100))
  }
  const stop = () => {
    railDragging.value = false
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', stop)
  window.addEventListener('pointercancel', stop)
}
function resetRail() {
  outlinePct.value = 66.67
}

// 链接：出链（→ 本篇指向）+ 反向链接（← 引用本篇），合并去重成一个列表
const relatedLinks = computed(() => {
  const out = []
  const seen = new Set([activeSlug.value])
  const note = noteBySlug.get(activeSlug.value)
  for (const target of note?.links || []) {
    const slug = resolveTarget(target)
    if (!slug || seen.has(slug)) continue
    seen.add(slug)
    out.push({ slug, dir: 'out', title: noteTitle(slug) })
  }
  for (const b of loaded.value?.backlinks || []) {
    if (!b.slug || seen.has(b.slug)) continue
    seen.add(b.slug)
    out.push({ slug: b.slug, dir: 'in', title: b.title })
  }
  return out
})

function toggleLightbox(payload) {
  lightbox.value = payload
}

function onKey(e) {
  if (e.key === 'Escape') lightbox.value = null
  // ⌘K / Ctrl+K：一键跳到左栏筛选框，键盘上就能找到笔记
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    const input = document.querySelector('.tree-search input, .pane-left input[type="search"], .pane-left input')
    if (input) {
      input.focus()
      input.select?.()
    }
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w' && activeSlug.value) {
    e.preventDefault()
    closeTab(activeSlug.value)
  }
}

// 上一篇 / 下一篇：按相对路径稳定排序，读完一章不用回目录点
const pagerNotes = computed(() => sortForPager(notes))
const noteIndex = computed(() => pagerNotes.value.findIndex((n) => n.slug === activeSlug.value))
const prevNote = computed(() => (noteIndex.value > 0 ? pagerNotes.value[noteIndex.value - 1] : null))
const nextNote = computed(() =>
  noteIndex.value > -1 && noteIndex.value < pagerNotes.value.length - 1
    ? pagerNotes.value[noteIndex.value + 1]
    : null
)

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  setTimeout(trackHeading, 400)
  // 定位已在 setup 阶段完成，这里只把正文补上，避免再触发一次目录折叠
  if (activeSlug.value) loadNote(activeSlug.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  stopJump()
  clearRestoreTimers()
  if (restoreObserver) {
    restoreObserver.disconnect()
    restoreObserver = null
    watchedMd = null
  }
  clearTimeout(outlineTick)
})

// 动态标题与 meta：阅读页跟随当前笔记
watch(
  [loaded, activeSlug, routeSlug, missingSlug],
  () => {
    if (missingSlug.value) {
      registerPageMeta(`/notes/${routeSlug.value}`, '笔记不存在 · 笔记库', '这篇笔记可能改名了，或者不在站点里。')
      return
    }
    const slug = activeSlug.value
    if (!slug) return
    const entry = noteBySlug.get(slug)
    const title = loaded.value?.slug === slug ? loaded.value.title : entry?.title || slug
    registerPageMeta(`/notes/${slug}`, title, entry?.summary || '')
  },
  { immediate: true }
)

// 路由里的 slug 变化（浏览器前进后退 / 直接打开分享链接）
watch(routeSlug, (slug) => {
  if (!slug) {
    activeSlug.value = ''
    loaded.value = null
    loading.value = false
    return
  }
  if (!noteBySlug.has(slug)) {
    activeSlug.value = ''
    loaded.value = null
    loading.value = false
    tabs.value = []
    return
  }
  if (slug !== activeSlug.value) openNote(slug)
})
</script>

<template>
  <section class="notes-view" :class="{ dragging: !!dragging }">
    <button
      v-if="!leftOpen"
      type="button"
      class="edge-handle left"
      title="拖动或点击展开目录栏"
      aria-label="拖动或点击展开目录栏"
      @pointerdown="startDrag('left', $event)"
      @click="togglePane('left')"
    >
      <span><Icon name="chevron-right" :size="12" :weight="1.9" /></span>
    </button>

    <div
      class="pane pane-left"
      :class="{ closed: !leftOpen }"
      :style="{ width: leftOpen ? leftW + 'px' : '0px' }"
      ref="paneLeftEl"
    >
      <NoteTree
        class="pane-body"
        :style="{ width: leftW + 'px' }"
        :notes="notes"
        :active-slug="activeSlug"
        :keyword="keyword"
        :focus-dir="focusDir"
        @update:keyword="keyword = $event"
        @select="openNote($event)"
        @prefetch="prefetchNote"
      >
        <template #actions>
          <button
            type="button"
            class="pane-toggle"
            :title="leftOpen ? '收起目录栏' : '展开目录栏'"
            :aria-label="leftOpen ? '收起目录栏' : '展开目录栏'"
            @click="togglePane('left')"
          >
            <Icon name="chevron-left" :size="14" :weight="1.7" />
          </button>
          <button
            type="button"
            class="pane-toggle search-btn"
            title="搜索 / 筛选笔记"
            aria-label="搜索 / 筛选笔记"
            @click="openSearch"
          >
            <Icon name="search" :size="14" :weight="1.7" />
          </button>
        </template>
      </NoteTree>
    </div>

    <div v-if="leftOpen || rightOpen" class="drawer-scrim" @click="closeDrawers" />

    <div
      class="splitter"
      :class="{ closed: !leftOpen, active: dragging === 'left' }"
      role="separator"
      aria-orientation="vertical"
      @pointerdown="startDrag('left', $event)"
      @dblclick="togglePane('left')"
    >
      <span class="splitter-grip"></span>
    </div>

    <main class="center">
      <div class="tabs">
        <button
          type="button"
          class="pane-toggle pane-toggle-left"
          :class="{ off: !leftOpen }"
          :title="leftOpen ? '收起目录栏' : '展开目录栏'"
          :aria-label="leftOpen ? '收起目录栏' : '展开目录栏'"
          @click="togglePane('left')"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <rect x="2.5" y="4" width="15" height="12" rx="2" />
            <line x1="7.5" y1="4" x2="7.5" y2="16" />
          </svg>
        </button>
        <button
          v-for="slug in tabs"
          :key="slug"
          type="button"
          class="tab"
          :class="{ active: slug === activeSlug }"
          :title="noteBySlug.get(slug)?.rel"
          @click="openNote(slug, { addTab: false })"
          @contextmenu.prevent="openTabMenu($event, slug)"
        >
          <span class="tab-name">{{ noteTitle(slug) }}</span>
          <span class="tab-close" @click.stop="closeTab(slug)"><Icon name="close" :size="10" :weight="2" /></span>
        </button>
        <span v-if="!tabs.length" class="tabs-empty">未打开笔记</span>
        <span class="tabs-spacer"></span>
        <span class="tabs-count">{{ notes.length }} 篇</span>
        <button
          type="button"
          class="pane-toggle"
          :class="{ off: !rightOpen }"
          :title="rightOpen ? '收起信息栏' : '展开信息栏'"
          :aria-label="rightOpen ? '收起信息栏' : '展开信息栏'"
          @click="togglePane('right')"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <rect x="2.5" y="4" width="15" height="12" rx="2" />
            <line x1="12.5" y1="4" x2="12.5" y2="16" />
          </svg>
        </button>
      </div>

      <NoteReader
        v-if="!missingSlug"
        :note="loaded"
        :loading="loading"
        :highlight="keyword"
        :prev="prevNote"
        :next="nextNote"
        :resolve-note="resolveRelPath"
        @open="followLink"
        @lightbox="toggleLightbox"
        @rendered="onRendered"
        @prefetch="prefetchNote"
      />
      <div v-else class="reader-missing">
        <p class="rm-code">404 / NOTE</p>
        <h2>这篇笔记还没长出来</h2>
        <p class="rm-text">可能改名了，或者还在路上。</p>
        <div class="rm-actions">
          <RouterLink to="/notes" class="btn btn-primary">返回笔记库</RouterLink>
          <RouterLink to="/" class="btn">回首页</RouterLink>
        </div>
      </div>
    </main>

    <div
      class="splitter"
      :class="{ closed: !rightOpen, active: dragging === 'right' }"
      role="separator"
      aria-orientation="vertical"
      @pointerdown="startDrag('right', $event)"
      @dblclick="togglePane('right')"
    >
      <span class="splitter-grip"></span>
    </div>

    <div class="pane pane-right" :class="{ closed: !rightOpen }" :style="{ width: rightOpen ? rightW + 'px' : '0px' }">
      <aside
        ref="railEl"
        class="rail pane-body"
        :class="{ dragging: railDragging }"
        :style="{ width: rightW + 'px' }"
      >
      <div
        class="rail-block outline-block"
        :class="{ collapsed: outlineCollapsed }"
        :style="{ flex: outlineCollapsed ? '0 0 auto' : `0 0 calc(${outlinePct}% - 14px)` }"
      >
        <div class="rail-head" @click="outlineCollapsed = !outlineCollapsed">
          <span>
            <Icon
              name="chevron-right"
              class="rail-chevron"
              :class="{ open: !outlineCollapsed }"
              :size="9"
            />
            大纲
          </span>
          <span class="rail-count">{{ outline.length }}</span>
        </div>
        <div class="rail-body">
        <ul v-if="outline.length" ref="outlineListEl" class="outline">
          <span class="outline-ind" :style="{ transform: `translateY(${indicatorTop}px)`, opacity: indicatorTop > -1 ? 1 : 0 }" aria-hidden="true"></span>
          <li
            v-for="h in outlineRows"
            :key="h.id"
            class="outline-item"
            :class="['lv' + h.level, { active: h.id === activeHeading }]"
            :style="{ paddingLeft: (h.level - 1) * 8 + 'px' }"
            @click="scrollTo(h.id)"
          >
            <button
              v-if="h.hasChildren"
              type="button"
              class="outline-caret"
              :class="{ open: !isCollapsed(h.id) }"
              :title="isCollapsed(h.id) ? '展开子标题' : '收起子标题'"
              @click.stop="toggleCollapse(h.id)"
            >
              <Icon name="chevron-right" :size="10" :weight="1.8" />
            </button>
            <span v-else class="outline-caret ghost" aria-hidden="true"></span>
            <span class="outline-text">{{ h.text }}</span>
          </li>
        </ul>
        <p v-else class="rail-empty">暂无标题</p>
        </div>
      </div>

      <div
        v-if="!outlineCollapsed && !linksCollapsed"
        class="rail-splitter"
        role="separator"
        aria-orientation="horizontal"
        title="拖动调整上下比例，双击恢复 2:1"
        @pointerdown.prevent="startRailDrag"
        @dblclick="resetRail"
      >
        <span class="rail-splitter-grip"></span>
      </div>

      <div
        class="rail-block links-block"
        :class="{ collapsed: linksCollapsed }"
        :style="{ flex: linksCollapsed ? '0 0 auto' : '1 1 0' }"
      >
        <div class="rail-head" @click="linksCollapsed = !linksCollapsed">
          <span>
            <Icon
              name="chevron-right"
              class="rail-chevron"
              :class="{ open: !linksCollapsed }"
              :size="9"
            />
            链接
          </span>
          <span class="rail-count">{{ relatedLinks.length }}</span>
        </div>
        <div class="rail-body">
        <ul v-if="relatedLinks.length" class="links">
          <li v-for="l in relatedLinks" :key="l.dir + l.slug">
            <button type="button" class="link" :title="l.title" @click="openNote(l.slug)">
              <span class="link-dir">{{ l.dir === 'out' ? '→' : '←' }}</span>
              {{ l.title }}
            </button>
          </li>
        </ul>
        <p v-else class="rail-empty">本篇还没有双链</p>
        </div>
      </div>
    </aside>
    </div>

    <button
      v-if="!rightOpen"
      type="button"
      class="edge-handle right"
      title="拖动或点击展开信息栏"
      aria-label="拖动或点击展开信息栏"
      @pointerdown="startDrag('right', $event)"
      @click="togglePane('right')"
    >
      <span><Icon name="chevron-left" :size="12" :weight="1.9" /></span>
    </button>

    <div v-if="lightbox" class="lightbox" @click="lightbox = null">
      <img :src="lightbox.src" :alt="lightbox.alt" />
      <p class="lightbox-cap">{{ lightbox.alt }}</p>
    </div>

    <Teleport to="body">
      <Transition name="menu">
        <div
          v-if="tabMenu"
          class="tab-menu"
          :style="{ left: tabMenu.x + 'px', top: tabMenu.y + 'px' }"
          @pointerdown.stop
        >
          <button type="button" class="mi" @click="closeTab(tabMenu.slug)">
            <span>关闭</span>
            <em class="mini-key">Del</em>
          </button>
          <button type="button" class="mi" @click="menuCloseOthers()">
            <span>关闭其他</span>
          </button>
          <button type="button" class="mi" @click="menuCloseAll()">
            <span>关闭全部</span>
          </button>
          <div class="mi-sep"></div>
          <button type="button" class="mi" @click="menuCopyLink()">
            <span>复制笔记链接</span>
          </button>
          <button type="button" class="mi" @click="menuOpenWindow()">
            <span>在新窗口打开</span>
          </button>
        </div>
      </Transition>
      <Transition name="toast">
        <div v-if="toast" class="toast">{{ toast }}</div>
      </Transition>
    </Teleport>
  </section>
</template>

<style scoped>
.notes-view {
  display: flex;
  position: relative;
  height: calc(100vh - var(--nav-height));
  overflow: hidden;
}

/* 栏收起后，屏幕边留一条能抓的窄条：拖它拉宽，点它整栏回来 */
.edge-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 30;
  width: 14px;
  padding: 0;
  border: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
  color: var(--accent-soft);
  background: linear-gradient(90deg, rgba(217, 87, 26, 0.16), rgba(217, 87, 26, 0));
  transition: background 0.22s var(--ease), color 0.22s var(--ease);
}
.edge-handle.left {
  left: 0;
}
.edge-handle.right {
  right: 0;
  background: linear-gradient(270deg, rgba(217, 87, 26, 0.16), rgba(217, 87, 26, 0));
}
.edge-handle span {
  display: inline-flex;
  opacity: 0.75;
}
.edge-handle:hover {
  color: var(--accent-cream);
  background: rgba(217, 87, 26, 0.26);
}
.edge-handle:hover span {
  opacity: 1;
}

/* 可收起的栏：桌面端立即收放，拖动时跟手；移动端在媒体查询里改用位移过渡 */
.pane {
  flex: none;
  overflow: hidden;
  min-height: 0;
  transition: opacity 0.18s var(--ease);
}

.drawer-scrim {
  display: none;
}
.pane.closed {
  opacity: 0;
}
.notes-view.dragging .pane {
  transition: none;
}
.pane-body {
  flex: none;
  height: 100%;
  /* 目录内容保持原宽：拖窄时由栏边裁切，而不是让文字提前变成省略号 */
  min-width: 190px;
}

/* 分隔条：一条细线 + 中间的抓手点，hover 才亮起来 */
.splitter {
  flex: none;
  position: relative;
  width: 7px;
  margin: 0 -3px;
  z-index: 20;
  cursor: col-resize;
  touch-action: none;
  background: transparent;
}
.splitter::before {
  content: '';
  position: absolute;
  inset: 0 3px;
  background: rgba(217, 87, 26, 0.1);
  transition: background 0.22s var(--ease), box-shadow 0.22s var(--ease);
}
.splitter-grip {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 3px;
  height: 34px;
  transform: translate(-50%, -50%) scaleY(0.6);
  border-radius: 3px;
  background: rgba(217, 87, 26, 0.4);
  opacity: 0;
  transition: opacity 0.22s var(--ease), transform 0.22s var(--ease), background 0.22s var(--ease);
}
.splitter:hover::before,
.splitter.active::before {
  background: rgba(217, 87, 26, 0.55);
  box-shadow: 0 0 18px rgba(217, 87, 26, 0.45);
}
.splitter:hover .splitter-grip,
.splitter.active .splitter-grip {
  opacity: 1;
  transform: translate(-50%, -50%) scaleY(1);
  background: var(--accent-cream);
}
.splitter.active::before {
  background: var(--accent);
}
/* 收起之后分隔条还留在原地，抓手点常亮，提示这里能拖回来 */
.splitter.closed .splitter-grip {
  opacity: 1;
  transform: translate(-50%, -50%) scaleY(1);
  background: rgba(196, 118, 46, 0.55);
}
.splitter.closed:hover .splitter-grip {
  background: var(--accent-cream);
}

/* 右键菜单 */
.tab-menu {
  position: fixed;
  z-index: 900;
  width: 168px;
  padding: 6px;
  border: 1px solid rgba(217, 87, 26, 0.22);
  border-radius: 12px;
  background: rgba(255, 253, 250, 0.96);
  backdrop-filter: blur(18px);
  box-shadow: 0 18px 48px rgba(85, 53, 28, 0.22), inset 0 1px 0 rgba(120, 80, 50, 0.06);
}
.mi {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--text-dim);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s linear, color 0.15s linear;
}
.mi:hover {
  background: rgba(217, 87, 26, 0.16);
  color: var(--accent-cream);
}
.mi-sep {
  height: 1px;
  margin: 5px 4px;
  background: rgba(217, 87, 26, 0.14);
}
.mini-key {
  font-style: normal;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--muted);
  border: 1px solid rgba(217, 87, 26, 0.2);
  border-radius: 4px;
  padding: 1px 4px;
}
.menu-enter-active,
.menu-leave-active {
  transition: opacity 0.16s linear, transform 0.18s var(--ease);
  transform-origin: top left;
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.97);
}
/* 复制成功的小提示 */
.toast {
  position: fixed;
  left: 50%;
  bottom: 38px;
  transform: translateX(-50%);
  z-index: 950;
  padding: 9px 16px;
  border: 1px solid rgba(217, 87, 26, 0.35);
  border-radius: 999px;
  background: rgba(255, 253, 250, 0.94);
  color: var(--accent-cream);
  font-size: 12px;
  letter-spacing: 0.02em;
  box-shadow: 0 10px 30px rgba(85, 53, 28, 0.2);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.24s var(--ease), transform 0.24s var(--ease);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

/* 顶部开合按钮 */
.pane-toggle {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: rgba(217, 87, 26, 0.05);
  color: var(--accent-soft);
  cursor: pointer;
  transition: color 0.2s var(--ease), border-color 0.2s var(--ease), background 0.2s var(--ease);
}
.pane-toggle svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  opacity: 0.9;
}
.pane-toggle:hover {
  color: var(--accent-cream);
  border-color: rgba(217, 87, 26, 0.5);
  background: rgba(217, 87, 26, 0.12);
}
.pane-toggle.off {
  color: var(--muted);
  border-color: rgba(217, 87, 26, 0.1);
}
/* 手机上从标签栏左侧打开目录抽屉；桌面目录默认常开，不需要这个按钮 */
.pane-toggle-left {
  display: none;
}
.tabs-spacer {
  flex: 1 1 auto;
}
.center {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  /* 正文区比左右两栏略亮一档，视线自然落在中间；纯色渐变，不增加绘制负担 */
  background: linear-gradient(180deg, rgba(255, 253, 250, 0.78), rgba(255, 251, 246, 0.6));
}
.reader-missing {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  text-align: center;
  color: var(--text-muted);
}
.rm-code {
  margin: 0 0 10px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--accent-soft);
}
.reader-missing h2 {
  margin: 0 0 8px;
  font-family: var(--font-serif);
  font-size: clamp(22px, 2.4vw, 28px);
  font-weight: 600;
  color: var(--text);
}
.rm-text {
  margin: 0 0 18px;
  font-size: 13px;
  line-height: 1.7;
}
.rm-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
.tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: rgba(255, 253, 250, 0.94);
  overflow-x: auto;
  flex: none;
}
.tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 5px 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--text-muted);
  font-size: 12.5px;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.2s var(--ease), background 0.2s var(--ease),
    box-shadow 0.2s var(--ease);
  /* 新开的页签从上方轻轻落下来 */
  animation: tab-in 0.24s var(--ease) backwards;
}
@keyframes tab-in {
  from {
    opacity: 0;
    transform: translateY(-5px);
  }
}
.tab:hover {
  color: var(--text);
  background: rgba(86, 56, 36, 0.055);
}
.tab.active {
  background: rgba(217, 87, 26, 0.1);
  color: var(--accent-cream);
  font-weight: 500;
  box-shadow: inset 0 0 0 1px rgba(217, 87, 26, 0.16);
}
.tab-name {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tab-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-right: -4px;
  border-radius: 5px;
  opacity: 0.5;
  transition: opacity 0.18s var(--ease), background 0.18s var(--ease), color 0.18s var(--ease);
}
.tab-close:hover {
  opacity: 1;
  color: var(--status-mastered);
  background: rgba(192, 64, 26, 0.12);
}
.tabs-empty {
  font-size: 12.5px;
  color: var(--text-muted);
}
.tabs-count {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
}

.rail {
  background: var(--panel-grad);
  border-left: 1px solid var(--border);
  box-shadow: inset 14px 0 28px -30px rgba(85, 53, 28, 0.35);
  overflow: hidden;
  padding: 16px 14px 20px;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.rail-block {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.rail-block.collapsed .rail-head {
  margin-bottom: 0;
}
/* 折叠动画：内容高度 max-height 收放 + 淡出，是被“抽”进去的，不是瞬间消失 */
.rail-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  max-height: 2400px;
  transition: opacity 0.24s var(--ease);
}
.rail-block.collapsed .rail-body {
  flex: 0 0 auto;
  max-height: 0;
  opacity: 0;
}
.rail-chevron {
  display: inline-block;
  margin-right: 5px;
  vertical-align: -1px;
  color: var(--muted);
  transition: transform 0.28s var(--ease);
}
.rail-chevron.open {
  transform: rotate(90deg);
}
.rail-splitter {
  flex: none;
  height: 13px;
  margin: 4px 0 6px;
  display: flex;
  align-items: center;
  cursor: row-resize;
  touch-action: none;
}
.rail-splitter-grip {
  width: 100%;
  height: 1px;
  background: var(--border);
  transition: background 0.25s var(--ease), box-shadow 0.25s var(--ease);
}
.rail-splitter:hover .rail-splitter-grip,
.rail.dragging .rail-splitter-grip {
  background: var(--accent-soft);
  box-shadow: 0 0 0 2px rgba(217, 87, 26, 0.12);
}
.rail.dragging {
  cursor: row-resize;
  user-select: none;
}
.rail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
  user-select: none;
  padding: 2px 2px;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  color: var(--text-dim);
  margin-bottom: 8px;
  transition: color 0.2s var(--ease);
}
.rail-head:hover {
  color: var(--accent-cream);
}
.rail-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 19px;
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(126, 84, 46, 0.08);
  color: var(--muted);
  font-weight: 500;
  font-size: 11px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.rail-empty {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}
.outline {
  list-style: none;
  margin: 0;
  padding: 0 2px 0 0;
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
/* 当前章节指示条：一条 2px 暖橙短线，随滚动在条目之间滑动 */
.outline-ind {
  position: absolute;
  left: 0;
  top: 0;
  width: 2px;
  height: 14px;
  border-radius: 2px;
  background: linear-gradient(180deg, var(--accent), var(--accent-cream));
  box-shadow: 0 0 8px rgba(217, 87, 26, 0.35);
  transition: transform 0.28s var(--ease), opacity 0.22s var(--ease);
  pointer-events: none;
}
.outline-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 3px;
  margin: 0 2px 1px 0;
  padding: 4px 6px 4px 0;
  border-radius: 6px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-dim);
  cursor: pointer;
  transition: background 0.16s var(--ease), color 0.16s var(--ease);
}
.outline-caret {
  flex: none;
  width: 10px;
  height: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  line-height: 1;
  opacity: 0.6;
  cursor: pointer;
  transition: transform 0.18s var(--ease), opacity 0.18s var(--ease);
}
.outline-caret.open {
  transform: rotate(90deg);
}
.outline-caret.ghost {
  visibility: hidden;
}
.outline-caret:hover,
.outline-item:hover .outline-caret {
  opacity: 1;
  color: var(--accent);
}
.outline-text {
  flex: 1;
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  padding-top: 1px;
  font-weight: 400;
}
.outline-item.lv1 {
  margin-top: 4px;
}
.outline-item.lv1 .outline-text {
  font-weight: 500;
}
.outline-item.lv2 {
  margin-top: 1px;
}
.outline-item.lv3 {
  color: var(--text-muted);
}
.outline-item:hover {
  background: rgba(217, 87, 26, 0.07);
  color: var(--accent-cream);
}
/* 当前阅读位置：像 Obsidian 那样整行实底高亮 */
.outline-item.active {
  background: rgba(217, 87, 26, 0.15);
  color: var(--accent-cream);
  font-weight: 600;
}
.links {
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
.link {
  width: 100%;
  min-height: 28px;
  text-align: left;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  line-height: 1.45;
  padding: 4px 4px;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.18s var(--ease), background 0.18s var(--ease);
}
.link:hover {
  color: var(--accent-cream);
  background: rgba(217, 87, 26, 0.07);
}
.link-dir {
  display: inline-block;
  width: 14px;
  color: var(--accent-soft);
  font-size: 11px;
  opacity: 0.8;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}
.link:hover .link-dir {
  opacity: 1;
  transform: translateX(2px);
}
.link.missing {
  color: var(--text-muted);
}
.muted {
  opacity: 0.6;
}
.lightbox {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.82);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  z-index: 60;
  cursor: zoom-out;
  animation: lb-fade 0.24s var(--ease) both;
  backdrop-filter: blur(6px);
}
.lightbox img {
  max-width: 86vw;
  max-height: 82vh;
  border-radius: 8px;
  background: var(--panel-solid);
  animation: lb-zoom 0.34s var(--ease) both;
}
.lightbox-cap {
  color: var(--bg);
  font-size: 12px;
  animation: lb-fade 0.34s var(--ease) 0.08s both;
}

/* ===== 平板 / 手机：三栏收成一栏，目录变抽屉 ===== */
@media (max-width: 900px) {
  /* 抽屉展开时点空白处收起 */
  .drawer-scrim {
    position: absolute;
    inset: 0;
    z-index: 55;
    display: block;
    background: rgba(18, 12, 6, 0.42);
  }
  .notes-view {
    height: calc(100dvh - var(--nav-height));
  }
  /* 左栏改成浮层：展开时盖住正文，收起时宽度归零 */
  .pane-left {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 60;
    width: min(84vw, 330px) !important;
    background: var(--bg-panel);
    box-shadow: 28px 0 60px -34px rgba(50, 32, 18, 0.6);
    transform: translateX(0);
  }
  /* 收起靠位移，不改宽度：不再每帧重排正文 */
  .pane-left.closed {
    width: min(84vw, 330px) !important;
    transform: translateX(-102%);
    opacity: 0;
    pointer-events: none;
    box-shadow: none;
  }
  .pane-left .pane-body {
    width: 100% !important;
  }
  /* 浮层模式下不再需要拖拽分隔条 */
  .splitter {
    display: none;
  }
  /* 右栏（大纲 / 链接）同样改成右侧抽屉 */
  .pane-right {
    position: absolute;
    top: 0;
    right: 0;
    left: auto;
    bottom: 0;
    z-index: 60;
    width: min(84vw, 330px) !important;
    background: var(--bg-panel);
    box-shadow: -28px 0 60px -34px rgba(50, 32, 18, 0.6);
    transform: translateX(0);
  }
  .pane-right.closed {
    width: min(84vw, 330px) !important;
    transform: translateX(102%);
    opacity: 0;
    pointer-events: none;
    box-shadow: none;
  }
  /* 抽屉与吸顶页签：只用位移/改实底，不叠实时模糊 */
  .notes-view .pane-left,
  .notes-view .pane-right {
    transition: transform 0.3s var(--ease), opacity 0.22s ease;
    will-change: auto;
  }
  .tabbar {
    background: var(--panel-solid);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .tab-menu,
  .lightbox {
    background: var(--panel-solid);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .pane-right .pane-body {
    width: 100% !important;
  }
  .center {
    width: 100%;
  }
  .tabs {
    padding: 6px 8px;
    gap: 4px;
  }
  .tabs > .pane-toggle:last-of-type {
    position: sticky;
    right: 0;
    z-index: 6;
    background: var(--bg-panel);
  }
  .tab {
    padding: 8px 10px;
    min-height: 40px;
    flex: 0 0 auto;
  }
  .tab-name {
    max-width: 120px;
  }
  /* 视觉还是小叉，热区用伪元素撑到 36px，手指不用瞄准 */
  .tab-close {
    position: relative;
    width: 22px;
    height: 22px;
    margin-right: -5px;
  }
  .tab-close::after {
    content: '';
    position: absolute;
    inset: -9px;
  }
  .pane-toggle {
    min-width: 40px;
    min-height: 40px;
  }
  .pane-toggle-left {
    display: inline-flex;
  }
  /* 目录按钮固定在标签栏左端，标签多了也不会被横向滚走 */
  .tabs > .pane-toggle-left {
    position: sticky;
    left: 0;
    z-index: 6;
    background: var(--bg-panel);
  }
  /* 手机上有标签栏按钮，去掉 10px 宽的贴边热区：既难点中又挡正文边缘 */
  .edge-handle {
    display: none;
  }
  /* 抽屉里的目录/大纲/链接项统一拉到 40px 左右，手指点得中 */
  .rail-head {
    min-height: 44px;
    padding: 8px 4px;
    margin-bottom: 4px;
    font-size: 13px;
  }
  .rail-splitter {
    height: 22px;
  }
  .outline-item {
    align-items: center;
    min-height: 40px;
    padding-top: 6px;
    padding-bottom: 6px;
    font-size: 13px;
  }
  .outline-caret {
    width: 40px;
    height: 40px;
    margin: -10px -8px -10px -10px;
  }
  .outline-text {
    padding-top: 0;
  }
  .link {
    min-height: 44px;
    padding: 9px 6px;
    font-size: 13px;
    line-height: 1.45;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .link-dir {
    font-size: 12px;
  }
  .toast {
    bottom: calc(24px + env(safe-area-inset-bottom));
  }
}

@media (max-width: 560px) {
  .pane-left,
  .pane-right {
    width: 84vw !important;
  }
  .tabs-count {
    display: none;
  }
  .tab-name {
    max-width: 96px;
  }
}

@keyframes lb-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes lb-zoom {
  from {
    opacity: 0;
    transform: scale(0.92);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
