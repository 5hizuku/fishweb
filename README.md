# ----thirty----

个人站点：一个纯静态的单页导航 + 一组小工具。零依赖、零构建，双击 `index.html` 就能看，也可以直接丢到 GitHub Pages。

## 目录结构

```
.
├── index.html                 # 站点入口（首页 / 文章 / 文件 / 友链 / 工具 / 关于六个标签）+ POSTS / FILES / LINKS / ABOUT / ME 数据
├── site.js                    # 站点交互：路由、文件列表、文章阅读、友链 / 工具 / 关于页面
├── style.css                  # 全站样式（主题色 #f6c453 + 深底 #151b26）
├── article.css                # 文章正文排版（站内阅读视图和 posts/ 里的独立文章页共用）
├── tool-common.js             # 工具页共用的复制到剪贴板 / toast
├── tool-theme.css             # 工具页共用样式：@import blog.css，给出顶栏、玻璃卡片、按钮、输入框
├── tool_answerbook.html       # 答案之书
├── tool_palette.html          # 配色生成器
├── tool_ruler.html            # 屏幕尺子
├── tool_typing.html           # 打字测速
├── tool_redstone.html         # 红石时钟计算器
├── assets/
│   ├── answerbook-bg.png      # 答案之书背景图
│   └── fonts/SmileySans-Oblique.ttf   # 得意黑（deyihei）
├── files/                     # Projects 里可下载的文件都放这儿
│   └── hello.txt              # 示例文件，验证过下载链路就可以删
├── posts/                     # 文章：一个文件夹就是文章里的一个分类
│   ├── math/
│   │   ├── conic-sections.html # 圆锥曲线：定义、主线与二级结论
│   │   ├── monge.html         # 蒙日定理
│   │   └── homothety.html     # 位似
│   ├── notes/
│   │   └── hello.html         # 这个博客是怎么搭起来的
│   └── frontend/              # 前端笔记 00~16，由 ../../markdown 里的 md 转换而来
├── tools/
│   └── md2posts.mjs           # 把 markdown/*.md 批量转成 posts/frontend/ 的脚本
├── .nojekyll                  # 让 Pages 跳过 Jekyll 处理
└── README.md
```

「工具」标签列出 `TOOLS` 数组里的单页小工具，点「打开 →」在新标签页打开对应文件。

「文章」标签按文件夹归类文章，鼠标移到文件夹上会自动展开，点一下文件夹也能锁定展开（触屏用）。

## 加一篇文章

1. 在 `posts/` 下按分类建文件夹（分类就是文件夹名），复制任意一篇当模板，正文写在 `<article class="post-body">` 里面。
2. 打开 `index.html`，找到 `const POSTS = [...]`，照格式登记一行：

```js
{
    folder: "math",                 // posts/ 下的子目录名
    folderTitle: "数学",            // 列表里显示的分类名
    slug: "monge",                  // 文件名（不含 .html）
    title: "蒙日定理：三个圆的切线交点为什么共线",
    date: "2026-11",
    tags: ["几何", "位似"],          // 参与搜索匹配
    excerpt: "一句话摘要"
}
```

3. 提交推送。

文章页是自包含的完整网页，单独打开也能看；站内阅读时页面用 `fetch` 把它取回来，只把 `.post-body` 注入面板，所以样式只用维护 `article.css` 一份。

文章有固定链接，可以收藏或分享：`https://5hizuku.github.io/fishweb/#/post/分类/文件名`，例如 `#/post/math/monge`。直接打开这个链接会自动切到 Posts 标签并展开对应文章。

### 从 markdown 批量生成（前端笔记）

`posts/frontend/` 那 17 篇是脚本生成的，源头在仓库外的 `F:\HTML\markdown`。改了 md 之后重跑一次：

```powershell
cd F:\HTML\deploy\tools
npm install marked --no-save
node md2posts.mjs
```

脚本会重写 `posts/frontend/*.html`，并在最后打印一份现成的 `POSTS` 条目（直接粘到 `index.html` 的数组末尾即可，尾逗号合法）。编号到 slug 的映射写在脚本顶部的 `SLUGS` 里，新增 `17-xxx.md` 时先补一行映射。

笔记里互相引用的 `xx.md` 链接会被改写成站内路由，所以在站内点「01 → 02」是原地切文章，不会跳转新标签页。

