# AI 页面改造实施文档

> 本文件是给执行改造的 AI / 开发者看的唯一实施规范。  
> 先完整读完本文，再改代码。不要凭旧截图或个人喜好改设计。  
> 当前阶段只写文档，**本文档本身不改项目代码**；真正实施时按本文第 12 节顺序执行。

---

## 0. 一句话目标

把当前“个人展示站 + Obsidian 阅读器 + 自定义页抽屉”，改造成一个**干净、专业、可直接分享给身边人阅读的公开 Obsidian 知识库产品**。

必须具备的特征：

1. 一级导航只有 **首页 / 笔记库 / 小工具** 三个入口。
2. 内容主体是文档和笔记；**专题不是独立页面**，只是笔记库的筛选状态。
3. **水豚吉祥物保留**，但做成品牌角色，不做持续走动、旋转等干扰阅读的装饰动画。
4. 视觉沿用暖纸底、衬线标题、墨色正文、赭红强调色；阅读页在现有 `NoteReader` 基础上微调，**不重排三栏，不加大间距**。
5. **阅读页干净清爽，正文绝对主体，不放页脚 / 版权 / Made with / 新建笔记 / 导入 / 设置**。
6. 同一内容在一页内只出现一次；每页只承担一个主任务。
7. 站点可以完全静态部署在 GitHub Pages 子路径下，所有资源路径必须兼容 `import.meta.env.BASE_URL`。

---

## 1. 硬性约束（Executing AI MUST follow）

### 1.1 禁止事项

- **禁止**新增 `专题` 一级导航或独立 `/collections` 页。
- **禁止**新增 `关于` 页、`知识地图` 页。
- **禁止**在阅读页放页脚、版权栏、`保留所有权利`、`Made with ♥ by XXJ`。
- **禁止**在阅读页侧栏出现 `新建笔记`、`导入`、`设置` 这三项，以及任何编辑 / 管理入口。
- **禁止**改回“三张独立白卡 + 大间距”的阅读页布局；三栏必须保持现有零间距、细线分隔。
- **禁止**在首页放 3D 知识星盘、打字机标题、磁吸按钮、卡片聚光、爬行水豚、全屏动画。
- **禁止**在笔记库首页 / 小工具列表中使用实时 `iframe` 当缩略图；列表页只用静态图片。
- **禁止**引入登录、后端、数据库、上传、在线编辑功能；站点保持纯静态只读。
- **禁止**新增网络字体请求；继续使用 `theme.css` 里的系统字体栈。
- **禁止**删除或修改 `notes/` 下的源笔记内容。
- **禁止**静默删除数据；不直接删改 `notes/` 源笔记文件。
- **禁止**在实现中保留旧文案：`笔记不是仓库，是河床`、`知识地图 · 2026`、`移动光标 · 知识星盘会跟着转`、`自定义页`、`一页一件小事，都放在这里`、`继续上次`、`在首页图谱里点一个节点`、`去新建吗？`、`保留所有权利`、`Made with`。

### 1.2 允许保留 / 复用

- 现有暖纸色体系、字体栈、`.btn` / `.btn-primary` 的胶囊按钮、`Icon.vue` 线性图标、`NoteReader` 阅读器、`NoteTree`、`NoteTreeNode`、`NotesView` 的拖拽分栏 / 标签页 / 大纲 / 双向链接 / 移动端抽屉。
- `notes/` 的 Obsidian Markdown 内容、双链、图片资源处理逻辑。
- `custom-pages/` 下的 HTML 工具和 `public/pagedocs/` 的 iframe 复制机制。
- `页面设计稿/` 里的水豚插画和工具预览截图，可裁切为线上图片素材。

### 1.3 基本工作方式

- 使用 Vue 3 `<script setup>` + Vue Router 4，不改技术栈，不引入 UI 组件库。
- 先读代码再改；改完必须运行 `npm run build`；如修改解析脚本，先运行 `npm run parse`。
- 组件样式使用 `<style scoped>`；公共令牌 / 基础样式放 `src/style/theme.css`。
- 如果某个建议与现有代码冲突，以**功能正确、无重复、阅读页干净、子路径可部署**为优先；在交付说明中记录差异。

---

## 2. 最终信息架构与路由契约

### 2.1 一级导航（唯一）

顶部导航严格按以下顺序：

| 导航文字 | 路由 | 组件 | 说明 |
|---|---|---|---|
| 首页 | `/` | `HomeView.vue` | 知识库门面 + 搜索 + 专题快捷入口 + 最近更新 |
| 笔记库 | `/notes` | `NotesIndexView.vue` | 唯一的内容查找页；专题筛选在这里发生 |
| 小工具 | `/tools` | `ToolsView.vue` | 工具列表；详情为 `/tools/:slug` |

右侧只保留一个外链：`GitHub`（外链到 `https://github.com/xxinjie21`）。  
**不要在顶栏放全局搜索图标**；搜索框放在首页首屏和笔记库页面内，阅读页内用左栏筛选 / `⌘K`。

### 2.2 完整路由表

| 路径 | name | 组件 | 说明 |
|---|---|---|---|
| `/` | `home` | `HomeView.vue` | 首页 |
| `/notes` | `notes-index` | `NotesIndexView.vue` | 笔记库索引页 |
| `/notes/:slug` | `note-reader` | `NotesView.vue` | 三栏笔记阅读页 |
| `/tools/:slug?` | `tools` | `ToolsView.vue` | 小工具列表 + 工具详情（同一个组件，按 `route.params.slug` 切换） |
| `/custom-pages/:page?` | — | redirect | 兼容旧链接：跳到 `/tools` 或 `/tools/:page`，保留 query |
| `/:pathMatch(.*)*` | `not-found` | `NotFoundView.vue` | 404 |

### 2.3 旧链接兼容（必须实现）

在 `src/router/index.js` 增加 `router.beforeEach`：

1. **`/notes?note=xxx` → `/notes/xxx`**
   - 保留其他 query（`topic`、`q` 等）；`note` 从 query 移除。
   - 注意旧分享链接可能带有 hash 前缀 `/#/notes?note=xxx`，保留现有 `window.history.replaceState` 处理，并确保替换后仍能命中 beforeEach 重定向。
2. **`/notes?dir=考研` → 映射到专题筛选**
   - 如果 `dir` 匹配 `TOPICS` 中某个 `topic.dir`（相等或以 `dir/` 开头），跳到 `/notes?topic=<topic.slug>`。
   - 匹配不到（例如不存在的目录）则跳到 `/notes`，不要报错。
   - 保留 `q`。
3. **`/custom-pages` → `/tools`；`/custom-pages/:page` → `/tools/:page`**，保留 query。
4. **无效 note slug**：不自动打开其他笔记；阅读页显示“这篇笔记不存在 / 返回笔记库”的空状态，或重定向到 404；禁止静默落到第一篇。
5. 保留 `router.afterEach(applyRouteMeta)`；更新每个路由的 `meta.title` / `meta.description`。
6. `prefetchRoute` 的 `loaders` key 改为 `home`、`notes-index`、`note-reader`、`tools`、`not-found`；`warmers` 为 `notes-index` 和 `note-reader` 预热 `NoteReader.vue`。
7. 空闲预取改预取 `/notes` 与 `/tools`；判断当前路径不要再用 `/custom-pages`，改用 `/tools`。

### 2.4 路由懒加载与转场

- 路由仍用动态 `import()` 按页懒加载。
- `HomeView` 不再 import `KnowledgeOrrery` / `three-orrery`，首页不加载 Three.js。
- 保留现有 View Transitions，但样式调整为 180–240ms 的轻淡入上浮；`prefers-reduced-motion` 下禁用。
- 笔记页内切换笔记仍用 `router.replace()`，不改变页面转场，不产生大量历史记录；从索引页点进阅读页用正常的 `<router-link>` / `router.push()`，让浏览器后退回到索引页。

---

## 3. 页面职责与“去重”规则

### 3.1 每页唯一主任务

