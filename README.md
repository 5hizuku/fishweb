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
├── .nojekyll                  # 让 Pages 跳过 Jekyll 处理
└── README.md
```

tools 标签下鼠标悬停会展开工具菜单，点哪一项就在当前页面内切换到对应工具（iframe 嵌入，不是跳页）。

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

## 已知限制

- **Projects 目录树**依赖本机的 `serve-lan.ps1`（`启动局域网预览.bat`）提供 `/__list.json` 接口。静态托管时该接口不存在，Projects 标签里会显示"读不到目录列表"，其余部分不受影响。
- 投影渲染（`.litematic` 解析）依赖本机服务的上传与渲染接口，暂时没有收录进这个包。
- 字体约 2.5 MB，首次访问会稍慢；命中缓存后就没了。
