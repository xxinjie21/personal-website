<script setup>
// 笔记库：编译后的一级索引页，支持专题筛选、搜索、排序与分页
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { buildTopics, noteInTopic } from '../config/topics.js'
import { registerPageMeta } from '../lib/page-meta.js'
import {
  comparePaths,
  filterNotes,
  formatDate,
  sortForIndex,
} from '../lib/notes.js'

const PAGE_SIZE = 24
const route = useRoute()
const router = useRouter()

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
const page = computed(() => {
  const n = parseInt(stringQuery(route.query.page), 10)
  return Number.isFinite(n) && n > 0 ? n : 1
})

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

// 按笔记所在文件夹分组，组内保持当前排序；组间始终按目录层级顺序
const folderGroups = computed(() => {
  const map = new Map()
  for (const note of sorted.value) {
    const rel = String(note.rel || '').replace(/\\/g, '/')
    const slash = rel.lastIndexOf('/')
    const dir = slash > 0 ? rel.slice(0, slash) : ''
    if (!map.has(dir)) {
      map.set(dir, {
        dir,
        parts: dir ? dir.split('/') : ['未分类'],
        notes: [],
      })
    }
    map.get(dir).notes.push(note)
  }
  return [...map.values()].sort((a, b) => comparePaths(a.dir, b.dir))
})

// 以整组为最小分页单位；超长文件夹内部再按页拆开，避免把目录组切碎
function paginateGroups(groups, pageSize) {
  const result = []
  let current = []
  let count = 0
  const flush = () => {
    if (!current.length) return
    result.push(current)
    current = []
    count = 0
  }

  for (const group of groups) {
    const groupTotal = group.notes.length
    let offset = 0
    while (offset < groupTotal) {
      if (count >= pageSize) flush()
      const room = pageSize - count
      const remaining = groupTotal - offset
      if (remaining > room && count > 0) {
        flush()
        continue
      }
      const take = Math.min(room, remaining)
      current.push({
        dir: group.dir,
        parts: group.parts,
        notes: group.notes.slice(offset, offset + take),
        partStart: offset,
        partTotal: groupTotal,
      })
      count += take
      offset += take
      if (count >= pageSize) flush()
    }
  }
  flush()
  return result
}

const total = computed(() => sorted.value.length)
const pageGroups = computed(() => paginateGroups(folderGroups.value, PAGE_SIZE))
const totalPages = computed(() => Math.max(1, pageGroups.value.length))
const safePage = computed(() => Math.min(page.value, totalPages.value))
const pagedGroups = computed(() => pageGroups.value[safePage.value - 1] || [])

const pages = computed(() => {
  const tp = totalPages.value
  const cur = safePage.value
  if (tp <= 7) return Array.from({ length: tp }, (_, i) => i + 1)
  const arr = [1]
  const start = Math.max(2, cur - 1)
  const end = Math.min(tp - 1, cur + 1)
  if (start > 2) arr.push('...')
  for (let i = start; i <= end; i += 1) arr.push(i)
  if (end < tp - 1) arr.push('...')
  arr.push(tp)
  return arr
})

function wordCount(note) {
  return Number(note.words || 0).toLocaleString('en-US')
}

function buildQuery(overrides = {}) {
  const next = {
    topic: topicSlug.value,
    q: q.value.trim(),
    sort: sort.value === 'relevance' ? 'relevance' : 'order',
    page: page.value > 1 ? String(page.value) : '',
    ...overrides,
  }
  const query = {}
  if (next.topic) query.topic = next.topic
  if (next.q) query.q = next.q
  if (next.sort === 'relevance') query.sort = 'relevance'
  if (next.page && next.page !== '1') query.page = next.page
  return query
}

function replaceIndex(overrides) {
  router.replace({ path: '/notes', query: buildQuery(overrides) })
}

function setTopic(slug) {
  const query = buildQuery({ topic: slug === 'all' ? '' : slug, page: '' })
  router.replace({ path: '/notes', query })
}

function setSort(mode) {
  replaceIndex({ sort: mode === 'relevance' ? 'relevance' : 'order', page: '' })
}

function goPage(n) {
  if (n === safePage.value) return
  replaceIndex({ page: n > 1 ? String(n) : '' })
  window.scrollTo({ top: 0, behavior: 'auto' })
}

function clearSearch() {
  q.value = ''
  if (searchInput.value) searchInput.value.focus()
  replaceIndex({ q: '', page: '' })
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
    ? `${t.label}专题的公开笔记，共 ${notes.value.filter((n) => noteInTopic(n, t)).length} 篇。`
    : '按专题、标签与关键词浏览全部公开笔记。'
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
    replaceIndex({ q: nextQ, page: '' })
  }, 180)
})

watch([topic, q, ready], updateMeta, { immediate: true })

watch(
  () => route.query.focus,
  async (focus) => {
    if (focus !== 'search') return
    await nextTick()
    focusSearchInput()
    const query = { ...route.query }
    delete query.focus
    router.replace({ path: '/notes', query })
  }
)

