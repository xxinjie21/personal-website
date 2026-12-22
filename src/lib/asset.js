export function assetUrl(p) {
  if (!p) return ''
  if (/^(https?:)?\/\//.test(p) || p.startsWith('data:')) return p
  return `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
}