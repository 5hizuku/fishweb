/* ============================================================
   主题：浅色 / 深色
   用法：放在 <head> 里、不带 defer。解析到这一行就把主题定下来，
        这样首帧不会先闪一下浅色再变深。
        页面不用改结构，开关由脚本自己插进顶栏。

   规则：
   - 第一次来，跟着系统（prefers-color-scheme）走；
   - 点过开关之后记住选择，系统再变也不跟了；
   - 主题存在 localStorage 的 tf-theme 里，值只有 light / dark。

   开关用 Uiverse 的胶囊款，样式在 article.css 的 .tf-switch 那一块：
   From Uiverse.io by Madflows - https://uiverse.io/Madflows/fresh-fireant-15
   MIT License, Copyright (c) Madflows (Folarin Lawal)
   勾上（太阳）是浅色，没勾（月亮）是深色，跟原件的视觉一致。
   ============================================================ */
(function () {
    "use strict";

    var KEY = "tf-theme";
    var root = document.documentElement;

    function stored() {
        try {
            var v = localStorage.getItem(KEY);
            return v === "dark" || v === "light" ? v : null;
        } catch (err) {
            return null;                     /* 隐私模式下 localStorage 会抛错 */
        }
    }

    function systemDark() {
        return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    }

    function resolve() {
        /* 没手动选过时，凌晨 0–5 点先给深色：这个点开网页的人，屏幕越暗越好 */
        return stored() || (deepNight() || systemDark() ? "dark" : "light");
    }

    function deepNight() {
        var hour = new Date().getHours();
        return hour >= 0 && hour < 5;
    }

    function apply(theme) {
        root.dataset.theme = theme;

        /* 评论区（site-comments.js）听这个事件把 giscus 的主题跟着切 */
        try {
            document.dispatchEvent(new CustomEvent("site-theme-change", { detail: theme }));
        } catch (err) { /* 极老浏览器没有 CustomEvent 构造器就跳过 */ }

        /* 手机浏览器地址栏跟着变色 */
        var meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) {
            meta = document.createElement("meta");
            meta.setAttribute("name", "theme-color");
            document.head.appendChild(meta);
        }
        meta.setAttribute("content", theme === "dark" ? "#17151e" : "#eeebf0");

        /* 开关跟着主题走：勾上 = 太阳 = 浅色 */
        var input = document.querySelector("#theme-btn .tf-switch-input");
        var label = document.querySelector("#theme-btn .tf-switch-label");
        if (input) input.checked = theme === "light";
        if (label) {
            label.title = "切换到" + (theme === "dark" ? "浅色" : "深色");
        }
    }

    /* 先定主题，再管别的 */
    apply(resolve());

    /* 没手动选过时，系统切换了跟着切 */
    if (window.matchMedia) {
        var mq = window.matchMedia("(prefers-color-scheme: dark)");
        var onSystemChange = function () {
            if (!stored()) apply(resolve());
        };
        if (mq.addEventListener) mq.addEventListener("change", onSystemChange);
        else if (mq.addListener) mq.addListener(onSystemChange);
    }

    /* 圆心的默认位置：开关正中间。拿不到开关就退到右上角 */
    function switchCenter() {
        var el = document.getElementById("theme-btn");
        var box = el ? el.getBoundingClientRect() : null;
        return {
            x: box ? box.left + box.width / 2 : window.innerWidth - 44,
            y: box ? box.top + box.height / 2 : 44
        };
    }

    function reduced() {
        return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }

    /* 换主题：能用 View Transitions 就让新主题从开关处圆形扩散开
       半径取到「视口最远的那个角」，保证圆最后能盖满整屏 */
    function toggle() {
        var next = root.dataset.theme === "dark" ? "light" : "dark";
        try { localStorage.setItem(KEY, next); } catch (err) { /* 存不了就只管这一次 */ }

        if (!document.startViewTransition || reduced()) {
            apply(next);
            return;
        }

        var c = switchCenter();
        var far = Math.hypot(
            Math.max(c.x, window.innerWidth - c.x),
            Math.max(c.y, window.innerHeight - c.y)
        );
        root.style.setProperty("--tf-vt-x", c.x + "px");
        root.style.setProperty("--tf-vt-y", c.y + "px");
        root.style.setProperty("--tf-vt-r", far + "px");

        var vt = document.startViewTransition(function () { apply(next); });
        vt.finished.then(function () {
            root.style.removeProperty("--tf-vt-x");
            root.style.removeProperty("--tf-vt-y");
            root.style.removeProperty("--tf-vt-r");
        }, function () { /* 中途被打断就算了，变量留着也无害 */ });
    }

    function makeSwitch() {
        var wrap = document.createElement("div");
        wrap.id = "theme-btn";
        wrap.className = "tf-switch";

        var label = document.createElement("label");
        label.className = "tf-switch-label";

        var input = document.createElement("input");
        input.type = "checkbox";
        input.className = "tf-switch-input";
        input.setAttribute("aria-label", "浅色模式");

        var slider = document.createElement("span");
        slider.className = "tf-switch-slider";

        label.appendChild(input);
        label.appendChild(slider);
        wrap.appendChild(label);

        input.addEventListener("change", toggle);
        return wrap;
    }

    function place() {
        if (document.getElementById("theme-btn")) return;
        var el = makeSwitch();

        /* 站点主页面：接在导航右边 */
        var header = document.querySelector(".site-header");

        /* 工具页：接在顶栏末尾。科技树那栏本来就挤（内容多到会换行），
           开关排在最后，自然落到第二行右端，不去挤第一行的标题和搜索框 */
        var top = document.querySelector(".top");

        if (header) {
            header.appendChild(el);
        } else if (top) {
            top.appendChild(el);
        } else {
            /* 文章独立页（posts/<文件夹>/<文章>.html）没有顶栏，固定在右上角 */
            el.classList.add("tf-switch-fixed");
            document.body.appendChild(el);
        }

        /* 开关插进来之后再对一次状态：head 里那次 apply 时它还不存在 */
        apply(root.dataset.theme);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", place);
    } else {
        place();
    }

    /* ---------- 文章页顶部的阅读进度条 ----------
       只给独立的文章页（body.post-page）；首页里的阅读视图由 site.js 另管。
       用 scaleX 而不是改 width：改宽度会触发布局，缩放只走合成层 */
    function initProgress() {
        if (!document.body || !document.body.classList.contains("post-page")) return;

        var bar = document.createElement("div");
        bar.className = "read-progress";
        document.body.appendChild(bar);

        var ticking = false;

        function update() {
            ticking = false;
            var doc = document.documentElement;
            var max = doc.scrollHeight - window.innerHeight;
            var ratio = max > 0 ? doc.scrollTop / max : 0;
            bar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
        }

        function request() {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(update);
        }

        window.addEventListener("scroll", request, { passive: true });
        window.addEventListener("resize", request);
        update();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initProgress);
    } else {
        initProgress();
    }

    /* ---------- 控制台彩蛋 ----------
       会按 F12 的人基本只有同行和好奇的同学，给他们留一行字 */
    try {
        console.log(
            "%c Thirtyfish ",
            "background:#2f9e8f;color:#fff;font-size:20px;padding:8px 14px;border-radius:4px"
        );
        console.log("%c这条鱼是手写的 HTML / CSS / JS，没有框架，没有构建。", "color:#2f9e8f");
        console.log("源码：https://github.com/5hizuku/fishweb");
        console.warn("别把别人发你的代码粘进这里 —— 控制台能读你登录着的所有网站。");
    } catch (err) { /* 控制台被封了就跳过 */ }
})();