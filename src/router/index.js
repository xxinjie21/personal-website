import { createRouter, createWebHistory } from 'vue-router'
import { applyRouteMeta } from '../lib/page-meta'

// 页面按需加载：首页的 three.js 不再跟着首屏一起下载，进哪个页面才拉哪个页面的代码
const loaders = {
  home: () => import('../views/HomeView.vue'),
  notes: () => import('../views/NotesView.vue'),
  'custom-pages': () => import('../views/CustomPagesView.vue'),
  'not-found': () => import('../views/NotFoundView.vue'),
}

const routes = [
  {
    path: '/',
    name: 'home',
    component: loaders.home,
    meta: {
      title: 'XXJ',
      description: 'XXJ 的个人知识站点：Obsidian 笔记阅读、章节大纲与自制小工具。',
    },
  },
  {
    path: '/notes',
    name: 'notes',
    component: loaders.notes,
    meta: {
      title: '笔记库',
      description: 'XXJ 的 Obsidian 笔记库，支持目录、多标签阅读与章节大纲。',
    },
  },
  {
    path: '/custom-pages/:page?',
    name: 'custom-pages',
    component: loaders['custom-pages'],
    meta: {
      title: '自定义页',
      description: 'XXJ 的自定义页面：把常用的小工具收在一处，打开即用。',
    },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: loaders['not-found'],
    meta: {
      title: '页面不存在',
      description: 'XXJ 的个人知识站点：没有找到这个页面。',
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

// 预取：鼠标移到导航上 / 浏览器空闲时先把目标页的代码拉下来，
// 真正点进去时模块已在内存里，切换不再等网络
const prefetched = new Set()
// 页面里还有按需加载的大模块（KaTeX + marked），跟着页面一起预热
const warmers = {
  notes: () => import('../components/NoteReader.vue'),
}
export function prefetchRoute(to) {
  const target = typeof to === 'string' ? router.resolve(to) : to
  const name = target.name || (target.matched[0] && target.matched[0].name)
  const load = name && loaders[name]
  if (!load || prefetched.has(name)) return Promise.resolve()
  prefetched.add(name)
  return load()
    .then(() => (warmers[name] ? warmers[name]() : null))
    .catch(() => {
      prefetched.delete(name)
    })
}

// 页面转场：用 View Transitions 让旧页淡出、新页上浮，替掉原来 out-in 的空白间隔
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
        // 先等目标页代码到位，再开始转场：旧页面在等待期间仍可交互，不会僵在那里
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

  // 浏览器后退 / 前进走的是 popstate，不经过 push/replace：这里补一次转场，
  // 先抓旧页快照，等 Vue 渲染完新页面（下一个任务）再抓新页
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

// 首屏稳定 + 星盘画完后再预热其它页面：别在首屏就跟 Three.js 抢网络和主线程
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 2500))
setTimeout(() => {
  idle(() => {
    // 自定义页在 iframe 里加载独立文档，别在它访问期间再拉笔记库的大块代码抢带宽；
    // 按回调真正执行时的路由判断，也覆盖「停留期间切到自定义页」的情况
    if (router.currentRoute.value.path.startsWith('/custom-pages')) return
    prefetchRoute('/notes')
    prefetchRoute('/custom-pages')
  })
}, 1800)

export default router
