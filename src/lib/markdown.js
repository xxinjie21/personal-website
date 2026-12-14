// Markdown 渲染：marked + KaTeX，支持 Obsidian 语法（[[双链]]、![[图片]]、$公式$）
import { Marked } from 'marked'
import katex from 'katex'
import { slugifyHeading } from './slug.js'
import assetsMeta from '../data/assets.json'

export { slugifyHeading } from './slug.js'

const ASSET_BASE = `${import.meta.env.BASE_URL || './'}notes-assets/`.replace(/([^:]\/)\/+/g, '$1')
const OPT_BASE = `${import.meta.env.BASE_URL || './'}notes-assets-opt/`.replace(/([^:]\/)\/+/g, '$1')
// 正文列最大 760px，窄屏占满视口；用于让浏览器在两档 WebP 里挑合适的
const IMG_SIZES = '(max-width: 860px) calc(100vw - 48px), 760px'

// 优先用 WebP 变体（体积约为原 PNG 的 1/5），缺失时回退原图
function pickWebp(name) {
  const meta = assetsMeta && assetsMeta[name]
  if (!meta || !Array.isArray(meta.set) || !meta.set.length) return null
  const list = meta.set
  const best = list[list.length - 1]
  return {
    src: `${OPT_BASE}${encodeURIComponent(best[0])}`,
    srcset: list.map(([f, w]) => `${OPT_BASE}${encodeURIComponent(f)} ${w}w`).join(', '),
    w: meta.w,
    h: meta.h,
  }
}

// 记下原始宽高，浏览器提前按比例占位，避免图片到位时页面跳动
function dimAttrs(name) {
  const meta = assetsMeta && assetsMeta[name]
  return meta && meta.w && meta.h ? ` width="${meta.w}" height="${meta.h}"` : ''
}

function imgTag(name, fallbackSrc, alt) {
  const pick = pickWebp(name)
  if (pick) {
    return `<img class="md-img" src="${esc(pick.src)}" srcset="${esc(pick.srcset)}" sizes="${IMG_SIZES}" width="${pick.w}" height="${pick.h}" alt="${esc(alt)}" loading="lazy" decoding="async" data-alt="${esc(alt)}">`
  }
  return `<img class="md-img" src="${esc(fallbackSrc)}"${dimAttrs(name)} alt="${esc(alt)}" loading="lazy" decoding="async" data-alt="${esc(alt)}">`
}

function esc(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function renderMath(tex, display) {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'html' })
  } catch {
    return `<span class="math-error">${esc(tex)}</span>`
  }
}

const extensions = {
  wikiImage: {
    name: 'wikiImage',
    level: 'inline',
    start(src) {
      const i = src.indexOf('![[')
      return i < 0 ? undefined : i
    },
    tokenizer(src) {
      const m = src.match(/^!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/)
      if (!m) return
      const name = m[1].trim().split(/[\\/]/).pop()
      return {
        type: 'wikiImage',
        raw: m[0],
        name,
        alt: (m[2] || name).trim(),
        href: `${ASSET_BASE}${encodeURIComponent(name).replace(/%2F/g, '/')}`,
      }
    },
    renderer(token) {
      return `<figure class="md-figure">${imgTag(token.name, token.href, token.alt)}</figure>`
    },
  },
  wikiLink: {
    name: 'wikiLink',
    level: 'inline',
    start(src) {
      const i = src.indexOf('[[')
      return i < 0 ? undefined : i
    },
    tokenizer(src) {
      const m = src.match(/^\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/)
      if (!m) return
      const target = m[1].trim()
      return {
        type: 'wikiLink',
        raw: m[0],
        target,
        label: (m[2] || target.split(/[\\/]/).pop()).trim(),
      }
    },
    renderer(token) {
      return `<a class="wiki-link" data-target="${esc(token.target)}" href="javascript:void(0)">${esc(token.label)}</a>`
    },
  },
  mathBlock: {
    name: 'mathBlock',
    level: 'block',
    start(src) {
      const i = src.indexOf('$$')
      return i < 0 ? undefined : i
    },
    tokenizer(src) {
      const m = src.match(/^\$\$([\s\S]+?)\$\$/)
      if (!m) return
      return { type: 'mathBlock', raw: m[0], tex: m[1].trim() }
    },
    renderer(token) {
      return `<div class="md-math-block">${renderMath(token.tex, true)}</div>`
    },
  },
  mathInline: {
    name: 'mathInline',
    level: 'inline',
    start(src) {
      const i = src.indexOf('$')
      return i < 0 ? undefined : i
    },
    tokenizer(src) {
      const m = src.match(/^\$([^\n$]+?)\$/)
      if (!m) return
      return { type: 'mathInline', raw: m[0], tex: m[1].trim() }
    },
    renderer(token) {
      return renderMath(token.tex, false)
    },
  },
}

