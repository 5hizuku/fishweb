/**
 * 单一真相源的同步脚本（零依赖，只用 Node 内置模块）。
 *
 * 原则：文章页 posts/<分类>/<slug>.html 的 <head> 是唯一真相源——
 *   <title> / meta description / article:published_time / article:section / article:tag
 * 里写着标题、摘要、日期、分类、标签。跑一次本脚本会自动派生：
 *   1) deploy/posts.json       —— 线上 site.js 读取的文章列表（JSON）
 *   2) deploy/index.html 里 const POSTS = [...] 的内联兜底（file:// 与首屏用，后台也读写它）
 *   3) deploy/sitemap.xml      —— 给搜索引擎的站点地图（首页 + 全部文章独立页 + 工具页）
 *
 * 用法：
 *   cd tools
 *   node sync-posts.mjs
 *
 * 什么时候跑：手改文章页 head 之后；md2posts.mjs 结束时会自动调用一次；
 * 后台保存/删除文章时也会同步写 posts.json。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_URL, isoDate } from "./seo.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

export const SITE_DIR = path.resolve(here, "..");
export const POSTS_DIR = path.join(SITE_DIR, "posts");
export const INDEX_FILE = path.join(SITE_DIR, "index.html");
export const POSTS_JSON = path.join(SITE_DIR, "posts.json");
export const SITEMAP_FILE = path.join(SITE_DIR, "sitemap.xml");

/** 分类文件夹 -> 列表里显示的默认分类名；文章页 article:section 优先 */
const FOLDER_TITLES = {
  math: "数学",
  notes: "随笔",
  frontend: "前端笔记",
  ai: "AI"
};

/* ---------- HTML 解析小工具 ---------- */

function decodeHtml(value) {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseMetaTags(head) {
  const tags = [];
  const re = /<meta\b[^>]*>/gi;
  let match;

  while ((match = re.exec(head))) {
    const attrs = {};
    const attrRe = /([a-zA-Z][\w:-]*)\s*=\s*"([^"]*)"/g;
    let a;
    while ((a = attrRe.exec(match[0]))) {
      attrs[a[1].toLowerCase()] = decodeHtml(a[2]);
    }
    tags.push(attrs);
  }

  return tags;
}

function metaContent(tags, key, value) {
  const hit = tags.find((tag) => (tag.name || "").toLowerCase() === key && tag.content !== undefined);
  if (hit) return hit.content;
  if (key === "property") {
    const prop = tags.find((tag) => (tag.property || "").toLowerCase() === value && tag.content !== undefined);
    return prop ? prop.content : "";
  }
  return "";
}

function metaProperty(tags, property) {
  const hit = tags.find((tag) => (tag.property || "").toLowerCase() === property && tag.content !== undefined);
  return hit ? hit.content : "";
}

function metaAllProperties(tags, property) {
  return tags
    .filter((tag) => (tag.property || "").toLowerCase() === property && tag.content !== undefined)
    .map((tag) => tag.content);
}

function readPostPage(file) {
  const html = fs.readFileSync(file, "utf8");
  const head = (html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i) || [])[1] || "";
  const tags = parseMetaTags(head);

  const titleTag = decodeHtml((head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const ogTitle = metaProperty(tags, "og:title");
  const description = metaContent(tags, "description");
  const published = metaProperty(tags, "article:published_time");
  const section = metaProperty(tags, "article:section");
  const keywords = metaContent(tags, "keywords");
  const tagList = metaAllProperties(tags, "article:tag");

  // 日期只精确到月：优先 article:published_time，退回到正文里的 .post-meta
  const bodyDateMatch = html.match(/<p class="post-meta">\s*(\d{4}-\d{2})/);
  const date = published ? published.slice(0, 7) : bodyDateMatch ? bodyDateMatch[1] : "";

  const tags_ = tagList.length
    ? tagList
    : keywords
      ? keywords.split(/[,，]/).map((item) => item.trim()).filter(Boolean)
      : [];

  const rel = path.relative(SITE_DIR, file).split(path.sep).join("/").replace(/\.html$/, "");
  const [folder, slug] = rel.split("/").slice(1);

  return {
    folder,
    slug,
    hasComments: /<script[^>]+src="[^"]*site-comments\.js"/.test(html),
    title: ogTitle || titleTag,
    titleTag,
    ogTitle,
    description,
    date,
    section,
    keywords,
    tags: tags_,
    tagsFromMeta: tagList.length > 0,
    canonical: (head.match(/<link\b[^>]*rel="canonical"[^>]*>/i) || [])[0] || ""
  };
}

