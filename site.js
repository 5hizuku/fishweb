/* 站点交互：邮箱复制、tools 菜单、文件列表、文章列表与阅读视图。
   POSTS / FILES 两个数组保留在 index.html 的数据区（本地后台按原文更新），这里从 window.SITE_DATA 读取。 */
(function () {
    "use strict";

    const data = window.SITE_DATA || { files: [], posts: [] };
    const POSTS = data.posts;
    const FILES = data.files;

    const $ = (id) => document.getElementById(id);
    const siteTitle = document.title;

    /* ---------- 提示条 + 复制（导航按钮、名片卡、文件列表共用） ---------- */
    const toastEl = $("copy-toast");
    let toastTimer = null;

    function showToast(message, isError) {
        if (!toastEl) return;

        const seconds = parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue("--toast-duration")
        ) || 1.6;

        toastEl.textContent = message;
        toastEl.classList.toggle("toast-error", Boolean(isError));

        // 先摘掉 show 再重新加，强制重排一次，连续点击时进度条才会从头开始
        toastEl.classList.remove("show");
        void toastEl.offsetWidth;
        toastEl.classList.add("show");

        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove("show"), seconds * 1000);
    }

    async function copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (err) {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            let ok = false;
            try {
                ok = document.execCommand("copy");
            } catch (e) {
                ok = false;
            }
            ta.remove();
            return ok;
        }
    }

    /* ---------- 邮箱复制：导航按钮和名片卡共用一套实现 ---------- */
    const emailBtn = $("copy-email");
    if (emailBtn) {
        emailBtn.addEventListener("click", async () => {
            const copied = await copyToClipboard(emailBtn.dataset.email || "");
            const label = emailBtn.querySelector(".label");

            if (label) {
                label.textContent = copied ? "copied" : "failed";
                emailBtn.classList.add("copied");
                setTimeout(() => {
                    emailBtn.classList.remove("copied");
                    label.textContent = "copy Email";
                }, 1200);
            }

            showToast(copied ? "已复制到剪贴板" : "复制失败，请手动复制", !copied);
        });
    }

    const aboutCopy = $("about-copy");
    const aboutEmail = $("about-email");
    if (aboutCopy && aboutEmail) {
        aboutCopy.addEventListener("click", async () => {
            const copied = await copyToClipboard(aboutEmail.textContent.trim());
            showToast(copied ? "已复制到剪贴板" : "复制失败，请手动复制", !copied);

            if (copied) {
                aboutCopy.textContent = "已复制";
                aboutCopy.classList.add("copied");
                setTimeout(() => {
                    aboutCopy.textContent = "复制邮箱";
                    aboutCopy.classList.remove("copied");
                }, 1200);
            }
        });
    }

    // 社交按钮还没配真实账号，先给个明确反馈，别做成点了没反应的假按钮
    document.querySelectorAll(".card-socials-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            showToast((btn.dataset.social || "这个") + " 账号还没填", true);
        });
    });

    /* ---------- tools 菜单：hover 之外，触摸和键盘也要能打开 ---------- */
    const toolsItem = document.querySelector(".nav-tools");
    const toolsTab = toolsItem && toolsItem.querySelector('label[for="nav-tools"]');

    function setToolsMenu(open) {
        if (!toolsItem) return;

        toolsItem.classList.toggle("menu-open", open);
        if (toolsTab) toolsTab.setAttribute("aria-expanded", String(open));
    }

    if (toolsItem && toolsTab) {
        toolsTab.addEventListener("click", () => {
            setToolsMenu(!toolsItem.classList.contains("menu-open"));
        });

        toolsTab.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
                event.preventDefault();
                setToolsMenu(true);
                const first = toolsItem.querySelector(".nav-tool");
                if (first) first.focus();
            }
        });

        toolsItem.querySelectorAll(".nav-tool").forEach((item) => {
            item.addEventListener("keydown", (event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    item.click();
                }
            });
        });

        document.addEventListener("click", (event) => {
            // 点 label 会额外派发一次针对隐藏单选框的 click，target 落在菜单外，
            // 不放过它的话菜单刚打开就会被自己关掉
            if (event.target instanceof HTMLInputElement && event.target.type === "radio") return;
            if (!toolsItem.contains(event.target)) setToolsMenu(false);
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && toolsItem.classList.contains("menu-open")) {
                setToolsMenu(false);
                toolsTab.focus();
            }
        });
    }

    // 点 tools 菜单里的任一小工具时，顺手把导航切到 tools 那一格。
    // 单选框只管「显示哪个工具视图」，不会自己切标签，所以这里补一刀
    document.querySelectorAll('.nav-tool[for^="tool-"]').forEach((item) => {
        item.addEventListener("click", () => {
            const toolsRadio = $("nav-tools");
            if (toolsRadio) toolsRadio.checked = true;
            setToolsMenu(false);
        });
    });

    /* ---------- Projects 面板：仓库里的文件，点一下直接下载 ---------- */
    const dlList = $("dl-list");
    const dlCount = $("dl-count");
    const dlSearch = $("dl-search");

    const FILE_SVG =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';

    // 字节数格式化：跟着大小换单位，别让几个 G 的包显示成四位数 MB
    function formatSize(bytes) {
        if (!bytes) return "";

        const units = ["B", "KB", "MB", "GB"];
        let n = bytes;
        let i = 0;

        while (n >= 1024 && i < units.length - 1) {
            n = n / 1024;
            i++;
        }

        return (i === 0 ? n : n.toFixed(n >= 10 ? 0 : 1)) + " " + units[i];
    }

    // 没写 size 就自己问一下：HEAD 只取响应头，不下载正文
    async function probeSize(item) {
        if (item.size) return;

        try {
            const res = await fetch(item.path, { method: "HEAD", cache: "no-store" });
            const len = res.headers.get("content-length");
            if (res.ok && len) item.size = formatSize(Number(len));
        } catch (err) {
            /* file:// 或别的原因拿不到，就当没写，不影响下载本身 */
        }
    }

    function absoluteLink(path) {
        try {
            return new URL(path, location.href).href;
        } catch (err) {
            return path;
        }
    }

    function subtitleOf(item) {
        return [item.desc, item.size, item.date].filter(Boolean).join(" · ");
    }

    // 搜索时文件名和说明一起匹配，省得记不住文件名
    function matched(item, keyword) {
        if (!keyword) return true;
        return (item.name + " " + (item.desc || "")).toLowerCase().includes(keyword.toLowerCase());
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[ch]));
    }

    function renderFileList() {
        if (!dlList) return;

        const keyword = (dlSearch.value || "").trim();
        const shown = FILES.filter((item) => matched(item, keyword));

        dlList.innerHTML = "";

        if (!FILES.length) {
            dlList.innerHTML =
                '<li class="dl-empty">还没有文件。<br>把文件丢进仓库的 <code>files/</code> 目录，' +
                '再在 <code>index.html</code> 的 <code>FILES</code> 里登记一行，就会出现在这里。</li>';
            dlCount.textContent = "";
            return;
        }

        if (!shown.length) {
            dlList.innerHTML = '<li class="dl-empty">没找到名字里带「' + escapeHtml(keyword) + "」的文件</li>";
            dlCount.textContent = "0 / " + FILES.length;
            return;
        }

        shown.forEach((item) => {
            const li = document.createElement("li");
            li.className = "dl-item";

            const icon = document.createElement("span");
            icon.className = "dl-icon";
            icon.innerHTML = FILE_SVG;

            const meta = document.createElement("div");
            meta.className = "dl-meta";

            const nameLink = document.createElement("a");
            nameLink.className = "dl-name";
            nameLink.href = item.path;
            nameLink.setAttribute("download", item.name);
            nameLink.title = item.name;
            nameLink.textContent = item.name;

            const sub = document.createElement("span");
            sub.className = "dl-sub";
            sub.textContent = subtitleOf(item) || "—";

            meta.appendChild(nameLink);
            meta.appendChild(sub);

            const actions = document.createElement("div");
            actions.className = "dl-actions";

            const linkBtn = document.createElement("button");
            linkBtn.className = "dl-btn ghost";
            linkBtn.type = "button";
            linkBtn.textContent = "复制链接";
            linkBtn.addEventListener("click", async () => {
                const ok = await copyToClipboard(absoluteLink(item.path));
                showToast(ok ? "链接已复制" : "复制失败，请手动选中链接", !ok);
            });

            const dlBtn = document.createElement("a");
            dlBtn.className = "dl-btn primary";
            dlBtn.href = item.path;
            dlBtn.setAttribute("download", item.name);
            dlBtn.textContent = "下载";

            actions.appendChild(linkBtn);
            actions.appendChild(dlBtn);

            li.appendChild(icon);
            li.appendChild(meta);
            li.appendChild(actions);
            dlList.appendChild(li);
        });

        dlCount.textContent = keyword
            ? shown.length + " / " + FILES.length
            : "共 " + FILES.length + " 个文件";
    }

    if (dlList) {
        if (dlSearch) dlSearch.addEventListener("input", renderFileList);

        renderFileList();
        // 大小是异步问的，拿到之后再重画一次；拿不到就保持「—」
        Promise.all(FILES.map(probeSize)).then(renderFileList);
    }

    /* ---------- Posts 面板：文件夹分类 + 站内阅读 ---------- */
    const postTree = $("post-tree");
    const postSearch = $("post-search");
    const postCount = $("post-count");
    const postIndex = $("post-index");
    const postReader = $("post-reader");
    const postBody = $("post-body");
    const postMeta = $("post-reader-meta");
    const postFallback = $("post-fallback");
    const postsTab = $("nav-posts");

    const FOLDER_ICON = '<svg class="pf-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2 2 0 0 1 5 5.5h3.6l1.8 2H19a2 2 0 0 1 2 2v7A2 2 0 0 1 19 18.5H5a2 2 0 0 1-2-2z"></path></svg>';
    const CARET_ICON = '<svg class="pf-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"></path></svg>';

    const postPath = (post) => "posts/" + post.folder + "/" + post.slug + ".html";

    let openPostTitle = "";
    let postRequest = 0;   // 每次打开自增，只有最新一次请求的结果能写进页面

    function groupPosts() {
        const groups = [];

        POSTS.forEach((post) => {
            let group = groups.find((item) => item.folder === post.folder);

            if (!group) {
                group = { folder: post.folder, title: post.folderTitle || post.folder, items: [] };
                groups.push(group);
            }

            group.items.push(post);
        });

        return groups;
    }

    function renderPosts(keyword) {
        if (!postTree) return;

        const kw = String(keyword || "").trim().toLowerCase();
        const groups = groupPosts();
        let shown = 0;

        postTree.innerHTML = "";

        groups.forEach((group) => {
            const hits = group.items.filter((post) => {
                if (!kw) return true;

                const hay = (post.title + " " + (post.tags || []).join(" ") + " " + (post.excerpt || "")).toLowerCase();
                return hay.includes(kw);
            });

            if (!hits.length) return;

            shown += hits.length;

            const li = document.createElement("li");
            li.className = "post-folder" + (kw ? " force-open" : "");

            const toggle = document.createElement("input");
            toggle.type = "checkbox";
            toggle.className = "pf-toggle";
            toggle.id = "pf-" + group.folder;
            // 搜索时全部摊开，不然命中的文章还藏在收起的文件夹里
            toggle.checked = Boolean(kw);

            const row = document.createElement("label");
            row.className = "pf-row";
            row.setAttribute("for", toggle.id);
            row.innerHTML = FOLDER_ICON;

            const name = document.createElement("span");
            name.className = "pf-name";
            name.textContent = group.title;

            const count = document.createElement("span");
            count.className = "pf-count";
            count.textContent = hits.length + " 篇";

            row.appendChild(name);
            row.appendChild(count);

            const caretWrap = document.createElement("span");
            caretWrap.innerHTML = CARET_ICON;
            row.appendChild(caretWrap.firstChild);

            const body = document.createElement("div");
            body.className = "pf-body";

            const list = document.createElement("ul");
            list.className = "pf-list";

            hits.forEach((post) => {
                const item = document.createElement("li");
                const link = document.createElement("a");
                link.href = "#/post/" + post.folder + "/" + post.slug;
                link.title = post.title;

                const title = document.createElement("span");
                title.className = "ptitle";
                title.textContent = post.title;

                const date = document.createElement("span");
                date.className = "pdate";
                date.textContent = post.date || "";

                link.appendChild(title);
                link.appendChild(date);
                item.appendChild(link);
                list.appendChild(item);
            });

            body.appendChild(list);
            li.appendChild(toggle);
            li.appendChild(row);
            li.appendChild(body);
            postTree.appendChild(li);
        });

        if (!shown) {
            const empty = document.createElement("li");
            empty.className = "post-empty";
            empty.textContent = kw ? "没有匹配「" + keyword.trim() + "」的文章" : "还没有文章，往 posts/ 里放一篇吧";
            postTree.appendChild(empty);
        }

        if (postCount) {
            postCount.textContent = kw
                ? shown + " / " + POSTS.length
                : "共 " + POSTS.length + " 篇";
        }
    }

    // 正文里的相对路径是按「文章自己所在的目录」写的，注入站内之后要补上前缀
    function rebasePostAssets(post) {
        if (!postBody) return;

        const base = "posts/" + post.folder + "/";

        postBody.querySelectorAll("img[src], a[href]").forEach((node) => {
            const attr = node.hasAttribute("src") ? "src" : "href";
            const value = node.getAttribute(attr);

            if (!value) return;

            // 独立文章页里指向站点首页的链接（../../index.html#...）注入后要改回站内 hash
            if (value.startsWith("../../index.html#")) {
                node.setAttribute(attr, value.slice("../../index.html".length));
                return;
            }

            if (/^(?:[a-z]+:|\/|#|\.\.\/)/i.test(value)) return;

            node.setAttribute(attr, base + value);
        });
    }

    function syncTitle() {
        const hash = location.hash || "";
        const inReader = Boolean(postReader && !postReader.hidden && hash.startsWith("#/post/"));
        const onPostsTab = Boolean(postsTab && postsTab.checked);

        document.title = onPostsTab && inReader && openPostTitle
            ? openPostTitle + " · " + siteTitle
            : siteTitle;
    }

    function showPostIndex() {
        if (!postIndex || !postReader) return;

        postRequest++;   // 让还在路上的旧文章请求作废
        openPostTitle = "";
        postIndex.hidden = false;
        postReader.hidden = true;
        document.title = siteTitle;
    }

    function showPostError(post, error) {
        postBody.innerHTML = "";
        postFallback.hidden = false;
        postFallback.textContent = "";

        const tip = document.createElement("span");
        tip.textContent = location.protocol === "file:"
            ? "本地直接双击打开时，浏览器不允许页面读取别的文件，所以正文进不来；推到 GitHub Pages 上就正常。也可以直接打开这篇原文："
            : "文章加载失败（" + error.message + "），可能是文件还没推上去，或网络暂时不通。也可以直接打开原文：";

        const direct = document.createElement("a");
        direct.className = "post-open-link";
        direct.href = postPath(post);
        direct.target = "_blank";
        direct.rel = "noopener";
        direct.textContent = "打开 " + postPath(post);

        postFallback.appendChild(tip);
        postFallback.appendChild(document.createElement("br"));
        postFallback.appendChild(direct);
    }

    async function openPost(folder, slug) {
        const post = POSTS.find((item) => item.folder === folder && item.slug === slug);

        if (!post) {
            showPostIndex();
            return;
        }

        if (!postReader || !postIndex) return;

        const request = ++postRequest;

        postIndex.hidden = true;
        postReader.hidden = false;
        postMeta.textContent = (post.folderTitle || post.folder) + (post.date ? " · " + post.date : "");
        postBody.innerHTML = '<p class="post-loading">正在载入…</p>';
        postFallback.hidden = true;
        postFallback.textContent = "";

        openPostTitle = post.title;
        document.title = post.title + " · " + siteTitle;
        window.scrollTo(0, 0);

        try {
            const response = await fetch(postPath(post));
            if (!response.ok) throw new Error("HTTP " + response.status);

            const html = await response.text();
            if (request !== postRequest) return;

            const doc = new DOMParser().parseFromString(html, "text/html");
            const article = doc.querySelector(".post-body");
            if (!article) throw new Error("文章里缺少 .post-body");

            postBody.innerHTML = article.innerHTML;
            rebasePostAssets(post);
        } catch (error) {
            if (request !== postRequest) return;
            showPostError(post, error);
        }
    }

    function routePosts() {
        const hash = location.hash || "";

        // 从收藏夹直接进来时，把导航也切到 Posts 这一格
        if (hash === "#/posts" || hash.startsWith("#/post/")) {
            if (postsTab) postsTab.checked = true;
        }

        const match = hash.match(/^#\/post\/([^/]+)\/([^/]+)\/?$/);

        if (match) {
            openPost(decodeURIComponent(match[1]), decodeURIComponent(match[2]));
        } else {
            showPostIndex();
        }
    }

    /* ---------- 切标签：标题跟着栏目走，滚动回顶部 ---------- */
    document.querySelectorAll(".nav-state").forEach((radio) => {
        radio.addEventListener("change", () => {
            syncTitle();
            window.scrollTo(0, 0);
        });
    });

    if (postTree) {
        renderPosts();

        if (postSearch) {
            postSearch.addEventListener("input", (event) => renderPosts(event.target.value));
        }

        window.addEventListener("hashchange", routePosts);
        routePosts();
    }
})();
