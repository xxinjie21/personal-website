<script setup>
// 首页「知识星盘」：陶瓷核心 + 年轮轨道 + 六张悬浮索引卡
// 索引卡直接用首页真实卷目录与篇数绘制，和站点暖纸 / 暖橙体系一一对应
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  folders: { type: Array, default: () => [] },
})

const el = ref(null)
const SIZE = { w: 512, h: 320 }
const PALETTE = ['#ff7a2f', '#ffb067', '#ffd7b8', '#cf8a63']

// 六张卡的落位：围绕核心错落悬浮，有前后景深
const SLOTS = [
  { x: -2.55, y: 1.35, z: 1.6, ry: 0.26, rz: -0.05, scale: 1.12, phase: 0.2 },
  { x: 2.75, y: 1.55, z: 0.3, ry: -0.28, rz: 0.055, scale: 1.02, phase: 1.4 },
  { x: 3.05, y: -1.15, z: 1.35, ry: -0.34, rz: -0.04, scale: 1.0, phase: 2.7 },
  { x: -2.95, y: -1.55, z: 1.05, ry: 0.3, rz: 0.055, scale: 0.84, phase: 3.9 },
  { x: 0.05, y: -2.75, z: 1.75, ry: -0.06, rz: -0.025, scale: 0.82, phase: 4.8 },
  { x: -0.1, y: 2.85, z: -0.6, ry: 0.1, rz: 0.03, scale: 0.76, phase: 5.6 },
]

let THREE = null
let renderer = null
let scene = null
let camera = null
let group = null
let core = null
let glow = null
let glowMat = null
let rings = []
let cards = []
let threads = []
let raf = 0
let ro = null
let io = null
let disposed = false
let built = false
let running = false
let inView = true
let reduced = false
let ready = ref(false)
let last = 0
let elapsed = 0
let baseX = 0
let baseY = 0

const pointer = { tx: 0, ty: 0, x: 0, y: 0 }
const CAMERA_Z = 24
const FOV = 34

function fontSans(weight, px) {
  return `${weight} ${px}px "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif`
}
function fontSerif(weight, px) {
  return `${weight} ${px}px Georgia, "Songti SC", "SimSun", serif`
}

function fitText(ctx, text, maxWidth, weight, px, family) {
  let size = px
  const build = (s) => (family === 'serif' ? fontSerif(weight, s) : fontSans(weight, s))
  ctx.font = build(size)
  while (ctx.measureText(text).width > maxWidth && size > 20) {
    size -= 2
    ctx.font = build(size)
  }
  return size
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, r)
  } else {
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }
}

