<script setup>
// 小工具：只展示 TOOL_META 白名单里的工具；列表是静态预览卡，详情页内嵌工具本身
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import SiteFooter from '../components/SiteFooter.vue'
import { TOOL_META, getToolMeta } from '../config/tools.js'
import { assetUrl } from '../lib/asset.js'
import { registerPageMeta } from '../lib/page-meta.js'

const route = useRoute()
const router = useRouter()

const allPages = ref([])
const loaded = ref(false)
const iframeReady = ref(false)

const routeSlug = computed(() => {
  const s = route.params.slug
  return typeof s === 'string' ? s : ''
})

const tools = computed(() => {
  return allPages.value
    .filter((p) => p && Object.prototype.hasOwnProperty.call(TOOL_META, p.slug))
    .map((p) => ({ ...p, meta: getToolMeta(p.slug) }))
    .sort((a, b) => (a.meta.order || 99) - (b.meta.order || 99))
})

const selected = computed(() => {
  if (!routeSlug.value) return null
  return tools.value.find((t) => t.slug === routeSlug.value) || null
})

const missing = computed(() => loaded.value && Boolean(routeSlug.value) && !selected.value)

function openHref(slug) {
  return `/tools/${slug}`
}

function pagedocUrl(file) {
  return `${import.meta.env.BASE_URL}pagedocs/${file}`
}

function updateMeta() {
  if (routeSlug.value && selected.value) {
    const t = selected.value
    registerPageMeta(`/tools/${t.slug}`, t.title, `${t.title}：${t.meta.description || 'XXJ 的小工具'}。`)
    return
  }
  registerPageMeta('/tools', '小工具', 'XXJ 的公开小工具：考研英语单词与长难句。')
}

watch(
  () => route.params.slug,
  (slug) => {
    if (slug === 'design-refs') {
      router.replace({ path: '/tools' })
    }
  },
  { immediate: true }
)

watch(routeSlug, () => {
  iframeReady.value = false
})

watch([selected, loaded, routeSlug], updateMeta, { immediate: true })

onMounted(async () => {
  try {
    const m = await import('../data/site-manifest.json')
    const data = m.default || m
    allPages.value = data.customPages || []
  } catch {
    allPages.value = []
  }
  loaded.value = true
  updateMeta()
})
</script>

<template>
  <div class="tools-page">
    <!-- 详情：内嵌真实工具 -->
    <div v-if="routeSlug && selected" class="tool-live">
      <div class="live-bar">
        <div class="live-copy">
          <RouterLink to="/tools" class="live-back">
            <Icon name="chevron-left" :size="13" />
            全部小工具
          </RouterLink>
          <h1>{{ selected.title }}</h1>
        </div>
        <a class="btn live-new" :href="pagedocUrl(selected.file)" target="_blank" rel="noopener noreferrer">
          新窗口打开
          <Icon name="arrow-up-right" :size="13" />
        </a>
      </div>
      <div class="live-frame">
        <div v-if="!iframeReady" class="live-loading" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
        <iframe
          :key="selected.slug"
          :src="pagedocUrl(selected.file)"
          :title="selected.title"
          loading="eager"
          @load="iframeReady = true"
        ></iframe>
      </div>
    </div>

    <!-- 列表：概念稿里的卡片页 -->
    <template v-else>
      <div class="tools-inner">
        <header class="tools-head">
          <p class="eyebrow">TOOLS / {{ tools.length }}</p>
          <h1>小工具</h1>
          <p class="tools-sub">一些打开即用的小东西。</p>
        </header>

        <div v-if="!loaded" class="tool-grid" aria-hidden="true">
          <div class="tool-skeleton">
            <span class="ts-preview"></span>
            <span class="ts-title"></span>
            <span class="ts-line"></span>
            <span class="ts-btn"></span>
          </div>
        </div>

        <div v-else-if="missing" class="tools-empty">
          <span class="empty-icon" aria-hidden="true"><Icon name="search" :size="22" /></span>
          <h2>没有找到这个小工具</h2>
          <p>它可能已经下线了，回到小工具页看看现有的工具。</p>
          <RouterLink to="/tools" class="btn btn-primary">查看全部小工具</RouterLink>
        </div>

        <div v-else-if="!tools.length" class="tools-empty">
          <h2>暂时还没有小工具</h2>
          <p>之后做好了会放在这里。</p>
        </div>

        <div v-else class="tool-grid">
          <article v-for="t in tools" :key="t.slug" class="tool-card">
            <div class="tc-frame">
              <div class="tc-dots" aria-hidden="true"><i></i><i></i><i></i></div>
              <div class="tc-shot">
                <img
                  :src="assetUrl(t.meta.preview)"
                  :alt="`${t.title} 预览图`"
                  width="680"
                  height="425"
                  loading="lazy"
                />
              </div>
            </div>
            <div class="tc-body">
              <h2 class="tc-title">{{ t.title }}</h2>
              <p class="tc-desc">{{ t.meta.description }}</p>
              <ul v-if="t.meta.tags?.length" class="tc-tags" aria-label="标签">
                <li v-for="tag in t.meta.tags" :key="tag">{{ tag }}</li>
              </ul>
              <RouterLink :to="openHref(t.slug)" class="tool-open">
                打开工具
                <Icon name="arrow-up-right" :size="14" />
              </RouterLink>
            </div>
          </article>
        </div>

        <p v-if="loaded && tools.length" class="tools-more">以后还会更多</p>
      </div>
      <SiteFooter />
    </template>
  </div>
