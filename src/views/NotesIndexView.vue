<script setup>
// 笔记库：编译后的一级索引页，支持专题筛选、搜索、排序与分页
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { buildTopics, noteInTopic } from '../config/topics.js'
import { registerPageMeta } from '../lib/page-meta.js'
import { prefetchRoute } from '../router/index.js'
import {
  comparePaths,
  filterNotes,
  formatDate,
  sortForIndex,
} from '../lib/notes.js'

const route = useRoute()
const router = useRouter()

function prefetchReader() {
  prefetchRoute('/notes/_prefetch')
}

const manifest = ref(null)
const ready = computed(() => Boolean(manifest.value))
const notes = computed(() => manifest.value?.notes || [])
const loading = ref(true)

function stringQuery(v) {
  return typeof v === 'string' ? v : ''
}

const topicSlug = computed(() => stringQuery(route.query.topic))
const topics = computed(() => buildTopics(notes.value))
const topic = computed(() => topics.value.find((t) => t.slug === topicSlug.value) || null)

const q = ref(stringQuery(route.query.q))
const sort = ref(stringQuery(route.query.sort) === 'relevance' ? 'relevance' : 'order')
const collapsed = ref(new Set())

const searchInput = ref(null)
let debounceId = null

const topicOptions = computed(() => topics.value)

const filtered = computed(() => filterNotes(notes.value, { topic: topic.value, q: q.value }))

function relevanceScore(note, tokens) {
  if (!tokens.length) return 0
  const title = String(note.title || '').toLowerCase()
  const tags = (note.tags || []).join(' ').toLowerCase()
  const rel = String(note.rel || '').toLowerCase()
  let score = 0
  tokens.forEach((t) => {
    if (title === t) score += 12
    else if (title.startsWith(t)) score += 9
    else if (title.includes(t)) score += 7
    if (tags.includes(t)) score += 4
    if (rel.includes(t)) score += 2
  })
  return score
}

const sorted = computed(() => {
  const list = filtered.value
  if (q.value.trim() && sort.value === 'relevance') {
    const tokens = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return [...list].sort((a, b) => {
      const d = relevanceScore(b, tokens) - relevanceScore(a, tokens)
      if (d !== 0) return d
      const ta = new Date(a.mtime || 0).getTime()
      const tb = new Date(b.mtime || 0).getTime()
      if (tb !== ta) return tb - ta
      return comparePaths(a.rel, b.rel)
    })
  }
  return sortForIndex(list)
})

// 按真实目录结构建树：同一文件夹内先子文件夹、后直属文件，均保持当前排序
function buildFolderTree(list) {
  const virtualRoot = { childrenMap: new Map(), notes: [] }
  for (const note of list) {
    const rel = String(note.rel || '').replace(/\\/g, '/')
    const dirs = rel.split('/').filter(Boolean).slice(0, -1)
    let cursor = virtualRoot
    let path = ''
    for (const name of dirs) {
      path = path ? `${path}/${name}` : name
      let child = cursor.childrenMap.get(name)
      if (!child) {
        child = { name, path, childrenMap: new Map(), notes: [] }
        cursor.childrenMap.set(name, child)
      }
      cursor = child
    }
    cursor.notes.push(note)
  }

  const finalize = (node, depth) => {
    const children = [...node.childrenMap.values()]
      .map((child) => finalize(child, depth + 1))
      .sort((a, b) => comparePaths(a.name, b.name))
    const total = node.notes.length + children.reduce((sum, child) => sum + child.total, 0)
    return { name: node.name, path: node.path, depth, children, notes: node.notes, total }
  }

  const roots = [...virtualRoot.childrenMap.values()]
    .map((child) => finalize(child, 0))
    .sort((a, b) => comparePaths(a.name, b.name))
  if (virtualRoot.notes.length) {
    roots.push({
      name: '未分类',
      path: '__uncategorized__',
      depth: 0,
      children: [],
      notes: virtualRoot.notes,
      total: virtualRoot.notes.length,
    })
  }
  return roots
}

