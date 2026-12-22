<script setup>
// 404：水豚插画 + 唯一搜索框 + 回首页 / 去笔记库
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { assetUrl } from '../lib/asset.js'

const router = useRouter()
const q = ref('')

function goSearch() {
  const kw = q.value.trim()
  router.push(kw ? { path: '/notes', query: { q: kw } } : { path: '/notes' })
}
</script>

<template>
  <section class="not-found">
    <div class="nf-inner">
      <p class="nf-code">404</p>
      <h1>这页笔记<br />还没长出来</h1>
      <p class="nf-hint">可能改名了，或者还在路上。</p>
      <img
        class="nf-art"
        :src="assetUrl('images/404-capybara.webp')"
        alt="戴着眼镜的水豚坐在书堆上，头上冒着三个问号"
        width="525"
        height="350"
      />
      <form class="nf-search" role="search" @submit.prevent="goSearch">
        <Icon name="search" :size="17" class="nf-search-icon" />
        <input
          v-model="q"
          type="search"
          placeholder="搜索笔记、专题或关键词…"
          aria-label="搜索笔记"
          autocomplete="off"
        />
        <button v-if="q.trim()" type="button" class="nf-clear" aria-label="清空搜索" @click="q = ''">
          <Icon name="close" :size="12" />
        </button>
      </form>
      <div class="nf-actions">
        <RouterLink to="/" class="btn btn-primary nf-home">
          回首页
          <Icon name="arrow-right" :size="14" />
        </RouterLink>
        <RouterLink to="/notes" class="btn">去笔记库</RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.not-found {
  min-height: calc(100vh - var(--nav-height));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(18px, 3vh, 34px) 16px;
}
.nf-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  width: 100%;
  max-width: 560px;
}
.nf-code {
  position: relative;
  margin: 0 0 12px;
  padding-bottom: 8px;
  font-family: var(--font-serif);
  font-size: clamp(34px, 4vw, 46px);
  font-weight: 700;
  line-height: 1;
  color: var(--accent);
  letter-spacing: 0.02em;
}
.nf-code::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 46px;
  height: 3px;
  border-radius: 999px;
  background: var(--accent);
  transform: translateX(-50%) rotate(-2deg);
}
.not-found h1 {
  margin: 0 0 12px;
  font-family: var(--font-serif);
  font-size: clamp(36px, 5.2vw, 54px);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.02em;
  color: var(--text);
}
.nf-hint {
  margin: 0 0 18px;
  font-size: 13.5px;
  color: var(--text-muted);
}
.nf-art {
  display: block;
  width: min(100%, 400px);
  height: auto;
  margin: 0 auto 18px;
  object-fit: contain;
  -webkit-mask-image: radial-gradient(ellipse 84% 82% at 50% 50%, var(--text) 58%, transparent 100%);
  mask-image: radial-gradient(ellipse 84% 82% at 50% 50%, var(--text) 58%, transparent 100%);
}
.nf-search {
  display: flex;
  align-items: center;
  gap: 9px;
  width: min(100%, 460px);
  height: 46px;
  margin-bottom: 16px;
  padding: 0 10px 0 16px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-panel);
  box-shadow: 0 10px 26px -24px rgba(60, 38, 18, 0.5);
  transition: border-color 0.18s var(--ease), box-shadow 0.18s var(--ease);
}
.nf-search:focus-within {
  border-color: rgba(217, 87, 26, 0.42);
  box-shadow: 0 0 0 3px rgba(217, 87, 26, 0.08);
}
.nf-search-icon {
  color: var(--text-muted);
}
.nf-search input {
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
.nf-search input::placeholder {
  color: var(--text-muted);
}
.nf-search input::-webkit-search-cancel-button {
  display: none;
}
.nf-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 50%;
  background: rgba(126, 84, 46, 0.07);
  color: var(--text-muted);
  cursor: pointer;
}
.nf-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}
.nf-actions .btn {
  min-height: 40px;
  padding: 0 20px;
  font-size: 13px;
  text-decoration: none;
}
.nf-home {
  gap: 6px;
}
@media (max-width: 640px) {
  .not-found {
    align-items: flex-start;
    padding-top: 26px;
  }
  .nf-art {
    width: min(100%, 300px);
    margin-bottom: 14px;
  }
  .not-found h1 {
    font-size: 34px;
  }
  .nf-hint {
    font-size: 14px;
  }
  .nf-search {
    height: 48px;
  }
  .nf-search input {
    font-size: 16px;
  }
  .nf-search button[type="submit"],
  .nf-clear {
    min-width: 36px;
    min-height: 36px;
  }
  .nf-actions .btn {
    min-height: 44px;
  }
}
</style>