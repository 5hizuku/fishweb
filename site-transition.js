/* ============================================================
   站点转场：工具列表 ↔ 工具页 之间的一层白色遮罩
   用法：index.html 和每个工具页，都把这一行放在 <body> 后面第一行
         <script src="site-transition.js"></script>

   出去：点工具卡片或「← 返回」→ 白色遮罩从点击处放大盖住全屏，
         中间显示「Thirtyfish」字样，放大完才跳转
   进来：新页面一打开就是全屏白遮罩，页面加载完（load）后
         从同一个点击处缩回去，露出页面

   两页之间靠 sessionStorage 传「点击处」：按视口宽高存成比例，
   这样换了页面、换了窗口大小也能落回同一个相对位置
   ============================================================ */
(function () {
    "use strict";

    var KEY = "site-transition";
    var EXPAND_MS = 420;      /* 遮罩放大用时 */
    var SHRINK_MS = 420;      /* 遮罩缩小用时 */
    var STALE_MS = 4000;      /* 标记超过这个时间就作废，避免误触发 */

    /* 被 iframe 嵌着（旧站 test.html）或系统开了「减少动态效果」时不做转场 */
    var framed = false;
    try { framed = window.top !== window.self; } catch (err) { framed = true; }
    var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    if (framed || reduce) {
        try { sessionStorage.removeItem(KEY); } catch (err) { /* 存不了就算了 */ }
        return;
    }

    /* ---------- 样式：跟着脚本注入，页面不用再改 CSS ---------- */
    var style = document.createElement("style");
    style.textContent = [
        ".tf-mask{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;",
        "background:var(--bg,#fff);pointer-events:none;will-change:clip-path}",
        ".tf-mask span{font-family:deyihei,'PingFang SC','Microsoft YaHei',sans-serif;",
        "font-size:clamp(1.6rem,5vw,2.6rem);letter-spacing:.04em;color:var(--text,#2f2a3a);",
        "opacity:0;transform:translateY(6px) scale(.98);transition:opacity .28s ease,transform .28s ease}",
        /* 加上 tf-show：字样淡入，之后一直轻轻呼吸，直到遮罩开始缩小 */
        ".tf-mask.tf-show span{opacity:1;transform:none;animation:tf-pulse 1.1s ease-in-out .28s infinite}",
        "@keyframes tf-pulse{0%,100%{opacity:1}50%{opacity:.42}}"
    ].join("");
    document.head.appendChild(style);

    /* 盖住全屏要多大圆：到最远那个角的距离 */
    function radius() {
        return Math.ceil(Math.hypot(window.innerWidth, window.innerHeight)) + 2;
    }

    function makeMask() {
        var el = document.createElement("div");
        el.className = "tf-mask";
        el.setAttribute("aria-hidden", "true");
        var span = document.createElement("span");
        span.textContent = "Thirtyfish";
        el.appendChild(span);
        document.body.appendChild(el);
        return el;
    }

    /* 改圆形裁剪；ms 为 0 表示直接到位、不要过渡 */
    function clip(el, r, x, y, ms) {
        el.style.transition = ms ? "clip-path " + ms + "ms cubic-bezier(.4,0,.2,1)" : "none";
        el.style.clipPath = "circle(" + r + "px at " + x + "px " + y + "px)";
    }

    /* 过渡结束回调；transitionend 丢了也有定时器兜底 */
    function once(el, ms, done) {
        var fired = false;
        function finish() {
            if (fired) return;
            fired = true;
            done();
        }
        el.addEventListener("transitionend", function (e) {
            if (e.propertyName === "clip-path") finish();
        });
        setTimeout(finish, ms + 150);
    }

    /* ---------- 进来：页面开头就执行 ---------- */
    function arrive() {
        var raw;
        try {
            raw = sessionStorage.getItem(KEY);
            sessionStorage.removeItem(KEY);      /* 读完就删，刷新不会重播 */
        } catch (err) {
            return;
        }
        if (!raw) return;

        var data;
        try { data = JSON.parse(raw); } catch (err) { return; }
        if (!data || Date.now() - data.t > STALE_MS) return;

        var el = makeMask();
        var x = data.fx * window.innerWidth;
        var y = data.fy * window.innerHeight;
        clip(el, radius(), x, y, 0);            /* 第一帧就是全屏白幕 */
        el.classList.add("tf-show");            /* 字样淡入 */

        function reveal() {
            /* 等两帧，让页面先画出来再揭开 */
            requestAnimationFrame(function () {
                requestAnimationFrame(function () {
                    el.classList.remove("tf-show");
                    clip(el, 0, x, y, SHRINK_MS);
                    once(el, SHRINK_MS, function () { el.remove(); });
                });
            });
        }

        if (document.readyState === "complete") reveal();
        else window.addEventListener("load", reveal, { once: true });
    }

    /* ---------- 出去：点链接时执行 ---------- */
    var busy = false;

    function isIndex(name) { return name === "" || name === "index.html"; }
    /* 独立页面：工具页，以及不挂在导航上的隐藏页 */
    function isSide(name) {
        return /^tool_[^/]+\.html$/.test(name) || name === "class12.html" || name === "eggs.html";
    }

    /* 只在「首页 ↔ 独立页面」之间转场，其他链接照常走 */
    function crosses(a) {
        var from = location.pathname.split("/").pop();
        var to = a.pathname.split("/").pop();
        return (isIndex(from) && isSide(to)) || (isSide(from) && isIndex(to));
    }

    document.addEventListener("click", function (e) {
        if (busy || e.defaultPrevented || e.button !== 0) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   /* 新标签页打开的照常 */

        var a = e.target.closest ? e.target.closest("a[href]") : null;
        if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
        if (!crosses(a)) return;

        var x = e.clientX;
        var y = e.clientY;
        try {
            sessionStorage.setItem(KEY, JSON.stringify({
                fx: x / window.innerWidth,
                fy: y / window.innerHeight,
                t: Date.now()
            }));
        } catch (err) {
            return;                             /* 存不了就照常跳转 */
        }

        e.preventDefault();
        busy = true;

        var el = makeMask();
        el.style.pointerEvents = "auto";        /* 放大期间挡住连点 */
        clip(el, 0, x, y, 0);
        void el.offsetWidth;                    /* 先把 0 圆画出来，再改大才有过渡 */
        el.classList.add("tf-show");
        clip(el, radius(), x, y, EXPAND_MS);
        once(el, EXPAND_MS, function () { location.href = a.href; });
    });

    /* 从浏览器前进/后退缓存里恢复时，把可能卡在半路的遮罩清掉 */
    window.addEventListener("pageshow", function (e) {
        if (!e.persisted) return;
        busy = false;
        var old = document.querySelectorAll(".tf-mask");
        for (var i = 0; i < old.length; i++) old[i].remove();
    });

    arrive();
})();
