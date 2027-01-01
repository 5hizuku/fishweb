# ----thirty----

个人站点：一个纯静态的单页导航 + 一组小工具 + 数学 / 前端笔记。无框架、无构建、运行时零依赖，双击 `index.html` 就能看，也可以直接丢到 GitHub Pages。

- 浅色 / 深色主题，跟随系统并可手动切换
- 文章页 head 是唯一数据源，自动派生列表、JSON、站点地图
- 独立文章页与站内阅读共用一套样式和 Giscus 评论区
- 首屏只加载必要资源：字体子集、KaTeX 按需加载、样式表合并

## 目录结构

```
.
├── index.html                 # 单页入口（首页 / 文章 / 文件 / 友链 / 工具 / 关于六标签）+ 数据区 + 首页 SEO 元信息
├── 404.html                   # GitHub Pages 404（/fishweb/ 绝对路径，带相对回退）
├── class12.html               # 彩蛋页「高二十二班看啥呢」
├── eggs.html                  # 彩蛋页「藏起来的东西」：读取本机已发现的彩蛋
├── site.js                    # 主交互：hash 路由、筛选 / 分页、站内阅读、代码高亮、目录、公式按需加载
├── site-comments.js           # Giscus 评论区（站内阅读与独立文章页共用）
├── site-theme.js              # 浅色 / 深色主题（head 内同步执行，避免首帧闪烁）
├── site-transition.js         # 工具列表 ↔ 工具页的转场遮罩
├── post-kit.js                # 独立文章页：代码着色 + 目录
├── article.css                # 全站主样式表：设计 token、背景、纸感卡片、导航、页脚、文章正文、工具页公共基础
├── style.css                  # index.html 各视图布局（首页 / 文章 / 文件 / 站内阅读视图）
├── tool-theme.css             # 工具页公共布局：顶栏、卡片、按钮、输入框
├── tool-common.js             # 工具页公共脚本：复制到剪贴板、toast
├── tool_*.html                # 11 个工具页（见下方「工具」标签）
├── posts.json                 # 生成物：文章列表 JSON（线上 site.js 读取校准）
├── sitemap.xml                # 生成物：站点地图
├── robots.txt                 # 爬虫规则 + Sitemap 地址
├── 一键同步.bat               # 改完一键 add → commit → push
├── .nojekyll                  # 让 Pages 跳过 Jekyll 处理
├── assets/
│   ├── favicon.svg            # 站点图标
│   ├── og-cover.png           # 社交分享封面 1200×630
│   ├── blog-bg.webp           # 首页背景
│   ├── answerbook-bg.png      # 答案之书背景
│   ├── class12.jpg
│   ├── fonts/SmileySans-Oblique.woff2  # 得意黑子集（只含站内用到的字，约 183 KB）
│   └── katex/                 # KaTeX 样式与脚本（仅打开含公式的文章时动态加载）
├── vendor/three.min.js        # 「粒子文字」「平面截圆锥」用的 Three.js
├── files/                     # Projects 可下载文件
│   ├── hello.txt              # 下载区说明与直链自检文本
│   ├── 蒙日定理演示.html      # 可交互演示页
│   ├── 圆锥曲线光学性质.html  # 可交互演示页
│   └── ThirtyFish-Litematic/  # 生电收集装置 .litematic
├── posts/                     # 文章：一个子目录就是一个分类
│   ├── math/                  # 数学 3 篇（圆锥曲线、蒙日定理、位似）
│   ├── notes/                 # 随笔 4 篇
│   ├── frontend/              # 前端笔记 17 篇，由 markdown 源转换
│   └── ai/                    # AI 实践 4 篇（小模型本地部署、Agent Skills 盘点、Qwen4 本地可行性、桌面/语音 Agent）
├── tools/
│   ├── md2posts.mjs           # 把 markdown/*.md 批量转成 posts/frontend/（结束后自动同步）
│   ├── sync-posts.mjs         # 单一真相源同步：文章页 head → posts.json / index.html 内联 POSTS / sitemap.xml
│   ├── seo.mjs                # 文章 head 与首页 JSON-LD 的 SEO 模板（改域名 / 分享图只动这里）
│   ├── inline-critical.mjs    # 把 site-theme.js / site-transition.js 压缩并内联到全部 HTML（可刷新）
│   └── subset-font.mjs        # 扫描站内用到的字，重新生成得意黑 WOFF2 子集
└── README.md
```

