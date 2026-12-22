export const TOOL_META = {
  'kaoyan-english-words-sentences': {
    order: 1,
    description: '按单元背单词、拆解长难句',
    tags: ['学习工具', '英语'],
    preview: 'images/tools/kaoyan-english.webp',
  },
}

export function getToolMeta(slug) {
  return (
    TOOL_META[slug] || {
      order: 99,
      description: '',
      tags: [],
      preview: '',
    }
  )
}