function paintCard(rec, data, idx, maxCount) {
  const { ctx, canvas, texture } = rec
  const W = SIZE.w
  const H = SIZE.h
  const accent = data.color || PALETTE[idx % PALETTE.length]
  const count = Number(data.count) || 0
  const pct = Math.max(0, Math.min(1, Number(data.pct) || 0))

  ctx.clearRect(0, 0, W, H)
  // 暖纸底：先铺满整张画布，避免圆角透明处在 3D 卡片上透出黑边
  ctx.fillStyle = '#fbf3e8'
  ctx.fillRect(0, 0, W, H)
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#fffdf8')
  bg.addColorStop(1, '#f7ebdc')
  ctx.fillStyle = bg
  roundRect(ctx, 2, 2, W - 4, H - 4, 26)
  ctx.fill()
  ctx.save()
  roundRect(ctx, 2, 2, W - 4, H - 4, 26)
  ctx.clip()
  // 左侧卷色书脊：和首页目录卡片的色条一一对应
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 14, H)
  ctx.restore()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = 'rgba(86, 56, 36, 0.2)'
  ctx.stroke()
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
  roundRect(ctx, 4, 4, W - 8, H - 8, 24)
  ctx.stroke()

  // 左上角卷号
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#7a6252'
  ctx.font = '600 21px "JetBrains Mono", Consolas, ui-monospace, monospace'
  ctx.fillText(String(data.idx || String(idx + 1).padStart(2, '0')), 42, 54)

  // 右上角卷色圆点
  ctx.beginPath()
  ctx.arc(W - 46, 46, 9, 0, Math.PI * 2)
  ctx.fillStyle = accent
  ctx.fill()
  ctx.beginPath()
  ctx.arc(W - 46, 46, 15, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(86, 56, 36, 0.12)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // 大篇数
  const countText = data.name ? String(count) : '—'
  ctx.font = fontSerif(600, 100)
  ctx.fillStyle = data.name ? '#b34a16' : '#d8c8b6'
  ctx.fillText(countText, 40, 166)
  const cw = ctx.measureText(countText).width
  if (data.name) {
    ctx.font = fontSans(500, 22)
    ctx.fillStyle = '#7a6252'
    ctx.fillText('篇笔记', 40 + cw + 14, 162)
  }

  // 卷名
  ctx.fillStyle = data.name ? '#241a12' : '#b7a696'
  const name = data.name || '读取中'
  fitText(ctx, name, W - 84, 600, 40, 'sans')
  ctx.fillText(name, 42, 234)

  // 底部占比条
  ctx.fillStyle = '#eadccb'
  roundRect(ctx, 42, 278, W - 84, 9, 4.5)
  ctx.fill()
  if (data.name && pct > 0) {
    ctx.fillStyle = accent
    roundRect(ctx, 42, 278, Math.max(20, (W - 84) * pct), 9, 4.5)
    ctx.fill()
  }
  texture.needsUpdate = true

  // 卡片尺寸跟篇数走一点：大卷更靠前、更醒目
  const ratio = maxCount > 0 && count > 0 ? Math.sqrt(count / maxCount) : 0.86
  rec.mesh.scale.setScalar(rec.slot.scale * (0.8 + 0.32 * ratio))
}

function updateCards(list) {
  if (!built) return
  const folders = Array.isArray(list) && list.length ? list : []
  const maxCount = folders.reduce((m, f) => Math.max(m, Number(f.count) || 0), 0)
  cards.forEach((rec, i) => {
    const data = folders[i]
    const visible = !!data
    rec.mesh.visible = visible
    rec.shadow.visible = visible
    if (threads[i]) threads[i].visible = visible
    paintCard(rec, data || { idx: rec.slot.idx }, i, maxCount || 0)
  })
}

watch(
  () => props.folders,
  (list) => updateCards(list),
  { deep: true }
)

