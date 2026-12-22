<script setup>
// 首页：一句定位 + 唯一搜索框 + 最近更新 + 按最外层文件夹自动生成的专题入口
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import SiteFooter from '../components/SiteFooter.vue'
import TopicCard from '../components/TopicCard.vue'
import { buildTopics, topicDirOf } from '../config/topics.js'
import { assetUrl } from '../lib/asset.js'
import { formatDate, sortByRecent } from '../lib/notes.js'

const router = useRouter()
const manifest = ref(null)
const q = ref('')
const searchInput = ref(null)
const searchWrap = ref(null)
let idleId = null
let timerId = null

const notes = computed(() => manifest.value?.notes || [])
const ready = computed(() => Boolean(manifest.value))

const topics = computed(() => buildTopics(notes.value))

const recent = computed(() => sortByRecent(notes.value).slice(0, 5))

function topicLabel(note) {
  return topicDirOf(note) || '未分类'
}

function goSearch() {
  const kw = q.value.trim()
  router.push(kw ? { path: '/notes', query: { q: kw } } : { path: '/notes' })
}

function focusSearch() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  searchWrap.value?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  searchInput.value?.focus()
}

onMounted(async () => {
  const load = async () => {
    const m = await import('../data/site-manifest.json')
    manifest.value = m.default || m
  }
  window.addEventListener('home:focus-search', focusSearch)
  if ('requestIdleCallback' in window) {
    idleId = window.requestIdleCallback(load, { timeout: 1200 })
  } else {
    timerId = window.setTimeout(load, 60)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('home:focus-search', focusSearch)
  if (idleId && 'cancelIdleCallback' in window) window.cancelIdleCallback(idleId)
  if (timerId) window.clearTimeout(timerId)
})
</script>

<template>
  <div class="home">
    <div class="home-inner">
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">OBSIDIAN NOTES / XXJ</p>
          <h1>XXJ 的笔记<span class="h1-dot">.</span></h1>
          <p class="hero-lead">
            XXJ 的 Obsidian 个人笔记：把读过的、写过的、做过的，整理成可以慢慢翻的笔记。
          </p>

          <form ref="searchWrap" class="home-search" role="search" @submit.prevent="goSearch">
            <Icon name="search" :size="17" class="hs-icon" />
            <input
              ref="searchInput"
              v-model="q"
              type="search"
              placeholder="搜索笔记标题、标签或路径…"
              aria-label="搜索笔记"
              autocomplete="off"
            />
            <button v-if="q.trim()" type="button" class="hs-clear" aria-label="清空搜索" @click="q = ''">
              <Icon name="close" :size="12" />
            </button>
            <button type="submit" class="hs-submit" aria-label="搜索">
              <Icon name="arrow-right" :size="16" />
            </button>
          </form>
          <p class="hero-note">内容来自 Obsidian 个人笔记，按标题、标签、路径匹配。</p>
        </div>

        <figure class="hero-art">
          <img
            :src="assetUrl('images/home-capybara.webp')"
            alt="水豚坐在书堆上读笔记"
            width="760"
            height="434"
            fetchpriority="high"
          />
        </figure>
      </section>

      <div class="home-grid">
        <section class="topics" aria-labelledby="topics-title">
          <div class="section-head">
            <h2 id="topics-title">按专题浏览</h2>
            <RouterLink to="/notes" class="section-link">全部笔记 <Icon name="arrow-right" :size="13" /></RouterLink>
          </div>

          <TransitionGroup v-if="ready" name="card" tag="div" class="topic-grid">
            <TopicCard
              v-for="(t, i) in topics"
              :key="t.slug"
              :topic="t"
              :count="t.count"
              :updated-at="t.updatedAt"
              :index="i"
            />
          </TransitionGroup>
          <div v-else class="topic-grid" aria-hidden="true">
            <div v-for="n in 6" :key="n" class="topic-skeleton">
              <span></span><span></span><span></span>
            </div>
          </div>
        </section>

        <aside class="recent" aria-labelledby="recent-title">
          <div class="section-head">
            <h2 id="recent-title">最近更新</h2>
            <RouterLink to="/notes" class="section-link">看全部 <Icon name="arrow-right" :size="13" /></RouterLink>
          </div>

          <TransitionGroup v-if="ready" name="row" tag="ul" class="recent-list">
            <li v-for="n in recent" :key="n.slug">
              <RouterLink :to="{ name: 'note-reader', params: { slug: n.slug } }" class="recent-row">
                <span class="rr-title">{{ n.title }}</span>
                <span class="rr-meta">{{ topicLabel(n) }} · {{ formatDate(n.mtime) }}</span>
              </RouterLink>
            </li>
          </TransitionGroup>
          <ul v-else class="recent-list" aria-hidden="true">
            <li v-for="n in 5" :key="n" class="recent-skeleton"></li>
          </ul>
        </aside>
      </div>
    </div>

    <SiteFooter />
  </div>
</template>

<style scoped>
.home {
  min-height: calc(100vh - var(--nav-height));
  display: flex;
  flex-direction: column;
}
.home-inner {
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 0 clamp(16px, 3vw, 40px);
  flex: 1 1 auto;
}

/* 首屏 */
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
  align-items: center;
  gap: clamp(24px, 4vw, 56px);
  padding: clamp(26px, 3.8vw, 52px) 0 clamp(4px, 0.8vw, 10px);
}
.eyebrow {
  display: block;
  margin: 0 0 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--accent-soft);
}
.hero h1 {
  margin: 0 0 16px;
  font-family: var(--font-serif);
  font-size: clamp(38px, 5vw, 66px);
  font-weight: 700;
  line-height: 1.08;
  letter-spacing: 0;
  color: var(--text);
}
.h1-dot {
  color: var(--accent);
}
.hero-lead {
  max-width: 36em;
  margin: 0 0 24px;
  font-size: clamp(14px, 1.2vw, 16px);
  line-height: 1.8;
  color: var(--text-dim);
}
.home-search {
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(100%, 560px);
  height: 48px;
  padding: 0 8px 0 16px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-panel);
  box-shadow: 0 10px 26px -24px rgba(60, 38, 18, 0.5);
  transition: border-color 0.2s var(--ease), box-shadow 0.2s var(--ease);
}
.home-search:focus-within {
  border-color: rgba(217, 87, 26, 0.42);
  box-shadow: 0 0 0 3px rgba(217, 87, 26, 0.09), 0 12px 28px -24px rgba(60, 38, 18, 0.55);
}
.hs-icon {
  color: var(--text-muted);
}
.home-search input {
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 14px;
}
.home-search input::placeholder {
  color: var(--text-muted);
}
.home-search input::-webkit-search-cancel-button {
  display: none;
}
.hs-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}
.hs-clear:hover {
  color: var(--text);
  background: rgba(126, 84, 46, 0.07);
}
.hs-submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex: none;
  border: 0;
  border-radius: 10px;
  background: var(--accent);
  color: var(--panel-solid);
  cursor: pointer;
  transition: background 0.18s var(--ease);
}
.hs-submit:hover {
  background: var(--accent-cream);
}
.hero-note {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}
.hero-art {
  margin: 0;
  min-width: 0;
}
.hero-art img {
  display: block;
  width: 100%;
  height: auto;
  object-fit: contain;
  -webkit-mask-image: radial-gradient(ellipse 76% 82% at 50% 48%, var(--text) 52%, transparent 100%);
  mask-image: radial-gradient(ellipse 76% 82% at 50% 48%, var(--text) 52%, transparent 100%);
}