watch(totalPages, (tp) => {
  if (!ready.value) return
  if (page.value > tp) replaceIndex({ page: tp > 1 ? String(tp) : '' })
})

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
          <p class="ni-desc">按专题、标签或关键词浏览，所有笔记都来自 Obsidian。</p>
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
            “{{ q.trim() }}” 命中 <strong>{{ total }}</strong> 篇
            <template v-if="topic"> · {{ topic.label }}</template>
          </template>
          <template v-else>{{ topic ? topic.label : '全部笔记' }} · 共 <strong>{{ total }}</strong> 篇</template>
        </p>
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

      <div v-else class="folder-list">
        <section
          v-for="(g, gi) in pagedGroups"
          :key="`${g.dir}-${g.partStart}-${gi}`"
          class="folder-group"
        >
          <h2 class="folder-head">
            <span class="fh-icon" aria-hidden="true"><Icon name="folder" :size="15" /></span>
            <span class="fh-path">
              <template v-for="(part, pi) in g.parts" :key="`${part}-${pi}`">
                <span v-if="pi > 0" class="fh-slash" aria-hidden="true">/</span>
                <span
                  class="fh-crumb"
                  :class="{ root: pi === 0, leaf: pi === g.parts.length - 1 }"
                >{{ part }}</span>
              </template>
            </span>
            <span v-if="g.partTotal > g.notes.length" class="fh-range">
              第 {{ g.partStart + 1 }}–{{ g.partStart + g.notes.length }} 篇
            </span>
            <span class="fh-count">{{ g.partTotal }} 篇</span>
          </h2>

          <div class="folder-notes">
            <RouterLink
              v-for="n in g.notes"
              :key="n.slug"
              :to="{ name: 'note-reader', params: { slug: n.slug } }"
              class="note-row"
            >
              <span class="nr-file" aria-hidden="true"><Icon name="file" :size="14" /></span>
              <div class="nr-main">
                <h3 class="nr-title">{{ n.title }}</h3>
                <p v-if="n.summary" class="nr-summary">{{ n.summary }}</p>
                <div class="nr-meta">
                  <span>{{ wordCount(n) }} 词</span>
                  <span class="nr-dot">·</span>
                  <span>更新 {{ formatDate(n.mtime) }}</span>
                  <template v-for="tag in (n.tags || []).slice(0, 3)" :key="tag">
                    <span class="nr-tag">#{{ tag }}</span>
                  </template>
                </div>
              </div>
              <span class="nr-go" aria-hidden="true"><Icon name="arrow-right" :size="15" /></span>
            </RouterLink>
          </div>
        </section>
      </div>

      <nav v-if="!loading && totalPages > 1" class="pager" aria-label="分页">
        <button type="button" class="pg-btn" :disabled="safePage === 1" @click="goPage(safePage - 1)">
          上一页
        </button>
        <template v-for="(p, idx) in pages" :key="`${p}-${idx}`">
          <span v-if="p === '...'" class="pg-gap">…</span>
          <button
            v-else
            type="button"
            class="pg-btn num"
            :class="{ active: p === safePage }"
            :aria-current="p === safePage ? 'page' : undefined"
            @click="goPage(p)"
          >
            {{ p }}
          </button>
        </template>
        <button type="button" class="pg-btn" :disabled="safePage === totalPages" @click="goPage(safePage + 1)">
          下一页
        </button>
      </nav>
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

.ni-list {
  border-top: 1px solid var(--border);
}
.folder-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 4px;
}
.folder-group {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface-soft);
  overflow: hidden;
}
.folder-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: 12px 18px;
  background: linear-gradient(90deg, rgba(255, 253, 250, 0.92), rgba(255, 253, 250, 0.48));
  border-bottom: 1px solid var(--border);
}
.fh-icon {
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
.fh-path {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px;
  flex: 1 1 200px;
  min-width: 0;
}
.fh-crumb {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}
.fh-crumb.root {
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--text);
}
.fh-crumb.leaf:not(.root) {
  color: var(--text-dim);
  font-weight: 600;
}
.fh-slash {
  font-size: 11px;
  color: var(--text-muted);
  opacity: 0.45;
}
.fh-range {
  flex: none;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--accent-soft);
  font-variant-numeric: tabular-nums;
}
.fh-count {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(126, 84, 46, 0.06);
  color: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.folder-notes {
  display: flex;
  flex-direction: column;
}
.note-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 24px;
  gap: 4px 10px;
  align-items: start;
  padding: 14px 16px 14px 18px;
  border-left: 2px solid transparent;
  border-bottom: 1px solid var(--border);
  color: inherit;
  text-decoration: none;
  transition: background 0.18s var(--ease), border-color 0.18s var(--ease);
}
.folder-notes .note-row:last-child {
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

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 22px 0 8px;
}
.pg-btn {
  min-width: 42px;
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(255, 253, 250, 0.6);
  color: var(--text-dim);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: color 0.16s var(--ease), background 0.16s var(--ease), border-color 0.16s var(--ease);
}
.pg-btn:hover:not(:disabled) {
  color: var(--text);
  background: var(--bg-panel);
  border-color: rgba(126, 84, 46, 0.3);
}
.pg-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.pg-btn.num {
  padding: 0 8px;
  font-variant-numeric: tabular-nums;
}
.pg-btn.active {
  color: var(--panel-solid);
  background: var(--accent);
  border-color: var(--accent);
}
.pg-gap {
  padding: 0 2px;
  color: var(--text-muted);
  font-size: 12px;
}

@media (max-width: 640px) {
  .ni-head {
    align-items: stretch;
    flex-direction: column;
    gap: 14px;
  }
  .ni-search {
    width: 100%;
  }
  .folder-head {
    padding: 11px 13px;
  }
  .fh-count,
  .fh-range {
    margin-left: auto;
  }
  .fh-range + .fh-count {
    margin-left: 0;
  }
  .note-row {
    grid-template-columns: 18px minmax(0, 1fr);
    gap: 4px 8px;
    padding: 13px 12px 13px 14px;
  }
  .nr-title {
    font-size: 16px;
  }
  .nr-go {
    display: none;
  }
}
</style>