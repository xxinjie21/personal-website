import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 自定义页源码放在仓库根的 custom-pages/，Vite dev 会把 /custom-pages/xxx 按 .html 回落直接吐出源文件，
// 于是前端旧路由 /custom-pages/<slug> 被抢占。这里在 dev 里把这类请求改写回 SPA 入口。
// 新工具页的公开地址是 /tools，不再是 /custom-pages；静态副本仍由 parse 输出到 public/pagedocs/。
const spaFallbackForRoutes = {
  name: 'spa-route-guard',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const url = req.url || ''
      if (
        (url === '/custom-pages' || url.startsWith('/custom-pages/')) &&
        !url.endsWith('.html')
      ) {
        req.url = '/'
      }
      next()
    })
  },
}

function normBase() {
  const b = process.env.VITE_BASE || '/'
  return b.endsWith('/') ? b : `${b}/`
}

function normalizeId(id) {
  return String(id || '').replace(/\\/g, '/')
}

function findChunk(bundle, { names = [], facadeEnds = [] } = {}) {
  return Object.values(bundle).find((item) => {
    if (item.type !== 'chunk') return false
    if (names.includes(item.name)) return true
    const id = normalizeId(item.facadeModuleId)
    return facadeEnds.some((tail) => id.endsWith(tail))
  })
}

// 收集一个 chunk 在静态 import 闭包里需要的全部 JS 与 CSS（不含 dynamicImports）
function collectClosure(bundle, fileName, out = { js: [], css: [] }, seen = new Set()) {
  if (!fileName || seen.has(fileName)) return out
  const item = bundle[fileName]
  if (!item) return out
  seen.add(fileName)
  if (item.type === 'chunk') {
    out.js.push(fileName)
    for (const css of item.viteMetadata?.importedCss || []) {
      if (seen.has(css)) continue
      seen.add(css)
      out.css.push(css)
    }
    for (const dep of item.imports || []) collectClosure(bundle, dep, out, seen)
  } else if (item.type === 'asset' && fileName.endsWith('.css')) {
    out.css.push(fileName)
  }
  return out
}

function toUrls(base, files) {
  return [...new Set(files)].map((f) => `${base}${f.replace(/^\/+/, '')}`)
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 按当前地址提前预热阅读页/笔记库所需的分包，避免在慢网络下串行等两三秒。
// 注意：入口脚本保持外链。若把它内联进 HTML，动态分包（如 NotFoundView）静态 import 入口 chunk 时
// 会以另一个 URL 再执行一次入口代码，导致 Vue 应用被二次挂载而白屏。
function routePreloadPlugin() {
  return {
    name: 'xxj-route-preload-inline-entry',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle
        if (!bundle) return html
        const base = normBase()

        const readerTargets = [
          findChunk(bundle, { names: ['NotesView'], facadeEnds: ['/src/views/NotesView.vue'] }),
          findChunk(bundle, { names: ['site-manifest'] }),
          findChunk(bundle, { names: ['markdown'], facadeEnds: ['/src/lib/markdown.js'] }),
        ]
        const reader = { js: [], css: [] }
        for (const target of readerTargets) {
          if (target) collectClosure(bundle, target.fileName, reader)
        }
        const readerJs = toUrls(base, reader.js)
        const readerCss = toUrls(base, reader.css)

        const indexTargets = [
          findChunk(bundle, { names: ['NotesIndexView'], facadeEnds: ['/src/views/NotesIndexView.vue'] }),
          findChunk(bundle, { names: ['site-manifest'] }),
        ]
        const notesIndex = { js: [], css: [] }
        for (const target of indexTargets) {
          if (target) collectClosure(bundle, target.fileName, notesIndex)
        }
        const indexJs = toUrls(base, notesIndex.js)
        const indexCss = toUrls(base, notesIndex.css)

        const preload = `<script>(function(){try{var p=location.pathname,js,css;if(/\\/notes\\/[^/]+/.test(p)){js=${JSON.stringify(readerJs)};css=${JSON.stringify(readerCss)}}else if(/\\/notes\\/?$/.test(p)){js=${JSON.stringify(indexJs)};css=${JSON.stringify(indexCss)}}else{return}var has=function(h){var u=new URL(h,location.href).href;return Array.prototype.some.call(document.querySelectorAll('link'),function(l){return l.href===u})};css.forEach(function(h){if(has(h))return;var l=document.createElement('link');l.rel='stylesheet';l.href=h;document.head.appendChild(l)});js.forEach(function(h){if(has(h))return;var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='anonymous';l.href=h;document.head.appendChild(l)})}catch(e){}})();</script>`

        return html.replace('</head>', `${preload}\n</head>`)
      },
    },
  }
}

