<template>
  <footer class="site-footer">
    <div class="sf-inner">
      <p>来自 XXJ 的 Obsidian 个人笔记 · <a href="https://github.com/xxinjie21/personal-website" target="_blank" rel="noopener noreferrer">GitHub</a></p>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  margin-top: 16px;
  border-top: 1px solid var(--border);
}
.sf-inner {
  max-width: 1440px;
  margin: 0 auto;
  padding: 10px clamp(16px, 3vw, 40px) 12px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.7;
}
.sf-inner p {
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
</style>