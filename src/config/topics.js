export const TOPICS = [
  {
    slug: 'ai-app',
    label: 'AI 应用开发',
    dir: 'AI 应用开发',
    aliases: ['leejersey'],
    description: 'AI 应用开发、工程化、RAG、MCP 与后端基础',
    order: 1,
  },
  {
    slug: 'kaoyan',
    label: '考研',
    dir: '考研',
    description: '考研复习规划与各科笔记',
    order: 2,
  },
  {
    slug: 'dev',
    label: '开发',
    dir: '开发',
    description: '后端、前端与项目工程实践笔记',
    order: 3,
  },
  {
    slug: 'intern',
    label: '实习',
    dir: '实习',
    description: '实习经历、面试准备与项目记录',
    order: 4,
  },
  {
    slug: 'courses',
    label: '课程与期末',
    dir: '课程',
    description: '大学课程复习与期末整理',
    order: 5,
  },
  {
    slug: 'os',
    label: '操作系统',
    dir: 'czxt',
    description: '操作系统课程实验、概念与复习',
    order: 6,
  },
]

function dirsOf(topic) {
  return [topic?.dir, ...(topic?.aliases || [])].filter(Boolean)
}

export function getTopicBySlug(slug) {
  if (!slug) return null
  return (
    TOPICS.find(
      (t) =>
        t.slug === slug ||
        t.dir === slug ||
        t.label === slug ||
        (t.aliases || []).includes(slug)
    ) || null
  )
}

export function noteInTopic(note, topic) {
  if (!note || !topic) return false
  const rel = String(note.rel || '').replace(/\\/g, '/')
  return dirsOf(topic).some((raw) => {
    const dir = String(raw).replace(/\/+$/, '')
    return rel === dir || rel.startsWith(`${dir}/`)
  })
}

export function findTopicByDir(dir) {
  const d = String(dir || '').replace(/\/+$/, '')
  if (!d) return null
  return (
    TOPICS.find((t) =>
      dirsOf(t).some((raw) => {
        const dirName = String(raw).replace(/\/+$/, '')
        return d === dirName || d.startsWith(`${dirName}/`)
      })
    ) || null
  )
}