## 往 Projects 下载区加文件

1. 把文件丢进 `files/` 目录（pdf、zip、图片都行，单文件别超过 100 MB，GitHub 硬限制）。
2. 打开 `index.html`，找到 `const FILES = [...]`，照格式加一行：

```js
{ name: "红石时钟笔记.pdf", path: "files/红石时钟笔记.pdf", desc: "1.7 到 1.21 的时序总结", size: "2.4 MB", date: "2026-11" }
```

`desc`、`size`、`date` 都可以省。`size` 不写也没关系，页面会用 HEAD 请求自己问一次文件大小；本地 `file://` 下问不到就不显示。

想让人从蓝奏云下载（GitHub Pages 在国内很慢），加一个 `lanzou` 字段，文件页会多一个橙色「蓝奏云」按钮：

```js
{ name: "红石时钟笔记.pdf", path: "files/红石时钟笔记.pdf", desc: "时序总结", lanzou: "https://xxx.lanzoux.com/xxxxxx" }
```

3. 提交推送，刷新页面即可。

文件也可以放进 `files/` 的子文件夹，`path` 写成 `files/分类/文件名` 就行。文件页会按文件夹分组，点文件夹标题可以展开 / 收起；每个文件除了「下载」还有一个「打开」，HTML 演示页能在新标签页里直接交互。后台「文件」页的「移动」按钮可以随时换文件夹。

文件名、说明和所在文件夹会一起参与顶部搜索框的匹配。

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

## 本地预览

直接双击 `index.html`；或者在目录里起一个静态服务：

```powershell
python -m http.server 8080
# 然后打开 http://localhost:8080
```

## 部署到 GitHub Pages

仓库：<https://github.com/5hizuku/fishweb>，远程 `origin` 已经配好、`main` 也已推送。

**还差最后一步：开启 Pages（只需做一次）**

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

新增/删除 `files/` 里的文件同样走这套流程，记得顺手改 `FILES` 数组。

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
- **文章**：左边是现有的 `POSTS` 列表，右边写 Markdown，带实时预览。保存时会生成 `posts/<分类>/<slug>.html`，同时把 Markdown 源文件存到 `posts/<分类>/<slug>.md`，并只更新 `POSTS` 里对应的那一条。文章图片会上传到 `posts/<分类>/<slug>.assets/`，Markdown 里写成 `![说明](<slug>.assets/文件名)`。
- **文件**：拖拽上传到 `files/`，自动登记 `FILES`；已有文件可以改说明、取消登记（取消登记不会删物理文件）、配蓝奏云链接。
- **友链**：增删改 `LINKS`，以及友链页底部那块申请信息 `ME`。
- **关于**：改 `ABOUT`，一段一个标题。
- **发布**：看 `git status` / 变更列表 / 最近提交，填一句提交说明后可以“保存并提交”或“保存并发布”（`add → commit → push`）。
- **设置**：当前站点路径、分支、远端、Node 版本等运行信息。

注意：

- Markdown 源文件会跟仓库一起提交，也会公开在 GitHub/Pages 上；不想公开就把 `posts/**/*.md` 加进 `.gitignore`，或者把源文件放到仓库外。
- 后台和 `一键同步.bat` 操作的是同一个仓库，不要同时跑，避免 git 锁冲突。
- 后台只监听 `127.0.0.1`，不要把它暴露到公网。

## 已知限制

- Projects 是纯静态的文件清单，靠 `index.html` 里的 `FILES` 数组驱动，不调用 GitHub API，所以新增文件要手动登记一行（好处是不会被 API 限流，也不用配 token）。
- Posts 同理，靠 `POSTS` 数组登记，不扫描目录 —— 纯静态站点在 `file://` 下读不了目录，扫描也办不到。
- 本地双击 `index.html`（`file://`）时，浏览器会拦掉文章页的 `fetch`，阅读区只显示一个「直接打开原文」的链接；推到 Pages 上就正常，因为同源了。想本地看完整效果，用下面的静态服务。
- 投影渲染（`.litematic` 解析）依赖本机服务的上传与渲染接口，暂时没有收录进这个包。
- 字体约 2.5 MB，首次访问会稍慢；命中缓存后就没了。
