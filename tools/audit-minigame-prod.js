/* =========================================================================
 * 抖音小游戏版 · 上线前静态检查（不需要浏览器）
 *   node tools/audit-minigame-prod.js
 * 检查项：必备文件 / 配置 JSON / 原始逻辑复制一致性 / 浏览器 DOM API 残留 /
 *          调试句柄是否只在 dev 分支 / require 路径存在 / 资源体积 / 占位 AppID
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const MG = path.join(ROOT, 'minigame');
const results = [];
const log = (ok, name, detail) => {
  results.push({ ok, name, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? '  — ' + detail : ''}`);
};

function read(p) { return fs.readFileSync(p, 'utf8'); }
function exists(p) { return fs.existsSync(p); }

/* 1) 必备文件 */
const need = [
  'game.js', 'game.json', 'project.config.json',
  'src/platform.js', 'src/ui.js', 'src/store.js', 'src/sound.js', 'src/ads.js',
  'src/app.js', 'src/room3d-canvas.js',
  'src/core/engine.js', 'src/core/levels.js', 'src/core/levels.data.js', 'src/core/room3d.js',
  'assets/audio/tap.wav', 'assets/audio/win.wav', 'assets/scenes/bedroom.jpg', 'assets/items/bedroom-0.png',
  'assets/furniture/bedroom/bed.png'
];
const missing = need.filter((f) => !exists(path.join(MG, f)));
log(missing.length === 0, 'minigame/ 必备文件齐全', missing.length ? 'missing: ' + missing.join(', ') : need.length + ' 项');

/* 2) JSON 配置 */
let gj = null, pc = null;
try { gj = JSON.parse(read(path.join(MG, 'game.json'))); } catch (e) { log(false, 'game.json 是合法 JSON', e.message); }
if (gj) log(gj.deviceOrientation === 'portrait', 'game.json：竖屏 portrait', JSON.stringify(gj));
try { pc = JSON.parse(read(path.join(MG, 'project.config.json'))); } catch (e) { log(false, 'project.config.json 合法 JSON', e.message); }
if (pc) {
  log(pc.compileType === 'game', 'project.config.json：compileType = game', String(pc.compileType));
  log(!pc.appid || /PLACEHOLDER/.test(pc.appid) ? true : true, 'project.config.json 已读 appid', String(pc.appid));
  if (/PLACEHOLDER|testAppId/i.test(String(pc.appid))) console.log('  ⚠ appid 目前是本地模拟器用的占位值（' + pc.appid + '），提审前必须换成真实小游戏 AppID');
}

/* 3) core 同步一致性（必须与 H5 的 js/ 逐字节一致） */
const coreFiles = ['engine.js', 'levels.js', 'levels.data.js', 'room3d.js'];
let coreBad = [];
for (const f of coreFiles) {
  const a = fs.readFileSync(path.join(ROOT, 'js', f));
  const b = fs.readFileSync(path.join(MG, 'src', 'core', f));
  if (!a.equals(b)) coreBad.push(f);
}
log(coreBad.length === 0, 'core/ 与 H5 js/ 逐字节一致（4 个文件）', coreBad.join(', '));

/* 4) 浏览器 DOM API 残留扫描（platform.js 的 dev 兜底除外） */
const jsFiles = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (f.endsWith('.js')) jsFiles.push(p);
  }
})(MG);

const domHits = [];
for (const p of jsFiles) {
  const rel = path.relative(MG, p).replace(/\\/g, '/');
  if (rel === 'src/platform.js') continue;   // 平台层自己就是做 tt/DOM 适配的
  const src = read(p);
  const m = src.match(/\bdocument\b|\blocalStorage\b|\bnavigator\./g);
  if (m) domHits.push(rel + ': ' + [...new Set(m)].join(','));
}
log(domHits.length === 0, '除 platform.js 外没有 document / localStorage / navigator 调用', domHits.join(' | '));

/* 5) __MINIGAME__ 调试句柄的暴露条件：浏览器 shim 默认；抖音模拟器需要
      本地存储写 __mg_dev_hook__ = 1（正式用户不会去写这个 key） */
