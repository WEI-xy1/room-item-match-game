/* =========================================================================
 * 把 H5 的共享核心（纯逻辑，0 DOM 依赖）原样同步到 minigame/src/core/
 *   node tools/sync-minigame-core.js
 * 只拷贝不改内容，两边保持逐字节一致；改核心逻辑只改 js/ 再跑这个脚本。
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
/* room3d.js 只复用它的数据/投影（ROOMS/ROOM/palette）；SVG 渲染不复用，
   Canvas 版在 minigame/src/room3d-canvas.js 自绘。 */
const FILES = ['engine.js', 'levels.js', 'levels.data.js', 'room3d.js'];
const DST = path.join(ROOT, 'minigame', 'src', 'core');

fs.mkdirSync(DST, { recursive: true });
for (const f of FILES) {
  fs.copyFileSync(path.join(ROOT, 'js', f), path.join(DST, f));
  console.log('sync ' + f);
}
console.log('minigame/src/core 已同步：' + FILES.join(', '));