const folderTree = computed(() => buildFolderTree(sorted.value))
const folderCount = computed(() => {
  let count = 0
  const walk = (node) => {
    count += 1
    node.children.forEach(walk)
  }
  folderTree.value.forEach(walk)
  return count
})
const allFolderPaths = computed(() => {
  const paths = []
  const walk = (node) => {
    paths.push(node.path)
    node.children.forEach(walk)
  }
  folderTree.value.forEach(walk)
  return paths
})
const anyCollapsed = computed(() => collapsed.value.size > 0)

function collapseSubtree(node, set) {
  node.children.forEach((child) => {
    set.add(child.path)
    collapseSubtree(child, set)
  })
}

// 默认态：全部视图默认收起所有专题；选中专题时展开专题根目录，只展示二级文件夹
function defaultCollapsedSet() {
  const next = new Set(allFolderPaths.value)
  if (q.value.trim()) return new Set()
  if (topicSlug.value) {
    const root = folderTree.value[0]
    if (root) next.delete(root.path)
  }
  return next
}

function resetCollapsed() {
  collapsed.value = defaultCollapsedSet()
}

function toggleFolder(node) {
  const isOpen = !collapsed.value.has(node.path)
  const next = new Set(collapsed.value)
  if (isOpen) {
    next.add(node.path)
  } else if (node.depth === 0) {
    // 点开专题时统一回到“仅展示二级文件夹”的状态
    collapseSubtree(node, next)
    next.delete(node.path)
  } else {
    next.delete(node.path)
  }
  collapsed.value = next
}

function expandAll() {
  collapsed.value = new Set()
}

function collapseAll() {
  collapsed.value = new Set(allFolderPaths.value)
}

// 展平成可见行，按文件夹层级深度缩进；折叠后隐藏其子树
const treeRows = computed(() => {
  const rows = []
  const walk = (node) => {
    const open = !collapsed.value.has(node.path)
    rows.push({ type: 'folder', key: `folder:${node.path}`, node, depth: node.depth, open })
    if (!open) return
    node.children.forEach(walk)
    node.notes.forEach((note) => {
      rows.push({ type: 'note', key: `note:${note.slug}`, note, depth: node.depth + 1 })
    })
  }
  folderTree.value.forEach(walk)
  return rows
})

const total = computed(() => sorted.value.length)

function wordCount(note) {
  return Number(note.words || 0).toLocaleString('en-US')
}

function buildQuery(overrides = {}) {
  const next = {
    topic: topicSlug.value,
    q: q.value.trim(),
    sort: sort.value === 'relevance' ? 'relevance' : 'order',
    ...overrides,
  }
  const query = {}
  if (next.topic) query.topic = next.topic
  if (next.q) query.q = next.q
  if (next.sort === 'relevance') query.sort = 'relevance'
  return query
}

function replaceIndex(overrides) {
  router.replace({ path: '/notes', query: buildQuery(overrides) })
}

function setTopic(slug) {
  const query = buildQuery({ topic: slug === 'all' ? '' : slug })
  router.replace({ path: '/notes', query })
}

function setSort(mode) {
  replaceIndex({ sort: mode === 'relevance' ? 'relevance' : 'order' })
}

function clearSearch() {
  q.value = ''
  if (searchInput.value) searchInput.value.focus()
  replaceIndex({ q: '' })
}

function clearTopic() {
  setTopic('all')
}

function resetAll() {
  q.value = ''
  sort.value = 'order'
  router.replace({ path: '/notes' })
}

function focusSearchInput() {
  const el = searchInput.value
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  el.focus()
}

function updateMeta() {
  const t = topic.value
  const kw = q.value.trim()
  let title = '笔记库'
  if (kw) title = `搜索：${kw} · 笔记库`
  if (t) title = kw ? `${t.label} · 搜索：${kw}` : `${t.label} · 笔记库`
  const desc = t
    ? `${t.label}专题 · XXJ 的 Obsidian 个人笔记，共 ${notes.value.filter((n) => noteInTopic(n, t)).length} 篇。`
    : '按文件夹层级、专题、标签与关键词浏览 XXJ 的 Obsidian 个人笔记。'
  registerPageMeta('/notes', title, desc)
}

watch(
  () => route.query.q,
  (v) => {
    const next = stringQuery(v)
    if (next !== q.value.trim()) q.value = next
  }
)

