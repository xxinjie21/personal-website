# personal-website

<div align="center">

[![Build Site](https://github.com/xxinjie21/personal-website/actions/workflows/build.yml/badge.svg)](https://github.com/xxinjie21/personal-website/actions/workflows/build.yml)
[![Vue](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white)](https://vitejs.dev/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**个人知识站点 · 纯静态、只读的 Obsidian 笔记库与自制 HTML 工具页展示站**

**在线访问**：[https://xxinjie21.github.io/personal-website/](https://xxinjie21.github.io/personal-website/)

</div>

## 特性

- **Obsidian 笔记渲染**：解析 Markdown frontmatter、`[[双链]]`、标签与图片，生成可检索的笔记树与索引
- **自定义工具页**：`custom-pages/` 放入独立 HTML 即自动发现并生成卡片；`_embed/` 中的内嵌页按需加载
- **干净路由**：history 模式（无 `#`），GitHub Pages 上用 `404.html` 回退承接深链
- **纯只读、无后端**：不写 localStorage、不请求接口、不保存学习状态
- **自动构建部署**：push、外部 webhook（`repository_dispatch`）与每日定时兜底触发 GitHub Actions 构建并发布 Pages

## 目录结构

```
personal-website/
├── src/
│   ├── layouts/      # 全局布局：顶部导航、倒计时、只读徽标
│   ├── views/        # 主页 / 笔记页 / 自定义页面
│   ├── components/   # 阅读器、文件树、图标、首页 3D 雕塑
│   ├── router/       # history 路由（无 # 的干净路径）
│   ├── lib/store.js  # 只读空进度（不存任何数据）
│   ├── lib/graph.js  # 双链解析、笔记索引
│   ├── style/        # 暖白亮色主题 CSS 变量
│   └── data/         # parse 脚本生成的 site-manifest.json
├── custom-pages/     # 自制 HTML 页面，丢进来即自动识别；_embed/ 放页面内嵌的独立资源
├── notes/            # Gitee 笔记库（git 子模块：xxj0817/obsidian-notes）
├── build-script/     # 解析 md / frontmatter / 双链 / 标签 / 页面清单
└── public/           # favicon、笔记图片、自定义页构建副本（pagedocs/，由 parse 生成）
```

> 自定义页路由是 `/custom-pages/<slug>`，但静态副本放在 `public/pagedocs/<slug>.html`：
> 两者同目录时 dev server 会按 `.html` 回落，把源 HTML 直接吐给路由，站点外壳就没了。

> 页面内嵌的独立 HTML（如词汇图谱）放 `custom-pages/_embed/`，parse 时复制到 `public/embed/`：
> 下划线前缀不会被扫成一张卡片，页面里用 `../embed/<file>.html` 按需加载，首屏不必解析它。

> `notes/` 为子模块：更新笔记后在 `notes/` 内 `git pull`，再回到项目根目录 `npm run parse` 重新生成清单。

## 命令

```bash
npm install
npm run parse     # 扫描 notes/ 与 custom-pages/，生成 src/data/site-manifest.json
npm run dev       # 本地开发 http://localhost:5173
npm run build     # 产出 dist/（静态托管）
npm run preview   # 预览构建产物
```

## 部署

`.github/workflows/build.yml`：

- 触发：push master / 手动 Run workflow / `repository_dispatch`（`gitee-notes-updated`，由 Cloudflare Worker `gitee-notes-sync` 每分钟检查 Gitee 后触发）/ 每日兜底
- 流程：checkout（含子模块）→ `git submodule update --remote notes` → `npm ci` → `npm run build` → 复制 `dist/index.html` 为 `dist/404.html`（history 路由回退）→ `actions/deploy-pages`
- Pages 子路径部署时 `VITE_BASE=/personal-website/` 控制资源前缀；本地 dev 默认 `/`

详见 `部署与同步说明.md`。

## 说明

- 站点纯只读：不写入 localStorage、不请求后端、不保存学习状态
- 深链（`/notes?note=...`）走 Pages 的 404 回退，页面正常渲染但 HTTP 状态为 404，属 GitHub Pages 固有行为

## License

[MIT](./LICENSE) © 2026 xxinjie21