改了 `site-theme.js` 或 `site-transition.js` 后，在 `tools/` 里跑一次 `node inline-critical.mjs` 即可同步压缩并刷新全部页面；`--check` 只检查哪些页面过期。压缩只去注释与缩进、保留换行，不需额外 npm 依赖。

「工具」标签列出 `TOOLS` 数组里的单页小工具，点「打开 →」在新标签页打开对应文件：答案之书、配色生成器、屏幕尺子、打字测速、红石时钟计算器、生电科技树、倒计时、课表、时间戳转换、平面截圆锥、粒子文字。

「文章」标签按文件夹归类文章，鼠标移到文件夹上会自动展开，点一下文件夹也能锁定展开（触屏用）。

## 数据怎么流动

- **文章**：`posts/<分类>/<slug>.html` 的 `<head>` 是唯一真相源（`<title>`、`meta description`、`article:published_time`、`article:section`、`article:tag`）。`tools/sync-posts.mjs` 读取全部文章页，派生三样东西：
  1. `posts.json` —— 线上 `site.js` 读取的文章列表；
  2. `index.html` 里的 `const POSTS = [...]` —— 首屏与 `file://` 直接打开时的内联兜底（后台也读写它）；
  3. `sitemap.xml` —— 首页 + 全部文章独立页 + 工具页。
- **运行时读取**：`site.js` 先用内联 `POSTS` 立刻渲染，再在 http(s) 下 `fetch("posts.json")` 校准；两者一致则不做任何事，不一致才重渲染。`file://` 或网络失败时静默保留内联数据。
- **其余数据**：`FILES` / `LINKS` / `TOOLS` / `ABOUT` / `ME` 仍手写在 `index.html` 的数据区，后台按原文定点更新。
- **阅读视图**：站内阅读时 `site.js` 用 `fetch` 取回文章页，只把 `.post-body` 注入面板；独立文章页本身是完整网页，单独打开也能看。两种入口共用 `article.css`、`post-kit.js` 与 `site-comments.js`。

## 加一篇文章

1. 在 `posts/` 下按分类建文件夹（分类就是文件夹名），复制任意一篇当模板，正文写在 `<article class="post-body">` 里面，底部保留 `post-kit.js` 与 `site-comments.js` 两行脚本。
2. 在 `<head>` 填好这些元信息（可参考 `posts/math/monge.html`）：

```html
<title>蒙日定理：三个圆的切线交点为什么共线</title>
<meta name="description" content="一句话摘要（列表里也会显示）">
<meta property="article:published_time" content="2026-11-01T00:00:00+08:00">
<meta property="article:section" content="数学">
<meta property="article:tag" content="数学">
```

   `tools/seo.mjs` 的 `buildPostHead()` 负责把 `description` / Open Graph / Twitter Card / `canonical` / JSON-LD / favicon / 字体预加载整套标签拼好；新文章照着已有文章页的 head 复制，记得把 canonical、`og:url` 与 `article:published_time` 改成自己的。**每篇文章只保留一个主标签**（一行 `article:tag`，同时写进 `meta keywords` 与 JSON-LD 的 `keywords`），全站标签词表控制在 7 个以内：`数学`、`前端`、`HTML`、`CSS`、`JavaScript`、`随笔`、`AI`；除非出现全新主题，否则不新增标签。

3. 在 `deploy/tools` 下跑一次同步（零依赖，不需要 npm install）：

```bash
cd F:/HTML/deploy/tools
node sync-posts.mjs
```

   脚本会校验每篇文章 head 是否齐全（含 `<title>` 与 `og:title` 是否一致、是否带评论脚本），缺项直接报错并列出文件；通过后更新 `posts.json`、`index.html` 里的 `POSTS` 和 `sitemap.xml`。**不要手改 `POSTS`**，下次同步会覆盖它。

4. 如果新文案里出现了得意黑子集之外的生僻字，重跑一次 `node subset-font.mjs`（见「字体子集」）。
5. 提交推送。

文章有固定链接，可以收藏或分享：`https://5hizuku.github.io/fishweb/#/post/分类/文件名`，例如 `#/post/math/monge`。直接打开这个链接会自动切到「文章」标签并展开对应文章。

### 从 markdown 批量生成（前端笔记）

`posts/frontend/` 那 17 篇是脚本生成的，源头在仓库外的 `F:\HTML\markdown`。改了 md 之后重跑：

```powershell
cd F:\HTML\deploy\tools
npm install marked --no-save
node md2posts.mjs
```