| 页面 | 唯一主任务 | 允许出现的模块 | 禁止出现的模块 |
|---|---|---|---|
| 首页 `/` | 说明这是什么 + 分流 | Hero（标题、简介、唯一搜索框、按钮、水豚插画）、6 个专题快捷卡、最近更新 5 条、极简 footer | 精选笔记区、专题代表笔记、统计大卡、关于卡、知识星盘、第二个搜索框 |
| 笔记库索引 `/notes` | 找笔记 | 标题、简介、唯一搜索框、主题筛选胶囊、单一笔记列表、分页、空状态 | “从这里开始”重复卡片区、右侧最近更新 / 热门标签栏、第二个搜索图标、底部统计条 |
| 阅读页 `/notes/:slug` | 读笔记 | 左文件树、中多标签正文、右大纲 / 链接、移动端抽屉 | 页脚、版权、Made with、新建 / 导入 / 设置、知识库营销模块 |
| 小工具 `/tools` | 列工具 | 标题、简介、工具卡片（静态预览图 + 名称 + 一句用途 + 打开按钮） | 实时 iframe 缩略图、3D 倾斜 / 聚光、继续上次吸顶条 |
| 工具详情 `/tools/:slug` | 使用工具 | 全屏 iframe、返回小工具的入口 | 其他营销模块 |
| 404 | 把人送回 | 水豚插画、404、标题、说明、搜索框、回首页 / 去笔记库按钮 | 技术同步说明（Gitee 等）、其他内容 |

### 3.2 同一内容只出现一次

- **首页**：同一篇笔记只允许出现在“最近更新”列表一次；专题卡里**不显示**笔记标题，只显示专题名、说明、篇数、更新时间。
- **笔记库**：每篇笔记只出现在列表一次；v1 **不加推荐角标、不加建议先读角标**，不另开精选区。
- **专题筛选**：专题不是页面；选专题只是给笔记库加筛选条件，不在首页或笔记库中再复制一份专题详情。
- **阅读页**：面包屑不包含当前笔记标题（只显示 `笔记库 / 文件夹路径`），标题只在正文头部出现一次；顶部 tags / 统计信息只出现一次。
- **小工具**：列表页只显示静态预览图，只有进入详情页才加载 iframe；不在同一页同时出现两个相同工具的链接卡。
- **搜索**：首页一个搜索框、笔记库索引一个搜索框；其他页面不重复放搜索框；阅读页的左栏筛选框属于笔记树局部筛选，保留但不要额外增加全局搜索框。

---

## 4. 视觉系统与设计令牌

### 4.1 设计气质

- 暖纸底、墨色文字、赭红单一强调色、鼠尾草灰 / 水豚棕作低饱和辅助色。
- 标题衬线，正文无衬线，代码 / 时间等数字可用等宽字体。
- 产品级克制：细边框、少阴影、无持续发光、无玻璃拟态、无 3D 倾斜、无光标跟随聚光。
- 页面留白用于分隔区块；**阅读器内部三栏零间距**（使用 1px 分隔线，不是卡片间隙）。

### 4.2 现有令牌（优先复用，不另起炉灶）

在 `src/style/theme.css` 中已有：

```css
--bg: #f7f2ec;
--bg-deep: #efe6da;
--panel: rgba(255, 253, 250, 0.76);
--panel-solid: #fffdfa;
--text: #241a12;
--text-dim: #564334;
--muted: #7a6252;
--line: rgba(126, 84, 46, 0.16);
--line-strong: rgba(126, 84, 46, 0.32);
--accent: #d9571a;
--accent-soft: #b8641f;
--accent-cream: #7c3611;
--border: rgba(126, 84, 46, 0.18);
--bg-panel: #fffdfa;
--nav-height: 42px;
--radius: 18px;
--radius-sm: 12px;
--ease: cubic-bezier(0.22, 0.8, 0.2, 1);
--font-sans: ...;
--font-serif: Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', 'SimSun', serif;
--font-mono: ...;
```

补充建议（可选，加在 `:root`）：

```css
--capybara-brown: #a86636;
--capybara-deep: #7d4b26;
--paper-card: #fffdfa;
--paper-border: rgba(126, 84, 46, 0.16);
--space-1: 4px;
--space-2: 8px;
--space-3: 12px;
--space-4: 16px;
--space-5: 24px;
--space-6: 32px;
--space-7: 48px;
--content-max: 1120px;
```

### 4.3 字体规范

- 页面大标题：`font-family: var(--font-serif)`，`font-weight: 500/600`，桌面 `clamp(34px, 4vw, 48px)`，行高 1.2–1.3。
- 首页 Hero 标题：`clamp(38px, 4.8vw, 56px)`，行高 1.15，避免全屏超大口号。
- 正文：`var(--font-sans)` 16px，行高 1.85（阅读页保持现有 1.9 左右）；不要改字体栈。
- 元信息 / 日期 / 数字：`var(--font-mono)`，11–12px，颜色 `var(--muted)`。
- 小标题 / 卡片标题：正文无衬线 15–17px，字重 600；专题卡标题可混用衬线 20px。

### 4.4 间距 / 圆角 / 边框 / 阴影

- 间距只用 4 的倍数：4 / 8 / 12 / 16 / 24 / 32 / 48 / 64。
- 常规卡片：`background: var(--paper-card); border: 1px solid var(--paper-border); border-radius: 12px;`，不使用大阴影。
- 按钮沿用 `.btn` / `.btn-primary`，高度 40px，胶囊圆角；不要改为发光渐变重阴影。
- 输入框：高度 44–48px，圆角 10–12px，1px 边框；聚焦时用 `--focus-ring` 外圈，不要发光。
- 卡片 hover：边框略加深 + `translateY(-2px)`，160–180ms；禁止 3D 旋转 / 跟随光斑。
- **阅读器三栏**：间距 0，用现有 `.splitter` 实现；左右栏与正文区紧贴，禁止增加 `gap` 或 `padding` 把栏分开。

### 4.5 动效限制

- 全站删除无限循环动画：Logo 旋转 / 呼吸 / 描线重画、水豚爬行、呼吸点、打字机、星盘转动等全部移除。
- 仅保留：
  - 页面首屏 / 列表轻微淡入上浮（≤ 240ms，位移 ≤ 8px；不要让内容依赖动画才可见）。
  - hover / active 状态 120–200ms。
  - 路由 View Transition 180–240ms。
  - 阅读页正文切篇的轻微淡入（现有 340ms 可降到 220–280ms；不影响阅读）。
- `prefers-reduced-motion: reduce` 时禁用所有非必要动画、过渡、平滑滚动和 View Transition。
- 不允许 `scroll-behavior: smooth` 影响长文阅读。
- 任何进视口 / 悬停触发的 JS 动画必须可被 reduced-motion 禁用。

---

## 5. 图片素材使用规范（来自 `页面设计稿/`）

概念图文件在当前项目 `页面设计稿/` 目录：

- `01-首页.png`（1942×1214）
- `02-笔记库-全部.png`
- `03-笔记阅读页.png`（只参考配色 / 排版风格，**不参考间距和页脚**）
- `04-小工具.png`
- `05-404.png`

### 5.1 可直接裁切复用的图片部分

执行 AI 先用图片查看工具检查原图像素边界，再裁切保存到 `public/images/`。不要整张概念图当网页背景使用。

| 输出文件 | 来源概念图 | 内容 | 使用位置 | 建议显示尺寸 |
|---|---|---|---|---|
| `public/images/home-capybara.webp`（可保留 png） | `01-首页.png` | 右侧水豚坐在书堆上看书的插画（尽量连同书本 / 暖色装饰一起裁，避免裁到文字和界面） | `HomeView` Hero 右侧 | 桌面宽 400–480px，`object-fit: contain` |
| `public/images/capybara-mark.webp` | `01-首页.png` | 水豚头部 / 小水豚标记 | 顶栏品牌图标（22×22） | 显示 22–24px |
| `public/images/404-capybara.webp` | `05-404.png` | 戴眼镜 / 拿放大镜坐在书堆上的水豚插画 | `NotFoundView` 中央 | 桌面 260–300px，移动 200–220px |
| `public/images/tools/kaoyan-english.webp` | `04-小工具.png` | 右侧「考研英语 · 单词与长难句」卡片顶部的界面截图（不要裁左卡 `design-refs`） | 小工具卡片预览图 | 16:10，宽约 720–800px |