function softTexture(kind) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  if (kind === 'glow') {
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128)
    g.addColorStop(0, 'rgba(255, 205, 155, 0.55)')
    g.addColorStop(0.42, 'rgba(240, 150, 90, 0.18)')
    g.addColorStop(1, 'rgba(240, 150, 90, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  } else if (kind === 'shadow') {
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128)
    g.addColorStop(0, 'rgba(84, 48, 22, 0.30)')
    g.addColorStop(0.55, 'rgba(84, 48, 22, 0.12)')
    g.addColorStop(1, 'rgba(84, 48, 22, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  } else {
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128)
    g.addColorStop(0, 'rgba(120, 72, 34, 0.35)')
    g.addColorStop(0.5, 'rgba(120, 72, 34, 0.12)')
    g.addColorStop(1, 'rgba(120, 72, 34, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function build() {
  if (!el.value || disposed) return
  const w = el.value.clientWidth || 1
  const h = el.value.clientHeight || 1

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 100)
  camera.position.set(0, 0, CAMERA_Z)
  camera.lookAt(0, 0, 0)

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x000000, 0)
  el.value.appendChild(renderer.domElement)

  // 灯光：左上来一层暖主光，背面一层轮廓光，让陶瓷核心有体积
  scene.add(new THREE.AmbientLight(0xfff2e4, 1.35))
  const key = new THREE.DirectionalLight(0xffe3c6, 2.2)
  key.position.set(4, 7, 9)
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xffb27a, 0.85)
  fill.position.set(-6, -4, 6)
  scene.add(fill)
  const rim = new THREE.DirectionalLight(0xfffaf2, 1.15)
  rim.position.set(-3, 7, -8)
  scene.add(rim)

  group = new THREE.Group()
  scene.add(group)

  // 背景暖光晕：只叠一层，不铺满屏
  glowMat = new THREE.SpriteMaterial({
    map: softTexture('glow'),
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  glow = new THREE.Sprite(glowMat)
  glow.scale.set(14, 14, 1)
  glow.position.set(0, 0.2, -3)
  group.add(glow)

  // 星盘底部软影，让整组物件有落点
  const floorMat = new THREE.MeshBasicMaterial({
    map: softTexture('floor'),
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.2), floorMat)
  floor.position.set(0, -3.35, -2.4)
  group.add(floor)

  // 核心：一颗暖釉陶瓷珠。用 Phong 高光代替 PBR 材质，观感接近但着色器编译轻得多
  const coreMat = new THREE.MeshPhongMaterial({
    color: '#f5cba6',
    specular: '#fff1df',
    shininess: 58,
    emissive: '#d9571a',
    emissiveIntensity: 0.18,
  })
  core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 20), coreMat)
  group.add(core)

  const haloMat = new THREE.MeshBasicMaterial({
    color: '#c24e16',
    transparent: true,
    opacity: 0.8,
  })
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.018, 6, 96), haloMat)
  halo.rotation.set(1.18, 0.22, 0.3)
  group.add(halo)

  // 年轮轨道：三层倾斜圆环 + 轨道上的小珠
  const ringDefs = [
    { r: 1.55, tube: 0.02, color: '#c84e18', opacity: 0.85, arc: Math.PI * 2, rx: 1.25, ry: 0.15, rz: 0.18, speed: 0.07, beads: 3, bead: 0.055 },
    { r: 2.35, tube: 0.014, color: '#a9774d', opacity: 0.64, arc: Math.PI * 1.72, rx: 1.12, ry: -0.22, rz: -0.32, speed: -0.05, beads: 4, bead: 0.046 },
    { r: 3.15, tube: 0.01, color: '#8c6a52', opacity: 0.44, arc: Math.PI * 1.55, rx: 1.4, ry: 0.28, rz: 0.2, speed: 0.032, beads: 4, bead: 0.04 },
  ]
  const beadGeo = new THREE.SphereGeometry(1, 10, 8)
  ringDefs.forEach((d, ri) => {
    const pivot = new THREE.Group()
    pivot.rotation.set(d.rx, d.ry, d.rz)
    const rot = new THREE.Group()
    pivot.add(rot)
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(d.r, d.tube, 6, 110, d.arc),
      new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: d.opacity })
    )
    rot.add(ring)

    // 小珠沿轨道慢慢绕
    for (let i = 0; i < d.beads; i++) {
      const a = (i / d.beads) * Math.PI * 2 + ri * 0.8
      const bead = new THREE.Mesh(
        beadGeo,
        new THREE.MeshBasicMaterial({
          color: i === 0 ? '#d9571a' : ri === 0 ? '#f2b57f' : '#d8b89c',
          transparent: true,
          opacity: 0.9,
        })
      )
      bead.scale.setScalar(d.bead)
      bead.position.set(Math.cos(a) * d.r, Math.sin(a) * d.r, 0)
      rot.add(bead)
    }

    group.add(pivot)
    rings.push({ rot, base: 0, speed: d.speed })
  })

  // 连接丝：从核心牵向每张索引卡，像根系把知识卷在一起
  const threadMat = new THREE.MeshBasicMaterial({
    color: '#b4784b',
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
  SLOTS.forEach((slot) => {
    const dir = new THREE.Vector2(slot.x, slot.y).normalize()
    const start = new THREE.Vector3(dir.x * 0.66, dir.y * 0.66, 0.02)
    // 终点压到卡片后方较深处，避免细线从卡片前侧穿到卡面上
    const end = new THREE.Vector3(slot.x, slot.y, slot.z - 0.95)
    const mid = start.clone().lerp(end, 0.48)
    mid.x += -dir.y * 0.32
    mid.y += dir.x * 0.32
    mid.z += 0.24
    const curve = new THREE.CatmullRomCurve3([start, mid, end], false, 'catmullrom', 0.5)
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.0085, 4, false), threadMat)
    group.add(tube)
    threads.push(tube)
  })

  // 六张索引卡
  const cardW = 2.9
  const cardH = (cardW * SIZE.h) / SIZE.w
  const cardGeo = new THREE.BoxGeometry(cardW, cardH, 0.065)
  const edgeMat = new THREE.MeshBasicMaterial({ color: '#d9bfa0' })
  const backMat = new THREE.MeshBasicMaterial({ color: '#ead8c2' })
  const backingMat = new THREE.MeshBasicMaterial({ color: '#ecd6ba' })
  const shadowTex = softTexture('shadow')
  const shadowGeo = new THREE.PlaneGeometry(cardW * 1.1, cardH * 1.22)

  SLOTS.forEach((slot, i) => {
    const canvas = document.createElement('canvas')
    canvas.width = SIZE.w
    canvas.height = SIZE.h
    const ctx = canvas.getContext('2d')
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

    const frontMat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    const mesh = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, backMat])
    mesh.position.set(slot.x, slot.y, slot.z)
    mesh.rotation.set(0, slot.ry, slot.rz)
    group.add(mesh)

    // 背后再垫一张暖色纸片，错开一点，像叠放的索引卡
    const backing = new THREE.Mesh(cardGeo, backingMat)
    backing.position.set(-0.06, -0.06, -0.055)
    backing.rotation.z = 0.028
    backing.scale.setScalar(1.022)
    mesh.add(backing)

    // 卡背软影：作为卡片的子层平行贴在背后，随卡片一起浮动，不会盖到卡面
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.38, depthWrite: false })
    )
    shadow.position.set(0.16, -0.18, -0.14)
    mesh.add(shadow)

    cards.push({ mesh, shadow, canvas, ctx, texture, slot })
  })

  // 尺寸自适应：DPR 封顶 2，再按总像素封顶，27 寸大屏不白烧 GPU
  resize()
  built = true
  updateCards(props.folders)

  ro = new ResizeObserver(resize)
  ro.observe(el.value)
  io = new IntersectionObserver(
    ([e]) => {
      inView = e.isIntersecting
      if (inView) start()
      else stop()
    },
    { threshold: 0.01 }
  )
  io.observe(el.value)

  renderOnce()
  ready.value = true
  el.value.classList.add('is-ready')

  if (!reduced) start()
}

