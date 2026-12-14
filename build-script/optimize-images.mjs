// 调 build-script/optimize-images.py（需要 Python + Pillow）。
// 环境里没有 Python/Pillow 时不中断构建：写一个空映射兜底，页面自动回退到原 PNG。
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const metaFile = path.join(root, 'src', 'data', 'assets.json')
const script = path.join(root, 'build-script', 'optimize-images.py')

const py = process.platform === 'win32' ? 'python' : 'python3'
const res = spawnSync(py, [script], { cwd: root, stdio: 'inherit' })

const ok = res.status === 0
if (!ok) {
  console.warn('[optimize] 图片优化未执行（缺 Python/Pillow 或转码失败），本次回退原图')
  // 只有从来没生成过映射时才写空，避免把上次的成果覆盖掉
  if (!fs.existsSync(metaFile)) {
    fs.mkdirSync(path.dirname(metaFile), { recursive: true })
    fs.writeFileSync(metaFile, '{}\n', 'utf8')
  }
}
process.exit(0)