### 5.2 注意

- 概念图中的 UI 文字 / 按钮 / 导航不要裁进插画素材里；只保留纯插画 / 工具预览区域。
- 如果裁切后分辨率不足或边缘有白底 / 文字残留：优先重新裁紧；必要时再用图片工具生成同风格透明底 / 暖纸底插画替换，但颜色必须贴合 `--capybara-brown` / `--accent`。
- 所有 `public/images/...` 的引用必须走 `BASE_URL`，禁止写死 `/images/...`，否则 GitHub Pages 子路径 `/personal-website/` 下会 404。
- 新增 `src/lib/asset.js`：

```js
export function assetUrl(p) {
  if (!p) return ''
  if (/^(https?:)?\/\//.test(p) || p.startsWith('data:')) return p
  return `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
}
```

- 图片性能：
  - Hero 水豚：加 `width` / `height` 防 CLS，`loading="eager"`、`decoding="async"`，可加 `fetchpriority="high"`。
  - 小工具预览图 / 404 插画：`loading="lazy"`、`decoding="async"`。
  - 所有图片必须有中文 `alt`，装饰性图片 `alt=""`。
  - 优先 WebP；借现有 `build-script/optimize-images.py`（Pillow）压缩，不引入新依赖。若 Pillow 不可用，保留压缩后的 PNG。

---

## 6. 配置与公共逻辑（先建基础，再改页面）

### 6.1 `src/config/topics.js`（新建）

固定 6 个专题 = `notes/` 下数量最多的 6 个顶层文件夹，**一个顶层文件夹就是一个专题**。顺序按文件数量从多到少；首页卡片、筛选胶囊、分页筛选全部用这一份配置：

| order | slug | 显示名 label | dir（必须与顶层文件夹一致） | 篇数 |
|---|---|---|---|---|
| 1 | `ai-app` | AI 应用开发 | `AI 应用开发`（原 `leejersey`，由用户手动改名） | 284 |
| 2 | `kaoyan` | 考研 | `考研` | 105 |
| 3 | `dev` | 开发 | `开发` | 87 |
| 4 | `intern` | 实习 | `实习` | 8 |
| 5 | `courses` | 课程与期末 | `课程` | 6 |
| 6 | `os` | 操作系统 | `czxt` | 2 |

> 这 6 个 `dir` 必须直接匹配顶层目录，不要再用 `开发/3-1-AI应用开发原理` 这类子目录当专题。`label` / `description` 是展示文案，可随时调整，但 `slug` 与 `dir` 的映射不要随意改。用户会把 `notes/leejersey` 直接改名为 `notes/AI 应用开发`；改代码前先确认实际目录名，若还没改名，临时把 `dir` 指向实际目录即可。

```js
export const TOPICS = [
  {
    slug: 'ai-app',
    label: 'AI 应用开发',
    dir: 'AI 应用开发', // 由 notes/leejersey 手动改名而来
    description: 'AI 应用开发、工程化、RAG、MCP 与后端基础',
    order: 1,
  },
  {
    slug: 'kaoyan',
    label: '考研',
    dir: '考研',
    description: '考研复习规划与各科笔记',
    order: 2,
  },
  {
    slug: 'dev',
    label: '开发',
    dir: '开发',
    description: '后端、前端与项目工程实践笔记',
    order: 3,
  },
  {
    slug: 'intern',
    label: '实习',
    dir: '实习',
    description: '实习经历、面试准备与项目记录',
    order: 4,
  },
  {
    slug: 'courses',
    label: '课程与期末',
    dir: '课程',
    description: '大学课程复习与期末整理',
    order: 5,
  },
  {
    slug: 'os',
    label: '操作系统',
    dir: 'czxt',
    description: '操作系统课程实验、概念与复习',
    order: 6,
  },
]

export function getTopicBySlug(slug) {
  return TOPICS.find((t) => t.slug === slug) || null
}

export function noteInTopic(note, topic) {
  if (!note || !topic || !topic.dir) return false
  const dir = String(topic.dir).replace(/\/+$/, '')
  const rel = String(note.rel || '').replace(/\\/g, '/')
  return rel === dir || rel.startsWith(`${dir}/`)
}

export function findTopicByDir(dir) {
  const d = String(dir || '').replace(/\/+$/, '')
  if (!d) return null
  return (
    TOPICS.find((t) => d === t.dir || d.startsWith(`${t.dir}/`)) || null
  )
}
```

> 说明：原 `leejersey`（284 篇）由用户手动改名为 `AI 应用开发` 后，本身就是最大的专题，对应 `src/config/topics.js` 的 `ai-app`，不要把它的内容拆分或排除；所有 492 篇笔记仍都在“全部笔记”与搜索里。专题数量由配置决定，若以后目录变了，只改这份配置，不改 `notes/` 源文件。

### 6.2 `src/config/tools.js`（新建）

工具顺序、说明、标签、预览图统一放这里；不要写死在模板中。`design-refs`（设计灵感 · 参考站）确定要删掉，**不进入小工具列表，也不给它裁预览图**；列表只展示 `TOOL_META` 中列出的工具：

```js
export const TOOL_META = {
  'kaoyan-english-words-sentences': {
    order: 1,
    description: '按单元背单词、拆解长难句',
    tags: ['学习工具', '英语'],
    preview: 'images/tools/kaoyan-english.webp',
  },
}

export function getToolMeta(slug) {
  return (
    TOOL_META[slug] || {
      order: 99,
      description: '',
      tags: [],
      preview: '',
    }
  )
}
```

- 列表渲染时以 `TOOL_META` 白名单过滤 `manifest.customPages`，只展示有配置的工具；等 `custom-pages/design-refs.html` 实际删除后，manifest 里就不再出现它。不要因为源文件还在就把它显示在列表里。

### 6.3 `src/lib/notes.js`（新建，所有页面共用）

统一实现筛选、搜索、排序、日期格式化，禁止各页面各写一套：

```js
import { noteInTopic } from '../config/topics.js'

export function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function noteSearchText(note) {
  return [
    note.title || '',
    note.rel || '',
    ...(note.tags || []),
    ...(note.aliases || []),
  ]
    .join(' ')
    .toLowerCase()
}

export function filterNotes(notes, { topic = null, q = '' } = {}) {
  const kw = String(q || '').trim().toLowerCase()
  const tokens = kw ? kw.split(/\s+/).filter(Boolean) : []
  return notes.filter((n) => {
    if (topic && !noteInTopic(n, topic)) return false
    if (!tokens.length) return true
    const text = noteSearchText(n)
    return tokens.every((t) => text.includes(t))
  })
}

// 列表排序：按 mtime 倒序；时间相同时按 rel 稳定排序
export function sortForIndex(notes) {
  return [...notes].sort((a, b) => {
    const ta = new Date(a.mtime || 0).getTime()
    const tb = new Date(b.mtime || 0).getTime()
    if (tb !== ta) return tb - ta
    return String(a.rel).localeCompare(String(b.rel), 'zh-CN')
  })
}

// 最近更新：只按 mtime 倒序，不去重之外做别的
export function sortByRecent(notes) {
  return [...notes].sort((a, b) => {
    const ta = new Date(a.mtime || 0).getTime()
    const tb = new Date(b.mtime || 0).getTime()
    if (tb !== ta) return tb - ta
    return String(a.rel).localeCompare(String(b.rel), 'zh-CN')
  })
}

// 阅读页上一篇 / 下一篇：固定按 rel 字典序（目录 + 文件名顺序），不要用 mtime
export function sortForPager(notes) {
  return [...notes].sort((a, b) =>
    String(a.rel).localeCompare(String(b.rel), 'zh-CN')
  )
}