function renderOnce() {
  if (renderer && scene && camera) renderer.render(scene, camera)
}

function resize() {
  if (!renderer || !el.value || !group) return
  const w = el.value.clientWidth || 1
  const h = el.value.clientHeight || 1
  if (w < 960) {
    stop()
    return
  }

  // 高分屏最多 1.75 倍，再按总像素封顶，27 寸大屏不白白多烧 GPU
  let dpr = Math.min(window.devicePixelRatio || 1, 1.75)
  const MAX_PX = 3_000_000
  if (w * h * dpr * dpr > MAX_PX) {
    dpr = Math.max(0.85, Math.sqrt(MAX_PX / (w * h)))
  }
  renderer.setPixelRatio(dpr)
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()

  // 把星盘摆到文案右侧；窄屏整体缩一点，避免压到左侧目录
  const visibleH = 2 * Math.tan((FOV * Math.PI) / 360) * CAMERA_Z
  const visibleW = visibleH * camera.aspect
  const frac = w >= 1500 ? 0.69 : w >= 1100 ? 0.68 : 0.74
  baseX = (frac - 0.5) * visibleW
  baseY = 0.08
  const s = w >= 1500 ? 1.18 : w >= 1280 ? 1.12 : w >= 1100 ? 0.88 : 0.78
  group.position.set(baseX, baseY, 0)
  group.scale.setScalar(s)
  renderOnce()
  if (!running && built && !reduced && inView && !document.hidden) start()
}

