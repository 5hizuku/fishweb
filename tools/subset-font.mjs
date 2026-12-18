/**
 * 把得意黑（SmileySans）整份字体裁剪成只含站点实际用到的字的 WOFF2 子集。
 *
 * 原先 1.12 MB 的 woff2 占首屏 71%，子集化后通常只剩十分之一左右。
 * 字体里只收「当前站点源码里出现过的字」，所以：
 *   - 新增了栏目文案、界面提示里出现了生僻字 → 重跑一次本脚本
 *   - 用户自己在工具里输入的字不在子集里 → 自动回退到系统字体，不影响使用
 *
 * 用法（仅开发时手动跑，站点本身零构建）：
 *   cd tools
 *   npm install subset-font --no-save
 *   node subset-font.mjs
 *
 * 原始字体默认取工作区根目录的 SmileySans-Oblique.ttf（不进 deploy 仓库），
 * 找不到时退回 assets/fonts/SmileySans-Oblique.ttf。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(here, "..");
const FONT_DIR = path.join(SITE, "assets/fonts");
const OUTPUT = path.join(FONT_DIR, "SmileySans-Oblique.woff2");

const SOURCE_CANDIDATES = [
  path.resolve(SITE, "../SmileySans-Oblique.ttf"),
  path.join(FONT_DIR, "SmileySans-Oblique.ttf")
];

// 运行时拼出来的字符：ASCII 可打印区间 + 中文标点 / 数学符号 / 常见箭头
const EXTRA_CHARS =
  Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x20 + i)).join("") +
  "，。、；：？！（）〔〕【】「」『』《》〈〉—…·～“”‘’×÷≈≠≤≥±°′″∞π√∑∫∏∈∉⊂⊆∪∩→←↑↓↔⇒⇔★☆•◆◇○●◎△▲▽▼※§¶†‡©®™℃№μΩαβγθλρσφωΔΣΦΨ";

function stripHtml(text) {
  return text
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "");
}

function stripJsComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "");
}

function collectFiles() {
  const files = [];

  for (const name of fs.readdirSync(SITE)) {
    const full = path.join(SITE, name);
    if (!fs.statSync(full).isFile()) continue;
    if (/\.(html|css|js|json)$/i.test(name)) files.push(full);
  }

  const postsDir = path.join(SITE, "posts");
  if (fs.existsSync(postsDir)) {
    for (const folder of fs.readdirSync(postsDir, { withFileTypes: true })) {
      if (!folder.isDirectory()) continue;
      const dir = path.join(postsDir, folder.name);
      for (const name of fs.readdirSync(dir)) {
        if (name.toLowerCase().endsWith(".html")) files.push(path.join(dir, name));
      }
    }
  }

  return files;
}

function collectChars(files) {
  const used = new Set(EXTRA_CHARS);

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    let text = fs.readFileSync(file, "utf8");

    if (ext === ".html") text = stripHtml(text);
    else if (ext === ".css") text = stripCssComments(text);
    else if (ext === ".js") text = stripJsComments(text);

    for (const ch of text) used.add(ch);
  }

  return [...used].join("");
}

function formatSize(bytes) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

const source = SOURCE_CANDIDATES.find((file) => fs.existsSync(file));

if (!source) {
  console.error("找不到原始字体，请把 SmileySans-Oblique.ttf 放到工作区根目录：" + SOURCE_CANDIDATES[0]);
  process.exit(1);
}

if (!fs.existsSync(path.join(SITE, "node_modules")) && !fs.existsSync(path.resolve(SITE, "../node_modules/subset-font"))) {
  console.warn("提示：当前目录链上找不到 subset-font，如果导入失败请先执行 npm install subset-font --no-save");
}

const files = collectFiles();
const chars = collectChars(files);
const before = fs.existsSync(OUTPUT) ? fs.statSync(OUTPUT).size : 0;

const woff2 = await subsetFont(fs.readFileSync(source), chars, { targetFormat: "woff2" });
fs.writeFileSync(OUTPUT, woff2);

console.log(`扫描 ${files.length} 个源文件，收集到 ${[...chars].length} 个字符`);
console.log(`原始字体：${path.relative(SITE, source)}（${formatSize(fs.statSync(source).size)}）`);
console.log(`子集输出：assets/fonts/SmileySans-Oblique.woff2 ${before ? formatSize(before) + " → " : ""}${formatSize(woff2.length)}`);
