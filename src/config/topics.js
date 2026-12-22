// 专题不是固定配置：按公开笔记 rel 的最外层文件夹自动生成
// 专题名就是文件夹名，专题内容就是该文件夹下的全部笔记
const COLLATOR = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })

export function topicDirOf(note) {
  const rel = String(note?.rel || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
  const i = rel.indexOf('/')
  return i > 0 ? rel.slice(0, i) : ''
}

export function buildTopics(notes) {
  const map = new Map()

  for (const note of notes || []) {
    const rel = String(note?.rel || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
    const dir = topicDirOf(note)
    if (!dir) continue

    let topic = map.get(dir)
    if (!topic) {
      topic = {
        slug: dir,
        label: dir,
        dir,
        description: '',
        count: 0,
        updatedAt: '',
        subdirs: new Set(),
      }
      map.set(dir, topic)
    }

    topic.count += 1
    const t = new Date(note.mtime || 0).getTime()
    if (t && (!topic.updatedAt || t > new Date(topic.updatedAt).getTime())) {
      topic.updatedAt = new Date(t).toISOString()
    }
    const rest = rel.slice(dir.length + 1)
    const slash = rest.indexOf('/')
    if (slash > 0) topic.subdirs.add(rest.slice(0, slash))
  }

  return [...map.values()]
    .map((topic) => {
      const subs = [...topic.subdirs].sort((a, b) => COLLATOR.compare(a, b))
      delete topic.subdirs
      if (subs.length >= 2) {
        topic.description = subs.slice(0, 3).join(' · ') + (subs.length > 3 ? ' 等' : '')
      } else {
        topic.description = '收录该文件夹下的全部公开笔记。'
      }
      return topic
    })
    .sort((a, b) => b.count - a.count || COLLATOR.compare(a.label, b.label))
}

export function noteInTopic(note, topic) {
  if (!note || !topic) return false
  const rel = String(note.rel || '').replace(/\\/g, '/').replace(/^\/+/, '')
  const dir = String(topic.dir || topic.label || '').replace(/\/+$/, '')
  if (!dir) return false
  return rel === dir || rel.startsWith(`${dir}/`)
}