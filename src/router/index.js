import { createRouter, createWebHistory } from 'vue-router'
import { applyRouteMeta } from '../lib/page-meta'

// 页面按需加载：进哪个页面才拉哪个页面的代码
const loaders = {
  home: () => import('../views/HomeView.vue'),
  'notes-index': () => import('../views/NotesIndexView.vue'),
  'notes-reader': () => import('../views/NotesView.vue'),
  tools: () => import('../views/ToolsView.vue'),
  'not-found': () => import('../views/NotFoundView.vue'),
}

// 旧 /notes?note=slug 链接、旧 ?dir= 目录链接统一跳到新地址
function legacyNotesRedirect(to) {
  const query = { ...to.query }
  const noteSlug = typeof query.note === 'string' ? query.note : ''
  const dir = typeof query.dir === 'string' ? query.dir : ''
  delete query.note
  delete query.dir
  const keep = {}
  for (const key of ['topic', 'q', 'sort']) {
    if (typeof query[key] === 'string' && query[key]) keep[key] = query[key]
  }
  if (noteSlug) {
    return { name: 'note-reader', params: { slug: noteSlug }, query: keep }
  }
  if (dir) {
    const topDir = String(dir).replace(/\\/g, '/').replace(/^\/+/, '').split('/')[0]
    if (topDir) keep.topic = topDir
    return { path: '/notes', query: keep }
  }
  return true
}

const routes = [
  {
    path: '/',
    name: 'home',
    component: loaders.home,
    meta: {
      title: 'XXJ',
      description: 'XXJ 的 Obsidian 个人笔记：按最外层文件夹自动整理成专题，支持搜索与目录浏览。',
    },
  },
  {
    path: '/notes',
    name: 'notes-index',
    component: loaders['notes-index'],
    beforeEnter: legacyNotesRedirect,
    meta: {
      title: '笔记库',
      description: '按专题、文件夹层级、标签和关键词浏览 XXJ 的 Obsidian 个人笔记。',
    },
  },
  {
    path: '/notes/:slug',
    name: 'note-reader',
    component: loaders['notes-reader'],
    meta: {
      title: '笔记阅读',
      description: '阅读 XXJ 的 Obsidian 个人笔记，带目录、章节大纲、双链与反链。',
    },
  },
  {
    path: '/tools/:slug?',
    name: 'tools',
    component: loaders.tools,
    meta: {
      title: '小工具',
      description: 'XXJ 的公开小工具：考研英语单词与长难句。',
    },
  },
  // 旧自定义页地址兼容
  {
    path: '/custom-pages/:page?',
    redirect: (to) => {
      const page = typeof to.params.page === 'string' ? to.params.page : ''
      if (!page || page === 'design-refs') {
        return { path: '/tools', query: to.query }
      }
      return { name: 'tools', params: { slug: page }, query: to.query }
    },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: loaders['not-found'],
    meta: {
      title: '页面不存在',
      description: 'XXJ 的 Obsidian 个人笔记站点：没有找到这个页面。',
    },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// 兼容旧分享链接：/#/notes?note=x → /notes?note=x
if (window.location.hash.startsWith('#/')) {
  window.history.replaceState(null, '', window.location.hash.slice(1))
}

// 顶部细进度条：只在异步页面代码还没到位、导航确实要等的时候出现
const setLoading = (on) => document.documentElement.classList.toggle('nav-loading', on)
router.beforeEach((to, from) => {
  if (to.fullPath !== from.fullPath) setLoading(true)
})
router.onError(() => setLoading(false))

// 浏览器标签显示「当前页 · XXJ」，同步 description / OG 等分享元信息
router.afterEach((to) => {
  setLoading(false)
  applyRouteMeta(to)
})

// 预取：鼠标移到导航 / 最近更新上时，或浏览器空闲时，提前把目标页代码拉下来。
// 只预热页面模块本身，不阻塞导航，也不做全屏截图转场，切换过程保持即时。
const loaderAlias = {
  'note-reader': loaders['notes-reader'],
}
const prefetched = new Map()
// 笔记库页面自己异步取清单，这里顺手把清单一起预热
const dataWarmers = {
  'notes-index': () => import('../data/site-manifest.json'),
}
export function prefetchRoute(to) {
  let target
  try {
    target = typeof to === 'string' ? router.resolve(to) : to
  } catch {
    return Promise.resolve()
  }
  const name = target.name || (target.matched[0] && target.matched[0].name)
  const load = name && (loaderAlias[name] || loaders[name])
  if (!load) return Promise.resolve()
  let job = prefetched.get(name)
  if (!job) {
    const tasks = [load()]
    if (dataWarmers[name]) tasks.push(dataWarmers[name]())
    job = Promise.all(tasks).catch(() => {
      prefetched.delete(name)
      return null
    })
    prefetched.set(name, job)
  }
  return job
}

// 首屏稳定后再预热其它页面：等 load 完成再错峰预热，避免和首屏图片/脚本抢带宽；
// 逐页串行，省流模式跳过
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 2500))
function scheduleWarmRoutes() {
  const conn = navigator.connection
  if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ''))) return
  const currentPath = router.currentRoute.value.path
  // 阅读页正在加载/渲染正文时，不预热其它页面，避免多抢一轮带宽
  if (/^\/notes\/[^/]+/.test(currentPath)) return
  setTimeout(() => {
    const path = router.currentRoute.value.path
    const queue = []
    if (!path.startsWith('/notes')) queue.push('/notes')
    if (!path.startsWith('/tools')) queue.push('/tools')
    queue.push('/notes/_prefetch')
    const run = (i) => {
      if (i >= queue.length) return
      prefetchRoute(queue[i]).finally(() => {
        idle(() => run(i + 1))
      })
    }
    idle(() => run(0))
  }, 1400)
}
if (document.readyState === 'complete') scheduleWarmRoutes()
else window.addEventListener('load', scheduleWarmRoutes, { once: true })

export default router