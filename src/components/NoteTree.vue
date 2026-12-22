<script setup>
// 左侧文件树：按 notes/ 目录层级折叠展示，支持过滤与学习状态点
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import NoteTreeNode from './NoteTreeNode.vue'

const props = defineProps({
  notes: { type: Array, default: () => [] },
  activeSlug: { type: String, default: '' },
  keyword: { type: String, default: '' },
  // 从首页文件夹卡片进来时的目标目录：整条路径展开并滚到它
  focusDir: { type: String, default: '' },
})
const emit = defineEmits(['select', 'update:keyword', 'prefetch'])

// 展开状态只存在内存里：进入笔记库时只展开当前笔记的父级目录，其余全部收起
const expanded = ref(new Set())

// 目标目录整条路径（考研/数学 → 考研、考研/数学）
function chainOf(dir) {
  if (!dir) return null
  const parts = dir.split('/').filter(Boolean)
  if (!parts.length) return null
  const set = new Set()
  parts.forEach((_, i) => set.add(parts.slice(0, i + 1).join('/')))
  return set
}

function topLevelDirs(list) {
  const set = new Set()
  for (const n of list) {
    const parts = n.rel.replace(/\.md$/, '').split('/')
    if (parts.length > 1) set.add(parts[0])
  }
  return set
}

// 没有当前笔记时才退回"顶层分区展开"的默认视图；有则直接只展开它的祖先，首帧就定好
expanded.value = props.focusDir
  ? chainOf(props.focusDir) || new Set()
  : props.activeSlug
    ? ancestorsOf(props.activeSlug) || new Set()
    : topLevelDirs(props.notes)

// 首次定位：只保留当前笔记所在路径（祖先展开，其余全部收起）
// 之后切笔记只补展开祖先，不再动用户手动展开的分区
function ancestorsOf(slug) {
  const note = props.notes.find((n) => n.slug === slug)
  if (!note) return null
  const parts = note.rel.replace(/\.md$/, '').split('/').slice(0, -1)
  const set = new Set()
  parts.forEach((_, i) => set.add(parts.slice(0, i + 1).join('/')))
  return set
}

function focusAncestors(slug) {
  const next = ancestorsOf(slug)
  if (!next) return
  expanded.value = next
}

function expandAncestors(slug) {
  const next = ancestorsOf(slug)
  if (!next || [...next].every((p) => expanded.value.has(p))) return
  expanded.value = new Set([...expanded.value, ...next])
}

function buildTree(list) {
  const root = { name: '', path: '', dirs: new Map(), files: [] }
  for (const note of list) {
    const parts = note.rel.replace(/\.md$/, '').split('/')
    let node = root
    parts.slice(0, -1).forEach((seg, i) => {
      const path = parts.slice(0, i + 1).join('/')
      if (!node.dirs.has(seg)) node.dirs.set(seg, { name: seg, path, dirs: new Map(), files: [] })
      node = node.dirs.get(seg)
    })
    node.files.push(note)
  }
  return root
}

const filtered = computed(() => {
  const kw = props.keyword.trim().toLowerCase()
  if (!kw) return props.notes
  const tokens = kw.split(/\s+/).filter(Boolean)
  return props.notes.filter((n) => {
    const text = [n.title || '', n.rel || '', ...(n.tags || []), ...(n.aliases || [])]
      .join(' ')
      .toLowerCase()
    return tokens.every((t) => text.includes(t))
  })
})

const tree = computed(() => buildTree(filtered.value))

// 过滤时全部展开，避免命中结果藏在折叠目录里
const openPaths = computed(() => {
  if (props.keyword.trim()) return new Proxy({}, { get: () => true })
  const map = {}
  for (const path of expanded.value) map[path] = true
  return map
})

function toggle(path) {
  const s = new Set(expanded.value)
  if (s.has(path)) s.delete(path)
  else s.add(path)
  expanded.value = s
}

// 选中笔记时只展开它的父级目录，其余文件夹收起，并把它滚到树栏中间
const bodyEl = ref(null)

function scrollToActive(smooth = true) {
  const body = bodyEl.value
  const el = body?.querySelector('.file.active')
  if (!body || !el) return
  scrollToEl(el, smooth)
}