/* ---------- 读 / 写 index.html 里的 POSTS 数组 ---------- */

function scanToMatching(text, openIndex, openChar, closeChar) {
  let depth = 0;
  let state = "code";
  let i = openIndex;

  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];

    if (state === "code") {
      if (ch === '"') state = "double";
      else if (ch === "'") state = "single";
      else if (ch === "`") state = "template";
      else if (ch === "/" && next === "/") { state = "line"; i += 1; }
      else if (ch === "/" && next === "*") { state = "block"; i += 1; }
      else if (ch === openChar) depth += 1;
      else if (ch === closeChar) {
        depth -= 1;
        if (depth === 0) return i;
      }
    } else if (state === "double") {
      if (ch === "\\") i += 1;
      else if (ch === '"') state = "code";
    } else if (state === "single") {
      if (ch === "\\") i += 1;
      else if (ch === "'") state = "code";
    } else if (state === "template") {
      if (ch === "\\") i += 1;
      else if (ch === "`") state = "code";
    } else if (state === "line") {
      if (ch === "\n") state = "code";
    } else if (state === "block") {
      if (ch === "*" && next === "/") { state = "code"; i += 1; }
    }

    i += 1;
  }

  return -1;
}

export function findArray(source, name) {
  const match = new RegExp(`const\\s+${name}\\s*=\\s*\\[`).exec(source);
  if (!match) throw new Error(`index.html 里找不到 const ${name} = [`);

  const open = source.indexOf("[", match.index);
  const close = scanToMatching(source, open, "[", "]");
  if (close < 0) throw new Error(`const ${name} = [ 的方括号没有闭合`);

  return { open, close, inner: source.slice(open + 1, close) };
}

export function evaluateArray(inner, name) {
  try {
    return new Function(`"use strict"; return [\n${inner}\n];`)();
  } catch (error) {
    throw new Error(`解析 ${name} 失败：${error.message}`);
  }
}

function formatEntry(post) {
  const tags = Array.isArray(post.tags) ? post.tags : [];
  const props = [
    `folder: ${JSON.stringify(post.folder)}`,
    `folderTitle: ${JSON.stringify(post.folderTitle || post.folder)}`,
    `slug: ${JSON.stringify(post.slug)}`,
    `title: ${JSON.stringify(post.title)}`,
    `date: ${JSON.stringify(post.date)}`,
    `tags: [${tags.map((tag) => JSON.stringify(tag)).join(", ")}]`,
    `excerpt: ${JSON.stringify(post.excerpt || "")}`
  ];

  return (
    "            {\n" +
    props.map((line, index) => `                ${line}${index < props.length - 1 ? "," : ""}`).join("\n") +
    "\n            }"
  );
}

/* ---------- 扫描全部文章页并派生条目 ---------- */

