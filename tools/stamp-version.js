/* =========================================================================
 * 给 dist-h5/index.html 的资源 URL 追加内容哈希（缓存版本号）
 * -------------------------------------------------------------------------
 * 背景：GitHub Pages 给 CSS/JS 返回 Cache-Control: max-age=600。
 * 玩家手机上的浏览器会直接用缓存里的旧 CSS，导致"改了但看不到变化"。
 *
 * 做法：给每个引用的资源加上 ?v=<文件前 8 位 sha1>。
 * 文件内容一变，URL 就变，浏览器必然重新下载。
 * 只在打包产物里做（dist-h5），不动源码 index.html。
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-h5');

function hashOf(rel) {
  const p = path.join(OUT, rel);
  if (!fs.existsSync(p)) return null;
  const h = crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex');
  return h.slice(0, 8);
}

/** 处理 index.html 里的 /css/... /js/... 引用 */
function stamp(html) {
  let n = 0;

  // <link ... href="css/style.css" ... />
  html = html.replace(/(<link[^>]+href=")((?:css|js)\/[^"?]+)(")/g, (m, a, rel, b) => {
    const h = hashOf(rel);
    if (!h) return m;
    n++;
    return a + rel + '?v=' + h + b;
  });

  // <script src="js/app.js"></script>
  html = html.replace(/(<script[^>]+src=")((?:css|js)\/[^"?]+)(")/g, (m, a, rel, b) => {
    const h = hashOf(rel);
    if (!h) return m;
    n++;
    return a + rel + '?v=' + h + b;
  });

  return { html, count: n };
}

function main() {
  const indexPath = path.join(OUT, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.log('找不到 ' + indexPath + '，请先运行 node tools/build-h5.js');
    process.exit(1);
  }

  const before = fs.readFileSync(indexPath, 'utf8');
  const { html, count } = stamp(before);
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log('已为 ' + count + ' 个资源 URL 追加版本号 (?v=哈希)');
  console.log('  例：css/style.css?v=' + hashOf('css/style.css'));
}

main();
