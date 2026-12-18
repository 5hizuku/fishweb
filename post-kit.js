/* ============================================================
   独立文章页的小工具：代码着色 + 目录
   站内阅读时这两件事由 site.js 做；单独打开 posts/<文件夹>/<文章>.html 时由这里补上，
   两边用同一套分词（.tok-* 颜色在 article.css）和同一套目录样式（.toc 也在 article.css）
   ============================================================ */
(function () {
    "use strict";

    const postBody = document.querySelector(".post-body");
    if (!postBody) return;

    function escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[ch]));
    }

    /* ---------- 代码着色 ---------- */

    const TOKEN_CLASS = {
        js: ["com", "str", "num", "kw", "fn"],
        css: ["com", "str", "at", "hex", "num", "prop"],
        html: ["com", "str", "tag", "attr", "punct"]
    };

    // 单条合并正则：一次扫过去按分组定色，不做多轮 replace，避免把已生成的标签再匹配一遍
    const TOKEN_RE = {
        js: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(\d+(?:\.\d+)?)\b|\b(const|let|var|function|return|if|else|for|while|class|new|await|async|import|from|export|typeof|null|true|false|undefined)\b|\b([A-Za-z_$][\w$]*)(?=\()/g,
        css: /(\/\*[\s\S]*?\*\/)|("[^"\n]*"|'[^'\n]*')|(@[\w-]+)|(#[0-9a-fA-F]{3,8}\b)|(-?\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|deg)?)|([a-z-]+)(?=\s*:)/g,
        html: /(<!--[\s\S]*?-->)|("[^"\n]*"|'[^'\n]*')|(<\/?[a-zA-Z][\w-]*)|([a-zA-Z-]+)(?==)|(\/?>)/g
    };

    function detectLang(code) {
        const declared = /language-([a-z0-9]+)/i.exec(code.className || "");
        if (declared) {
            const lang = declared[1].toLowerCase();
            return TOKEN_RE[lang] ? lang : null;
        }

        // 没写 class 的裸代码块靠嗅探，信号不够就不着色，宁可朴素也别乱染
        const text = code.textContent || "";
        if (/<\/?[a-zA-Z][\w-]*[\s\S]*>/.test(text)) return "html";
        if (/\{[\s\S]*\}/.test(text) && /[a-z-]+\s*:/.test(text)) return "css";
        if (/\b(function|const|let|var|=>|document\.|console\.)\b/.test(text)) return "js";
        return null;
    }

    function tokenize(text, lang) {
        const re = TOKEN_RE[lang];
        if (!re) return escapeHtml(text);

        const classes = TOKEN_CLASS[lang];
        let out = "";
        let last = 0;
        let match;

        re.lastIndex = 0;
        while ((match = re.exec(text))) {
            if (match.index > last) out += escapeHtml(text.slice(last, match.index));

            let cls = "";
            for (let i = 1; i < match.length; i++) {
                if (match[i] !== undefined) {
                    cls = classes[i - 1] || "";
                    break;
                }
            }

            out += cls
                ? '<span class="tok-' + cls + '">' + escapeHtml(match[0]) + "</span>"
                : escapeHtml(match[0]);

            last = match.index + match[0].length;
            if (!match[0].length) re.lastIndex++;   // 防零宽匹配死循环
        }

        return out + escapeHtml(text.slice(last));
    }

    function highlightCode() {
        postBody.querySelectorAll("pre > code").forEach((code) => {
            const lang = detectLang(code);
            if (!lang) return;

            const text = code.textContent || "";
            if (!text.trim()) return;

            code.innerHTML = tokenize(text, lang);
        });
    }

    /* ---------- 目录 ---------- */

    function observeToc(links, heads) {
        if (!("IntersectionObserver" in window)) return;

        // 标题按文档顺序排着，取最后一个已经滚过 120px 线的，就是当前章节
        const update = () => {
            let current = heads[0];
            heads.forEach((head) => {
                if (head.getBoundingClientRect().top <= 120) current = head;
            });
            links.forEach((link) => {
                link.classList.toggle("is-active", link.getAttribute("href") === "#" + current.id);
            });
        };

        const observer = new IntersectionObserver(update, {
            rootMargin: "-72px 0px -65% 0px",
            threshold: 0
        });
        heads.forEach((head) => observer.observe(head));
        update();
    }

    function buildToc() {
        const heads = Array.from(postBody.querySelectorAll("h2, h3"));
        if (heads.length < 2) return;

        const toc = document.createElement("nav");
        toc.className = "toc";

        // 默认收起：长文章展开以后目录比正文还长
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "toc-toggle";
        toggle.setAttribute("aria-expanded", "false");
        toggle.textContent = "目录 · " + heads.length + " 节";

        const list = document.createElement("ul");
        list.className = "toc-list";

        // 和 site.js 一样裹一层，收起/展开才能做高度过渡
        const inner = document.createElement("div");
        inner.className = "toc-inner";
        list.appendChild(inner);

        const links = [];

        heads.forEach((head, index) => {
            if (!head.id) head.id = "sec-" + index;

            const li = document.createElement("li");
            li.className = "toc-item" + (head.tagName === "H3" ? " toc-sub" : "");

            const link = document.createElement("a");
            link.className = "toc-link";
            link.href = "#" + head.id;
            link.textContent = head.textContent.trim();

            li.appendChild(link);
            inner.appendChild(li);
            links.push(link);
        });

        toggle.addEventListener("click", () => {
            const open = toc.classList.toggle("is-open");
            toggle.setAttribute("aria-expanded", String(open));
        });

        toc.appendChild(toggle);
        toc.appendChild(list);

        // 目录放在标题和日期下面，而不是整篇文章的最前面
        const anchor = postBody.querySelector(".post-meta") || postBody.querySelector("h1");
        if (anchor && anchor.parentNode === postBody) anchor.insertAdjacentElement("afterend", toc);
        else postBody.insertBefore(toc, postBody.firstChild);

        observeToc(links, heads);
    }

    /* ---------- 公式 ---------- */

    // 和 site.js 的 renderMath 同一套参数，两边渲染出来才一致
    function renderMath() {
        if (!window.renderMathInElement) return;

        try {
            window.renderMathInElement(postBody, {
                delimiters: [
                    { left: "$$", right: "$$", display: true },
                    { left: "\\[", right: "\\]", display: true },
                    { left: "\\(", right: "\\)", display: false }
                ],
                throwOnError: false,
                ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "option"]
            });
        } catch (error) {
            /* 公式写错不该挡住正文 */
        }
    }

    highlightCode();
    buildToc();
    renderMath();
})();