脚本会重写 `posts/frontend/*.html`（每页 head 自带完整 SEO 元信息），结束时自动调用 `sync-posts.mjs` 同步 `posts.json`、`index.html` 内联 `POSTS` 与 `sitemap.xml`，不需要手动粘贴条目。编号到 slug 的映射写在脚本顶部的 `SLUGS` 里，新增 `17-xxx.md` 时先补一行映射。

笔记里互相引用的 `xx.md` 链接会被改写成站内路由，所以在站内点「01 → 02」是原地切文章，不会跳转新标签页。

## 往 Projects 下载区加文件

1. 把文件丢进 `files/` 目录（pdf、zip、图片、litematic、交互演示 HTML 都行，单文件别超过 100 MB，GitHub 硬限制）。
2. 打开 `index.html`，找到 `const FILES = [...]`，照格式加一行：

```js
{ name: "红石时钟笔记.pdf", path: "files/红石时钟笔记.pdf", desc: "1.7 到 1.21 的时序总结", size: "2.4 MB", date: "2026-11" }
```

   `desc`、`size`、`date` 都可以省。`size` 不写也没关系，第一次打开「文件」页时脚本会用 HEAD 请求自己问一次大小；本地 `file://` 下问不到就不显示。说明里如果写了 `蓝奏云密码:xxxx`，文件页会自动把它拆出来做成可点击复制的「提取码」标签，原来的 `desc` 不用改格式。

   想让人从蓝奏云下载（GitHub Pages 在国内很慢），加一个 `lanzou` 字段，文件页会多一个橙色「蓝奏云」按钮：

```js
{ name: "红石时钟笔记.pdf", path: "files/红石时钟笔记.pdf", desc: "时序总结", lanzou: "https://xxx.lanzoux.com/xxxxxx" }
```

3. 提交推送，刷新页面即可。

文件也可以放进 `files/` 的子文件夹，`path` 写成 `files/分类/文件名` 就行。文件页按文件夹分组，用「归档目录」一行一个文件展示：类型标签、名称、说明、大小 / 日期 / 提取码和操作都直接可见（旧版要先点开书脊）；HTML 和文本提供「打开」，其余文件提供「下载」，每个文件还有「复制链接」按钮。后台「文件」页的「移动」按钮可以随时换文件夹。

文件名、说明（包括提取码原文）和所在文件夹会一起参与顶部搜索框的匹配。

## 改友链 / 关于我

两个页面都读 `index.html` 数据区里的数组，手改和后台改是同一份数据：

```js
const LINKS = [
    { name: "对方的站名", url: "https://example.com", desc: "一句话简介", avatar: "https://…/avatar.png" }
];
const ME = { name: "Thirtyfish", url: "https://5hizuku.github.io/fishweb/", desc: "我的简介", contact: "邮箱" };
const ABOUT = [
    { title: "我是谁", body: "正文第一行\n正文第二行" }
];
```

`avatar` 留空就显示名字首字；`ME` 是友链页底部「想换友链？把下面这段发我」里显示的内容；`ABOUT` 一段一个标题，正文里的 `\n` 换行成段。

## 评论（giscus）