function tick(now) {
  if (!running) return
  raf = requestAnimationFrame(tick)
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
  last = now
  elapsed += dt
  const t = elapsed

  // 指针缓动：不用每帧都追满，阻尼 3.2/s 更松弛
  const k = Math.min(1, dt * 3.2)
  pointer.x += (pointer.tx - pointer.x) * k
  pointer.y += (pointer.ty - pointer.y) * k

  group.rotation.y = Math.sin(t * 0.2) * 0.04 + pointer.x * 0.26
  group.rotation.x = Math.sin(t * 0.24) * 0.024 + pointer.y * 0.14
  group.position.set(baseX, baseY + Math.sin(t * 0.32) * 0.055, 0)

  for (let i = 0; i < rings.length; i++) {
    rings[i].rot.rotation.z = rings[i].base + t * rings[i].speed
  }

  const pulse = 1 + Math.sin(t * 0.85) * 0.015
  core.scale.setScalar(pulse)
  glowMat.opacity = 0.4 + Math.sin(t * 0.6) * 0.035

  for (let i = 0; i < cards.length; i++) {
    const c = cards[i]
    if (!c.mesh.visible) continue
    const bob = Math.sin(t * 0.55 + c.slot.phase) * 0.055
    c.mesh.position.y = c.slot.y + bob
    c.mesh.rotation.y = c.slot.ry + Math.sin(t * 0.35 + c.slot.phase) * 0.045
  }

  renderer.render(scene, camera)
}

function start() {
  if (running || reduced || !built || !inView || document.hidden || disposed) return
  running = true
  last = performance.now()
  raf = requestAnimationFrame(tick)
}

function stop() {
  running = false
  cancelAnimationFrame(raf)
  raf = 0
}

function onVisibility() {
  if (document.hidden) stop()
  else start()
}

function onPointer(e) {
  if (e.pointerType === 'touch') return
  const vw = window.innerWidth || 1
  const vh = window.innerHeight || 1
  pointer.tx = Math.max(-1, Math.min(1, (e.clientX / vw) * 2 - 1))
  pointer.ty = Math.max(-1, Math.min(1, (e.clientY / vh) * 2 - 1))
}

function onLeave() {
  pointer.tx = 0
  pointer.ty = 0
}

let reduceMq = null

// 组件创建时就和首屏文字并行下载按需打包后的 Three.js，不再等空闲回调那 900ms
const threePromise =
  typeof window !== 'undefined' && window.innerWidth >= 960
    ? import('../lib/three-orrery.js').catch((err) => {
        console.warn('知识星盘加载失败，使用静态占位', err)
        return null
      })
    : null

function init() {
  if (disposed || built) return
  if (window.innerWidth < 960) {
    // 窄屏不加载 WebGL，直接走纯 CSS 占位
    return
  }
  const p =
    threePromise ||
    import('../lib/three-orrery.js').catch((err) => {
      console.warn('知识星盘加载失败，使用静态占位', err)
      return null
    })
  p.then((mod) => {
    if (!mod || disposed || built) return
    THREE = mod
    try {
      build()
      window.addEventListener('pointermove', onPointer, { passive: true })
      document.addEventListener('pointerleave', onLeave, { passive: true })
      window.addEventListener('blur', onLeave, { passive: true })
    } catch (err) {
      console.warn('知识星盘初始化失败，使用静态占位', err)
    }
  })
}

function onReduceChange(e) {
  reduced = e.matches
  if (reduced) {
    stop()
    pointer.tx = pointer.ty = pointer.x = pointer.y = 0
    if (group) {
      group.rotation.set(0, 0, 0)
      group.position.set(baseX, baseY, 0)
    }
    for (const r of rings) r.rot.rotation.z = r.base
    for (const c of cards) {
      c.mesh.position.y = c.slot.y
      c.mesh.rotation.y = c.slot.ry
    }
    renderOnce()
  } else {
    start()
  }
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('resize', resize, { passive: true })
  reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduceMq.addEventListener?.('change', onReduceChange)

  // WebGL 模块已经在并行下载，挂载后立刻构建；窄屏仍只保留 CSS 占位
  init()
})

onBeforeUnmount(() => {
  disposed = true
  stop()
  ro?.disconnect()
  io?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onPointer)
  window.removeEventListener('blur', onLeave)
  document.removeEventListener('pointerleave', onLeave)
  reduceMq?.removeEventListener?.('change', onReduceChange)

  if (scene) {
    const seenGeo = new Set()
    const seenMat = new Set()
    scene.traverse((o) => {
      if (o.geometry && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry)
        o.geometry.dispose()
      }
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
      for (const m of mats) {
        if (seenMat.has(m)) continue
        seenMat.add(m)
        m.map?.dispose()
        m.dispose()
      }
    })
  }
  renderer?.forceContextLoss?.()
  renderer?.dispose()
  renderer?.domElement?.remove()
  renderer = null
  built = false
})
</script>