// 生成 Service Worker：首次访问后把站点壳和读过的文档/资源缓存在本机，
// 之后打开文档、刷新或再次访问直接命中本地缓存，不再受 GitHub Pages 慢网络影响。
function serviceWorkerPlugin() {
  return {
    name: 'xxj-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = new Set(['./index.html'])

      const addClosure = (chunk) => {
        if (!chunk) return
        const out = collectClosure(bundle, chunk.fileName, { js: [], css: [] })
        for (const f of [...out.js, ...out.css]) {
          if (f && f !== 'sw.js' && !f.endsWith('.map')) files.add(`./${f.replace(/^\/+/, '')}`)
        }
      }

      const entry = Object.values(bundle).find((item) => item.type === 'chunk' && item.isEntry)
      addClosure(entry)

      const precache = [...files]
      const version = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 10)

      const sw = `/* 自动生成，请勿手改；源逻辑在 vite.config.js 的 serviceWorkerPlugin */
const VERSION = ${JSON.stringify(version)}
const PRECACHE = ${JSON.stringify(precache)}
const CORE_CACHE = 'xxj-core-v1'
const RUNTIME_CACHE = 'xxj-runtime-v1'
const SCOPE = new URL(self.registration.scope)
const BASE_PATH = SCOPE.pathname.endsWith('/') ? SCOPE.pathname : SCOPE.pathname + '/'
const INDEX_URL = new URL('./index.html', SCOPE.href).href
const ASSET_RE = /\\.(?:js|css|json|woff2?|ttf|webp|png|jpe?g|gif|svg|avif)$/i

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE)
    // 已在本机缓存或 HTTP 缓存里的文件直接复用，不再用 cache: 'reload' 重新下载，
    // 避免安装 Service Worker 时在慢网络下把带宽占满、拖慢紧接着打开的文档。
    await Promise.all(PRECACHE.map(async (p) => {
      try {
        const url = new URL(p, SCOPE.href).href
        const existing = await cache.match(url)
        if (p !== './index.html') {
          if (existing) return
          const res = await fetch(url)
          if (res && res.ok) await cache.put(url, res)
          return
        }
        // 首次安装时 index.html 刚被页面加载过，直接复用 HTTP 缓存；版本更新时用 no-cache 向服务器校验拿新版本
        const res = existing ? await fetch(new Request(url, { cache: 'no-cache' })) : await fetch(url)
        if (res && res.ok) await cache.put(url, res)
      } catch (e) {}
    }))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'CACHE_URLS' || !Array.isArray(data.urls)) return
  event.waitUntil((async () => {
    const cache = await caches.open(RUNTIME_CACHE)
    const core = await caches.open(CORE_CACHE)
    await Promise.all(data.urls.map(async (raw) => {
      try {
        const url = new URL(raw)
        if (url.origin !== SCOPE.origin || !url.pathname.startsWith(BASE_PATH) || !ASSET_RE.test(url.pathname)) return
        if (await cache.match(url.href)) return
        if (await core.match(url.href)) return
        const res = await fetch(url.href)
        if (res && res.ok) await cache.put(url.href, res)
      } catch (e) {}
    }))
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  let url
  try {
    url = new URL(req.url)
  } catch (e) {
    return
  }
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(BASE_PATH)) return

  // 页面导航：直接返回本机缓存的入口 HTML；新版本由新的 Service Worker 在后台更新
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CORE_CACHE)
      const hit = await cache.match(INDEX_URL)
      if (hit) return hit
      try {
        return await fetch(req)
      } catch (e) {
        return Response.error()
      }
    })())
    return
  }

  if (!ASSET_RE.test(url.pathname)) return
  event.respondWith((async () => {
    const runtime = await caches.open(RUNTIME_CACHE)
    const core = await caches.open(CORE_CACHE)
    const hit = (await runtime.match(req)) || (await core.match(req))
    if (hit) return hit
    try {
      const res = await fetch(req)
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone()
        runtime.put(req, copy).catch(() => {})
      }
      return res
    } catch (e) {
      const fallback = (await runtime.match(req)) || (await core.match(req))
      if (fallback) return fallback
      throw e
    }
  })())
})
`

      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw })
    },
  }
}

// 纯静态托管；Pages 子路径部署时用 VITE_BASE=/personal-website/ 覆盖
export default defineConfig({
  plugins: [vue(), spaFallbackForRoutes, routePreloadPlugin(), serviceWorkerPlugin()],
  base: process.env.VITE_BASE || '/',
  // 正文 Worker 用模块格式，才能在 Worker 内按需动态加载 KaTeX
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['vue', 'vue-router'],
        },
      },
    },
  },
})