// 目标目录那一行滚到树栏中间，让"进了哪个文件夹"一眼看到
function scrollToDir(path, smooth = true) {
  const body = bodyEl.value
  if (!body || !path) return
  const el = [...body.querySelectorAll('.dir')].find((n) => n.title === path)
  if (el) scrollToEl(el, smooth)
}

function scrollToEl(el, smooth) {
  const body = bodyEl.value
  const r = el.getBoundingClientRect()
  const b = body.getBoundingClientRect()
  const top = body.scrollTop + r.top - b.top - (b.height - r.height) / 2
  body.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' })
}

// 进入笔记库的第一次定位才收拢目录，之后只补展开；首帧已有当前笔记就不再收一次
let focusedOnce = Boolean(props.activeSlug)
let scrolledOnce = false

watch(
  () => props.activeSlug,
  async (slug) => {
    if (slug) {
      if (!focusedOnce) {
        focusAncestors(slug)
        focusedOnce = true
      } else {
        expandAncestors(slug)
      }
    }
    await nextTick()
    scrollToActive(scrolledOnce)
    scrolledOnce = true
  },
  { immediate: true }
)

// 目标目录变化（首页点了另一个文件夹）：展开它的路径并滚过去
watch(
  () => props.focusDir,
  async (dir) => {
    const chain = chainOf(dir)
    if (!chain) return
    expanded.value = new Set([...expanded.value, ...chain])
    await nextTick()
    scrollToDir(dir)
  }
)

onMounted(async () => {
  if (!props.focusDir) return
  await nextTick()
  scrollToDir(props.focusDir, false)
})
</script>

<template>
  <aside class="tree">
    <div class="tree-head">
      <span class="eyebrow">笔记库</span>
      <b class="mono">{{ notes.length }}</b>
      <div class="tree-head-actions">
        <slot name="actions" />
      </div>
    </div>
    <div class="tree-search">
      <input
        :value="keyword"
        type="search"
        placeholder="筛选笔记…"
        @input="emit('update:keyword', $event.target.value)"
      />
    </div>
    <div ref="bodyEl" class="tree-body">
      <NoteTreeNode
        :node="tree"
        :open-paths="openPaths"
        :active-slug="activeSlug"
        @toggle="toggle"
        @select="emit('select', $event)"
        @prefetch="emit('prefetch', $event)"
      />
      <p v-if="!notes.length" class="empty">笔记库为空（notes/ 为占位子模块或未拉取）</p>
      <p v-else-if="!filtered.length" class="empty">无匹配结果</p>
    </div>
  </aside>
</template>

<style scoped>
.tree {
  display: flex;
  flex-direction: column;
  background: var(--panel-grad);
  border-right: 1px solid var(--border);
  box-shadow: inset -14px 0 28px -30px rgba(85, 53, 28, 0.35);
  min-height: 0;
  overflow: hidden;
}
.tree-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 14px 10px;
}
.tree-head b {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  background: rgba(126, 84, 46, 0.08);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}
.tree-head-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
}
.tree-search {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
}
.tree-search input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text);
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.2s var(--ease), box-shadow 0.2s var(--ease),
    background 0.2s var(--ease);
}
.tree-search input::placeholder {
  color: var(--muted);
}
.tree-search input:hover {
  border-color: var(--line-strong);
}
.tree-search input:focus {
  background: var(--panel-solid);
  border-color: rgba(217, 87, 26, 0.55);
  box-shadow: 0 0 0 3px rgba(217, 87, 26, 0.1);
}
.tree-body {
  flex: 1;
  overflow-y: auto;
  padding: 10px 6px 24px 4px;
}
.empty {
  padding: 12px;
  color: var(--text-muted);
  font-size: 12px;
}

/* 手机上输入框保持 16px，避免 iOS 聚焦时把页面放大；高度也留够手指点按 */
@media (max-width: 900px) {
  .tree-search input {
    font-size: 16px;
    height: 42px;
  }
  .tree-head b {
    height: 22px;
    font-size: 12px;
  }
}
</style>
