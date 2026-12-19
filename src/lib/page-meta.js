// 页面标题与分享元信息：路由表给默认值，页面组件拿到异步数据后可登记更准确的标题
const SITE = 'XXJ'

// 路由 path → { title, description }：例如自定义页详情从清单里取到页面名后登记
const overrides = new Map()

function upsertMeta(attr, key, content) {
  if (!content) return
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function apply(title, description) {
  const fullTitle = !title || title === SITE ? SITE : `${title} · ${SITE}`
  document.title = fullTitle
  upsertMeta('property', 'og:title', fullTitle)
  upsertMeta('name', 'twitter:title', fullTitle)
  upsertMeta('property', 'og:url', window.location.href)
  if (!description) return
  upsertMeta('name', 'description', description)
  upsertMeta('property', 'og:description', description)
  upsertMeta('name', 'twitter:description', description)
}

// 路由切换（afterEach）：优先用组件登记过的专属标题，没有就用路由默认的
export function applyRouteMeta(to) {
  if (!to || to.path !== window.location.pathname) return
  const meta = to.meta || {}
  const own = overrides.get(to.path)
  apply(own?.title || meta.title, own?.description || meta.description)
}

// 页面组件在清单等异步数据到位后登记专属标题，并立即刷新（当前就在该页面时）
export function registerPageMeta(path, title, description) {
  if (!path || !title) return
  overrides.set(path, { title, description })
  if (path === window.location.pathname) apply(title, description)
}
