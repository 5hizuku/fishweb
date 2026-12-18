/**
 * 站点 SEO 元信息的唯一模板：文章页 head 与首页 JSON-LD 都从这里取。
 * 改站点域名、站名、分享图时只改这一份。
 */

export const SITE_URL = "https://5hizuku.github.io/fishweb/";
export const SITE_NAME = "Thirtyfish · 技术博客";
export const SITE_DESC = "Thirtyfish 的个人站点：圆锥曲线与几何笔记、前端基础笔记、Minecraft 生电工具与各种单页小工具。";
export const AUTHOR = "Thirtyfish";
export const AUTHOR_URL = "https://github.com/5hizuku";
export const OG_IMAGE = SITE_URL + "assets/og-cover.png";
export const OG_IMAGE_WIDTH = "1200";
export const OG_IMAGE_HEIGHT = "630";
export const FAVICON = "assets/favicon.svg";

/** "2026-12" -> "2026-12-01T00:00:00+08:00"；已经是完整时间的原样返回 */
export function isoDate(month) {
  const value = String(month || "").trim();
  if (/^\d{4}-\d{2}$/.test(value)) return `${value}-01T00:00:00+08:00`;
  return value;
}

export function postUrl(folder, slug) {
  return `${SITE_URL}posts/${encodeURIComponent(folder)}/${encodeURIComponent(slug)}.html`;
}

export function escapeAttr(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** JSON-LD 放进 <script> 里时要把 < 转义，避免正文出现 </script> 提前闭合 */
export function scriptJson(value) {
  return JSON.stringify(value, null, 2).replace(/</g, "\\u003c");
}

export function blogPostingJsonLd(post) {
  const url = postUrl(post.folder, post.slug);
  const published = isoDate(post.date);
  const tags = Array.isArray(post.tags) ? post.tags : [];

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt || post.description || "",
    datePublished: published,
    dateModified: published,
    inLanguage: "zh-CN",
    author: { "@type": "Person", name: AUTHOR, url: AUTHOR_URL },
    publisher: { "@type": "Person", name: AUTHOR, url: AUTHOR_URL },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    articleSection: post.folderTitle || post.folder || "",
    keywords: tags.join(","),
    image: OG_IMAGE,
    isPartOf: { "@type": "Blog", "@id": SITE_URL, name: SITE_NAME }
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": SITE_URL + "#website",
        url: SITE_URL,
        name: SITE_NAME,
        description: SITE_DESC,
        inLanguage: "zh-CN",
        author: { "@id": SITE_URL + "#person" }
      },
      {
        "@type": "Person",
        "@id": SITE_URL + "#person",
        name: AUTHOR,
        url: AUTHOR_URL,
        email: "mailto:sh1zuku_ovo@163.com"
      }
    ]
  };
}

/**
 * 文章页 <head> 里的 SEO 块（不含 charset / viewport / title，那些由调用方保留）。
 * depth：文章页在 posts/<folder>/ 下，到站点根是两级，所以默认 2。
 */
export function buildPostHead(post, { depth = 2 } = {}) {
  const prefix = "../".repeat(depth);
  const title = post.title || post.headline || "";
  const description = post.excerpt || post.description || "";
  const tags = Array.isArray(post.tags) ? post.tags : [];
  const url = postUrl(post.folder, post.slug);
  const published = isoDate(post.date);
  const folderTitle = post.folderTitle || post.folder || "";

  const meta = [
    `<meta name="description" content="${escapeAttr(description)}">`,
    `<meta name="author" content="${escapeAttr(AUTHOR)}">`,
    `<meta name="keywords" content="${escapeAttr(tags.join(","))}">`,
    `<meta name="theme-color" content="#eeebf0">`,
    `<link rel="canonical" href="${url}">`,
    `<link rel="icon" type="image/svg+xml" href="${prefix}${FAVICON}">`,
    `<link rel="preload" as="font" type="font/woff2" href="${prefix}assets/fonts/SmileySans-Oblique.woff2" crossorigin>`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="${escapeAttr(SITE_NAME)}">`,
    `<meta property="og:locale" content="zh_CN">`,
    `<meta property="og:title" content="${escapeAttr(title)}">`,
    `<meta property="og:description" content="${escapeAttr(description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${OG_IMAGE}">`,
    `<meta property="og:image:width" content="${OG_IMAGE_WIDTH}">`,
    `<meta property="og:image:height" content="${OG_IMAGE_HEIGHT}">`,
    `<meta property="article:published_time" content="${published}">`,
    `<meta property="article:section" content="${escapeAttr(folderTitle)}">`,
    ...tags.map((tag) => `<meta property="article:tag" content="${escapeAttr(tag)}">`),
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeAttr(title)}">`,
    `<meta name="twitter:description" content="${escapeAttr(description)}">`,
    `<meta name="twitter:image" content="${OG_IMAGE}">`
  ];

  const json = scriptJson(blogPostingJsonLd(post))
    .split("\n")
    .map((line) => "    " + line)
    .join("\n");
  const ld = `    <script type="application/ld+json">\n${json}\n    </script>`;

  return meta.map((line) => "    " + line).join("\n") + "\n" + ld;
}
