// Mermaid 图表：按需加载（只有正文里真的出现 ```mermaid 才会下载这块代码）
// 站点是米纸底 + 赭红强调色，图表跟着这套配色走，不要出现默认的蓝紫
let mermaidPromise = null
let seq = 0

const INK = '#3a2e24'
const MUTED = '#7a6252'
const PAPER = '#fffdfa'
const LINE = '#b9a48d'
const ACCENT = '#d9571a'

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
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
        gantt: { useMaxWidth: true, barHeight: 20, barGap: 6 },
        er: { useMaxWidth: true },
        class: { useMaxWidth: true },
        mindmap: { useMaxWidth: true },
        timeline: { useMaxWidth: true },
      })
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
  svg.style.maxWidth = '100%'
}

let resizeBound = false
function bindMermaidResize() {
  if (resizeBound) return
  resizeBound = true
  window.addEventListener(
    'resize',
    () => {
      document.querySelectorAll('.md-mermaid svg').forEach((svg) => {
        const holder = svg.closest('.md-mermaid')
        if (holder) fitMermaid(svg, holder)
      })
    },
    { passive: true }
  )
}

/**
 * 把正文里的 ```mermaid 代码块换成真图。
 * 语法错误时不炸页面：退回源码展示，并标一句提示。
 * 图表库本身 700KB 起，所以先占位，滚到附近（800px 内）才下载 + 渲染：
 * 长文里十几张图不会在首屏把带宽和主线程一次性吃掉。
 */
export async function renderMermaidBlocks(root) {
  if (!root) return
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
    jobs.push({ holder, src: code.textContent || '' })
  }
  if (!jobs.length) return

  // 串行渲染：mermaid.render 并发跑会互相抢临时节点
  let chain = Promise.resolve()
  const queue = (job) => {
    chain = chain.then(() => renderOne(job)).catch((e) => console.warn('[mermaid]', e))
  }

  if (typeof IntersectionObserver === 'undefined') {
    jobs.forEach(queue)
    return chain
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue
        io.unobserve(en.target)
        const job = jobs.find((j) => j.holder === en.target)
        if (job) queue(job)
      }
    },
    { rootMargin: '800px 0px 800px 0px' }
  )
  jobs.forEach((j) => io.observe(j.holder))
  return chain
}

async function renderOne({ holder, src }) {
  if (!holder.isConnected) return
  const mermaid = await loadMermaid()
  const id = `mmd-${Date.now().toString(36)}-${seq++}`

  try {
    await mermaid.parse(src)
  } catch {
    holder.classList.remove('md-mermaid-pending')
    holder.classList.add('md-mermaid-error')
    holder.innerHTML = `<p class="md-mermaid-tip">图表语法有问题，先按源码显示</p><pre><code>${escapeHtml(src)}</code></pre>`
    return
  }

  try {
    const { svg } = await mermaid.render(id, src)
    if (!holder.isConnected) return
    holder.classList.remove('md-mermaid-pending')
    holder.innerHTML = svg
    const svgEl = holder.querySelector('svg')
    if (svgEl) {
      svgEl.removeAttribute('height')
      // 必须先进 DOM 才量得到容器宽度
      fitMermaid(svgEl, holder)
      bindMermaidResize()
    }
  } catch (err) {
    // 渲染阶段失败：清掉 mermaid 临时塞进 body 的节点，退回源码
    document.getElementById(id)?.remove()
    document.getElementById(`d${id}`)?.remove()
    holder.classList.remove('md-mermaid-pending')
    holder.classList.add('md-mermaid-error')
    holder.innerHTML = `<p class="md-mermaid-tip">图表渲染失败，先按源码显示</p><pre><code>${escapeHtml(src)}</code></pre>`
    console.warn('[mermaid]', err)
  }
}
