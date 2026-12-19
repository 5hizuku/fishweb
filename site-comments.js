/* ============================================================
   Giscus 评论区（GitHub Discussions 驱动，无后端、无数据库）
   两处入口共用这一份：
   1) 首页站内阅读视图：site.js 打开文章后调 SiteComments.open(folder, slug)
   2) 独立文章页 posts/<文件夹>/<文章>.html：脚本自己按 canonical 推出同一个 term，
      把评论区卡片插在文章卡片后面

   上线前只改下面 GISCUS 里的配置：
   - repo / repoId 已按 5hizuku/fishweb 填好
   - category / categoryId 到 https://giscus.app 生成后粘过来
     （前提：仓库已开 Discussions，并给仓库装过 giscus app）
   - 缺少 categoryId 时评论区只显示一行提示，不会报错，也不影响正文

   讨论串映射用 specific，term 取文章独立页的 canonical URL：
   站内阅读是 hash 路由，pathname 永远是 index.html，用 pathname 会把所有文章
   挤进同一个讨论；用 canonical URL 之后站内阅读和独立打开会落到同一条讨论。

   性能与主题：
   - 评论区滚到离视口 600px 内才注入 giscus 脚本，只读首页/列表时零请求
   - 跟随站点浅色/深色主题（site-theme.js 派发 site-theme-change 事件）
   - 加载失败显示重试按钮；file:// 直接双击时提示需要在线访问
   ============================================================ */