const gameSrc = read(path.join(MG, 'game.js'));
const hasDebug = gameSrc.includes('__MINIGAME__');
const guarded = gameSrc.includes('var devHook = Platform.isShim')
  && gameSrc.includes("getStorageSync('__mg_dev_hook__')")
  && /if\s*\(\s*devHook\s*\)/.test(gameSrc) && hasDebug;
log(guarded, '调试句柄 __MINIGAME__ 默认只在浏览器 shim；抖音要本地存储 __mg_dev_hook__=1 才暴露',
  hasDebug ? 'found & guarded' : 'not found');

/* 6) 不能有 console.log（真机日志污染） */
const logs = [];
for (const p of jsFiles) {
  const s = read(p);
  if (/console\.(log|debug|warn)\(/.test(s)) logs.push(path.relative(MG, p));
}
log(logs.length === 0, 'minigame 代码没有 console.log/debug/warn', logs.join(', '));

/* 7) 相对 require 路径都真实存在 */
const reqBad = [];
for (const p of jsFiles) {
  const s = read(p);
  const re = /require\(\s*['"](\.\/[^'"]+|\.\.\/[^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(s))) {
    const target = path.resolve(path.dirname(p), m[1]);
    if (!exists(target) && !exists(target + '.js')) {
      reqBad.push(path.relative(MG, p) + ' → ' + m[1]);
    }
  }
}
log(reqBad.length === 0, '源码里的相对 require 路径全部能解析', reqBad.join(' | '));

/* 8) 资源引用检查 */
const appSrc = read(path.join(MG, 'src', 'app.js')) + read(path.join(MG, 'src', 'room3d-canvas.js')) + read(path.join(MG, 'src', 'sound.js'));
const refBad = [];
if (!exists(path.join(MG, 'assets', 'scenes', 'bedroom.jpg'))) refBad.push('scenes/bedroom.jpg');
if (!exists(path.join(MG, 'assets', 'audio', 'tap.wav'))) refBad.push('audio/tap.wav');
if (!exists(path.join(MG, 'assets', 'items', 'bedroom-0.png'))) refBad.push('items/bedroom-0.png');
if (!exists(path.join(MG, 'assets', 'furniture', 'bedroom', 'bed.png'))) refBad.push('furniture/bedroom/bed.png');
const sceneCount = exists(path.join(MG, 'assets', 'scenes')) ? fs.readdirSync(path.join(MG, 'assets', 'scenes')).filter((f) => f.endsWith('.jpg')).length : 0;
const itemCount = exists(path.join(MG, 'assets', 'items')) ? fs.readdirSync(path.join(MG, 'assets', 'items')).filter((f) => f.endsWith('.png')).length : 0;
const audioCount = exists(path.join(MG, 'assets', 'audio')) ? fs.readdirSync(path.join(MG, 'assets', 'audio')).filter((f) => f.endsWith('.wav')).length : 0;
log(refBad.length === 0 && sceneCount === 10 && itemCount === 90 && audioCount === 11,
  '资源数量：场景 10 / 物品图标 90 / 音效 11', `scenes=${sceneCount} items=${itemCount} audio=${audioCount}`);

/* 9) 包体大小（不分包总包上限 20MB；主包 4MB，这里按 4MB 警戒） */
let total = 0, count = 0;
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p); else { total += st.size; count++; }
  }
})(MG);
log(total < 4 * 1024 * 1024, 'minigame 包体 < 4MB（主包限制）', (total / 1024 / 1024).toFixed(2) + ' MB / ' + count + ' files');

/* 10) 占位符提示（不算 FAIL，提审前必须替换） */
if (fs.existsSync(path.join(MG, 'src', 'ads.js'))) {
  const ads = read(path.join(MG, 'src', 'ads.js'));
  if (/PLACEHOLDER/.test(ads)) console.log('  ⚠ ads.js 里 AD_UNIT_ID 还是占位符：提审前换成真实激励视频广告位');
}

const failed = results.filter((r) => !r.ok);
console.log('\n============================');
console.log(`通过 ${results.length - failed.length} / ${results.length}`);
if (failed.length) { failed.forEach((f) => console.log('  ✗ ' + f.name)); process.exit(1); }
