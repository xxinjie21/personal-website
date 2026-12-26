# personal-website — Obsidian 知识库静态站

<div align="center">

[![Build Site](https://github.com/xxinjie21/personal-website/actions/workflows/build.yml/badge.svg)](https://github.com/xxinjie21/personal-website/actions/workflows/build.yml)
[![Vue](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white)](https://vitejs.dev/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**Obsidian 笔记库转 Vue 3 + Vite 静态站，自动解析 Markdown frontmatter 与 `[[wikilink]]`，GitHub Pages 部署。**

**🔗 站点：** https://xxinjie21.github.io/personal-website/

</div>

## 一句话定位

Obsidian 知识库静态站 — Vue 3 + Vite；Markdown frontmatter 与 `[[wikilink]]` 解析，GitHub Pages 自动部署。

## 亮点/特性

- Obsidian 笔记解析：读取 Markdown frontmatter 与 `[[wikilink]]` 双向链接，生成站点索引
- 自定义页面：`custom-pages/` 下的 HTML 模板与 `_embed/` 嵌入页
- 历史模式路由：history 模式，`#` 锚点，GitHub Pages `404.html` 兜底
- 离线状态：localStorage 缓存浏览状态
- 自动部署：push 或 `repository_dispatch` 触发 GitHub Actions 构建并发布 Pages

## 技术栈

| 层 | 技术 | 版本 | 用途 |
|---|---|---|---|
| 前端框架 | Vue 3 | 3.x | 界面构建 |
| 构建工具 | Vite | 5 | 开发服务器与生产构建 |
| 路由 | Vue Router | history 模式 | 页面导航 |
| 状态管理 | 本地 localStorage | — | 离线缓存 |
| CI/CD | GitHub Actions | build.yml | 构建 + Pages 部署 |
| 部署 | GitHub Pages | — | 静态站托管 |

## 目录结构

```
personal-website/
├── .github/workflows/build.yml   # CI：构建并部署到 Pages
├── index.html                    # 入口 HTML
├── LICENSE                       # MIT 许可证
├── package.json                  # 依赖与脚本
├── package-lock.json             # 锁文件
├── vite.config.js                # Vite 配置
├── .gitignore
├── .gitmodules
├── src/
│   ├── layouts/                  # 布局组件
│   ├── views/                    # 首页/笔记页/自定义页
│   ├── components/               # 可复用组件（含 3D 图谱）
│   ├── router/                   # history 路由与锚点处理
│   ├── lib/store.js              # 全局状态（localStorage）
│   ├── lib/graph.js              # 知识图谱构建
│   └── style/                    # CSS 样式
├── build-script/                 # Markdown / frontmatter / 链接 / 图谱解析脚本
├── custom-pages/                 # 自定义 HTML 页（含 _embed/ 嵌入页）
├── notes/                        # Obsidian 笔记源（Gitee 镜像 git 仓库）
├── public/                       # favicon、pagedocs 等静态资源
└── docs/                         # 项目文档
```

> `custom-pages/<slug>` 对应 `public/pagedocs/<slug>.html`。  
> dev 服务器下 `.html` 文件直接以静态资源方式服务；生产环境由 Pages 托管。  
> `custom-pages/_embed/` 中的嵌入页解析后输出至 `public/embed/`，页面内引用 `../embed/<file>.html`。  
> `notes/` 为 Gitee  obsidian-notes 镜像，通过 `git pull` 更新，`npm run parse` 将其解析为站点数据。

## 快速开始

### 前置条件

| 组件 | 版本 | 说明 |
|---|---|---|
| Node.js | 18+ | |
| npm | 9+ | 随 Node 提供 |

### 安装与运行

```bash
npm install
npm run parse     # 解析 notes/，生成 custom-pages/ 与 src/data/site-manifest.json
npm run dev       # 启动开发服务器 http://localhost:5173
npm run build     # 构建 dist/（生产环境）
npm run preview   # 预览生产构建
```

## CI / 部署

`.github/workflows/build.yml`：

- 触发：push `master` 分支、手动 Run workflow、`repository_dispatch`（`gitee-notes-updated` 事件，由 Gitee Cloudflare Worker `gitee-notes-sync` 触发）
- 构建：`checkout` → `git submodule update --remote notes` → `npm ci` → `npm run build` → 生成 `dist/index.html` 与 `dist/404.html`（history 模式兜底）
- 部署：`actions/deploy-pages` 发布到 GitHub Pages
- Pages 构建时设置 `VITE_BASE=/personal-website/`（开发环境默认 `/`）

## Markdown 编写规范

- 笔记文件放在 `notes/`，带标准 Markdown frontmatter
- 使用 `[[wikilink]]` 建立笔记间双向链接，解析后出现在知识图谱中
- 运行 `npm run parse` 后，frontmatter 与链接会被写入 `src/data/site-manifest.json`

## 已知限制

- 离线状态仅缓存浏览状态，不支持完整离线浏览
- `notes/` 为 Gitee 镜像，依赖 `git pull` 同步，同步失败时站点内容为旧版本
- history 模式下，刷新深层路由页会回退到 `404.html`，由 Pages 配置兜底

## License

[MIT](./LICENSE) © 2026 xxinjie21
