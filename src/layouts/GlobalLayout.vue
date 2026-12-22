<script setup>
// 全局壳：静态水豚顶栏 + 内容插槽，不再挂全站滚动进度条 / 无限动效
import { onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteHeader from '../components/SiteHeader.vue'

const route = useRoute()
const router = useRouter()

function onSearch() {
  if (route.path === '/') {
    window.dispatchEvent(new CustomEvent('home:focus-search'))
    return
  }
  if (route.path === '/notes') {
    router.push({ path: '/notes', query: { ...route.query, focus: 'search' } })
    return
  }
  router.push({ path: '/notes', query: { focus: 'search' } })
}

function onKey(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    onSearch()
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <SiteHeader @search="onSearch" />
  <main class="app-content">
    <slot />
  </main>
</template>

<style scoped>
.app-content {
  min-height: calc(100vh - var(--nav-height));
}
</style>