<template>
  <div ref="el" class="orrery" :class="{ 'is-ready': ready }" aria-hidden="true">
    <!-- 占位：Three 到位前 / 无 WebGL / 小屏时，先用纯 CSS 画出年轮与六张目录卡，不留空白 -->
    <div class="orrery-fallback">
      <div class="fb-rings">
        <i class="f1"></i>
        <i class="f2"></i>
        <i class="f3"></i>
        <b></b>
      </div>
      <div v-if="folders.length" class="fb-cards">
        <div
          v-for="(f, i) in folders.slice(0, 6)"
          :key="f.name"
          class="fc"
          :class="`fc${i}`"
          :style="{ '--c': f.color || PALETTE[i % 4] }"
        >
          <span class="fi">{{ f.idx || String(i + 1).padStart(2, '0') }}</span>
          <strong class="fn">{{ f.name }}</strong>
          <span class="fk"><em>{{ f.count }}</em> 篇</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.orrery {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  pointer-events: none;
}
.orrery :deep(canvas) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 0.28s var(--ease, ease);
}
.orrery.is-ready :deep(canvas) {
  opacity: 1;
}
.orrery-fallback {
  position: absolute;
  left: 68%;
  top: 50%;
  width: min(40vw, 500px);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  opacity: 1;
  transition: opacity 0.22s var(--ease, ease);
}
.orrery.is-ready .orrery-fallback {
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.22s var(--ease, ease), visibility 0s 0.22s;
}
.fb-rings {
  position: absolute;
  inset: 0;
}
.fb-rings i {
  position: absolute;
  border-radius: 50%;
  border: 1px solid rgba(190, 122, 74, 0.22);
}
.fb-rings .f1 {
  inset: 18%;
  border-color: rgba(217, 87, 26, 0.3);
}
.fb-rings .f2 {
  inset: 4%;
  border-color: rgba(160, 112, 76, 0.16);
}
.fb-rings .f3 {
  inset: 34%;
  border-style: dashed;
  border-color: rgba(160, 112, 76, 0.2);
}
.fb-rings b {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle at 35% 32%, #ffe4c8, #e8915a 58%, #c75a22);
  box-shadow: 0 0 40px 14px rgba(217, 87, 26, 0.18);
}
.fb-cards {
  position: absolute;
  inset: 0;
}
.fc {
  position: absolute;
  width: 36%;
  min-width: 118px;
  padding: 10px 12px 11px 16px;
  border-radius: 12px;
  background: linear-gradient(180deg, #fffdf8, #f7ebdc);
  border: 1px solid rgba(86, 56, 36, 0.16);
  box-shadow: 0 12px 26px -14px rgba(86, 48, 22, 0.28), 0 2px 0 rgba(255, 255, 255, 0.8) inset;
  color: #241a12;
  overflow: hidden;
  will-change: transform;
}
.fc::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: var(--c);
}
.fc .fi {
  display: block;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: #7a6252;
  font-family: "JetBrains Mono", Consolas, ui-monospace, monospace;
}
.fc .fn {
  display: block;
  margin-top: 4px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fc .fk {
  display: block;
  margin-top: 3px;
  font-size: 10px;
  color: #7a6252;
}
.fc .fk em {
  font-style: normal;
  font-family: Georgia, "Songti SC", serif;
  font-size: 20px;
  font-weight: 600;
  color: #b34a16;
  margin-right: 2px;
}
.fc0 { left: -28%; top: 13%; transform: rotate(-3deg); }
.fc1 { left: 76%; top: 9%; transform: rotate(2deg); }
.fc2 { left: 84%; top: 60%; transform: rotate(-2.5deg); }
.fc3 { left: -20%; top: 68%; transform: rotate(2.5deg); }
.fc4 { left: 30%; top: 88%; transform: rotate(-1.5deg); }
.fc5 { left: 36%; top: -10%; transform: rotate(2deg) scale(0.92); }

@media (max-width: 1099px) {
  .orrery-fallback {
    left: 74%;
  }
}
@media (max-width: 959px) {
  .orrery {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .orrery :deep(canvas),
  .orrery-fallback {
    transition: none;
  }
}
</style>