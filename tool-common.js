/* 工具页共用：复制到剪贴板 + 底部提示条。约定页面里有一个 id="toast" 的元素。 */
(function () {
    "use strict";

    let timer = null;

    function toast(message, duration) {
        const el = document.getElementById("toast");
        if (!el) return;

        el.textContent = message;
        el.classList.add("show");
        clearTimeout(timer);
        timer = setTimeout(() => el.classList.remove("show"), duration || 1400);
    }

    async function copy(text) {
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

    async function copyWithToast(text) {
        const ok = await copy(text);
        toast(ok ? "已复制 " + text : "复制失败，请手动复制");
        return ok;
    }

    window.TOOL = { copy, toast, copyWithToast };
})();
