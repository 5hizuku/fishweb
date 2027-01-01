/* 站点交互：路由、首页、标签筛选、分页、文件列表、文章阅读、目录、代码着色。
   数据来自 window.SITE_DATA（index.html 的数据区）：POSTS 是 tools/sync-posts.mjs 从文章页 head
   派生的内联兜底（file:// 直接双击也能用），线上还会再读 posts.json 校准一次。 */
(function () {
    "use strict";

    const data = window.SITE_DATA || { files: [], posts: [] };
    const FILES = data.files || [];
    const LINKS = data.links || [];
    const TOOLS = data.tools || [];
    const ABOUT = data.about || [];
    const ME = data.me || null;
    const PINNED = window.PINNED || [];

    function normalizePosts(list) {
        return (Array.isArray(list) ? list : [])
            .filter((post) => post && post.folder && post.slug && post.title)
            .map((post) => Object.assign({}, post, { pinned: PINNED.includes(post.slug) }));
    }

    // 用 let：线上读到 posts.json 后可以整体替换；内联 POSTS 是同步可用的首屏兜底
    let POSTS = normalizePosts(data.posts);

    const $ = (id) => document.getElementById(id);
    const siteTitle = document.title;

    // 搜索防抖：连续敲字时只在停顿后渲染一次，列表再长也不卡输入
    function debounce(fn, wait) {
        let timer = 0;
        return function () {
            const args = arguments;
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(null, args), wait);
        };
    }

    /* ---------- 彩蛋记录 ----------
       四个彩蛋的发现情况存在 localStorage 的 tf-eggs 里，eggs.html 读这份数据显示进度。
       只用字符串 id，顺序就是 eggs.html 里的展示顺序 */
    const EGG_KEY = "tf-eggs";

    function eggsFound() {
        try {
            const list = JSON.parse(localStorage.getItem(EGG_KEY) || "[]");
            return Array.isArray(list) ? list : [];
        } catch (err) {
            return [];
        }
    }

    function eggFound(id) {
        const list = eggsFound();
        if (list.indexOf(id) !== -1) return;
        list.push(id);
        try { localStorage.setItem(EGG_KEY, JSON.stringify(list)); } catch (err) { /* 存不了就算了 */ }
    }

    /* ---------- 提示条 + 复制 ---------- */
    const toastEl = $("copy-toast");
    let toastTimer = null;

    function showToast(message, isError) {
        if (!toastEl) return;

        const seconds = parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue("--toast-duration")
        ) || 1.6;

        toastEl.textContent = message;
        toastEl.classList.toggle("toast-error", Boolean(isError));

        // 先摘掉 show 再重新加，强制重排一次，连续点击时动画才会从头开始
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

    /* ---------- 签名卡：复制邮箱 ---------- */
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

    /* ---------- 文件页：书架，一本比一本低，点一本抽出来风琴展开 ---------- */
    const dlList = $("dl-list");
    const dlCount = $("dl-count");
    const dlSearch = $("dl-search");
    const dlStats = $("dl-stats");

    let openBook = null; // 同一时间只展开一本
    let faceSeq = 0;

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

    // 搜索时文件名、说明和所在文件夹一起匹配，省得记不住文件名
    function matched(item, keyword) {
        if (!keyword) return true;
        return (item.name + " " + (item.desc || "") + " " + folderOf(item)).toLowerCase().includes(keyword.toLowerCase());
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

    // files/ 下的子文件夹：path 形如 files/分类/文件名，根目录的文件没有中间那段
    function folderOf(item) {
        const parts = String(item.path || "").split("/");
        return parts.length > 2 ? parts.slice(1, -1).join("/") : "";
    }

    // 一层书架：文件夹名 + 一排书
    function shelfOf(folder, items) {
        const shelf = document.createElement("section");
        shelf.className = "shelf";

        const head = document.createElement("header");
        head.className = "shelf-head";

        const name = document.createElement("h3");
        name.className = "shelf-name";
        name.textContent = folder || "根目录";

        const count = document.createElement("span");
        count.className = "shelf-count";
        count.textContent = items.length + " 个文件";

        head.appendChild(name);
        head.appendChild(count);

        const books = document.createElement("ul");
        books.className = "shelf-books";

        items.forEach((item) => books.appendChild(bookOf(item)));

        shelf.appendChild(head);
        shelf.appendChild(books);

        return shelf;
    }

    // 一本书：书脊是开关；封面收着的时候贴在书脊上，点一下转出来摊平成横向
    function bookOf(item) {
        const slot = document.createElement("li");
        slot.className = "book-slot";

        const book = document.createElement("div");
        book.className = "book";

        const spine = document.createElement("button");
        spine.type = "button";
        spine.className = "book-spine";
        spine.textContent = item.name;
        spine.setAttribute("aria-expanded", "false");

        const face = document.createElement("div");
        face.className = "book-face";
        face.id = "book-face-" + faceSeq++;
        spine.setAttribute("aria-controls", face.id);

        book.appendChild(spine);
        book.appendChild(face);
        slot.appendChild(book);

        spine.addEventListener("click", () => toggleBook(book, spine, face, item));

        return slot;
    }

    function closeBook() {
        if (!openBook) return;

        openBook.book.classList.remove("is-out");
        openBook.spine.setAttribute("aria-expanded", "false");
        openBook = null;
    }

    // 点的是当前那本就收回去；点别的先收回前一本再转出新的
    function toggleBook(book, spine, face, item) {
        const same = openBook && openBook.book === book;
        closeBook();
        if (same) return;

        face.textContent = "";
        face.appendChild(faceBody(item));

        book.classList.add("is-out");
        spine.setAttribute("aria-expanded", "true");
        openBook = { book, spine, face, item };
    }

    const ARROW_SVG =
        '<svg stroke-width="2" stroke="currentColor" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="20px"><path d="M14 5l7 7m0 0l-7 7m7-7H3" stroke-linejoin="round" stroke-linecap="round"></path></svg>';

    // Uiverse 按钮：文字拆成单字，悬停时上面那行滑走、下面那行逐字滑上来
    function actionButton(label, href, extraClass) {
        const el = document.createElement(href ? "a" : "button");
        el.className = "book-btn" + (extraClass ? " " + extraClass : "");
        if (href) el.href = href;
        else el.type = "button";

        ["book-btn-text", "book-btn-clone"].forEach((cls) => {
            const row = document.createElement("div");
            row.className = cls;
            Array.from(label).forEach((ch) => {
                const span = document.createElement("span");
                span.textContent = ch;
                row.appendChild(span);
            });
            el.appendChild(row);
        });

        el.insertAdjacentHTML("beforeend", ARROW_SVG);
        return el;
    }

    function faceBody(item) {
        const body = document.createDocumentFragment();

        const head = document.createElement("div");
        head.className = "book-head";

        const title = document.createElement("p");
        title.className = "book-title";
        title.textContent = item.name;
        head.appendChild(title);

        const meta = [item.size, item.date].filter(Boolean).join(" · ");
        if (meta) {
            const metaEl = document.createElement("p");
            metaEl.className = "book-meta";
            metaEl.textContent = meta;
            head.appendChild(metaEl);
        }

        body.appendChild(head);

        if (item.desc) {
            const desc = document.createElement("p");
            desc.className = "book-desc";
            desc.textContent = item.desc;
            body.appendChild(desc);
        }

        const actions = document.createElement("div");
        actions.className = "dl-actions";

        // 蓝奏云链接在后台填；填了才显示，走它下载比直连 GitHub 快得多
        if (item.lanzou) {
            const fastBtn = actionButton("蓝奏云", item.lanzou, "is-fast");
            fastBtn.target = "_blank";
            fastBtn.rel = "noopener";
            fastBtn.title = "走蓝奏云下载，速度快很多";
            actions.appendChild(fastBtn);
        }

        // 打开就是直接用：演示页面能在新标签页里交互，不用先存到本地
        const openBtn = actionButton("打开", item.path);
        openBtn.target = "_blank";
        openBtn.rel = "noopener";

        const linkBtn = actionButton("复制链接", "");
        linkBtn.addEventListener("click", async () => {
            const ok = await copyToClipboard(absoluteLink(item.path));
            showToast(ok ? "链接已复制" : "复制失败，请手动选中链接", !ok);
        });

        const dlBtn = actionButton("下载", item.path);
        dlBtn.setAttribute("download", item.name);

        actions.appendChild(openBtn);
        actions.appendChild(linkBtn);
        actions.appendChild(dlBtn);

        body.appendChild(actions);

        return body;
    }

    function renderFileList() {
        if (!dlList) return;

        const keyword = (dlSearch.value || "").trim();
        const shown = FILES.filter((item) => matched(item, keyword));

        closeBook();
        dlList.textContent = "";

        if (!FILES.length) {
            dlList.innerHTML =
                '<div class="dl-empty">还没有文件。<br>把文件丢进仓库的 <code>files/</code> 目录，' +
                '再在 <code>index.html</code> 的 <code>FILES</code> 里登记一行，就会出现在这里。</div>';
            dlCount.textContent = "";
            return;
        }

        if (!shown.length) {
            dlList.innerHTML = '<div class="dl-empty">没有匹配「' + escapeHtml(keyword) + "」的文件</div>";
            dlCount.textContent = "0 / " + FILES.length;
            return;
        }

        const folders = new Map();

        shown.forEach((item) => {
            const folder = folderOf(item);
            if (!folders.has(folder)) folders.set(folder, []);
            folders.get(folder).push(item);
        });

        folders.forEach((items, folder) => dlList.appendChild(shelfOf(folder, items)));

        dlCount.textContent = keyword
            ? shown.length + " / " + FILES.length
            : "共 " + FILES.length + " 个文件";
    }

    function renderStats() {
        if (!dlStats) return;

        const folders = new Set(FILES.map(folderOf).filter(Boolean));
        const dates = FILES.map((item) => item.date).filter(Boolean).sort();

        const rows = [
            [FILES.length, "个文件"],
            [folders.size, "个文件夹"]
        ];
        if (dates.length) rows.push([dates[dates.length - 1], "最近更新"]);

        dlStats.textContent = "";
        rows.forEach(([value, label]) => {
            const li = document.createElement("li");
            const n = document.createElement("span");
            n.className = "dl-stat-n";
            n.textContent = value;
            li.appendChild(n);
            li.appendChild(document.createTextNode(" " + label));
            dlStats.appendChild(li);
        });
    }

    if (dlList) {
        renderStats();

        if (dlSearch) dlSearch.addEventListener("input", debounce(renderFileList, 120));

        renderFileList();

        // 大小是异步问的；封面是点开时才读的 item.size，所以只在有书摊开时重画那张封面
        Promise.all(FILES.map(probeSize)).then(() => {
            if (!openBook) return;

            openBook.face.textContent = "";
            openBook.face.appendChild(faceBody(openBook.item));
        });
    }

    /* ---------- 友链 / 工具 / 关于：内容都在 index.html 的数据区 ---------- */
    const linkGrid = $("link-grid");
    const linkApply = $("link-apply");
    const toolGrid = $("tool-grid");
    const aboutBody = $("about-body");

    function linkInitial(name) {
        return (String(name || "").trim()[0] || "?").toUpperCase();
    }

    function renderLinks() {
        if (!linkGrid) return;

        linkGrid.innerHTML = "";

        if (!LINKS.length) {
            linkGrid.innerHTML =
                '<li class="dl-empty">还没有友链。<br>在本地后台的「友链」页签里加一条，就会出现在这里。</li>';
        }

        LINKS.forEach((item) => {
            const li = document.createElement("li");

            const link = document.createElement("a");
            link.className = "link-card";
            link.href = item.url;
            link.target = "_blank";
            link.rel = "noopener";
            link.title = item.url;

            const avatar = document.createElement("span");
            avatar.className = "link-avatar";
            avatar.textContent = linkInitial(item.name);

            if (item.avatar) {
                const img = document.createElement("img");
                img.src = item.avatar;
                img.alt = "";
                img.loading = "lazy";
                // 头像挂了就把首字亮出来，别留一个破图标
                img.addEventListener("error", () => img.remove());
                avatar.appendChild(img);
            }

            const meta = document.createElement("span");
            meta.className = "link-meta";

            const name = document.createElement("span");
            name.className = "link-name";
            name.textContent = item.name;

            const desc = document.createElement("span");
            desc.className = "link-desc";
            desc.textContent = item.desc || item.url;

            meta.appendChild(name);
            meta.appendChild(desc);
            link.appendChild(avatar);
            link.appendChild(meta);
            li.appendChild(link);
            linkGrid.appendChild(li);
        });

        if (!linkApply) return;

        linkApply.innerHTML = "";
        if (!ME || !ME.name) return;

        const title = document.createElement("p");
        title.className = "link-apply-title";
        title.textContent = "想换友链？把下面这段发我";

        const list = document.createElement("dl");
        list.className = "link-apply-list";

        [
            ["站名", ME.name],
            ["网址", ME.url],
            ["简介", ME.desc],
            ["联系", ME.contact]
        ].forEach(([label, value]) => {
            if (!value) return;

            const dt = document.createElement("dt");
            dt.textContent = label;

            const dd = document.createElement("dd");
            dd.textContent = value;

            list.appendChild(dt);
            list.appendChild(dd);
        });

        linkApply.appendChild(title);
        linkApply.appendChild(list);
    }

    function renderTools() {
        if (!toolGrid) return;

        toolGrid.innerHTML = "";

        TOOLS.forEach((tool) => {
            const li = document.createElement("li");

            const link = document.createElement("a");
            link.className = "tool-card";
            link.href = tool.path;

            const name = document.createElement("span");
            name.className = "tool-name";
            name.textContent = tool.name;

            const desc = document.createElement("span");
            desc.className = "tool-desc";
            desc.textContent = tool.desc || "";

            const go = document.createElement("span");
            go.className = "tool-go";
            go.textContent = "打开 →";

            link.appendChild(name);
            link.appendChild(desc);
            link.appendChild(go);
            li.appendChild(link);
            toolGrid.appendChild(li);
        });
    }

    function renderAbout() {
        if (!aboutBody) return;

        aboutBody.innerHTML = "";

        ABOUT.forEach((section) => {
            const block = document.createElement("section");
            block.className = "about-sec";

            const title = document.createElement("h3");
            title.textContent = section.title || "";
            block.appendChild(title);

            // 正文按换行拆段，一行就是一段
            String(section.body || "").split(/\n+/).forEach((line) => {
                if (!line.trim()) return;

                const p = document.createElement("p");
                p.textContent = line;
                block.appendChild(p);
            });

            aboutBody.appendChild(block);
        });
    }

    renderLinks();
    renderTools();
    renderAbout();

    /* ---------- 文章列表：标签筛选 + 搜索 + 分页 ---------- */
    const postTree = $("post-tree");
    const postSearch = $("post-search");
    const postCount = $("post-count");
    const tagBar = $("tag-bar");
    const pager = $("pager");

    const PAGE_SIZE = 8;
    const postState = { tag: "", keyword: "", page: 1 };

    const postPath = (post) => "posts/" + post.folder + "/" + post.slug + ".html";
    const postHref = (post) => "#/post/" + post.folder + "/" + post.slug;

    function collectTags(posts) {
        const counts = new Map();

        posts.forEach((post) => {
            (post.tags || []).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
        });

        return Array.from(counts, ([tag, count]) => ({ tag, count }))
            .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh"));
    }

    function selectPosts({ tag, keyword, page, pageSize }) {
        const kw = String(keyword || "").trim().toLowerCase();

        const filtered = POSTS.filter((post) => {
            if (tag && !(post.tags || []).includes(tag)) return false;
            if (!kw) return true;

            const hay = (post.title + " " + (post.tags || []).join(" ") + " " + (post.excerpt || "")).toLowerCase();
            return hay.includes(kw);
        });

        const total = filtered.length;
        const pages = Math.max(1, Math.ceil(total / pageSize));
        const current = Math.min(Math.max(1, page), pages);

        return {
            items: filtered.slice((current - 1) * pageSize, current * pageSize),
            total: total,
            page: current,
            pages: pages
        };
    }

    function postCard(post) {
        const li = document.createElement("li");
        li.className = "post-card";

        const link = document.createElement("a");
        link.className = "post-card-link";
        link.href = postHref(post);

        const top = document.createElement("span");
        top.className = "post-card-top";

        const title = document.createElement("span");
        title.className = "post-card-title";
        title.textContent = post.title;
        top.appendChild(title);

        if (post.pinned) {
            const pin = document.createElement("span");
            pin.className = "post-pin";
            pin.textContent = "置顶";
            top.appendChild(pin);
        }

        const meta = document.createElement("span");
        meta.className = "post-card-meta";
        meta.textContent = [post.date, post.folderTitle || post.folder].filter(Boolean).join(" · ");

        link.appendChild(top);
        link.appendChild(meta);

        if (post.excerpt) {
            const excerpt = document.createElement("span");
            excerpt.className = "post-card-excerpt";
            excerpt.textContent = post.excerpt;
            link.appendChild(excerpt);
        }

        if ((post.tags || []).length) {
            const tags = document.createElement("span");
            tags.className = "post-card-tags";

            post.tags.forEach((tag) => {
                const chip = document.createElement("span");
                chip.className = "post-tag";
                chip.textContent = tag;
                tags.appendChild(chip);
            });

            link.appendChild(tags);
        }

        li.appendChild(link);
        return li;
    }

    function renderTagBar() {
        if (!tagBar) return;

        tagBar.innerHTML = "";

        const pill = (label, tag, count, active) => {
            const a = document.createElement("a");
            a.className = "tag-pill" + (active ? " is-active" : "");
            a.href = tag ? "#/posts?tag=" + encodeURIComponent(tag) : "#/posts";
            a.textContent = label;

            const n = document.createElement("span");
            n.className = "tag-n";
            n.textContent = count;
            a.appendChild(n);

            return a;
        };

        tagBar.appendChild(pill("全部", "", POSTS.length, !postState.tag));

        collectTags(POSTS).forEach((item) => {
            tagBar.appendChild(pill(item.tag, item.tag, item.count, postState.tag === item.tag));
        });
    }

    function pagerHref(page) {
        const params = new URLSearchParams();
        if (postState.tag) params.set("tag", postState.tag);
        if (page > 1) params.set("page", String(page));

        const query = params.toString();
        return "#/posts" + (query ? "?" + query : "");
    }

    function renderPager(state) {
        if (!pager) return;

        pager.innerHTML = "";
        if (state.pages < 2) return;

        const item = (label, page, cls) => {
            if (cls) {
                const span = document.createElement("span");
                span.className = cls;
                span.textContent = label;
                if (cls === "is-current") span.setAttribute("aria-current", "page");
                return span;
            }

            const a = document.createElement("a");
            a.href = pagerHref(page);
            a.textContent = label;
            return a;
        };

        pager.appendChild(item("上一页", state.page - 1, state.page <= 1 ? "is-disabled" : ""));

        for (let i = 1; i <= state.pages; i++) {
            pager.appendChild(item(String(i), i, i === state.page ? "is-current" : ""));
        }

        pager.appendChild(item("下一页", state.page + 1, state.page >= state.pages ? "is-disabled" : ""));
    }

    function renderPostList() {
        if (!postTree) return;

        const state = selectPosts({
            tag: postState.tag,
            keyword: postState.keyword,
            page: postState.page,
            pageSize: PAGE_SIZE
        });
        postState.page = state.page;

        postTree.innerHTML = "";

        if (!state.items.length) {
            const empty = document.createElement("li");
            empty.className = "post-empty";
            empty.textContent = postState.keyword
                ? "没有匹配「" + postState.keyword.trim() + "」的文章"
                : "这个标签下还没有文章";
            postTree.appendChild(empty);
        } else {
            // 每条带上序号，CSS 用 --i 错开入场；延迟有上限，一页 60 条也不会等到心焦
            state.items.forEach((post, i) => {
                const card = postCard(post);
                card.style.setProperty("--i", i);
                postTree.appendChild(card);
            });
        }

        if (postCount) {
            postCount.textContent = postState.tag || postState.keyword
                ? state.total + " / " + POSTS.length
                : "共 " + POSTS.length + " 篇";
        }

        renderTagBar();
        renderPager(state);
    }

    /* ---------- 首页：问候 + 打字机签名 + 统计 ---------- */
    const introHello = $("intro-hello");
    const introSign = $("intro-sign");
    const introMeta = $("intro-meta");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let introTyped = false;

    function greeting() {
        const hour = new Date().getHours();
        if (hour < 5) return "夜深了";
        if (hour < 11) return "早上好";
        if (hour < 14) return "中午好";
        if (hour < 18) return "下午好";
        return "晚上好";
    }

    // 签名先写在 HTML 里（无 JS 也能读），这里接管成来回打字：
    // 「前端初学者 · 在学 」只打一次，后面那截在这几个词之间轮换
    const SIGN_PREFIX = "前端初学者 · 在学 ";
    const SIGN_WORDS = ["HTML / CSS / JavaScript", "Minecraft储电", "数学"];

    function typeSign() {
        if (!introSign || introTyped) return;
        introTyped = true;
        if (reduceMotion.matches) return;

        const TYPE_MS = 55;
        const DELETE_MS = 28;
        const HOLD_MS = 1600;

        let word = 0;
        let shown = 0;
        let deleting = false;
        let target = SIGN_PREFIX + SIGN_WORDS[word];

        introSign.textContent = "";

        const step = () => {
            if (deleting) {
                shown -= 1;
                introSign.textContent = target.slice(0, shown);

                // 删到前缀就停手，换下一个词
                if (shown > SIGN_PREFIX.length) return setTimeout(step, DELETE_MS);

                deleting = false;
                word = (word + 1) % SIGN_WORDS.length;
                target = SIGN_PREFIX + SIGN_WORDS[word];
                return setTimeout(step, HOLD_MS);
            }

            shown += 1;
            introSign.textContent = target.slice(0, shown);

            if (shown < target.length) return setTimeout(step, TYPE_MS);

            deleting = true;
            return setTimeout(step, HOLD_MS);
        };

        setTimeout(step, TYPE_MS);
    }

    // 小时钟：指针动画默认从 12 点开始走，这里把起点拨到当前本地时间
    function syncClock() {
        const face = document.querySelector(".clock-face");
        if (!face) return;

        const now = new Date();
        const seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        const hour = face.querySelector(".clock-hour");
        const minute = face.querySelector(".clock-minute");
        const second = face.querySelector(".clock-second");

        // 系统开了「减少动态效果」时动画被停掉，直接把指针转到当前时间
        if (reduceMotion.matches) {
            hour.style.transform = "rotate(" + (seconds % 43200) / 120 + "deg)";
            minute.style.transform = "rotate(" + (seconds % 3600) / 10 + "deg)";
            second.style.transform = "rotate(" + now.getSeconds() * 6 + "deg)";
            return;
        }

        hour.style.animationDelay = -(seconds % 43200) + "s";
        minute.style.animationDelay = -(seconds % 3600) + "s";
        second.style.animationDelay = -now.getSeconds() + "s";
    }

    syncClock();

    function daysOnline() {
        const birth = new Date((window.SITE_BIRTH || "") + "T00:00:00");
        if (Number.isNaN(birth.getTime())) return null;

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.floor((today - birth) / 86400000) + 1;
    }

    // 每次打开页面只数一次；隐私模式下 localStorage 会抛错，那就当没有
    function countVisit() {
        try {
            const key = "fishweb:visits";
            const count = (parseInt(localStorage.getItem(key), 10) || 0) + 1;
            localStorage.setItem(key, String(count));
            return count;
        } catch (err) {
            return null;
        }
    }

    const visits = countVisit();

    function renderHome() {
        if (introHello) introHello.textContent = greeting();
        typeSign();

        if (introMeta) {
            const parts = [];
            const days = daysOnline();
            if (days) parts.push("已运行 " + days + " 天");
            if (visits) parts.push("你第 " + visits + " 次来");
            parts.push(POSTS.length + " 篇文章");
            introMeta.textContent = parts.join(" · ");
        }
    }

    /* ---------- 首页氛围：背景视差 + 光标光斑（只在首页生效） ---------- */
    function initHomeFx() {
        let lastX = 0;
        let lastY = 0;
        let frame = 0;

        window.addEventListener("pointermove", (event) => {
            if (document.body.dataset.view !== "home") return;

            lastX = event.clientX;
            lastY = event.clientY;
            if (frame) return;

            frame = requestAnimationFrame(() => {
                frame = 0;
                const body = document.body.style;
                const nx = lastX / window.innerWidth - 0.5;
                const ny = lastY / window.innerHeight - 0.5;

                body.setProperty("--par-x", (-nx * 18).toFixed(1) + "px");
                body.setProperty("--par-y", (-ny * 10).toFixed(1) + "px");
                body.setProperty("--mx", lastX + "px");
                body.setProperty("--my", lastY + "px");
            });
        }, { passive: true });
    }

    /* ---------- 彩蛋：连点 logo 5 次出 QQ，Konami 码撒花 ---------- */
    const KONAMI = [
        "ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown",
        "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"
    ];

    function party() {
        if (reduceMotion.matches) return;

        const colors = ["#2f9e8f", "#e8834a", "#f2c14e", "#7c6bd6", "#e56b9a"];
        const pieces = [];

        for (let i = 0; i < 36; i += 1) {
            const piece = document.createElement("span");
            piece.className = "confetti";
            piece.style.left = (Math.random() * 100).toFixed(1) + "vw";
            piece.style.background = colors[i % colors.length];
            piece.style.animationDelay = (Math.random() * 0.6).toFixed(2) + "s";
            document.body.appendChild(piece);
            pieces.push(piece);
        }

        setTimeout(() => pieces.forEach((piece) => piece.remove()), 3200);
    }

    function initEasterEggs() {
        const brand = document.querySelector(".brand");

        if (brand) {
            let clicks = 0;
            let clickTimer = 0;

            brand.addEventListener("click", () => {
                clicks += 1;
                clearTimeout(clickTimer);
                clickTimer = setTimeout(() => { clicks = 0; }, 1500);

                if (clicks < 5) return;
                clicks = 0;

                const qq = String(window.SECRET_QQ || "").trim();
                if (!qq) {
                    showToast("QQ 还没填", true);
                    return;
                }

                copyToClipboard(qq).then((copied) => {
                    showToast(copied ? "QQ：" + qq + "（已复制）" : "QQ：" + qq);
                });

                eggFound("logo");
            });
        }

        /* 页尾 ©：1.5 秒内连点三下，进那个没挂在导航上的页面 */
        const copyMark = document.getElementById("copy-mark");

        if (copyMark) {
            let taps = 0;
            let tapTimer = 0;

            copyMark.addEventListener("click", () => {
                taps += 1;
                clearTimeout(tapTimer);
                tapTimer = setTimeout(() => { taps = 0; }, 1500);

                /* 每点一下闪一下，不然连点三下毫无反馈，不知道点到没有 */
                copyMark.classList.add("is-tapped");
                setTimeout(() => copyMark.classList.remove("is-tapped"), 140);

                if (taps < 3) return;
                taps = 0;
                eggFound("copy");

                /* 造一个临时链接去点，这样能复用站点的转场遮罩；
                   坐标取 © 自己的位置，遮罩就从这儿放大出去 */
                const rect = copyMark.getBoundingClientRect();
                const link = document.createElement("a");
                link.href = "class12.html";
                link.style.display = "none";
                document.body.appendChild(link);

                link.dispatchEvent(new MouseEvent("click", {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                    clientX: rect.left + rect.width / 2,
                    clientY: rect.top + rect.height / 2
                }));

                link.remove();
            });
        }

        let step = 0;

        window.addEventListener("keydown", (event) => {
            const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
            step = key === KONAMI[step] ? step + 1 : key === KONAMI[0] ? 1 : 0;

            if (step === KONAMI.length) {
                step = 0;
                party();
                eggFound("konami");
            }
        });
    }

    /* ---------- 站内阅读：正文 + 目录 + 代码着色 ---------- */
    const postIndex = $("post-index");
    const postReader = $("post-reader");
    const postBody = $("post-body");
    const postMeta = $("post-reader-meta");
    const postFallback = $("post-fallback");
    const tocEl = $("toc");
    const tocList = $("toc-list");
    const tocToggle = $("toc-toggle");

    let postRequest = 0;   // 每次打开自增，只有最新一次请求的结果能写进页面

    function showPostIndex() {
        if (!postIndex || !postReader) return;

        if (window.SiteComments) window.SiteComments.close();
        postRequest++;   // 让还在路上的旧文章请求作废
        postIndex.hidden = false;
        postReader.hidden = true;
        if (tocEl) tocEl.hidden = true;
        document.title = siteTitle;
    }

    function showPostError(post, error) {
        postBody.innerHTML = "";
        postFallback.hidden = false;
        postFallback.textContent = "";
        if (tocEl) tocEl.hidden = true;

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

    let tocObserver = null;

    function observeToc(links) {
        if (tocObserver) {
            tocObserver.disconnect();
            tocObserver = null;
        }

        if (!("IntersectionObserver" in window)) return;

        const heads = links
            .map((link) => document.getElementById(link.dataset.target))
            .filter(Boolean);

        if (!heads.length) return;

        // 标题按文档顺序排着，取最后一个已经滚过 120px 线的，就是当前章节
        const update = () => {
            let current = heads[0];
            heads.forEach((head) => {
                if (head.getBoundingClientRect().top <= 120) current = head;
            });
            links.forEach((link) => link.classList.toggle("is-active", link.dataset.target === current.id));
        };

        tocObserver = new IntersectionObserver(update, {
            rootMargin: "-72px 0px -65% 0px",
            threshold: 0
        });
        heads.forEach((head) => tocObserver.observe(head));
        update();
    }

    function buildToc() {
        if (!tocEl || !tocList) return;

        tocList.innerHTML = "";

        const heads = Array.from(postBody.querySelectorAll("h2, h3"));
        if (heads.length < 2) {
            tocEl.hidden = true;
            return;
        }

        // 目录里裹一层：窄屏展开靠 grid-template-rows 0fr -> 1fr 做高度过渡，
        // 不用 JS 去量 scrollHeight
        const inner = document.createElement("div");
        inner.className = "toc-inner";
        tocList.appendChild(inner);

        const links = [];

        heads.forEach((head, index) => {
            if (!head.id) head.id = "sec-" + index;

            const li = document.createElement("li");
            li.className = "toc-item" + (head.tagName === "H3" ? " toc-sub" : "");

            // 用按钮而不是 <a href="#...">：点了不能改 location.hash，否则会把路由带跑
            const link = document.createElement("button");
            link.type = "button";
            link.className = "toc-link";
            link.textContent = head.textContent.trim();
            link.dataset.target = head.id;
            link.addEventListener("click", () => {
                head.scrollIntoView({ behavior: "smooth", block: "start" });
            });

            li.appendChild(link);
            inner.appendChild(li);
            links.push(link);
        });

        tocEl.hidden = false;
        tocEl.classList.remove("is-open");
        if (tocToggle) tocToggle.setAttribute("aria-expanded", "false");

        observeToc(links);
    }

    if (tocToggle && tocEl) {
        tocToggle.addEventListener("click", () => {
            const open = tocEl.classList.toggle("is-open");
            tocToggle.setAttribute("aria-expanded", String(open));
        });
    }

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

    /* 公式：KaTeX（269 KB 的 JS + 23 KB 的 CSS）全站只有 3 篇数学文章用得上，
       首页一个公式都没有，所以不在 index.html 里全站加载，等打开的文章正文里
       真的出现公式定界符时再按需注入样式和脚本。加载失败就原样留着 \( \) 字面文本，
       正文照常能读，不抛错、不挡住渲染流程 */
    const KATEX_CSS = "assets/katex/katex.min.css";
    const KATEX_SCRIPTS = ["assets/katex/katex.min.js", "assets/katex/auto-render.min.js"];
    let katexReady = null;

    function hasMathMarkup(html) {
        return /\$\$|\\\(|\\\[|\\begin\{/.test(html);
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = src;
            script.async = true;
            script.onload = resolve;
            script.onerror = () => reject(new Error("加载失败：" + src));
            document.head.appendChild(script);
        });
    }

    function loadKaTeX() {
        if (window.renderMathInElement) return Promise.resolve();
        if (katexReady) return katexReady;

        katexReady = new Promise((resolve, reject) => {
            if (!document.querySelector("link[data-katex-css]")) {
                const link = document.createElement("link");
                link.rel = "stylesheet";
                link.href = KATEX_CSS;
                link.dataset.katexCss = "";
                document.head.appendChild(link);
            }

            // auto-render 依赖 katex 全局对象，两个脚本必须串行
            loadScript(KATEX_SCRIPTS[0])
                .then(() => loadScript(KATEX_SCRIPTS[1]))
                .then(resolve)
                .catch((error) => {
                    katexReady = null;   // 下次打开再试
                    reject(error);
                });
        });

        return katexReady;
    }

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
            /* 单条公式写错只影响那一条，别把整篇阅读打断 */
        }
    }

    async function openPost(folder, slug) {
        const post = POSTS.find((item) => item.folder === folder && item.slug === slug);

        if (!post) {
            showPostIndex();
            return;
        }

        if (!postReader || !postIndex) return;

        if (window.SiteComments) window.SiteComments.close();

        const request = ++postRequest;

        postIndex.hidden = true;
        postReader.hidden = false;
        if (tocEl) tocEl.hidden = true;
        postMeta.textContent = (post.folderTitle || post.folder) + (post.date ? " · " + post.date : "");
        postBody.innerHTML = '<p class="post-loading">正在载入…</p>';
        postFallback.hidden = true;
        postFallback.textContent = "";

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
            buildToc();
            highlightCode();
            if (window.SiteComments) window.SiteComments.open(post.folder, post.slug);

            if (hasMathMarkup(postBody.innerHTML)) {
                loadKaTeX()
                    .then(() => {
                        if (request === postRequest) renderMath();
                    })
                    .catch(() => {
                        /* KaTeX 没加载到（断网、文件缺失）：保留原始公式文本 */
                    });
            }
        } catch (error) {
            if (request !== postRequest) return;
            showPostError(post, error);
        }
    }

    /* ---------- 路由：#/、#/posts、#/posts?tag=..&page=..、#/files、#/links、#/tools、#/about、#/post/<文件夹>/<slug> ---------- */
    const views = Array.from(document.querySelectorAll(".view"));
    const navLinks = Array.from(document.querySelectorAll(".site-nav a"));

    function parseHash() {
        const raw = (location.hash || "#/").replace(/^#/, "");
        const split = raw.indexOf("?");
        const path = split === -1 ? raw : raw.slice(0, split);
        const params = new URLSearchParams(split === -1 ? "" : raw.slice(split + 1));

        const reader = path.match(/^\/post\/([^/]+)\/([^/]+)\/?$/);
        if (reader) {
            return {
                view: "posts",
                reader: { folder: decodeURIComponent(reader[1]), slug: decodeURIComponent(reader[2]) },
                params: params
            };
        }

        if (path === "/posts") return { view: "posts", params: params };
        if (path === "/files") return { view: "files", params: params };
        if (path === "/links") return { view: "links", params: params };
        if (path === "/tools") return { view: "tools", params: params };
        if (path === "/about") return { view: "about", params: params };
        return { view: "home", params: params };
    }

    function setView(name) {
        views.forEach((view) => {
            view.hidden = view.dataset.view !== name;
        });
        navLinks.forEach((link) => {
            const active = link.dataset.nav === name;
            link.classList.toggle("is-active", active);

            if (active) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
        document.body.dataset.view = name;
    }

    let lastRouteKey = "";

    function route() {
        const parsed = parseHash();
        const key = parsed.reader
            ? "post/" + parsed.reader.folder + "/" + parsed.reader.slug
            : parsed.view + "?" + parsed.params.toString();
        const changed = key !== lastRouteKey;
        lastRouteKey = key;

        setView(parsed.view);

        if (!parsed.reader && window.SiteComments) window.SiteComments.close();

        if (parsed.reader) {
            openPost(parsed.reader.folder, parsed.reader.slug);
            return;
        }

        if (parsed.view === "posts") {
            showPostIndex();
            postState.tag = parsed.params.get("tag") || "";
            postState.page = Math.max(1, parseInt(parsed.params.get("page"), 10) || 1);
            renderPostList();
        } else if (parsed.view === "home") {
            renderHome();
        }

        if (changed) window.scrollTo(0, 0);
    }

    if (postSearch) {
        postSearch.addEventListener("input", debounce(() => {
            postState.keyword = postSearch.value;
            postState.page = 1;
            renderPostList();
        }, 120));
    }

    /* ---------- 文章列表的「随便看一篇」：随便抽一篇打开 ---------- */
    function initDice() {
        const dice = $("post-shuffle");
        if (!dice) return;

        dice.addEventListener("click", (event) => {
            event.preventDefault();
            if (!POSTS.length) return;

            /* 避开正在看的那篇，免得点一下等于没点 */
            const viewing = location.hash.match(/^#\/post\/([^/]+)\/([^/]+)/);
            let pool = POSTS;

            if (viewing) {
                const rest = POSTS.filter(
                    (p) => !(p.folder === viewing[1] && p.slug === viewing[2])
                );
                if (rest.length) pool = rest;
            }

            const pick = pool[Math.floor(Math.random() * pool.length)];
            location.hash = "#/post/" + pick.folder + "/" + pick.slug;
        });
    }

    /* ---------- 键盘快捷键 ----------
       / 搜文章、g 加字母跳视图、? 看说明、Esc 关掉。
       在输入框里打字一律不拦 */
    function initKeys() {
        let gMode = false;
        let gTimer = 0;
        let panel = null;

        const ROUTES = { h: "home", p: "posts", f: "files", l: "links", t: "tools", a: "about" };

        function isTyping(el) {
            if (!el || !el.tagName) return false;
            const tag = el.tagName.toLowerCase();
            return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
        }

        function closePanel() {
            if (!panel) return;
            panel.remove();
            panel = null;
        }

        function openPanel() {
            if (panel) { closePanel(); return; }

            panel = document.createElement("div");
            panel.className = "keys-help";
            panel.innerHTML = [
                '<div class="keys-card">',
                '<h2>键盘快捷键</h2>',
                '<dl>',
                '<dt><kbd>/</kbd></dt><dd>搜索文章</dd>',
                '<dt><kbd>g</kbd> <kbd>h</kbd></dt><dd>回首页</dd>',
                '<dt><kbd>g</kbd> <kbd>p</kbd></dt><dd>文章</dd>',
                '<dt><kbd>g</kbd> <kbd>f</kbd></dt><dd>文件</dd>',
                '<dt><kbd>g</kbd> <kbd>l</kbd></dt><dd>友链</dd>',
                '<dt><kbd>g</kbd> <kbd>t</kbd></dt><dd>工具</dd>',
                '<dt><kbd>g</kbd> <kbd>a</kbd></dt><dd>关于</dd>',
                '<dt><kbd>Esc</kbd></dt><dd>关掉这个面板</dd>',
                '</dl>',
                '<p class="keys-hint">按 <kbd>?</kbd> 或点面板外面关闭</p>',
                '<p class="keys-secret"><a class="egg-door" href="eggs.html" title="站点里藏了四个小东西">?</a></p>',
                '</div>'
            ].join("");

            /* 点遮罩本身才关，点里面的文字不关 */
            panel.addEventListener("click", (event) => {
                if (event.target === panel) closePanel();
            });

            document.body.appendChild(panel);
        }

        function focusSearch() {
            location.hash = "#/posts";
            /* 视图刚切过去，输入框还是 hidden，等一帧再聚焦 */
            setTimeout(() => {
                if (postSearch) {
                    postSearch.focus();
                    postSearch.select();
                }
            }, 60);
        }

        window.addEventListener("keydown", (event) => {
            if (event.metaKey || event.ctrlKey || event.altKey) return;

            if (event.key === "Escape") {
                closePanel();
                if (postSearch && document.activeElement === postSearch) postSearch.blur();
                return;
            }

            if (isTyping(event.target)) return;

            const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

            if (gMode) {
                clearTimeout(gTimer);
                gMode = false;

                if (ROUTES[key]) {
                    event.preventDefault();
                    location.hash = "#/" + ROUTES[key];
                }
                return;
            }

            if (key === "g") {
                gMode = true;
                clearTimeout(gTimer);
                gTimer = setTimeout(() => { gMode = false; }, 1200);
                return;
            }

            if (key === "/") {
                event.preventDefault();
                focusSearch();
                return;
            }

            if (event.key === "?") {
                event.preventDefault();
                openPanel();
            }
        });
    }

    /* ---------- 阅读视图顶部的进度条 ----------
       独立文章页那份在 site-theme.js 里；这里只管首页里的 #post-reader。
       起点是阅读区顶部进入视口，终点是它的底部贴到视口底部 */
    function initReaderProgress() {
        if (!postReader) return;

        const bar = document.createElement("div");
        bar.className = "read-progress";
        document.body.appendChild(bar);

        let ticking = false;

        function update() {
            ticking = false;

            if (postReader.hidden) {
                bar.style.transform = "scaleX(0)";
                return;
            }

            const box = postReader.getBoundingClientRect();
            const span = postReader.offsetHeight - window.innerHeight;
            const passed = -box.top;

            const ratio = span > 0
                ? Math.min(1, Math.max(0, passed / span))
                : (passed > 0 ? 1 : 0);

            bar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
        }

        function request() {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(update);
        }

        window.addEventListener("scroll", request, { passive: true });
        window.addEventListener("resize", request);
        window.addEventListener("hashchange", () => {
            update();
            setTimeout(update, 320);   /* 文章是 fetch 回来的，等它撑开高度再算一次 */
        });

        update();
    }

    /* ---------- 线上再用 posts.json 校准一次 ----------
       内联 POSTS 已经能把首屏渲染出来；线上再取同一份数据源（标题/摘要/标签/日期），
       两者一致时什么都不做，不一致时以 posts.json 为准重渲染当前视图。
       file:// 或网络失败时静默保留内联数据。 */
    async function refreshPostsFromJson() {
        if (location.protocol === "file:" || typeof fetch !== "function") return;

        try {
            const response = await fetch("posts.json", { cache: "no-cache" });
            if (!response.ok) return;

            const next = normalizePosts(await response.json());
            if (!next.length) return;

            const fingerprint = (posts) =>
                posts
                    .map((post) =>
                        [post.folder, post.slug, post.title, post.date, (post.tags || []).join(","), post.excerpt || ""].join("|")
                    )
                    .join("\n");

            if (fingerprint(next) === fingerprint(POSTS)) return;

            POSTS = next;
            route();
        } catch (error) {
            /* posts.json 读不到就继续用内联 POSTS */
        }
    }

    if (views.length) {
        initHomeFx();
        initEasterEggs();
        initDice();
        initKeys();
        initReaderProgress();
        window.addEventListener("hashchange", route);
        route();

        /* 首屏画完、浏览器空闲再取 posts.json 校准，不与首屏关键资源抢带宽 */
        const idleRefresh = () => refreshPostsFromJson();
        if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(idleRefresh, { timeout: 2500 });
        else setTimeout(idleRefresh, 800);
    }
})();