watch(
  () => route.query.sort,
  (v) => {
    sort.value = v === 'relevance' ? 'relevance' : 'order'
  }
)

watch(q, (val) => {
  if (!ready.value) return
  if (debounceId) window.clearTimeout(debounceId)
  debounceId = window.setTimeout(() => {
    const nextQ = val.trim()
    if (stringQuery(route.query.q) === nextQ) return
    replaceIndex({ q: nextQ })
  }, 180)
})

watch([topicSlug, () => q.value.trim(), ready], () => {
  resetCollapsed()
})

watch(
  () => route.query.page,
  (v) => {
    if (!v) return
    const query = { ...route.query }
    delete query.page
    router.replace({ path: '/notes', query })
  },
  { immediate: true }
)

watch([topic, q, ready], updateMeta, { immediate: true })

onMounted(async () => {
  const m = await import('../data/site-manifest.json')
  manifest.value = m.default || m
  loading.value = false
  await nextTick()
  if (route.query.focus === 'search') {
    focusSearchInput()
    const query = { ...route.query }
    delete query.focus
    router.replace({ path: '/notes', query })
  }
})

onBeforeUnmount(() => {
  if (debounceId) window.clearTimeout(debounceId)
})
</script>

<template>
  <div class="notes-index">
    <div class="ni-inner">
      <header class="ni-head">
        <div class="ni-title">
          <p class="eyebrow">NOTES / {{ total }} 篇</p>
          <h1>笔记库</h1>
          <p class="ni-desc">按文件夹层级与文件名顺序浏览 XXJ 的 Obsidian 个人笔记。</p>
        </div>
        <div class="ni-search">
          <Icon name="search" :size="15" class="ni-search-icon" />
          <input
            ref="searchInput"
            v-model="q"
            type="search"
            placeholder="搜索标题、标签、路径…"
            aria-label="搜索笔记"
            autocomplete="off"
          />
          <button v-if="q" type="button" class="ni-clear" aria-label="清空搜索" @click="clearSearch">
            <Icon name="close" :size="12" />
          </button>
        </div>
      </header>

      <div class="topic-bar" role="tablist" aria-label="按专题筛选">
        <button
          type="button"
          class="chip"
          role="tab"
          :aria-selected="!topic"
          :class="{ active: !topic }"
          @click="setTopic('all')"
        >
          全部
          <span class="chip-count">{{ notes.length }}</span>
        </button>
        <button
          v-for="t in topicOptions"
          :key="t.slug"
          type="button"
          class="chip"
          role="tab"
          :aria-selected="topic?.slug === t.slug"
          :class="{ active: topic?.slug === t.slug }"
          @click="setTopic(t.slug)"
        >
          {{ t.label }}
          <span class="chip-count">{{ t.count }}</span>
        </button>
      </div>

      <div class="result-bar">
        <p class="result-summary">
          <template v-if="loading">正在整理笔记…</template>
          <template v-else-if="q.trim()">
            “{{ q.trim() }}” 命中 <strong>{{ total }}</strong> 篇 · {{ folderCount }} 个文件夹
            <template v-if="topic"> · {{ topic.label }}</template>
          </template>
          <template v-else>{{ topic ? topic.label : '全部笔记' }} · 共 <strong>{{ total }}</strong> 篇 · {{ folderCount }} 个文件夹</template>
        </p>
        <div class="result-tools">
          <div class="sort-group" role="group" aria-label="排序方式">
            <button
              type="button"
              class="sort-btn"
              :class="{ active: (!q.trim() || sort === 'order') }"
              :aria-pressed="!q.trim() || sort === 'order'"
              @click="setSort('order')"
            >
              目录顺序
            </button>
            <button
              v-if="q.trim()"
              type="button"
              class="sort-btn"
              :class="{ active: sort === 'relevance' }"
              :aria-pressed="sort === 'relevance'"
              @click="setSort('relevance')"
            >
              相关度
            </button>
          </div>
          <button
            v-if="total"
            type="button"
            class="tree-toggle"
            @click="anyCollapsed ? expandAll() : collapseAll()"
          >
            {{ anyCollapsed ? '展开全部' : '收起全部' }}
          </button>
        </div>
      </div>

      <div v-if="loading" class="ni-list" aria-hidden="true">
        <div v-for="n in 6" :key="n" class="ni-skeleton"></div>
      </div>

      <div v-else-if="!total" class="ni-empty">
        <span class="empty-icon" aria-hidden="true"><Icon name="search" :size="22" /></span>
        <h2>没有找到匹配的笔记</h2>
        <p>换个关键词，或者把专题切回全部试试看。</p>
        <div class="empty-actions">
          <button v-if="q.trim()" type="button" class="btn" @click="clearSearch">清空搜索</button>
          <button v-if="topic" type="button" class="btn" @click="clearTopic">查看全部笔记</button>
          <button v-if="q.trim() || topic" type="button" class="btn btn-primary" @click="resetAll">重置筛选</button>
        </div>
      </div>

      <div v-else class="folder-tree">
        <template v-for="row in treeRows" :key="row.key">
          <button
            v-if="row.type === 'folder'"
            type="button"
            class="tree-folder"
            :class="{
              root: row.depth === 0,
              branch: row.depth > 0,
              collapsed: !row.open,
            }"
            :style="{ '--depth': row.depth }"
            :aria-expanded="row.open"
            @click="toggleFolder(row.node)"
          >
            <span class="tf-chevron" aria-hidden="true"><Icon name="chevron-right" :size="13" /></span>
            <span class="tf-icon" aria-hidden="true">
              <Icon name="folder" :size="row.depth === 0 ? 17 : 15" />
            </span>
            <span class="tf-name">{{ row.node.name }}</span>
            <span class="tf-count">{{ row.node.total }} 篇</span>
          </button>
          <RouterLink
            v-else
            :to="{ name: 'note-reader', params: { slug: row.note.slug } }"
            class="note-row"
            :style="{ '--depth': row.depth }"
            @mouseenter="prefetchReader"
            @focus="prefetchReader"
          >
            <span class="nr-file" aria-hidden="true"><Icon name="file" :size="14" /></span>
            <div class="nr-main">
              <h3 class="nr-title">{{ row.note.title }}</h3>
              <p v-if="row.note.summary" class="nr-summary">{{ row.note.summary }}</p>
              <div class="nr-meta">
                <span>{{ wordCount(row.note) }} 词</span>
                <span class="nr-dot">·</span>
                <span>更新 {{ formatDate(row.note.mtime) }}</span>
                <template v-for="tag in (row.note.tags || []).slice(0, 3)" :key="tag">
                  <span class="nr-tag">#{{ tag }}</span>
                </template>
              </div>
            </div>
            <span class="nr-go" aria-hidden="true"><Icon name="arrow-right" :size="15" /></span>
          </RouterLink>
        </template>
      </div>
    </div>

    <SiteFooter />
  </div>