(function () {
    "use strict";

    const GISCUS = {
        repo: "5hizuku/fishweb",
        repoId: "R_kgDOWGnlkQ",
        category: "Announcements",
        categoryId: "DIC_kwDOWGnlkc4DN04z",  // giscus.app 生成的分类 ID（Announcements）
        siteBase: "https://5hizuku.github.io/fishweb/",
        language: "zh-CN",
        inputPosition: "top"
    };

    const GISCUS_ORIGIN = "https://giscus.app";
    const SCRIPT_SRC = GISCUS_ORIGIN + "/client.js";
    const CONFIGURED = !!(GISCUS.repo && GISCUS.repoId && GISCUS.category && GISCUS.categoryId);

    let section = null;
    let host = null;
    let term = "";
    let observer = null;
    let injected = false;
    let themeSynced = false;
    let warned = false;

    function isLocal() {
        return location.protocol === "file:" ||
            /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    }

    function themeName() {
        return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    }

    function canonicalTerm(folder, slug) {
        const base = GISCUS.siteBase.replace(/\/?$/, "/");
        return base + "posts/" + encodeURIComponent(folder) + "/" + encodeURIComponent(slug) + ".html";
    }

    function buildSection() {
        const el = document.createElement("section");
        el.className = "post-comments reader-card";
        el.id = "post-comments";
        el.setAttribute("aria-label", "评论区");

        const head = document.createElement("header");
        head.className = "post-comments-head";

        const title = document.createElement("h2");
        title.className = "post-comments-title";
        title.textContent = "评论";

        const hint = document.createElement("p");
        hint.className = "post-comments-hint";
        hint.textContent = "由 GitHub Discussions 驱动 · 登录 GitHub 后即可留言";

        head.appendChild(title);
        head.appendChild(hint);

        const mount = document.createElement("div");
        mount.className = "giscus-host";

        el.appendChild(head);
        el.appendChild(mount);
        return el;
    }

    function note(text) {
        if (!host) return;
        host.textContent = "";
        const p = document.createElement("p");
        p.className = "comments-note";
        p.textContent = text;
        host.appendChild(p);
    }

    function warnOnce(text) {
        if (warned) return;
        warned = true;
        try { console.warn("[site-comments] " + text); } catch (err) { /* 忽略 */ }
    }

    function stopObserver() {
        if (!observer) return;
        observer.disconnect();
        observer = null;
    }

    function postTheme(theme) {
        if (!host) return false;
        const frame = host.querySelector("iframe.giscus-frame");
        if (!frame || !frame.contentWindow) return false;
        frame.contentWindow.postMessage({ giscus: { setConfig: { theme } } }, GISCUS_ORIGIN);
        return true;
    }

    function showFailure() {
        if (!host) return;
        host.textContent = "";

        const p = document.createElement("p");
        p.className = "comments-note";
        p.appendChild(document.createTextNode("评论加载失败：无法访问 giscus.app。"));

        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "comments-retry";
        retry.textContent = "重试";
        retry.addEventListener("click", () => {
            if (!host) return;
            host.textContent = "";
            injected = false;
            inject();
        });

        p.appendChild(retry);
        host.appendChild(p);
    }

    function inject() {
        if (!host || injected) return;
        injected = true;
        themeSynced = false;

        const myHost = host;

        const script = document.createElement("script");
        script.src = SCRIPT_SRC;
        script.async = true;
        script.crossOrigin = "anonymous";
        script.setAttribute("data-repo", GISCUS.repo);
        script.setAttribute("data-repo-id", GISCUS.repoId);
        script.setAttribute("data-category", GISCUS.category);
        script.setAttribute("data-category-id", GISCUS.categoryId);
        script.setAttribute("data-mapping", "specific");
        script.setAttribute("data-term", term);
        script.setAttribute("data-strict", "1");
        script.setAttribute("data-reactions-enabled", "1");
        script.setAttribute("data-emit-metadata", "0");
        script.setAttribute("data-input-position", GISCUS.inputPosition);
        script.setAttribute("data-theme", themeName());
        script.setAttribute("data-lang", GISCUS.language);
        script.setAttribute("data-loading", "lazy");

        script.addEventListener("error", () => {
            if (host !== myHost) return;      // 已经翻到别的文章了，不打扰新评论区
            injected = false;
            showFailure();
        });

        myHost.appendChild(script);
    }

    function startObserver() {
        stopObserver();
        if (!host) return;

        if (!("IntersectionObserver" in window)) {
            inject();
            return;
        }

        observer = new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            stopObserver();
            inject();
        }, { rootMargin: "600px 0px" });

        observer.observe(host);
    }

    function activate() {
        if (!CONFIGURED) {
            note(isLocal()
                ? "评论区尚未配置：在 site-comments.js 顶部填入 category 与 categoryId（从 giscus.app 生成）。"
                : "评论区暂未开放。");
            warnOnce("缺少 category / categoryId，评论区未启用；到 https://giscus.app 生成后填入 site-comments.js 顶部。");
            return;
        }

        if (location.protocol === "file:") {
            note("评论需要在线访问：giscus 依赖 GitHub 登录，直接双击本地文件时无法加载。");
            return;
        }

        startObserver();
    }

    function open(folder, slug) {
        close();
        if (!folder || !slug) return;

        const main = document.querySelector(".reader-main");
        if (!main) return;

        section = buildSection();
        main.appendChild(section);
        host = section.querySelector(".giscus-host");
        term = canonicalTerm(folder, slug);
        activate();
    }

    function close() {
        stopObserver();
        if (section && section.parentNode) section.parentNode.removeChild(section);
        section = null;
        host = null;
        term = "";
        injected = false;
        themeSynced = false;
    }

    /* giscus 的 iframe 就绪后会发消息；首次收到时把当前主题对齐一次，
       之后主题切换由 site-theme-change 事件驱动 */
    window.addEventListener("message", (event) => {
        if (event.origin !== GISCUS_ORIGIN) return;
        if (!event.data || !event.data.giscus || !host) return;

        if (event.data.giscus.error) {
            try { console.warn("[giscus] " + event.data.giscus.error); } catch (err) { /* 忽略 */ }
            return;
        }

        if (!themeSynced && postTheme(themeName())) themeSynced = true;
    });

    document.addEventListener("site-theme-change", (event) => {
        if (!host) return;
        const theme = event.detail === "dark" ? "dark" : "light";
        if (postTheme(theme)) themeSynced = true;
    });

    /* 独立文章页：没有 site.js，这里自己挂评论区 */
    function initStandalone() {
        if (!document.body || !document.body.classList.contains("post-page")) return;

        const wrap = document.querySelector(".post-wrap");
        if (!wrap) return;

        const canonical = document.querySelector('link[rel="canonical"]');
        let pageTerm = canonical && canonical.href ? canonical.href : "";
        if (!pageTerm) {
            const hit = location.pathname.match(/\/posts\/([^/]+)\/([^/]+)\.html$/);
            if (hit) pageTerm = canonicalTerm(decodeURIComponent(hit[1]), decodeURIComponent(hit[2]));
        }
        if (!pageTerm) return;

        section = buildSection();
        wrap.insertAdjacentElement("afterend", section);
        host = section.querySelector(".giscus-host");
        term = pageTerm;
        activate();
    }

    window.SiteComments = { open: open, close: close };

    initStandalone();
})();