const marked = new Marked({ gfm: true, breaks: false })
marked.use({ extensions: Object.values(extensions) })

const headingCounters = new Map()
const baseRenderer = new marked.Renderer
const headingRenderer = new marked.Renderer()
headingRenderer.heading = function (token) {
  // marked v9+ 传入的是 token 对象，而不是 (text, level)
  const depth = token.depth || 1
  const inline = token.tokens && this.parser ? this.parser.parseInline(token.tokens) : String(token.text || token)
  const plain = inline.replace(/<[^>]+>/g, '')
  const base = slugifyHeading(plain)
  const n = (headingCounters.get(base) || 0) + 1
  headingCounters.set(base, n)
  const id = n === 1 ? base : `${base}-${n}`
  return `<h${depth} id="${id}" class="md-heading">${inline}</h${depth}>`
}
headingRenderer.link = function (token) {
  // marked v9+ 传 token 对象：href / title 直接在 token 上，链接文字要自己解析 tokens
  const href = token.href || ''
  const title = token.title
  const text =
    token.tokens && this.parser ? this.parser.parseInline(token.tokens) : esc(token.text || '')
  const isExternal = /^https?:/i.test(href)
  const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : ''
  return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${attrs}>${text}</a>`
}
headingRenderer.image = function (token) {
  // marked v9+ 传 token 对象；相对路径统一指向 notes-assets/
  const href = token.href || ''
  const alt = token.text || ''
  const name = href.split(/[\\/]/).pop()
  const src = /^(https?:|data:|\/)/i.test(href) ? href : `${ASSET_BASE}${encodeURIComponent(name)}`
  return `<figure class="md-figure">${imgTag(name, src, alt)}<figcaption>${esc(alt)}</figcaption></figure>`
}
marked.use({ renderer: headingRenderer })

export function renderMarkdown(src = '') {
  headingCounters.clear()
  // 去掉 Obsidian 注释 %%...%%
  const cleaned = src.replace(/%%[\s\S]*?%%/g, '')
  return marked.parse(cleaned)
}

// 给代码块与表格加上复制按钮 / 横向滚动包装
export function enhanceRendered(container) {
  if (!container) return
  container.querySelectorAll('pre').forEach((pre) => {
    if (pre.querySelector('.code-copy')) return
    const btn = document.createElement('button')
    btn.className = 'code-copy'
    btn.type = 'button'
    btn.textContent = '复制'
    btn.addEventListener('click', async () => {
      const code = pre.querySelector('code')?.textContent || pre.textContent || ''
      try {
        await navigator.clipboard.writeText(code)
        btn.textContent = '已复制'
      } catch {
        btn.textContent = '复制失败'
      }
      setTimeout(() => (btn.textContent = '复制'), 1500)
    })
    pre.appendChild(btn)
  })
  container.querySelectorAll('table').forEach((table) => {
    if (table.parentElement?.classList.contains('table-wrap')) return
    const wrap = document.createElement('div')
    wrap.className = 'table-wrap'
    table.parentElement.insertBefore(wrap, table)
    wrap.appendChild(table)
  })

  // 图片进视口再淡入：长文里滚动到哪张，哪张才浮现
  const io =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((en) => {
              if (!en.isIntersecting) return
              en.target.classList.add('img-in')
              io.unobserve(en.target)
            })
          },
          // 提前 900px 就开始淡入：图还没到眼前就已经解码好，滚过去不会先白一块
          { rootMargin: '900px 0px 900px 0px', threshold: 0 }
        )
      : null
  container.querySelectorAll('.md-img').forEach((img) => {
    if (img.dataset.revealBound) return
    img.dataset.revealBound = '1'
    if (!io || img.complete) {
      img.classList.add('img-in')
      return
    }
    img.classList.add('img-await')
    io.observe(img)
  })
}

export function extractTags(text = '') {
  const out = new Set()
  for (const m of text.matchAll(/(^|[\s>])#([A-Za-z0-9一-龥_/-]+)/g)) out.add(m[2])
  return [...out]
}