</template>

<style scoped>
.notes-index {
  min-height: calc(100vh - var(--nav-height));
  display: flex;
  flex-direction: column;
}
.ni-inner {
  flex: 1 1 auto;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: clamp(26px, 3.4vw, 46px) clamp(16px, 3vw, 40px) 0;
}
.ni-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}
.eyebrow {
  display: block;
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--accent-soft);
}
.ni-title h1 {
  margin: 0 0 8px;
  font-family: var(--font-serif);
  font-size: clamp(30px, 3.4vw, 42px);
  font-weight: 700;
  line-height: 1.15;
  color: var(--text);
}
.ni-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-muted);
}
.ni-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: min(100%, 360px);
  height: 42px;
  padding: 0 8px 0 13px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-panel);
  transition: border-color 0.18s var(--ease), box-shadow 0.18s var(--ease);
}
.ni-search:focus-within {
  border-color: rgba(217, 87, 26, 0.4);
  box-shadow: 0 0 0 3px rgba(217, 87, 26, 0.08);
}
.ni-search-icon {
  color: var(--text-muted);
}
.ni-search input {
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
}
.ni-search input::placeholder {
  color: var(--text-muted);
}
.ni-search input::-webkit-search-cancel-button {
  display: none;
}
.ni-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 7px;
  background: rgba(126, 84, 46, 0.07);
  color: var(--text-muted);
  cursor: pointer;
}
.ni-clear:hover {
  color: var(--text);
}
.topic-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 2px 8px;
  margin-bottom: 10px;
  scrollbar-width: none;
}
.topic-bar::-webkit-scrollbar {
  display: none;
}
.topic-bar .chip {
  flex: none;
  gap: 6px;
  min-height: 34px;
  padding: 0 12px;
  white-space: nowrap;
  font-size: 12.5px;
}
.topic-bar .chip:hover {
  transform: none;
  box-shadow: none;
}
.topic-bar .chip.active {
  font-weight: 600;
}
.chip-count {
  font-family: var(--font-mono);
  font-size: 10.5px;
  opacity: 0.7;
}
.result-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 0;
  border-top: 1px solid var(--border);
}
.result-summary {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}
.result-summary strong {
  color: var(--text-dim);
  font-weight: 600;
}
.sort-group {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(255, 253, 250, 0.55);
}
.sort-btn {
  min-height: 28px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: color 0.16s var(--ease), background 0.16s var(--ease);
}
.sort-btn:hover {
  color: var(--text);
}
.sort-btn.active {
  color: var(--accent-cream);
  background: rgba(217, 87, 26, 0.1);
  font-weight: 600;
}
.result-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.tree-toggle {
  min-height: 34px;
  padding: 0 11px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: color 0.16s var(--ease), background 0.16s var(--ease), border-color 0.16s var(--ease);
}
.tree-toggle:hover {
  color: var(--text);
  background: rgba(255, 253, 250, 0.6);
  border-color: rgba(126, 84, 46, 0.3);
}
.tree-toggle:active {
  background: rgba(255, 253, 250, 0.9);
}