</template>

<style scoped>
.tools-page {
  min-height: calc(100vh - var(--nav-height));
  display: flex;
  flex-direction: column;
}
.tools-inner {
  flex: 1 1 auto;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: clamp(28px, 4vw, 52px) clamp(16px, 3vw, 40px) 0;
}
.tools-head {
  margin-bottom: clamp(22px, 3vw, 34px);
}
.eyebrow {
  display: block;
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--accent-soft);
}
.tools-head h1 {
  margin: 0 0 10px;
  font-family: var(--font-serif);
  font-size: clamp(34px, 4.6vw, 56px);
  font-weight: 700;
  line-height: 1.1;
  color: var(--text);
}
.tools-sub {
  margin: 0;
  font-size: 14px;
  color: var(--text-muted);
}
.tool-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(18px, 2.2vw, 28px);
  align-items: start;
}
.tool-card {
  min-width: 0;
  padding: clamp(14px, 1.6vw, 20px);
  border: 1px solid var(--border);
  border-radius: 20px;
  background: rgba(255, 253, 250, 0.72);
  box-shadow: 0 20px 44px -38px rgba(60, 38, 18, 0.5);
  transition: border-color 0.22s var(--ease), box-shadow 0.22s var(--ease), transform 0.22s var(--ease);
}
.tool-card:hover {
  border-color: rgba(217, 87, 26, 0.24);
  box-shadow: 0 24px 46px -34px rgba(60, 38, 18, 0.48);
  transform: translateY(-2px);
}
.tc-frame {
  padding: 10px 10px 12px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--panel-solid);
}
.tc-dots {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 16px;
  padding: 0 4px;
  margin-bottom: 6px;
}
.tc-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--dot-coral);
}
.tc-dots i:nth-child(2) {
  background: var(--dot-amber);
}
.tc-dots i:nth-child(3) {
  background: var(--dot-sage);
}
.tc-shot {
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid rgba(126, 84, 46, 0.1);
  background: var(--bg);
}
.tc-shot img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 680 / 425;
  object-fit: cover;
}
.tc-body {
  padding: 16px 4px 4px;
}
.tc-title {
  margin: 0 0 6px;
  font-family: var(--font-serif);
  font-size: 21px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--text);
}
.tc-desc {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-muted);
}
.tc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  list-style: none;
  margin: 0 0 16px;
  padding: 0;
}
.tc-tags li {
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 11.5px;
  color: var(--text-dim);
  background: rgba(255, 253, 250, 0.6);
}
.tool-open {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 18px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--accent-cream);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: background 0.18s var(--ease), color 0.18s var(--ease);
}
.tool-open:hover {
  background: var(--accent);
  color: var(--panel-solid);
}
.tools-more {
  margin: 34px 0 0;
  font-size: 12px;
  text-align: center;
  color: var(--text-muted);
}
.tools-more::before,
.tools-more::after {
  content: '';
  display: inline-block;
  width: 26px;
  height: 1px;
  margin: 0 10px;
  vertical-align: middle;
  background: var(--border);
}
.tool-skeleton {
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: rgba(255, 253, 250, 0.56);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tool-skeleton span {
  display: block;
  border-radius: 8px;
  background: rgba(126, 84, 46, 0.07);
}
.ts-preview {
  height: 210px;
}
.ts-title {
  width: 46%;
  height: 20px;
  margin-top: 4px;
}
.ts-line {
  width: 72%;
  height: 12px;
}
.ts-btn {
  width: 104px;
  height: 34px;
  border-radius: 999px !important;
}
.tools-empty {
  padding: 56px 16px 72px;
  text-align: center;
  color: var(--text-muted);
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
.tools-empty h2 {
  margin: 0 0 8px;
  font-family: var(--font-serif);
  font-size: 21px;
  font-weight: 600;
  color: var(--text);
}
.tools-empty p {
  margin: 0 0 18px;
  font-size: 13px;
}

/* 工具详情：内嵌 iframe，不留站点 footer */
.tool-live {
  flex: 1 1 auto;
  min-height: 0;
  height: calc(100dvh - var(--nav-height));
  display: flex;
  flex-direction: column;
  padding: 12px clamp(12px, 2vw, 24px) clamp(12px, 2vw, 20px);
}
.live-bar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 2px 0 12px;
}
.live-copy {
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 14px;
  flex-wrap: wrap;
}
.live-back {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  order: -1;
  font-size: 12.5px;
  color: var(--text-muted);
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.18s var(--ease);
}
.live-back:hover {
  color: var(--accent-cream);
}
.live-bar h1 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.live-new {
  flex: none;
  min-height: 34px;
  padding: 0 12px;
  font-size: 12.5px;
  gap: 5px;
  text-decoration: none;
}
.live-frame {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-panel);
}
.live-frame iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: var(--bg-panel);
}
.live-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  background: var(--bg-panel);
}
.live-loading span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.55;
}

@media (max-width: 760px) {
  .tool-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .live-bar {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }
  .live-copy {
    align-items: center;
  }
  .tool-live {
    padding: 10px 10px 12px;
    height: calc(100dvh - var(--nav-height));
  }
  .live-bar h1 {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tool-card,
  .tool-card:hover {
    transform: none;
  }
}
</style>