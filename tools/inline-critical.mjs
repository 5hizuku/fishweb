/* ============================================================
   内联关键首屏脚本：把 site-theme.js / site-transition.js 直接写进每个 HTML，
   省掉两次阻塞渲染的往返（这两个脚本原本在 head / body 顶部同步加载）。
   源文件仍是 site-theme.js、site-transition.js；改完源文件重跑：
       node tools/inline-critical.mjs
   幂等：只替换 <script src=".../site-theme.js"></script> 形式的外链标签，
   已经是内联的不会被重复注入。
   ============================================================ */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SOURCES = {
    "site-theme": "site-theme.js",
    "site-transition": "site-transition.js",
};

function escapeForInline(code) {
    /* </script> 出现在注释或字符串里会提前闭合 script 标签，写成 <\/script 在 JS 里等价 */
    return code.replace(/<\/script/gi, "<\\/script");
}

export function inlineTag(prefix, name) {
    const code = fs.readFileSync(path.join(ROOT, SOURCES[name]), "utf8");
    return `<script data-inline="${name}">\n/* 内联自 ${prefix}${SOURCES[name]}，由 tools/inline-critical.mjs 生成，改源文件后重跑 */\n${escapeForInline(code).trimEnd()}\n</script>`;
}

export function inlineHtml(html) {
    return html.replace(/<script\s+src="([^"]*?)(site-theme|site-transition)\.js"[^>]*>\s*<\/script>/g, (m, prefix, name) => inlineTag(prefix, name));
}

function htmlFiles(dir, out = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === ".git" || ent.name === "node_modules" || ent.name === "vendor") continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) htmlFiles(p, out);
        else if (ent.name.endsWith(".html")) out.push(p);
    }
    return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    let changed = 0;
    for (const file of htmlFiles(ROOT)) {
        const before = fs.readFileSync(file, "utf8");
        const after = inlineHtml(before);
        if (after !== before) {
            fs.writeFileSync(file, after, "utf8");
            changed++;
            console.log("inline ->", path.relative(ROOT, file));
        }
    }
    console.log(`done, ${changed} files updated`);
}