文章评论区用 [giscus](https://giscus.app)，数据存在仓库的 GitHub Discussions 里，不需要服务器和数据库。站内阅读视图与独立文章页共用 `site-comments.js`，评论区卡片会自动出现在文章下方。

**当前配置**：`GISCUS.repo` = `5hizuku/fishweb`，`repoId` = `R_kgDOWGnlkQ`，`category` = `Announcements`，`categoryId` = `DIC_kwDOWGnlkc4DN04z`，已全部填在 `deploy/site-comments.js` 顶部，正常情况下无需再改。

若以后更换仓库或换用别的讨论分类，按下面流程重新生成并替换 `category` / `categoryId`：

1. 打开仓库 `https://github.com/5hizuku/fishweb` → **Settings → General → Features**，确认已勾选 **Discussions**。
2. 打开 https://github.com/apps/giscus → **Install**，授权给 `5hizuku/fishweb`。
3. 打开 https://giscus.app，仓库填 `5hizuku/fishweb`，分类选目标分类，复制页面生成的 `data-category` 与 `data-category-id`，填回 `site-comments.js` 顶部后提交推送。
4. 注意 giscus.app 生成的片段默认是 `data-mapping="pathname"`，**本项目不要照搬**：站内阅读是 hash 路由，`pathname` 恒为 `index.html`，会把全部文章挤到同一条讨论；脚本固定用 `specific` + canonical URL 作为 `data-term`。

**工作方式**

- 讨论映射用 `specific`，`term` 取文章独立页的 canonical URL（`https://5hizuku.github.io/fishweb/posts/<分类>/<slug>.html`）：站内阅读是 hash 路由、pathname 恒为 `index.html`，改用 canonical URL 后站内阅读与独立打开落到同一条讨论。
- 懒加载：评论区滚到离视口 600px 内才注入 `https://giscus.app/client.js`，首页、文章列表与工具页都不会发这个请求。
- 主题跟随站点的浅色 / 深色：`site-theme.js` 派发 `site-theme-change`，`site-comments.js` 通过 giscus 的 `setConfig` 同步 iframe。
- 降级：未配置分类 ID 时只显示一行提示；脚本加载失败给「重试」按钮；`file://` 直接双击时提示需要在线访问。
- 新增手写文章页时保留底部 `post-kit.js` 与 `site-comments.js` 两行脚本，`tools/sync-posts.mjs` 会校验评论脚本是否缺失。

## SEO、性能与字体

- **文章页 head**：由 `tools/seo.mjs` 统一生成 `meta description`、Open Graph、Twitter Card、`canonical`、`article:published_time`、`article:tag` 与 `BlogPosting` JSON-LD。
- **首页**：`index.html` 自带 `meta description`、Open Graph、`canonical`、`robots`、`theme-color`、favicon、`WebSite` + `Person` JSON-LD 与 1200×630 分享图。
- **站点地图**：`sitemap.xml` 与 `robots.txt` 随同步脚本更新。
- **样式**：`blog.css` 已并入 `article.css`，全站无 `@import` 串行链；首页只加载 `article.css` + `style.css` 两张样式表（并行），工具页先链 `article.css` 再链 `tool-theme.css`。内容面板是静态纸感卡片，只有顶栏保留 `backdrop-filter`；首页的问候与签名是静态文案，不跑循环打字定时器，背景也不跟随光标重绘。
- **KaTeX 按需加载**：约 295 KB 的 KaTeX CSS/JS 不在首页加载；只有打开的文章正文里真的出现公式定界符时，`site.js` 才动态注入并渲染。首页、文章列表、非数学文章都不发这个请求。
- **搜索**：输入框 120ms 防抖，连续敲字时只在停顿后渲染列表。
- **文件页懒渲染**：首次切到「文件」页时才创建目录 DOM 并发起大小探测；首页与文章页不会为隐藏的文件列表提前建节点或发 HEAD 请求。
- **字体子集**：得意黑由约 1.12 MB 裁剪到约 183 KB（只包含站内源码出现过的字）；文章页预加载这份 WOFF2，首页交给 CSS 发现，不与首屏背景图抢带宽。原始字体取工作区根目录的 `SmileySans-Oblique.ttf`（不进仓库），扫描范围是全部根目录 HTML/CSS/JS 与 `posts/**/*.html`，自动剔除 `<head>`、HTML/CSS/JS 注释后收集字符。

新增界面文案或栏目后，如果出现子集外的生僻字，字体会回退到系统字体。补字只需重跑一次：

```bash
cd F:/HTML/deploy/tools
npm install subset-font --no-save
node subset-font.mjs
```

## 本地预览

直接双击 `index.html`；或者在目录里起一个静态服务：

```powershell
python -m http.server 8080
# 然后打开 http://localhost:8080
```

本地双击 `index.html`（`file://`）时，浏览器会拦掉文章页的 `fetch`，站内阅读区只显示一个「直接打开原文」的链接；推到 Pages 上就正常。想本地看完整效果（含评论加载），用静态服务。

## 部署到 GitHub Pages

仓库：<https://github.com/5hizuku/fishweb>，远程 `origin` 已配好，`main` 已推送，Pages 的配置是 **Deploy from a branch → `main` → `/(root)`**。站点地址：<https://5hizuku.github.io/fishweb/>。

如果以后迁移仓库或重新开启 Pages：

1. 打开仓库 → **Settings** → 左侧 **Pages**
2. Source 选 `Deploy from a branch`
3. Branch 选 `main`，目录选 `/(root)`，点 **Save**
4. 等一两分钟，站点地址是 <https://5hizuku.github.io/fishweb/>

如果以后仓库改名，地址会跟着变成 `https://5hizuku.github.io/新名字/`；仓库名若叫 `5hizuku.github.io`，则落在根路径。

## 改完网页怎么同步上线

这个文件夹本身就是一个 git 仓库，三种方式挑一种：

**① 双击 `一键同步.bat`（最省事）**

改完直接双击，它会自己 `add → commit → push`。第一次运行会问你一次仓库地址，之后就记住了。没有改动时会跳过提交，只推送。

**② 命令行三行**

```powershell
cd F:\HTML\deploy
git add -A
git commit -m "改了答案之书的语料"
git push
```

**③ GitHub Desktop / VS Code**

把 `F:\HTML\deploy` 添加为本地仓库，改完在左侧看到改动 → 填一句 summary → `Commit to main` → `Push origin`。

推送成功后 Pages 大约 **1 分钟**重建。刷新看不到变化就 `Ctrl+F5` 强刷，`file://` 本地打开的那份和线上是两份，本地改动不推送不会自动出现在线上。

新增 / 删除 `files/` 里的文件同样走这套流程，记得顺手改 `FILES` 数组。

## 本地后台（可选）

仓库外还有一个本地写作后台 `F:\HTML\admin`，它直接操作这个 `deploy` 仓库，不会把后台代码发布到 Pages。适合不想手改 `index.html` 的时候用。

启动：

```powershell
# 第一次
cd F:\HTML\admin
npm install

# 以后双击 F:\HTML\启动后台.bat，或者
cd F:\HTML\admin
npm start
```

然后打开 <http://127.0.0.1:8787/>。后台同时把本站挂到 `/site/`，所以文章预览和线上用的是同一套 `article.css`。

七个页面：

- **首页**：置顶文章、建站日期、QQ 号、「最近在写」。
- **文章**：左边是现有的 `POSTS` 列表，右边写 Markdown，带实时预览。保存时会生成 `posts/<分类>/<slug>.html`（head 带完整 SEO 元信息），同时把 Markdown 源文件存到 `posts/<分类>/<slug>.md`，并同步更新 `POSTS` 与 `posts.json`。文章图片会上传到 `posts/<分类>/<slug>.assets/`，Markdown 里写成 `![说明](<slug>.assets/文件名)`。
- **文件**：拖拽上传到 `files/`，自动登记 `FILES`；已有文件可以改说明、取消登记（取消登记不会删物理文件）、配蓝奏云链接、移动文件夹。
- **友链**：增删改 `LINKS`，以及友链页底部那块申请信息 `ME`。
- **关于**：改 `ABOUT`，一段一个标题。
- **发布**：看 `git status` / 变更列表 / 最近提交，填一句提交说明后可以“保存并提交”或“保存并发布”（`add → commit → push`）。
- **设置**：当前站点路径、分支、远端、Node 版本等运行信息。

注意：

- Markdown 源文件会跟仓库一起提交，也会公开在 GitHub/Pages 上；不想公开就把 `posts/**/*.md` 加进 `.gitignore`，或者把源文件放到仓库外。
- 后台和 `一键同步.bat` 操作的是同一个仓库，不要同时跑，避免 git 锁冲突。
- 后台只监听 `127.0.0.1`，不要把它暴露到公网。
- `admin/` 不在 `deploy` 仓库内，改动需要单独留意备份。

## 已知限制

- Projects 是纯静态的文件清单，靠 `index.html` 里的 `FILES` 数组驱动，不调用 GitHub API，所以新增文件要手动登记一行（好处是不会被 API 限流，也不用配 token）。
- Posts 的文章列表由 `tools/sync-posts.mjs` 扫描 `posts/*/*.html` 的 head 生成（不是运行时扫描），纯静态站点在 `file://` 下读不了目录，所以部署前要跑一次同步脚本；`index.html` 内联 `POSTS` 仍保留，作为首屏与 `file://` 的兜底。
- 本地双击 `index.html`（`file://`）时，浏览器会拦掉文章页的 `fetch`，阅读区只显示一个「直接打开原文」的链接；推到 Pages 上就正常，因为同源了。想本地看完整效果，用上面的静态服务。
- 投影渲染（`.litematic` 解析）依赖本机服务的上传与渲染接口，暂时没有收录进这个包。
- 字体是约 183 KB 的 WOFF2 子集，首次访问加载一次后命中缓存；新增文案若含子集外生僻字会回退到系统字体，重跑 `node tools/subset-font.mjs` 即可补字。
- 评论区依赖 GitHub 登录与在线访问，`file://` 下只显示提示。