.ni-list {
  border-top: 1px solid var(--border);
}
.folder-tree {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface-soft);
  overflow: hidden;
}
.tree-folder {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin: 0;
  padding: 0 16px 0 calc(18px + var(--depth, 0) * 18px);
  border: 0;
  background: transparent;
  color: var(--text-dim);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.16s var(--ease), color 0.16s var(--ease);
}
.tree-folder.root {
  min-height: 54px;
  border-top: 1px solid var(--border);
  background: linear-gradient(90deg, rgba(255, 253, 250, 0.92), rgba(255, 253, 250, 0.42));
}
.tree-folder.root:first-child {
  border-top: 0;
}
.tree-folder.root:not(.collapsed) {
  box-shadow: inset 0 -1px 0 var(--border);
}
.tree-folder.branch {
  min-height: 42px;
}
.tree-folder:hover {
  background: rgba(255, 253, 250, 0.72);
}
.tree-folder:active {
  background: rgba(255, 253, 250, 0.9);
}
.tree-folder.root:hover {
  background: linear-gradient(90deg, rgba(255, 253, 250, 0.98), rgba(255, 253, 250, 0.58));
}
.tree-folder.root:active {
  background: linear-gradient(90deg, rgba(255, 253, 250, 1), rgba(255, 253, 250, 0.68));
}
.tf-chevron {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--text-muted);
  transition: transform 0.16s var(--ease);
}
.tree-folder:not(.collapsed) .tf-chevron {
  transform: rotate(90deg);
}
.tf-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  color: var(--accent-soft);
  background: rgba(217, 87, 26, 0.07);
}
.tree-folder.branch .tf-icon {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  color: var(--text-muted);
  background: rgba(126, 84, 46, 0.05);
}
.tf-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.5;
  color: var(--text-dim);
}
.tree-folder.root .tf-name {
  font-family: var(--font-serif);
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
}
.tf-count {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(126, 84, 46, 0.06);
  color: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.tree-folder.root .tf-count {
  background: rgba(217, 87, 26, 0.08);
  color: var(--accent-cream);
}
.note-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 24px;
  gap: 4px 10px;
  align-items: start;
  padding: 13px 16px 13px calc(26px + var(--depth, 1) * 18px);
  border-bottom: 1px solid var(--border);
  border-left: 2px solid transparent;
  color: inherit;
  text-decoration: none;
  content-visibility: auto;
  contain-intrinsic-size: auto 86px;
  transition: background 0.18s var(--ease), border-color 0.18s var(--ease);
}
.folder-tree > .note-row:last-child {
  border-bottom: 0;
}
.note-row:hover {
  background: rgba(255, 253, 250, 0.72);
  border-left-color: rgba(217, 87, 26, 0.45);
}
.nr-file {
  display: inline-flex;
  padding-top: 3px;
  color: var(--accent-soft);
  opacity: 0.5;
  transition: opacity 0.18s var(--ease);
}
.note-row:hover .nr-file {
  opacity: 1;
}
.nr-main {
  min-width: 0;
}
.nr-title {
  margin: 0 0 5px;
  font-family: var(--font-serif);
  font-size: 16.5px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text);
  overflow-wrap: anywhere;
  transition: color 0.18s var(--ease);
}
.note-row:hover .nr-title {
  color: var(--accent-cream);
}
.nr-summary {
  margin: 0 0 7px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-dim);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.nr-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 7px;
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.nr-dot {
  opacity: 0.55;
}
.nr-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(126, 84, 46, 0.06);
  color: var(--text-muted);
}
.nr-go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-top: 0;
  border-radius: 50%;
  color: var(--text-muted);
  opacity: 0.55;
  transition: opacity 0.18s var(--ease), color 0.18s var(--ease), background 0.18s var(--ease);
}
.note-row:hover .nr-go {
  opacity: 1;
  color: var(--accent-cream);
  background: rgba(217, 87, 26, 0.08);
}
.ni-skeleton {
  height: 86px;
  border-bottom: 1px solid var(--border);
  background:
    linear-gradient(90deg, rgba(126, 84, 46, 0.07) 36%, transparent 36%) 44px 20px / 38% 15px no-repeat,
    linear-gradient(90deg, rgba(126, 84, 46, 0.045) 62%, transparent 62%) 44px 48px / 62% 10px no-repeat;
}
.ni-empty {
  padding: clamp(44px, 7vw, 84px) 16px;
  text-align: center;
  border-top: 1px solid var(--border);
}
.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  margin-bottom: 14px;
  border-radius: 50%;
  color: var(--accent-soft);
  background: rgba(217, 87, 26, 0.07);
}
.ni-empty h2 {
  margin: 0 0 8px;
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 600;
  color: var(--text);
}
.ni-empty p {
  margin: 0 0 18px;
  font-size: 13px;
  color: var(--text-muted);
}
.empty-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}

