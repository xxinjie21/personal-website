import { noteInTopic } from '../config/topics.js'

const PATH_COLLATOR = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })

export function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function noteSearchText(note) {
  return [
    note.title || '',
    note.rel || '',
    ...(note.tags || []),
    ...(note.aliases || []),
  ]
    .join(' ')
    .toLowerCase()
}

export function filterNotes(notes, { topic = null, q = '' } = {}) {
  const kw = String(q || '').trim().toLowerCase()
  const tokens = kw ? kw.split(/\s+/).filter(Boolean) : []
  return notes.filter((n) => {
    if (topic && !noteInTopic(n, topic)) return false
    if (!tokens.length) return true
    const text = noteSearchText(n)
    return tokens.every((t) => text.includes(t))
  })
}

export function comparePaths(a, b) {
  return PATH_COLLATOR.compare(String(a || ''), String(b || ''))
}

// 笔记库默认按目录与文件名顺序排列，和 Obsidian 里的阅读顺序一致
export function sortForIndex(notes) {
  return [...notes].sort((a, b) =>
    PATH_COLLATOR.compare(String(a.rel || ''), String(b.rel || ''))
  )
}

export function sortByRecent(notes) {
  return [...notes].sort((a, b) => {
    const ta = new Date(a.mtime || 0).getTime()
    const tb = new Date(b.mtime || 0).getTime()
    if (tb !== ta) return tb - ta
    return PATH_COLLATOR.compare(String(a.rel || ''), String(b.rel || ''))
  })
}

export function sortForPager(notes) {
  return sortForIndex(notes)
}

export function topicStats(notes, topic) {
  const list = notes.filter((n) => noteInTopic(n, topic))
  const latest = list.reduce((max, n) => {
    const t = new Date(n.mtime || 0).getTime()
    return t > max ? t : max
  }, 0)
  return {
    count: list.length,
    updatedAt: latest ? new Date(latest).toISOString() : '',
  }
}