export function readPostPages() {
  if (!fs.existsSync(POSTS_DIR)) return [];

  const folders = fs
    .readdirSync(POSTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const pages = [];

  for (const folder of folders) {
    const dir = path.join(POSTS_DIR, folder);
    const files = fs.readdirSync(dir).filter((name) => name.endsWith(".html")).sort();
    for (const name of files) {
      pages.push(readPostPage(path.join(dir, name)));
    }
  }

  return pages;
}

function validatePages(pages) {
  const problems = [];

  for (const page of pages) {
    const where = `posts/${page.folder}/${page.slug}.html`;
    if (!page.title) problems.push(`${where}：缺 <title>`);
    if (!page.description) problems.push(`${where}：缺 <meta name="description">`);
    if (!page.date || !/^\d{4}-\d{2}$/.test(page.date)) problems.push(`${where}：缺可用的 article:published_time 或 .post-meta 日期`);
    if (!page.tags.length) problems.push(`${where}：缺 article:tag`);
    if (!page.canonical) problems.push(`${where}：缺 <link rel="canonical">`);
    if (!page.ogTitle) problems.push(`${where}：缺 og:title`);
    if (page.titleTag && page.ogTitle && page.titleTag !== page.ogTitle) {
      problems.push(`${where}：<title> 与 og:title 不一致（${page.titleTag} / ${page.ogTitle}）`);
    }
    if (!page.hasComments) problems.push(`${where}：缺 site-comments.js 评论脚本`);
  }

  return problems;
}

function readExistingPosts() {
  if (!fs.existsSync(INDEX_FILE)) return [];
  const source = fs.readFileSync(INDEX_FILE, "utf8");
  try {
    return evaluateArray(findArray(source, "POSTS").inner, "POSTS");
  } catch {
    return [];
  }
}

function readExistingTools() {
  if (!fs.existsSync(INDEX_FILE)) return [];
  const source = fs.readFileSync(INDEX_FILE, "utf8");
  try {
    return evaluateArray(findArray(source, "TOOLS").inner, "TOOLS");
  } catch {
    return [];
  }
}

function buildSitemap(entries, tools, homeLastmod) {
  const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const row = (loc, lastmod, priority) =>
    `  <url>\n    <loc>${esc(loc)}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}    <priority>${priority}</priority>\n  </url>`;

  const urls = [row(SITE_URL, homeLastmod, "1.0")];

  for (const post of entries) {
    const lastmod = /^\d{4}-\d{2}$/.test(post.date) ? `${post.date}-01` : "";
    urls.push(row(`${SITE_URL}posts/${encodeURIComponent(post.folder)}/${encodeURIComponent(post.slug)}.html`, lastmod, "0.8"));
  }

  for (const tool of tools) {
    if (!tool || !tool.path) continue;
    urls.push(row(SITE_URL + encodeURIComponent(String(tool.path)).replace(/%2F/g, "/"), "", "0.6"));
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * 执行同步。write=false 时只做校验与派生，不落盘（给检查脚本用）。
 */
export function syncPosts({ write = true, quiet = false } = {}) {
  const pages = readPostPages();
  const problems = validatePages(pages);

  if (problems.length) {
    throw new Error("文章页 head 元信息不完整，先补齐再同步：\n  - " + problems.join("\n  - "));
  }

  const pageMap = new Map(pages.map((page) => [`${page.folder}/${page.slug}`, page]));
  const existing = readExistingPosts();
  const existingFolders = new Map(existing.map((post) => [post.folder, post.folderTitle]).filter(([, title]) => title));

  // 顺序：已登记的文章保持原顺序；新增的排在最后
  const orderedKeys = existing
    .map((post) => `${post.folder}/${post.slug}`)
    .filter((key) => pageMap.has(key));

  const known = new Set(orderedKeys);
  const newcomers = pages
    .map((page) => `${page.folder}/${page.slug}`)
    .filter((key) => !known.has(key))
    .sort();

  const entries = [...orderedKeys, ...newcomers].map((key) => {
    const page = pageMap.get(key);
    const folderTitle =
      page.section || FOLDER_TITLES[page.folder] || existingFolders.get(page.folder) || page.folder;

    return {
      folder: page.folder,
      folderTitle,
      slug: page.slug,
      title: page.title,
      date: page.date,
      tags: page.tags,
      excerpt: page.description
    };
  });

  const warnings = [];
  for (const post of existing) {
    if (!pageMap.has(`${post.folder}/${post.slug}`)) {
      warnings.push(`posts.json 里原有条目 ${post.folder}/${post.slug} 找不到对应文章页，已从列表移除`);
    }
  }

  if (write) {
    fs.writeFileSync(POSTS_JSON, JSON.stringify(entries, null, 2) + "\n", "utf8");

    const source = fs.readFileSync(INDEX_FILE, "utf8");
    const block = findArray(source, "POSTS");
    const inner = "\n" + entries.map(formatEntry).join(",\n") + ",\n        ";
    const nextSource = source.slice(0, block.open + 1) + inner + source.slice(block.close);

    // 换行风格跟原文件保持一致
    const crlf = (nextSource.match(/\r\n/g) || []).length;
    const lf = (nextSource.match(/(?<!\r)\n/g) || []).length;
    fs.writeFileSync(INDEX_FILE, crlf > lf ? nextSource.replace(/\r?\n/g, "\r\n") : nextSource.replace(/\r\n/g, "\n"), "utf8");

    const latest = entries.map((post) => post.date).filter((date) => /^\d{4}-\d{2}$/.test(date)).sort().pop();
    const sitemap = buildSitemap(entries, readExistingTools(), latest ? `${latest}-01` : "");
    fs.writeFileSync(SITEMAP_FILE, sitemap, "utf8");
  }

  if (!quiet) {
    console.log(`同步完成：${entries.length} 篇文章 → posts.json / index.html 内联 POSTS / sitemap.xml`);
    warnings.forEach((warning) => console.log("  ! " + warning));
  }

  return { entries, warnings };
}

// 直接运行：node sync-posts.mjs
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    syncPosts();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
