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

// 浏览器标签显示「当前页 · XXJ」，同步 description / OG 等分享元信息
router.afterEach((to) => {
  applyRouteMeta(to)
})

// 预取：鼠标移到导航上 / 浏览器空闲时先把目标页的代码拉下来
const prefetched = new Set()
// 阅读页还依赖按需加载的正文渲染器（KaTeX + marked）
const warmers = {
  'notes-reader': () => import('../components/NoteReader.vue'),
}
export function prefetchRoute(to) {
  const target = typeof to === 'string' ? router.resolve(to) : to
  const name = target.name || (target.matched[0] && target.matched[0].name)
  const load = name && loaders[name]
  if (!load) return Promise.resolve()
  if (prefetched.has(name)) return warmers[name] ? Promise.resolve(warmers[name]()) : Promise.resolve()
  prefetched.add(name)
  return load()
    .then(() => (warmers[name] ? warmers[name]() : null))
    .catch(() => {
      prefetched.delete(name)
    })
}

// 页面转场：用 View Transitions 让旧页淡出、新页上浮
// 浏览器不支持时不做转场，直接切换
const canViewTransition = typeof document.startViewTransition === 'function'

if (canViewTransition) {
  let running = false
  const setLoading = (on) => document.documentElement.classList.toggle('nav-loading', on)
  for (const method of ['push', 'replace']) {
    const original = router[method].bind(router)
    router[method] = async (to, ...rest) => {
      const target = router.resolve(to)
      // 只有换页面才转场，同一个页面里换笔记直接切
      if (running || target.path === router.currentRoute.value.path) return original(to, ...rest)
      running = true
      setLoading(true)
      try {
        // 先等目标页代码到位，再开始转场：旧页面在等待期间仍可交互
        await prefetchRoute(target)
        setLoading(false)
        const vt = document.startViewTransition(() => original(to, ...rest))
        await vt.finished.catch(() => {})
      } finally {
        running = false
        setLoading(false)
      }
    }
  }

  // 浏览器后退 / 前进走的是 popstate，不经过 push/replace：这里补一次转场
  window.addEventListener('popstate', () => {
    if (running) return
    running = true
    try {
      const vt = document.startViewTransition(
        () => new Promise((resolve) => setTimeout(resolve, 0))
      )
      vt.finished.finally(() => {
        running = false
      })
    } catch (e) {
      running = false
    }
  }, true)
}

// 首屏稳定后再预热其它页面：别在首屏就跟首屏图片、脚本抢网络和主线程
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 2500))
setTimeout(() => {
  idle(() => {
    const path = router.currentRoute.value.path
    if (path.startsWith('/tools')) return
    prefetchRoute('/notes')
    prefetchRoute('/tools')
  })
}, 1800)

export default router