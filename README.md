# ----thirty----

个人站点：一个纯静态的单页导航 + 一组小工具。零依赖、零构建，双击 `index.html` 就能看，也可以直接丢到 GitHub Pages。

## 目录结构

```
.
├── index.html                 # 站点入口（Home / Projects / About / tools 四个标签）
├── style.css                  # 全站样式（主题色 #f6c453 + 深底 #151b26）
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
├── .nojekyll                  # 让 Pages 跳过 Jekyll 处理
└── README.md
```

tools 标签下鼠标悬停会展开工具菜单，点哪一项就在当前页面内切换到对应工具（iframe 嵌入，不是跳页）。

## 往 Projects 下载区加文件

1. 把文件丢进 `files/` 目录（pdf、zip、图片都行，单文件别超过 100 MB，GitHub 硬限制）。
2. 打开 `index.html`，找到 `const FILES = [...]`，照格式加一行：

```js
{ name: "红石时钟笔记.pdf", path: "files/红石时钟笔记.pdf", desc: "1.7 到 1.21 的时序总结", size: "2.4 MB", date: "2026-11" }
```

`desc`、`size`、`date` 都可以省。`size` 不写也没关系，页面会用 HEAD 请求自己问一次文件大小；本地 `file://` 下问不到就不显示。

3. 提交推送，刷新页面即可。

文件名和说明会一起参与顶部搜索框的匹配。

## 本地预览

直接双击 `index.html`；或者在目录里起一个静态服务：

```powershell
python -m http.server 8080
# 然后打开 http://localhost:8080
```

## 部署到 GitHub Pages

**方式一：网页上传（不需要命令行）**

1. 在 GitHub 新建一个仓库，比如 `thirty`。
2. 把这个文件夹里的**全部内容**拖进仓库根目录（注意是文件本身，不要多套一层文件夹），提交。
3. 仓库 → Settings → Pages → Source 选 `Deploy from a branch`，Branch 选 `main` / `(root)`，Save。
4. 等一两分钟，访问 `https://<用户名>.github.io/thirty/`。

**方式二：命令行（仓库已经初始化好，加个 remote 就能推）**

```powershell
cd F:\HTML\deploy
git remote add origin https://github.com/<用户名>/<仓库名>.git
git branch -M main
git push -u origin main
```

推送后同样在 Settings → Pages 里把 Source 指到 `main` / `(root)`。

如果仓库名就叫 `<用户名>.github.io`，站点会落在根路径 `https://<用户名>.github.io/`。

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

## 已知限制

- Projects 是纯静态的文件清单，靠 `index.html` 里的 `FILES` 数组驱动，不调用 GitHub API，所以新增文件要手动登记一行（好处是不会被 API 限流，也不用配 token）。
- 投影渲染（`.litematic` 解析）依赖本机服务的上传与渲染接口，暂时没有收录进这个包。
- 字体约 2.5 MB，首次访问会稍慢；命中缓存后就没了。
