/* ============================================================
    内联关键首屏脚本：把 site-theme.js / site-transition.js 压缩后写进每个 HTML，
    省掉两次阻塞渲染的往返（这两个脚本原本在 head / body 顶部同步加载）。
    源文件仍是 site-theme.js、site-transition.js；改完源文件重跑：
        node tools/inline-critical.mjs         # 更新全部页面（幂等）
        node tools/inline-critical.mjs --check  # 只检查哪些页面过期，不写文件

    两种形式都能处理：
    - <script src=".../site-theme.js"></script>          首次内联
    - <script data-inline="site-theme">...</script>      原地刷新（压缩后替换）
    压缩只做「去注释 + 去缩进 + 合并行内空白」，保留每一行换行，
    因此不改变 ASI / 正则 / 字符串语义，也不需要 npm 依赖。
    ============================================================ */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SOURCES = {
    "site-theme": "site-theme.js",
    "site-transition": "site-transition.js",
};

/* 判断 '/' 是正则起点还是除法：只有跟在运算符 / 关键字后面才可能是正则 */
const REGEX_PREV_WORDS = new Set([
    "return", "typeof", "case", "throw", "in", "of", "new", "delete", "void",
    "yield", "await", "else", "do", "instanceof"
]);

function canStartRegex(prevCode, prevWord) {
    if (REGEX_PREV_WORDS.has(prevWord)) return true;
    if (!prevCode) return true;
    return /[(=:,;!?&|+\-*/%^~<>[{]$/.test(prevCode);
}

/**
 * 保守压缩 JS：仅删除注释、行首缩进、多余行内空格，保留所有换行。
 * 因为不删换行、不动字符串/正则/模板字面量内容，语义与原文件一致。
 */
export function compactJs(code) {
    let out = "";
    let i = 0;
    let atLineStart = true;
    let pendingSpace = false;
    let prevCode = "";       // 上一个有意义的普通字符（用于识别正则起点）
    let prevWord = "";       // 上一个标识符 / 关键字
    let word = "";
    const stack = [];        // 模板字符串里的 ${...} 嵌套

    const emit = (ch) => {
        if (pendingSpace && !atLineStart && out && !out.endsWith("\n")) out += " ";
        pendingSpace = false;
        atLineStart = ch === "\n";
        if (ch === "\n") {
            prevCode = "";
            prevWord = "";
            word = "";
        } else if (/[A-Za-z0-9_$]/.test(ch)) {
            word += ch;
        } else {
            if (word) prevWord = word;
            word = "";
            prevCode = ch;
        }
        out += ch;
    };

    const skipString = (quote) => {
        out += quote;
        atLineStart = false;
        i += 1;
        while (i < code.length) {
            const ch = code[i];
            out += ch;
            i += 1;
            if (ch === "\\" && i < code.length) { out += code[i]; i += 1; continue; }
            if (ch === quote) break;
            if (ch === "\n") atLineStart = true;
        }
        prevCode = quote;
        prevWord = "";
        word = "";
    };

    const skipRegex = () => {
        out += "/";
        i += 1;
        let inClass = false;
        while (i < code.length) {
            const ch = code[i];
            out += ch;
            i += 1;
            if (ch === "\\" && i < code.length) { out += code[i]; i += 1; continue; }
            if (ch === "[") inClass = true;
            else if (ch === "]") inClass = false;
            else if (ch === "/" && !inClass) break;
            else if (ch === "\n") break;   /* 正则不能跨行，防御性退出 */
        }
        while (i < code.length && /[a-z]/i.test(code[i])) { out += code[i]; i += 1; }
        atLineStart = false;
        prevCode = "/";
        prevWord = "";
        word = "";
    };

    while (i < code.length) {
        const ch = code[i];
        const next = code[i + 1];

        if (ch === "\n") {
            emit("\n");
            i += 1;
            continue;
        }

        /* 行注释：整段丢掉，换行交给上面的分支保留 */
        if (ch === "/" && next === "/") {
            i += 2;
            while (i < code.length && code[i] !== "\n") i += 1;
            continue;
        }

        /* 块注释：内部换行照留；行内注释收尾补一个空格，避免把两个 token 粘在一起 */
        if (ch === "/" && next === "*") {
            const inline = !atLineStart && !pendingSpace && out && !out.endsWith("\n");
            i += 2;
            while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) {
                if (code[i] === "\n") emit("\n");
                i += 1;
            }
            i += 2;
            if (inline) pendingSpace = true;
            continue;
        }

        if (stack.length && stack[stack.length - 1] === "expr") {
            /* 模板字面量 ${...} 里的代码，同样按普通代码处理，只在 } 时回到模板 */
            if (ch === "}" ) {
                stack.pop();
                emit(ch);
                i += 1;
                continue;
            }
            if (ch === "'" || ch === '"') { skipString(ch); continue; }
            if (ch === "`" ) { stack.push("tpl"); skipString("`"); continue; }
        } else if (stack.length && stack[stack.length - 1] === "tpl") {
            if (ch === "`") {
                stack.pop();
                out += "`";
                i += 1;
                atLineStart = false;
                prevCode = "`";
                prevWord = "";
                word = "";
                continue;
            }
            if (ch === "$" && next === "{") {
                out += "${";
                i += 2;
                stack.push("expr");
                atLineStart = false;
                prevCode = "{";
                prevWord = "";
                word = "";
                continue;
            }
            out += ch;
            if (ch === "\\" && i + 1 < code.length) { out += code[i + 1]; i += 2; continue; }
            if (ch === "\n") atLineStart = true;
            i += 1;
            continue;
        }

        if (ch === "'" || ch === '"') { skipString(ch); continue; }

        if (ch === "`") {
            stack.push("tpl");
            out += "`";
            i += 1;
            atLineStart = false;
            prevCode = "`";
            prevWord = "";
            word = "";
            continue;
        }

        if (ch === "/" && canStartRegex(prevCode, prevWord)) { skipRegex(); continue; }

        if (ch === " " || ch === "\t" || ch === "\r") {
            pendingSpace = true;
            i += 1;
            continue;
        }

        emit(ch);
        i += 1;
    }

    return out.trim();
}

function escapeForInline(code) {
    /* </script> 出现在注释或字符串里会提前闭合 script 标签，写成 <\/script 在 JS 里等价 */
    return code.replace(/<\/script/gi, "<\\/script");
}

export function inlineTag(prefix, name) {
    const code = compactJs(fs.readFileSync(path.join(ROOT, SOURCES[name]), "utf8"));
    return `<script data-inline="${name}">\n/* 内联自 ${prefix}${SOURCES[name]}，由 tools/inline-critical.mjs 生成，改源文件后重跑 */\n${escapeForInline(code).trimEnd()}\n</script>`;
}

export function inlineHtml(html, { prefix = "", refresh = true } = {}) {
    let next = html.replace(/<script\s+src="([^"]*?)(site-theme|site-transition)\.js"[^>]*>\s*<\/script>/g, (m, srcPrefix, name) =>
        inlineTag(srcPrefix, name)
    );
    if (refresh) {
        next = next.replace(/<script data-inline="(site-theme|site-transition)">[\s\S]*?<\/script>/g, (m, name) =>
            inlineTag(prefix, name)
        );
    }
    return next;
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
    const checkOnly = process.argv.includes("--check");
    const installOnly = process.argv.includes("--install-only");
    let changed = 0;
    let stale = 0;

    for (const file of htmlFiles(ROOT)) {
        const relDir = path.relative(path.dirname(file), ROOT);
        const prefix = relDir ? relDir.split(path.sep).join("/") + "/" : "";
        const before = fs.readFileSync(file, "utf8");
        const after = inlineHtml(before, { prefix, refresh: !installOnly });
        if (after !== before) {
            changed++;
            if (checkOnly) console.log("stale ->", path.relative(ROOT, file));
            else fs.writeFileSync(file, after, "utf8");
        }
        /* 顺带检查是否还有指向已不存在脚本的外链 */
        if (/<script\s+src="[^"]*?(site-theme|site-transition)\.js"/.test(after)) stale++;
    }

    console.log(checkOnly
        ? `check: ${changed} files need refresh, ${stale} external script refs left`
        : `done, ${changed} files updated, ${stale} external script refs left`);
}
