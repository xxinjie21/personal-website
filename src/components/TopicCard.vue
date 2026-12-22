<script setup>
// 首页专题卡：编号、专题名、说明、篇数与最近更新时间
import { RouterLink } from 'vue-router'
import Icon from './Icon.vue'
import { formatDate } from '../lib/notes.js'

const props = defineProps({
  topic: { type: Object, required: true },
  count: { type: Number, default: 0 },
  updatedAt: { type: String, default: '' },
  index: { type: Number, default: 0 },
})
</script>

<template>
  <RouterLink :to="{ path: '/notes', query: { topic: props.topic.slug } }" class="topic-card">
    <div class="tc-head">
      <span class="tc-num">{{ String(index + 1).padStart(2, '0') }}</span>
      <span class="tc-arrow" aria-hidden="true"><Icon name="arrow-up-right" :size="14" /></span>
    </div>
    <h3 class="tc-title">{{ topic.label }}</h3>
    <p class="tc-desc">{{ topic.description }}</p>
    <p class="tc-meta">
      <span class="tc-count">{{ count }} 篇</span>
      <template v-if="updatedAt">
        <span class="tc-dot">·</span>
        <span>更新 {{ formatDate(updatedAt) }}</span>
      </template>
    </p>
  </RouterLink>
</template>

<style scoped>
.topic-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 172px;
  padding: 18px 18px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: rgba(255, 253, 250, 0.68);
  color: inherit;
  text-decoration: none;
  transition: transform 0.2s var(--ease), border-color 0.2s var(--ease), background 0.2s var(--ease),
    box-shadow 0.2s var(--ease);
}
.topic-card:hover {
  transform: translateY(-2px);
  border-color: rgba(217, 87, 26, 0.26);
  background: var(--bg-panel);
  box-shadow: 0 12px 30px -22px rgba(60, 38, 18, 0.45);
}
.tc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.tc-num {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--accent-soft);
}
.tc-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  color: var(--text-muted);
  background: rgba(126, 84, 46, 0.06);
  transition: color 0.2s var(--ease), background 0.2s var(--ease), transform 0.2s var(--ease);
}
.topic-card:hover .tc-arrow {
  color: var(--accent-cream);
  background: rgba(217, 87, 26, 0.1);
  transform: translate(1px, -1px);
}
.tc-title {
  margin: 0 0 6px;
  font-family: var(--font-serif);
  font-size: 19px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--text);
}
.tc-desc {
  margin: 0 0 14px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-muted);
}
.tc-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: auto 0 0;
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.tc-count {
  color: var(--text-dim);
}
.tc-dot {
  opacity: 0.55;
}
</style>