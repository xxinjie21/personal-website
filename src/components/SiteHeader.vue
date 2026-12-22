<script setup>
// 顶栏：静态水豚品牌 + 首页 / 笔记库 / 小工具三项导航 + GitHub 入口
import { RouterLink, useRoute } from 'vue-router'
import Icon from './Icon.vue'
import { assetUrl } from '../lib/asset.js'
import { prefetchRoute } from '../router/index.js'

const emit = defineEmits(['search'])
const route = useRoute()

const links = [
  { label: '首页', to: '/' },
  { label: '笔记库', to: '/notes' },
  { label: '小工具', to: '/tools' },
]

function isActive(to) {
  if (to === '/') return route.path === '/'
  return route.path === to || route.path.startsWith(`${to}/`)
}

function onSearch() {
  emit('search')
}
</script>

<template>
  <header class="site-header">
    <div class="sh-inner">
      <RouterLink to="/" class="brand" aria-label="XXJ 首页">
        <img class="brand-mark" :src="assetUrl('images/capybara-mark.webp')" alt="" width="30" height="30" />
        <span class="brand-name">XXJ</span>
      </RouterLink>

      <nav class="nav" aria-label="主导航">
        <RouterLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="nav-link"
          :class="{ active: isActive(l.to) }"
          :aria-current="isActive(l.to) ? 'page' : undefined"
          @mouseenter="prefetchRoute(l.to)"
          @focus="prefetchRoute(l.to)"
        >
          {{ l.label }}
        </RouterLink>
      </nav>

      <div class="actions">
        <button type="button" class="search-trigger" aria-label="搜索笔记" @click="onSearch">
          <Icon name="search" :size="15" />
          <span class="search-label">搜索笔记</span>
          <kbd class="search-kbd">Ctrl K</kbd>
        </button>
        <a
          class="ghost-btn"
          href="https://github.com/xxinjie21/personal-website"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub 仓库"
          title="GitHub 仓库"
        >
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="currentColor">
            <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.04c-3.34.73-4.04-1.61-4.04-1.61-.55-1.38-1.33-1.75-1.33-1.75-1.09-.75.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.3.76-1.6-2.67-.31-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.31-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.61-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z" />
          </svg>
        </a>
      </div>
    </div>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 100;
  height: var(--nav-height);
  background: rgba(255, 253, 250, 0.94);
  border-bottom: 1px solid var(--border);
}
@supports (backdrop-filter: blur(12px)) {
  .site-header {
    background: rgba(255, 253, 250, 0.82);
    backdrop-filter: blur(12px);
  }
}
.sh-inner {
  max-width: 1440px;
  height: 100%;
  margin: 0 auto;
  padding: 0 clamp(16px, 3vw, 40px);
  display: flex;
  align-items: center;
  gap: 20px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex: none;
  color: var(--text);
  text-decoration: none;
}
.brand-mark {
  width: 30px;
  height: 30px;
  display: block;
  object-fit: contain;
  mix-blend-mode: multiply;
}
.brand-name {
  font-family: var(--font-serif);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.nav {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: 8px;
}
.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  color: var(--text-dim);
  font-size: 13px;
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.18s var(--ease), background 0.18s var(--ease);
}
.nav-link:hover {
  color: var(--text);
  background: rgba(126, 84, 46, 0.06);
}
.nav-link.active {
  color: var(--accent-cream);
  font-weight: 600;
  background: rgba(217, 87, 26, 0.08);
}
.nav-link.active::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 16px;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
  transform: translateX(-50%);
}
.actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 6px;
}
.search-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 8px 0 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(255, 253, 250, 0.7);
  color: var(--text-muted);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color 0.18s var(--ease), color 0.18s var(--ease), background 0.18s var(--ease);
}
.search-trigger:hover {
  color: var(--text);
  border-color: rgba(126, 84, 46, 0.3);
  background: var(--bg-panel);
}
.search-kbd {
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  padding: 3px 5px;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-muted);
  background: rgba(126, 84, 46, 0.04);
}
.ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: var(--text-dim);
  text-decoration: none;
  transition: color 0.18s var(--ease), background 0.18s var(--ease);
}
.ghost-btn:hover {
  color: var(--text);
  background: rgba(126, 84, 46, 0.07);
}
@media (max-width: 760px) {
  .sh-inner {
    gap: 10px;
  }
  .nav {
    margin-left: 0;
    gap: 0;
  }
  .nav-link {
    padding: 0 8px;
    font-size: 12.5px;
  }
  .search-label,
  .search-kbd {
    display: none;
  }
  .search-trigger {
    width: 32px;
    padding: 0;
    justify-content: center;
  }
}
@media (max-width: 420px) {
  .brand-name {
    display: none;
  }
  .sh-inner {
    gap: 6px;
  }
}
</style>