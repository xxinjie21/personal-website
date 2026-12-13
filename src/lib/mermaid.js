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

/**
 * 把正文里的 ```mermaid 代码块换成真图。
 * 语法错误时不炸页面：退回源码展示，并标一句提示。
 */
export async function renderMermaidBlocks(root) {
  if (!root) return
  const codes = Array.from(root.querySelectorAll('pre > code')).filter(isMermaidCode)
  if (!codes.length) return

  const mermaid = await loadMermaid()

  for (const code of codes) {
    const pre = code.parentElement
    if (!pre || pre.dataset.mermaidDone) continue
    pre.dataset.mermaidDone = '1'

    const src = code.textContent || ''
    const holder = document.createElement('div')
    holder.className = 'md-mermaid'
    const id = `mmd-${Date.now().toString(36)}-${seq++}`

    let ok = true
    try {
      await mermaid.parse(src)
    } catch {
      ok = false
    }

    if (!ok) {
      holder.classList.add('md-mermaid-error')
      holder.innerHTML = `<p class="md-mermaid-tip">图表语法有问题，先按源码显示</p><pre><code>${escapeHtml(src)}</code></pre>`
      pre.replaceWith(holder)
      continue
    }

    try {
      const { svg } = await mermaid.render(id, src)
      holder.innerHTML = svg
      const svgEl = holder.querySelector('svg')
      if (svgEl) {
        svgEl.removeAttribute('height')
        svgEl.style.maxWidth = '100%'
        svgEl.style.height = 'auto'
      }
      pre.replaceWith(holder)
    } catch (err) {
      // 渲染阶段失败：清掉 mermaid 临时塞进 body 的节点，退回源码
      document.getElementById(id)?.remove()
      document.getElementById(`d${id}`)?.remove()
      holder.classList.add('md-mermaid-error')
      holder.innerHTML = `<p class="md-mermaid-tip">图表渲染失败，先按源码显示</p><pre><code>${escapeHtml(src)}</code></pre>`
      pre.replaceWith(holder)
      console.warn('[mermaid]', err)
    }
  }
}
