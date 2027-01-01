/**
 * 把 ../markdown 里的 md 批量转成 posts/frontend/ 下的文章页
 *
 * 用法（只在改了 md 之后跑一次，站点本身不需要 node）：
 *   cd tools
 *   npm install marked --no-save
 *   node md2posts.mjs
 *
 * 每篇文章页的 <head> 会带上完整的 SEO 元信息（description / Open Graph / canonical / JSON-LD），
 * 跑完自动调用 sync-posts.mjs，把全部文章同步成 posts.json、index.html 内联 POSTS 与 sitemap.xml，
 * 不再需要手动往 index.html 粘贴条目。
 * 文件名约定：<两位数编号>-<中文名>.md，编号决定 slug 与排序，新增编号请补到 SLUGS 里。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { buildPostHead } from "./seo.mjs";
import { inlineTag } from "./inline-critical.mjs";
import { syncPosts } from "./sync-posts.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "../../markdown");
const OUT = path.resolve(here, "../posts/frontend");

const SLUGS = {
  "00": "00-index",
  "01": "01-html-basics",
  "02": "02-css-basics",
  "03": "03-css-layout",
  "04": "04-js-basics",
  "05": "05-js-advanced",
  "06": "06-js-topics",
  "07": "07-html-extra",
  "08": "08-css-extra",
  "09": "09-web-basics",
  "10": "10-js-browser",
  "11": "11-storage-url",
  "12": "12-css-advanced",
  "13": "13-css-visual",
  "14": "14-css-typography",
  "15": "15-html-elements",
  "16": "16-js-dom-events"
};

const TAGS = {
  "00": ["目录", "进度"],
  "01": ["HTML", "基础"],
  "02": ["CSS", "基础"],
  "03": ["CSS", "布局"],
  "04": ["JavaScript", "基础"],
  "05": ["JavaScript", "进阶"],
  "06": ["JavaScript", "专题"],
  "07": ["HTML", "补充"],
  "08": ["CSS", "补充"],
  "09": ["基础", "拾遗"],
  "10": ["JavaScript", "浏览器"],
  "11": ["JavaScript", "存储"],
  "12": ["CSS", "进阶"],
  "13": ["CSS", "视觉效果"],
  "14": ["CSS", "排版"],
  "15": ["HTML", "元素"],
  "16": ["JavaScript", "DOM"]
};

const DATE = "2026-12";
const FOLDER = "frontend";
const FOLDER_TITLE = "前端笔记";
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

fs.mkdirSync(OUT, { recursive: true });

const files = fs.readdirSync(SRC).filter((f) => f.endsWith(".md")).sort();
const entries = [];

for (const file of files) {
  const num = file.slice(0, 2);
  const slug = SLUGS[num];

  if (!slug) {
    console.log("跳过（SLUGS 里还没有这个编号）:", file);
    continue;
  }

  // Windows 上的 md 常带 BOM，先去掉，否则首个 # 标题匹配不到
  const raw = fs.readFileSync(path.join(SRC, file), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

  const titleMatch = raw.match(/^#\s+(.+)$/m);
  const title = titleMatch ? titleMatch[1].trim() : file.replace(/\.md$/, "");
  const body = titleMatch ? raw.replace(titleMatch[0], "").replace(/^\n+/, "") : raw;

  const plain = body
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !/^[#>|\-`]/.test(l));
  const excerpt = (plain || title).replace(/[*`\[\]]/g, "").slice(0, 60);

  let html = marked.parse(body, { gfm: true, breaks: false });

  // 笔记之间的 xxx.md 链接 -> 站内路由；在正文里注入时也能被正确解析
  html = html
    .replace(/href="([^"#]+)\.md(#[^"]*)?"/g, (m, name) => {
      const target = SLUGS[path.basename(name).slice(0, 2)];
      return target ? `href="../../index.html#/post/frontend/${target}"` : m;
    })
    .replace(/\.md<\/a>/g, "</a>");

  const entry = {
    folder: FOLDER,
    folderTitle: FOLDER_TITLE,
    slug,
    title,
    date: DATE,
    tags: TAGS[num] || [],
    excerpt
  };

  const page = `<!DOCTYPE html>
<html lang="zh">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
${buildPostHead(entry, { depth: 2 })}
    <link href="../../article.css" rel="stylesheet" />
    ${inlineTag("../../", "site-theme")}
</head>

<body class="post-page">
    <a class="post-page-back" href="../../index.html#/posts">← 返回文章列表</a>

    <div class="post-wrap reader-card">
        <article class="post-body">
            <h1>${escapeHtml(title)}</h1>
            <p class="post-meta">${DATE} · ${FOLDER_TITLE}</p>

${html}</article>
    </div>
    <script src="../../post-kit.js" defer></script>
    <script src="../../site-comments.js" defer></script>
</body>

</html>
`;

  fs.writeFileSync(path.join(OUT, slug + ".html"), page, "utf8");

  entries.push(entry);

  console.log(`OK ${file} -> posts/frontend/${slug}.html`);
}

// 页面写完，立刻同步 posts.json + index.html 内联 POSTS + sitemap.xml
console.log("");
syncPosts();
