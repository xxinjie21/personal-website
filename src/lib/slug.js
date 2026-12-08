// 标题转锚点：单独放一个小文件，让大纲计算不必把 KaTeX / marked 一起拉下来
export function slugifyHeading(text) {
  return text
    .toLowerCase()
    .replace(/[`*_~$]/g, '')
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'section'
}
