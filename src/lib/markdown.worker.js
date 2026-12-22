// 长文 Markdown 渲染放到 Web Worker：31 万字的笔记在主线程要跑好几秒，
// 期间页面完全点不动（骨架、滚动、切标签都停住）。放到线程外，主线程继续响应。
import { renderMarkdown } from './markdown.js'

self.onmessage = async (e) => {
  const { id, content } = e.data || {}
  try {
    const html = await renderMarkdown(content || '')
    self.postMessage({ id, html })
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) })
  }
}