/* 主体两栏 */
.home-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 0.32fr);
  gap: clamp(20px, 2.6vw, 36px);
  align-items: start;
}
.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.section-head h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 600;
  color: var(--text);
}
.section-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-muted);
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.18s var(--ease);
}
.section-link:hover {
  color: var(--accent-cream);
}
.topic-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.topic-skeleton {
  min-height: 172px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: rgba(255, 253, 250, 0.5);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.topic-skeleton span {
  display: block;
  height: 12px;
  border-radius: 4px;
  background: rgba(126, 84, 46, 0.09);
}
.topic-skeleton span:first-child {
  width: 24%;
  height: 9px;
}
.topic-skeleton span:nth-child(2) {
  width: 58%;
  height: 20px;
  margin-top: 12px;
}
.topic-skeleton span:last-child {
  width: 84%;
  margin-top: auto;
}

.recent-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--border);
}
.recent-list li {
  border-bottom: 1px solid var(--border);
}
.recent-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px 2px;
  color: inherit;
  text-decoration: none;
  transition: color 0.18s var(--ease);
}
.recent-row:hover {
  color: var(--accent-cream);
}
.rr-title {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.recent-row:hover .rr-title {
  color: var(--accent-cream);
}
.rr-meta {
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.recent-skeleton {
  height: 58px;
  background:
    linear-gradient(90deg, rgba(126, 84, 46, 0.06) 32%, transparent 32%) 2px 14px / 72% 11px no-repeat,
    linear-gradient(90deg, rgba(126, 84, 46, 0.05) 26%, transparent 26%) 2px 34px / 60% 9px no-repeat;
}

/* 入场：只动 opacity / transform */
.card-enter-active,
.card-leave-active {
  transition: opacity 0.22s var(--ease), transform 0.22s var(--ease);
}
.card-enter-from,
.card-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
.row-enter-active {
  transition: opacity 0.24s var(--ease), transform 0.24s var(--ease);
}
.row-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

@media (min-width: 1400px) {
  .home-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 30px;
  }
  .topic-grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .recent-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 32px;
  }
}
@media (max-width: 1120px) {
  .topic-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
    padding-top: 18px;
    padding-bottom: 22px;
  }
  .hero-art {
    order: -1;
    max-width: 480px;
    margin: 0 auto;
  }
  .home-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .topic-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .hero h1 {
    font-size: 36px;
  }
  .hero-note {
    font-size: 12.5px;
  }
  .home-search {
    height: 48px;
  }
  .home-search input {
    font-size: 16px;
  }
  .hs-submit {
    width: 40px;
    height: 40px;
  }
  .hs-clear {
    width: 32px;
    height: 32px;
  }
  .section-link {
    min-height: 40px;
    padding: 0 4px;
    margin: -10px -4px;
  }
}
</style>