@media (max-width: 640px) {
  .ni-inner {
    padding-top: 22px;
  }
  .ni-head {
    align-items: stretch;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 18px;
  }
  .ni-search {
    width: 100%;
    height: 44px;
  }
  .ni-search input {
    font-size: 16px;
  }
  .ni-clear {
    width: 32px;
    height: 32px;
  }
  .topic-bar {
    flex-wrap: wrap;
    overflow-x: visible;
    gap: 8px;
    padding: 2px 0 8px;
    margin-bottom: 8px;
  }
  .topic-bar .chip {
    min-height: 40px;
    padding: 0 13px;
    font-size: 13px;
  }
  .result-bar {
    align-items: flex-start;
    padding: 10px 0;
  }
  .result-tools {
    width: 100%;
    align-items: center;
    justify-content: space-between;
  }
  .sort-btn {
    min-height: 40px;
    padding: 0 12px;
    font-size: 12.5px;
  }
  .tree-toggle {
    min-height: 40px;
    padding: 0 13px;
    font-size: 12.5px;
  }
  .tree-folder {
    gap: 6px;
    padding: 8px 12px 8px calc(12px + var(--depth, 0) * 10px);
  }
  .tree-folder.root {
    min-height: 48px;
  }
  .tree-folder.branch {
    min-height: 44px;
  }
  .tf-chevron {
    width: 14px;
    height: 14px;
  }
  .tf-icon {
    width: 26px;
    height: 26px;
  }
  .tree-folder.branch .tf-icon {
    width: 22px;
    height: 22px;
  }
  .tree-folder.root .tf-name {
    font-size: 16px;
  }
  .tf-name {
    font-size: 14px;
  }
  .note-row {
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 4px 8px;
    padding: 13px 12px 13px calc(24px + var(--depth, 1) * 10px);
  }
  .nr-title {
    font-size: 16px;
  }
  .nr-go {
    display: none;
  }
}
</style>