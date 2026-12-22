<template>
  <footer class="site-footer">
    <p>来自 XXJ 的 Obsidian 个人笔记 · <a href="https://github.com/xxinjie21/personal-website" target="_blank" rel="noopener noreferrer">GitHub</a></p>
  </footer>
</template>

<style scoped>
.site-footer {
  width: 100%;
  max-width: 1440px;
  box-sizing: border-box;
  margin: 12px auto 0;
  padding: 6px clamp(16px, 3vw, 40px) calc(8px + env(safe-area-inset-bottom));
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.7;
}
.site-footer p {
  margin: 0;
}
.site-footer a {
  color: var(--text-dim);
  text-decoration: underline;
  text-decoration-color: rgba(126, 84, 46, 0.3);
  text-underline-offset: 3px;
  transition: color 0.18s var(--ease);
}
.site-footer a:hover {
  color: var(--accent-cream);
}
@media (max-width: 640px) {
  .site-footer a {
    display: inline-block;
    padding: 12px 8px;
    margin: -12px -8px;
  }
}
</style>