export function topicStats(notes, topic) {
  const list = notes.filter((n) => noteInTopic(n, topic))
  const latest = list.reduce((max, n) => {
    const t = new Date(n.mtime || 0).getTime()
    return t > max ? t : max
  }, 0)
  return {
    count: list.length,
    updatedAt: latest ? new Date(latest).toISOString() : '',
  }
}
```

### 6.4 搜索规则（v1 范围）

- 搜索字段：`title`、`rel`（相对路径）、`tags`、`aliases`。
- **v1 不做正文全文搜索**（manifest 不含正文；不要为搜索把所有 note JSON 一次加载进来）。
- 匹配规则：`trim + lowercase`，按空格拆 token，所有 token 都需命中。
- 空查询 = 不过滤。
- 占位符统一：`搜索笔记、专题或关键词…`。
- 首页提交搜索 → `router.push({ path: '/notes', query: { q: q.trim() } })`（空则跳 `/notes`）。
- 笔记库搜索框更新时防抖 120–150ms，使用 `router.replace` 同步 `q` 到 query（保留 `topic`）；清空输入则移除 `q`。
- 不做花哨搜索历史 / 联想下拉；可以后续再加。

### 6.5 `build-script/parse.mjs` 增量改造

现有 `parseFrontmatter` 会把未知 key 存成字符串。v1 只新增一个可选字段，**不做推荐 / 建议先读 / 置顶角标**：

| 字段 | 类型 | 说明 |
|---|---|---|
| `summary` | string | 可选；用于阅读页 meta description / 分享描述；没有时留空，不要自动截断正文，列表不展示它 |

实现要点：

- `parseFrontmatter` 返回结果补充 `summary`（没有时默认 `''`）。
- `notes` 写入 manifest 时包含 `summary`；不需要解析或输出 `featured` / `order` / `status`，列表不要显示 `推荐` / `建议先读` 角标。
- `parseNotes` 最后对 `notes` 按 `rel.localeCompare(..., 'zh-CN')` 排序，保证 manifest 顺序稳定；页面展示排序由 `src/lib/notes.js` 负责。
- note JSON（正文懒加载文件）可包含 `summary`；`content`、`headings`、`backlinks` 保持原结构不变。
- `edges`、`tags`、`backlinks` 逻辑不要破坏。
- `customPages` 仍输出 `{ file, slug, title }` 到 `manifest.customPages`，不重命名该字段；前端用 `src/config/tools.js` 补全描述、标签、排序、预览图。
- 注意：`npm run build` 会重写 `src/data/notes/*.json`、`src/data/site-manifest.json`、`public/notes-assets`、`public/pagedocs`、`public/embed`。不要手动编辑生成的 notes JSON；修改 `parse.mjs` 后运行 `npm run parse` 并检查 `git diff`。

---

## 7. 全局壳层 `src/layouts/GlobalLayout.vue`

### 7.1 顶栏

- 保持 sticky 顶栏，高度 `var(--nav-height)` = 42px（移动端 40px 左右不要大变）。
- 品牌区：
  - 左侧小水豚图标（`capybara-mark.webp`，22×22，`border-radius: 50%` 或柔和圆角）+ 静态字标 `XXJ`。
  - 移除 `.mark` 的 `conic-gradient` 旋转、呼吸、脉冲，`wordmark` 的描线动画、`brand:hover` 重画、点击 `sweeping`。
  - 品牌链接仍回 `/`，但不能有持续动画；hover 只做轻微透明 / 颜色变化。
- 导航链接数组改为：

```js
const links = [
  { to: '/', label: '首页' },
  { to: '/notes', label: '笔记库' },
  { to: '/tools', label: '小工具' },
]
```

- 导航激活态沿用当前暖橙浅胶囊（`router-link-active`），确保 `aria-current` 由 router-link 正常输出；不要新增“专题 / 关于 / 自定义页”。
- 右侧只保留 GitHub 外链：`GitHub ↗` 或 GitHub 图标 + 文本，外链 `https://github.com/xxinjie21`，`target="_blank" rel="noreferrer"`。
- 不要放搜索图标、小工具重复链接、主题切换等。
- `flatTopbar` 判断保持 `route.path.startsWith('/notes')`；笔记库索引和阅读页都压平顶栏阴影。
- 移除与旧品牌动画相关的 keyframes 和 CSS；保留 topbar 滚动抬升效果但幅度可减小。

### 7.2 页脚

- 阅读页**绝对不能有全局 footer**。
- 新增 `src/components/SiteFooter.vue`（可选但推荐），只在首页、笔记库索引、小工具列表页底部渲染：

```html
<footer class="site-footer">
  <span>来自 Obsidian 的公开笔记</span>
  <span aria-hidden="true">·</span>
  <a href="https://github.com/xxinjie21" target="_blank" rel="noreferrer">GitHub</a>
</footer>
```

- 样式：居中或两端对齐，单行 / 移动端换行，12px，`var(--muted)`，上边框 `1px solid var(--line)`，高度约 56–72px。
- **禁止**出现 `©`、`保留所有权利`、`Made with ♥`；不要放 Gitee / 同步接口等开发细节。
- 阅读页（`/notes/:slug`）和工具详情 `iframe` 页不渲染 footer。

### 7.3 滚动进度条

- 保留 `GlobalLayout` 现有的 `scrub` 逻辑没问题；注意阅读页本来就跳过；非笔记页若觉得多余可保留，不要引入新 bug。不是本次重点。

---

## 8. 首页 `src/views/HomeView.vue`（大改）

### 8.1 删除内容

必须移除：

- `KnowledgeOrrery` import 和 `<KnowledgeOrrery>`。
- `.hero-mask`、`.orrery`。
- 打字机逻辑 `words / typed / typeStep / eraseStep` 及模板里的 `{{ typed }}`。
- 磁吸按钮 `magnetMove / magnetReset`。
- 文件夹聚光卡 `volSpot`、`.vol-row` 旧实现。
- 水豚 crawler CSS / DOM（`.capy-stage`、`.capy-mover`、`.capybara`、`.capyleg` 等全部移除）。
- `stage-note` 文案“移动光标 · 知识星盘会跟着转”。
- 旧主标语“笔记不是仓库，是河床”和 eyebrow“知识地图 · 2026”。
- 旧 `FOLDER_COLORS` 多色方案。

### 8.2 新页面结构

```html
<section class="home">
  <div class="home-inner">
    <!-- 1. Hero -->
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">公开笔记库 · 2026</p>
        <h1>熊信杰的知识库</h1>
        <p class="lede">公开我的 Obsidian 笔记：考研、开发、课程与 AI 实践。</p>
        <form class="hero-search" @submit.prevent="goSearch">...</form>
        <div class="hero-actions">
          <router-link class="btn btn-primary" to="/notes">打开笔记库 →</router-link>
          <a class="btn ghost" href="#topics">按专题浏览</a>
        </div>
      </div>
      <div class="hero-art">
        <img :src="assetUrl('images/home-capybara.webp')" alt="一只水豚坐在书堆上看书" ... />
      </div>
    </section>

    <!-- 2. 专题快捷入口 -->
    <section id="topics" class="section topics-section">
      <header class="section-head">
        <h2>按专题浏览</h2>
        <router-link to="/notes">全部笔记 →</router-link>
      </header>
      <div class="topic-grid">
        <!-- 6 张卡，只显示 label / description / count / updatedAt -->
      </div>
    </section>

    <!-- 3. 最近更新 -->
    <section class="section recent-section">
      <header class="section-head">
        <h2>最近更新</h2>
        <router-link to="/notes">查看全部 →</router-link>
      </header>
      <ul class="recent-list">
        <!-- 5 条：标题 + 所属专题 + 日期 -->
      </ul>
    </section>
  </div>
  <SiteFooter />
</section>
```

### 8.3 数据与排序

- 继续用 `import('../data/site-manifest.json')` 加载 manifest（保持动态 import，避免首屏主包过大）。
- `notes = manifest.notes || []`；`total = notes.length`。
- 专题卡数据：`TOPICS` 按 `.order` 排序，用 `topicStats(notes, topic)` 计算 `count` / `updatedAt`；`count === 0` 的专题仍显示或隐藏由配置决定，默认隐藏（`v-if="stat.count"`），避免 0 篇空卡。
- 专题卡点击：`<router-link :to="{ path: '/notes', query: { topic: topic.slug } }">`；不要跳独立专题页。
- 最近更新：`sortByRecent(notes).slice(0, 5)`；每条显示：
  - 标题（链接到 `{ name: 'note-reader', params: { slug: note.slug } }`）
  - 所属专题：第一个 `noteInTopic` 命中的 topic.label，没有则不显示；用轻量文字或小胶囊
  - 日期：`formatDate(note.mtime)`
  - 不显示摘要，避免首页信息过密 / 重复。
- 首页搜索：`q` 非空 `router.push({ path: '/notes', query: { q } })`，空则 `router.push('/notes')`；提交后不保留 `topic`。

### 8.4 样式

- 页面最大宽度：`.home-inner { max-width: 1120px; margin: 0 auto; padding: 56px 40px 72px; }`。
- Hero：桌面 grid 两列，`grid-template-columns: minmax(0, 1.08fr) minmax(320px, 0.92fr); gap: 48px; align-items: center;`，**不要 `min-height: 100vh`**；首屏高度自然（约 460–560px）。
- `h1`：衬线，`clamp(38px, 4.8vw, 56px)`，行高 1.15，字重 500/600，`margin: 12px 0 16px`。
- `.lede`：15px，`var(--text-dim)`，行高 1.8，`max-width: 520px`。
- 搜索框：`display:flex; align-items:center; height: 48px; max-width: 520px; background: var(--panel-solid); border:1px solid var(--line); border-radius: 12px; padding: 0 8px 0 14px;`；输入框无边框透明；右侧搜索按钮为文本或小箭头，不另套大按钮。
- `.hero-actions`：flex，gap 10px，margin-top 16px；`.btn-primary` 沿用全局样式；ghost 按钮描边。
- `.hero-art`：右侧放图，`img { width: min(100%, 430px); height: auto; display:block; margin-left:auto; }`；可加暖纸圆形 / 椭圆底衬托，但不要渐变发光、不要旋转。
- 专题区：`margin-top: 56px`；`.topic-grid`：`display:grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 14px;`；卡片 padding 18px 18px 16px；标题 16–17px 字重 600；描述 12.5px `var(--text-dim)`，2 行以内；底部 meta 11.5px mono `var(--muted)`；hover 只改 border-color / translateY(-2px)。
- 最近更新：`margin-top: 48px`；列表每行 `display:flex; align-items:center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--line);`；标题 flex:1，日期右对齐 mono；主题标签 12px 淡色。
- 响应式：
  - `<= 900px`：`.home-inner { padding: 36px 20px 56px; }`；Hero 单列（文字 → 操作 → 插画），`.hero-art img { margin: 0 auto; width: min(100%, 340px); }`；专题 2 列。
  - `<= 560px`：专题 1 列；`.section-head` 可换行；最近更新标题允许两行，日期不换行；确保 360px 视口无横向滚动。

---

## 9. 笔记库索引页 `src/views/NotesIndexView.vue`（新建）

### 9.1 职责

只负责“找到笔记”：搜索 + 主题筛选 + 单一列表 + 分页。禁止再出现精选区、侧栏、统计条、专题详情。

### 9.2 数据

```js
import manifest from '../data/site-manifest.json'
import { TOPICS, getTopicBySlug } from '../config/topics.js'
import { filterNotes, sortForIndex, formatDate, topicStats } from '../lib/notes.js'
import { useRoute, useRouter } from 'vue-router'
```

- `notes = manifest.notes || []`。
- `topicSlug = computed(() => String(route.query.topic || ''))`；`activeTopic = computed(() => getTopicBySlug(topicSlug.value))`。
- `q = ref(String(route.query.q || ''))`；watch route.query.q 同步；输入变化防抖 150ms 后 `router.replace({ query: { ...route.query, q: q.value.trim() || undefined } })`。
- `filtered = computed(() => filterNotes(notes, { topic: activeTopic.value, q: q.value }))`。
- `sorted = computed(() => sortForIndex(filtered.value))`。
- `PAGE_SIZE = 20`；`page = ref(1)`；`totalPages = computed(() => Math.max(1, Math.ceil(sorted.value.length / PAGE_SIZE)))`；`pageItems = computed(() => sorted.value.slice((page.value-1)*PAGE_SIZE, page.value*PAGE_SIZE))`。
- `watch([topicSlug, () => q.value], () => { page.value = 1 })`；分页切换后滚动到列表顶部（`listTopEl.scrollIntoView({ block: 'start' })` 或 `window.scrollTo`，不要 smooth 长距离）。

### 9.3 页面结构

- 外层 `.notes-index`，`.container { max-width: 1120px; margin: 0 auto; padding: 44px 40px 64px; }`。
- 页面标题区：
  - `h1`：`笔记库`（衬线 40–44px）。
  - 副标题：无专题时 `{{ notes.length }} 篇公开笔记，按专题、标签或时间查找`；有专题时 `{{ activeTopic.label }} · {{ filtered.length }} 篇` + 专题描述（来自 `activeTopic.description`）。
- 搜索区：
  - 唯一搜索框（large），左侧 `search` icon，`v-model="q"`，输入框 `aria-label="搜索笔记"`；右侧清空按钮（有内容时显示 `×`）。
  - `⌘K / Ctrl+K` 聚焦搜索框；不要像旧版那样跳左栏。
- 筛选胶囊：
  - 一行横向可滚动：`全部`（`topic` 清除）+ `TOPICS` 按 order。
  - 当前项高亮（淡赭红底 / 深色文字或赭红底白字，选一种与全站一致，不要发光）；点击调用 `router.replace({ query: { ...route.query, topic: slug || undefined } })`，并保留 `q`。
  - 移动端 `overflow-x:auto; -webkit-overflow-scrolling:touch; white-space:nowrap;` 不换行挤爆。
- 列表：
  - 单列还是双列？桌面 `>= 900px` 用两列（`grid-template-columns: repeat(2, minmax(0,1fr)); gap: 0 28px;`），每项自身底部分隔线；`< 900px` 单列。
  - 每项 `<router-link class="note-row" :to="{ name:'note-reader', params:{ slug: note.slug }, query: q ? { q } : {} }">`：
    - 可选小图标：32×32 暖色圆角方块 + `Icon name="file"`；不要用彩色 emoji / 随机缩略图。
    - 标题：15px，字重 600，最多 2 行；不加 `推荐` / `建议先读` 角标。
    - 路径：`note.rel` 去掉文件名，显示为 `AI 应用开发 / docs / 18-AI工程化`（`leejersey` 改名后），12px `var(--muted)`，超出省略。
    - 标签：最多显示 2 个 tag，小号文字（不要太多胶囊撑高行高）；其余可隐藏。
    - 右侧 meta：`{{ note.minutes }} 分钟` + `{{ formatDate(note.mtime) }}`，mono 11.5px，右对齐；窄屏换到标题下方一行。
  - 列表容器底部分页区：
    - 左：`共 {{ sorted.length }} 篇`；右：`上一页 / 页码 / 下一页`（页码最多显示当前 ±2，其余用 `…`）。
    - 按钮 min-height 36px（移动 40px），当前页高亮；只有 1 页时隐藏分页区。
- 空状态（无结果）：
  - 居中显示：小号水豚图标 / 简笔 `capybara-mark` + `没有找到相关笔记` + 按钮 `清空筛选`（清除 `q` 和 `topic`，`router.replace('/notes')`）。
  - 不要重新展示“精选”或最近更新。
- 页脚：`<SiteFooter />`。

### 9.4 URL 行为

- `/notes` 默认全部。
- `/notes?topic=kaoyan` 展示考研筛选状态；标题区显示专题信息，筛选胶囊高亮。
- `/notes?q=高数` 展示搜索结果；清空清除 q。
- `/notes?topic=dev&q=日志` 可以叠加。
- 旧 `?dir=` 由路由前置守卫转换，不在本页处理。

---

## 10. 笔记阅读页 `NotesView.vue` + `NoteReader.vue`（微调，不重排）

### 10.1 `NotesView.vue` 路由与状态改造

- 路由改为 `/notes/:slug`；`route.params.slug` 是当前笔记 slug。
- 删除依赖 `route.query.note` 的逻辑，改为：
  - `const routeSlug = computed(() => String(route.params.slug || ''))`
  - 初始化 `activeSlug = ref(routeSlug.value)`；若无效，设 `activeSlug = ''` 并显示“笔记不存在”状态（或跳 404），**不要回退打开其它笔记**。
  - `tabs` 初始为 `[routeSlug.value]`（若有效）。
  - `openNote(slug, { addTab = true } = {})`：
    - 有效校验；
    - 打开标签页；
    - `activeSlug.value = slug`；
    - `router.replace({ name: 'note-reader', params: { slug }, query: pickReaderQuery(route.query) })`；
    - `loadNote(slug)`；滚动记忆逻辑保留。
  - `pickReaderQuery(query)`：保留 `topic`、`q`（用于筛选上下文 / 高亮），不保留 `note`。
  - watch `route.params.slug`：如果外部后退 / 地址栏切换 slug，则 `openNote(slug, { addTab: false })`（若 slug 无效显示不存在）。
  - 关闭最后一个标签页：`router.push({ name: 'notes-index' })`（清空 tabs / activeSlug / loaded）。
  - 旧 query 重定向已在路由 beforeEach 处理。

### 10.2 从索引进入时的查询参数

- 从 `NotesIndexView` 点击笔记时，若当前有 `q`，可带入 `?q=<search>`；阅读页用 `keyword = ref(String(route.query.q || ''))` 做现有高亮，不改变正文逻辑。
- 若当前有 `topic`，也带入 `?topic=<slug>`，仅用于阅读页可能返回索引时保留上下文 / 或标题区不展示，不要重复显示专题名。
- 直接在地址栏打开 `/notes/:slug` 时没有 q/topic 也正常。

### 10.3 阅读页布局（硬约束）

**保持现有三栏结构，零间距：**

```
[ 左文件树 pane-left ] [ splitter 1px ] [ 中：tabs + NoteReader ] [ splitter 1px ] [ 右：大纲 + 链接 ]
```

必须保留：

- `.notes-view { display:flex; height:calc(100vh - var(--nav-height)); overflow:hidden; }`（移动端 `100dvh`）。
- `.pane-left`、`.pane-right`、`.center` 之间**没有 `gap` / `margin` / `padding`**；只通过 `.splitter`（当前 7px 命中区 + 中间 1px 线）分隔。
- 三栏各自滚动；`min-height:0` 不破坏。
- 桌面默认宽度：`leftW = 250`、`rightW = 272`（现有值）；`min 190 / max 360` 左右现有约束保留；拖拽逻辑、双击恢复、收起边缘把手保留。
- 移动端 `<=900px`：左右栏变为覆盖式抽屉（现有 `.pane-left/.pane-right` 绝对定位、`transform` 位移、`.drawer-scrim`），不要改成占位挤压正文；`tabs` 左侧目录按钮和右侧信息按钮保留。
- **阅读页无 footer**；`.notes-view` 高度必须撑满 `calc(100vh - nav-height)` / `100dvh`，底部不能出现版权条或空白页脚。
- `html.note-fixed-bg-off` class 的添加 / 移除保留（防止根背景 fixed 导致 2K 屏性能问题）。

### 10.4 删除 / 修改的编辑类内容

- 删除 `followLink()` 里的 `window.confirm('...这篇笔记还不存在，去新建吗？')` 和 `console.log('[notes] todo: create', target)`。
- 改为：跳转目标不存在时，用现有 toast 显示 `这篇笔记不在站点内`（或静默忽略 + toast），不出现“新建 / 导入 / 设置”字样。
- 检查 `NoteTree.vue` 的 `#actions` 插槽：只保留“收起 / 展开目录”和“搜索 / 筛选笔记”两个图标按钮；不要添加任何“新建笔记 / 导入 / 设置”菜单项。用户提供的菜单截图仅作**视觉风格参考**（细线图标、行距、颜色），功能内容全部不要。
- 检查 `NotesView.vue` 与 `NoteReader.vue` 全文件，确保无 `新建笔记`、`导入`、`设置`、`首页图谱` 文案。

### 10.5 `NoteReader.vue` 微调

- **面包屑**：`crumbs` 目前取 `note.rel` 全部层级（含文件名），会与下方 `note.title` 重复。改为只保留文件夹路径：
  - `rel.replace(/\.md$/i,'').split('/').filter(Boolean)` 后 `slice(0, -1)`；如果为空，显示 `['笔记库']`；可在最前面加 `笔记库`？现有 breadcrumb 只显示目录；建议 `笔记库 / 文件夹 / 子文件夹`，不显示当前文件名，避免标题重复。确保最多 3 段（超出可截断）。
- **未打开状态** `.state-hint`：由 `从左侧目录选一篇，或在首页图谱里点一个节点。` 改为 `从左侧目录选一篇，或者回到笔记库搜索。`。
- **不存在状态**：在 `NoteReader` 或 `NotesView` 中提供空状态：`这篇笔记不存在` + `返回笔记库` 链接，不展示旧笔记。
- **阅读页风格微调**（只动样式变量，不重排）：
  - 标题 `.title` 继续用 `var(--font-serif)`，桌面 28–30px，字重 600；颜色 `var(--text)`。
  - 正文 `.markdown` 保持 `font-size:16px; line-height:1.9; color:var(--text)`；行宽 `article max-width: min(100%, clamp(760px, 58vw, 1040px))`（现有 1080 可保留，别缩成窄条）。
  - `.reader` 内边距可微调为 `0 40px 64px`（桌面）/ `0 18px 56px`（移动端）；去掉底部多余 90px 留白，但不影响阅读器内部滚动。
  - 标签 `.tag` 保持轻胶囊：淡赭红底 + 细边 + 深赭红字；不要高饱和。
  - 元信息 `.stats` 保持小号 mono / muted；更新时间格式保持 `YYYY-MM-DD`；不要重复显示阅读时长（现有 words/chars/updated 之外如果需要 minutes，选一处显示即可，不要两处）。
  - 进度条 `.read-bar` 保留（2px 细线即可），去掉过强发光（可保留轻微阴影或去掉 `box-shadow`）。
  - `.pager` 保留上一篇 / 下一篇导航，作为正文底部导航；这是导航不是页脚；样式收轻：上边框 1px、padding 14px、hover 只变边框 / 背景，不做上浮 2px 也可。
  - 不添加阅读页新的大按钮（如“复制链接”大按钮）；现有 tab 右键菜单里的复制链接保留即可。
- **`NoteReader` 的元信息与主题标题**：
  - 在 `NotesView` 中当 `loaded` 变化时调用 `registerPageMeta(\`/notes/${loaded.slug}\`, loaded.title, loaded.summary || 截取纯文本前 80 字)`；需要 `live` path 判断兼容 `BASE_URL`（见第 11 节）。
  - `aria-label`、focus-visible、滚动条样式等现有逻辑保留。
- **右侧 rail**：保留“大纲 / 链接”两块；`outline` 与 `relatedLinks` 都是当前笔记的必要信息，不算重复；不要新增“最近更新 / 专题卡”等块。
- **移动端**：保留 `.tabbar` 实底、抽屉、触控尺寸 40px；阅读页底部无 footer。

### 10.6 视觉风格对齐（从概念图借用，但不抄布局）

- 三栏背景：左栏 / 右栏用 `var(--bg-panel)` 或 `--panel-grad`；中间正文用 `var(--panel-solid)` / 轻微渐变；分隔线用 `var(--border)`。
- 顶栏标签：激活 tab 用淡赭红底或赭红底线（和全站 active 风格统一），不要黑色粗条。
- 正文内部段落、代码块、表格、Mermaid 仍沿用 `src/style/markdown.css`，不要改坏 Mermaid tidy-tree / KaTeX 样式。
- 不要为了“像图片”而在三栏之间加白边、圆角阴影或卡片间距；**图片里的大块留白和底部水印一律不复刻**。

---

## 11. 其他页面与基础文件

### 11.1 小工具 `ToolsView.vue`（由 `CustomPagesView.vue` 改名 / 重写）

**列表页 `/tools`：**

- 数据：`const mod = await import('../data/site-manifest.json'); pages = (mod.default.customPages || []).filter((p) => TOOL_META[p.slug])`；用 `getToolMeta(p.slug)` 补全描述 / tags / order / preview；按 `meta.order` 升序排序。
- **v1 只展示 1 个工具：`考研英语 · 单词与长难句`**（`kaoyan-english-words-sentences`）。`design-refs`（设计灵感 · 参考站）确定要删掉，用它做白名单过滤：即使 `custom-pages/design-refs.html` 文件还在、manifest 里还有它，也不要渲染到列表里；之后删除该源文件即可。
- 标题区：
  - 小眉题：`小工具 · 打开即用`（可选）
  - `h1`：`小工具`
  - 副标题：`一些打开即用的小东西。`
  - 删除旧文案：`一页一件小事，都放在这里。`、`卡片里就是原页的实时预览`、`继续上次`。
- 卡片网格：`max-width: 1120px; margin: 0 auto; padding: 48px 40px 64px;`；网格 `grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px;`（移动端 1 列）。只有 1 个工具时卡片占左列约一半宽（约 540px），不要拉满整行；以后再加第二个工具自然填满右列。
- 卡片结构：

```html
<router-link class="tool-card" :to="{ name: 'tools', params: { slug: p.slug } }">
  <div class="tool-preview">
    <img v-if="preview" :src="assetUrl(preview)" :alt="`${p.title} 界面预览`" loading="lazy" decoding="async" />
  </div>
  <div class="tool-body">
    <div class="tool-head">
      <h2>{{ p.title }}</h2>
      <Icon name="arrow-up-right" :size="15" />
    </div>
    <p class="tool-desc">{{ meta.description }}</p>
    <div class="tool-tags"><span v-for="tag in meta.tags" :key="tag">{{ tag }}</span></div>
    <span class="tool-open">打开工具 →</span>
  </div>
</router-link>
```

- 样式：
  - 卡片 `background: var(--paper-card); border:1px solid var(--paper-border); border-radius: 14px; overflow:hidden; padding: 10px;`
  - 预览图 `aspect-ratio: 16/10; width:100%; object-fit: cover; border-radius: 10px; border:1px solid var(--line);`
  - hover：边框加深 + `translateY(-2px)` 160ms；**删除** `spot / untilt / --rx / --ry / 3D perspective / 聚光伪元素 / liveDot 动画 / resume`。
- 删除：`localStorage` 的 `custom:last`、`lastSlug`、`lastPage`、`continue last`、`enterFrom / frameStyle / openPage / thumbIO / thumbOn / thumbReady` 实时 iframe 缩略图逻辑。
- 空状态：`这里还没有小工具` + `整理好后会出现在这里`（保留简单文案即可，不要大插画）。

**工具详情 `/tools/:slug`：**

- 全高 iframe 容器：`.page-shell { height: calc(100vh - var(--nav-height)); padding: 0 10px 8px; }`；`iframe src = `${import.meta.env.BASE_URL}pagedocs/${slug}.html``；保留 `frame-loading` 三点加载（可保留现有样式），加载完淡入（`opacity` 0.2s）。
- 简化为无共享元素 FLIP 转场；无 footer；无“新建 / 导入 / 设置”。
- 无效 slug：显示空状态“这个工具不存在” + 返回 `/tools` 链接，不加载错误 iframe。
- 路由 name：`tools`；旧 `/custom-pages` 见 2.3。

### 11.2 404 `src/views/NotFoundView.vue`

- 结构：
  - 居中容器，最小高度 `calc(100dvh - var(--nav-height))`，padding 40px 20px 72px。
  - 图片：`assetUrl('images/404-capybara.webp')`，alt 描述；桌面宽 260–300px，移动 200–220px，margin-bottom 16px。
  - `p.nf-code`：`404`，mono，赭红，14–16px，字距 0.08em；不要 52px 巨大数字。
  - `h1`：`这页笔记还没长出来`，衬线 `clamp(26px, 3vw, 36px)`。
  - `p`：`可能改名了，或者还在路上。`，`var(--text-muted)`，13–14px。
  - 搜索表单（与首页/笔记库一致）：placeholder `搜索笔记、专题或关键词…`，提交跳 `/notes?q=...`。
  - 按钮：`回首页`（`.btn-primary` / 或描边均可，建议主按钮回首页） + `去笔记库`（ghost）。
- 删除：`链接可能改了名字，或者笔记还在 Gitee 里、站点下次构建才同步过来。` 这类技术解释。
- 不显示 footer；无其他模块。

### 11.3 `src/lib/page-meta.js` 修复与增强

- 保留 `apply` / `registerPageMeta`，修正 `applyRouteMeta` 与 `registerPageMeta` 在子路径部署下的路径比较：
  - 目前用 `to.path !== window.location.pathname` 判断；GitHub Pages 下 `window.location.pathname` 含 `/personal-website/` 而 `to.path` 不含，可能导致不应用 meta。新增 `currentPath()`：

```js
function currentPath() {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  let p = window.location.pathname
  try { p = decodeURIComponent(p) } catch {}
  if (base && p.startsWith(base)) p = p.slice(base.length)
  if (!p.startsWith('/')) p = '/' + p
  return p || '/'
}
```

  - `applyRouteMeta(to)` 判断 `to.path === currentPath()`。
  - `registerPageMeta(path, title, description)` 判断 `path === currentPath()` 后立即 `apply`。
- 路由 meta 文案更新：
  - 首页：`title: 'XXJ'`，`description: '熊信杰的公开 Obsidian 笔记库：考研、开发、课程与 AI 实践。'`
  - 笔记库索引：`title: '笔记库'`，`description: '按专题、标签与更新时间浏览公开笔记。'`
  - 阅读页：`title: '笔记阅读'`，动态登记笔记标题与描述。
  - 工具：`title: '小工具'`，`description: '整理常用的小工具，打开即用。'`
  - 404：`title: '页面不存在'`。
- 可选：在 `apply` 中补充 `og:type`、`twitter:card`；不要引入新的构建依赖。

### 11.4 `src/style/theme.css` 与 `markdown.css`

- `theme.css`：
  - 新增第 4.2 节建议令牌（可只加用到的）。
  - 全局 `reveal` 动效可缩短到 0.24s / 位移 6px；或仅保留页面级 `fadeUp`，不要 0.64s 长动画。
  - 确认 `@media (prefers-reduced-motion: reduce)` 覆盖所有 `animation` / `transition` / `scroll-behavior`。
  - 保留现有自定义滚动条规则（阅读页 `.reader`、`.outline` 细滚动条），不要引入页面级横向滚动条。
  - 根背景暖纸纹理保留；不要把每页做成渐变/发光；保持性能。
- `markdown.css`：本次不重写，只确保 `NoteReader` 微调后代码块、表格、Mermaid、图片、KaTeX 仍然正常；不要破坏已修好的 Mermaid tidy-tree 样式与缩放跟随逻辑。

### 11.5 清理旧组件 / 依赖

- `KnowledgeOrrery.vue`、`src/lib/three-orrery.js` 不再被任何页面引用；可以保留文件不删，也可以在所有引用移除并构建通过后删除。
- 若删除 `KnowledgeOrrery`，检查 `three`、`@tweenjs/tween.js` 是否还被其它文件引用；没有的话可从 `package.json` 移除（可选，需重新 `npm install` 并更新 lockfile）。不确定就保留依赖，不影响运行。
- `CustomPagesView.vue` 改名为 `ToolsView.vue` 后，确认 `router` 和任何引用都指向新文件；避免同时保留两份旧逻辑。
- `src/lib/ripple.js` 等现有全局脚本保留，除非确认无影响且不是本次范围。

---

## 12. 实施顺序（严格按阶段）

### Phase 0：预检与素材（不做会返工的改动）

1. `Read` 查看 `页面设计稿/01-首页.png`、`04-小工具.png`、`05-404.png`。
2. 裁切并保存 5 张图片到 `public/images/`（见第 5 节）；检查透明 / 暖纸底、边缘无文字残留；压缩大小。
3. 确认 6 个专题就是 `notes/` 数量最多的 6 个顶层文件夹：`AI 应用开发`(284，由用户把 `leejersey` 改名)、`考研`(105)、`开发`(87)、`实习`(8)、`课程`(6)、`czxt`(2)；不要用子目录另造专题，不删源文件。
4. 跑一次基线 `npm run build`，记录当前构建是否成功；记录 `git status`。

### Phase 1：基础配置与数据（先不碰视觉大改）

1. 新建 `src/config/topics.js`、`src/config/tools.js`、`src/lib/notes.js`、`src/lib/asset.js`。
2. 修改 `build-script/parse.mjs`：frontmatter 新增 `summary` 字段 + notes 稳定排序；`npm run parse`；检查 manifest 中 `summary` 存在且无破坏。
3. 修改 `src/lib/page-meta.js`：子路径路径比较 + meta。
4. 修改 `src/router/index.js`：新路由、旧链接重定向、prefetch key、meta、View Transition 时长；确保 `npm run build` 通过。

### Phase 2：全局壳层与页面

1. `GlobalLayout.vue`：静态品牌、三导航、GitHub、移除循环动画、更新 prefetch，`SiteFooter` 接入。
2. 重写 `HomeView.vue`：结构、数据、搜索、专题卡、最近更新、响应式。
3. 新建 `NotesIndexView.vue`：搜索、筛选、列表、分页、空状态。
4. 改造 `NotesView.vue`：`/notes/:slug` 路由、无效 slug、点击/关闭 tab 行为、缺链提示；接入动态 page-meta。
5. 微调 `NoteReader.vue`：面包屑去文件名、state-hint、样式令牌、底部 padding；检查零间距三栏不被破坏。
6. 改造 `ToolsView.vue`（由 `CustomPagesView.vue` 重命名 + 列表静态图 + 删 3D/resume/iframe 缩略图）；详情 iframe 保留。
7. 重写 `NotFoundView.vue`：404 水豚 + 搜索 + 按钮。

### Phase 3：验收与清理

1. 全局搜索旧文案 / 旧路径残留（见第 13 节）。
2. 运行 `npm run build`，检查 chunk：首页不包含 `three`；工具列表不加载 iframe。
3. 多视口 + 多路由人工 / Playwright 验收（见第 14 节）。
4. 检查 `git diff`，确认没有修改 `notes/` 源文件、没有误提交生成的无意义改动。
5. 写简短交付说明：改了哪些文件、未决事项（如哪些笔记要补 `summary` frontmatter）。

---

## 13. 旧代码 / 文案清理清单

全项目 `src/` 内搜索并确认：

- 路由 / 导航中不再有：`/custom-pages`（除 redirect 外）、`/collections`、`/about`、`/map`、`自定义页`、`专题合集`、`关于`。
- 阅读页与全局中不再有：`新建笔记`、`导入`、`设置`、`保留所有权利`、`Made with`、`去新建吗`、`首页图谱`、`知识星盘`、`移动光标`。
- 首页与工具页旧文案移除：`笔记不是仓库，是河床`、`知识地图 · 2026`、`一页一件小事，都放在这里`、`继续上次`、`卡片里就是原页的实时预览`。
- `NotesView.vue` 中 `followLink()` 的新建 confirm 移除；`NoteReader.vue` 的 `.state-hint` 更新。
- `NotFoundView.vue` 的 Gitee 同步解释移除。
- `router/index.js` 的旧 meta description 更新为知识库定位。
- `GlobalLayout.vue` 的导航数组不再含 `/custom-pages`；空闲预取判断改为 `/tools`。
- 注意：`专题` 二字在首页区块标题 `按专题浏览`、专题筛选和 `TOPICS` 配置中仍可使用；禁止的是独立 `专题` 一级导航 / 独立专题页面。

---

## 14. 验收与测试清单

### 14.1 路由与导航

- [ ] 顶栏只显示 `首页 / 笔记库 / 小工具` + `GitHub`；无 `关于 / 专题 / 自定义页`。
- [ ] 当前页导航高亮正确；点击和键盘聚焦可切换。
- [ ] `/notes?note=xxx` 自动到 `/notes/xxx`，保留 `q` / `topic`。
- [ ] `/notes?dir=考研` 自动到 `/notes?topic=kaoyan`。
- [ ] `/custom-pages` → `/tools`；`/custom-pages/kaoyan-english-words-sentences` → `/tools/kaoyan-english-words-sentences`。
- [ ] 未知路径 → 404 页面；未知笔记 slug 不静默打开其它笔记。
- [ ] 直接访问带中文 slug 的 URL 正常（URL 编解码无报错）。

### 14.2 页面内容去重

- [ ] 首页同一篇笔记只在最近更新出现一次；专题卡无代表笔记。
- [ ] 笔记库列表每篇笔记只出现一次；没有推荐 / 建议先读角标，没有单独精选区。
- [ ] 阅读页标题只出现一次（面包屑不含文件名）；tags / 统计信息不重复；无 footer。
- [ ] 阅读页无 `新建笔记 / 导入 / 设置` 及任何编辑入口。
- [ ] 小工具列表只显示 `考研英语 · 单词与长难句` 一张卡；`design-refs` 不显示；不出现 iframe 缩略图、3D 倾斜、继续上次。
- [ ] 每页搜索入口只有一个。

### 14.3 排序与分页

- [ ] 首页专题卡顺序 = `TOPICS` 配置顺序，即 6 个最大的顶层文件夹按篇数从多到少：AI 应用开发（`AI 应用开发`，原 `leejersey` 改名）→ 考研 → 开发 → 实习 → 课程与期末 → 操作系统。
- [ ] 首页最近更新按 `mtime` 倒序，最多 5 条。
- [ ] 笔记库全部视图与专题筛选视图都只按 `mtime` 倒序（tie-break `rel`），没有置顶 / 推荐例外。
- [ ] 搜索结果按命中过滤后再按上述排序；空关键词恢复全部。
- [ ] 分页每页 20 条；切换 topic / q 重置第 1 页；分页切换滚动到列表顶部。
- [ ] 阅读页上一篇 / 下一篇按 `rel` 字典序稳定翻页。

### 14.4 阅读页布局

- [ ] 三栏之间 0 间距，只有 1px 分隔线；不存在三张卡片之间的空隙。
- [ ] 阅读页撑满视口高度，底部无版权栏 / 空白页脚 / Made with。
- [ ] 正文是视觉主体；左右栏默认宽度 250/272px 左右，可拖拽、收起、双击恢复。
- [ ] 移动端（≤900px）左右栏变覆盖抽屉；标签栏目录按钮 / 信息按钮可用；触控命中区 ≥40px。
- [ ] 正文代码块、表格、Mermaid、KaTeX 正常；Mermaid 缩放跟随逻辑不被破坏。
- [ ] `prefers-reduced-motion` 下动画消失且内容仍可见。

### 14.5 视觉与响应式

- [ ] 360px / 390px 手机：无横向滚动；首页 Hero、专题卡、最近更新、笔记列表、工具卡、404 都不溢出。
- [ ] 768px / 900px 平板：两列 / 单列过渡自然；阅读页抽屉正常。
- [ ] 1440px / 1920px / 2560px 桌面：内容最大宽度约束合理，不出现内容被拉成超长一行；阅读器中间正文行宽舒适。
- [ ] 无无限循环动画；Logo 静态；水豚静态插画只在 Hero / 404 / 小图标出现；无爬行水豚。
- [ ] 暖纸底、衬线标题、赭红强调保持；没有新增彩虹色、玻璃拟态、重发光。

### 14.6 资源、性能、构建

- [ ] 新图片都能通过 `assetUrl` 加载，GitHub Pages 子路径 `/personal-website/` 下无 404。
- [ ] 首页不加载 Three.js chunk；工具列表不加载 iframe。
- [ ] 图片有 `width/height`、alt、合适的 loading；WebP/PNG 大小合理。
- [ ] `npm run build` 成功。
- [ ] 所有旧文案 grep 检查通过。

---

## 15. 执行 AI 的最终交付格式

完成后向用户汇报时简明说明：

1. 已按文档完成的页面 / 文件改动列表；
2. 图片素材裁切来源与保存路径；
3. 已通过的验收项（构建、路由、响应式、去重）；
4. 仍需用户确认的内容事项（例如专题显示名 / 描述是否要改、哪些笔记要补 `summary`）；
5. 不要把未完成的改动说成已完成；不要修改 `notes/` 源文件。

---

**文档结束。执行时如遇旧代码结构与本文描述有细微差异，以现有真实代码为准，并优先保证：三入口导航、专题合并进笔记库、阅读页零间距无页脚、水豚品牌保留、去重、子路径可部署。**