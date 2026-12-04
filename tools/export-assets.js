/* =========================================================================
 * 素材导出：把内联 SVG 批量转成 PNG
 * -------------------------------------------------------------------------
 * 用途：Cocos Creator / Laya 这类引擎不吃 SVG，需要 PNG 贴图。
 * 现在导出来，移植时直接拖进引擎即可。
 *
 *   node tools/export-assets.js
 *
 * 输出目录：
 *   assets-export/furniture/   36 件家具
 *   assets-export/scenes/      10 个房间背景
 *   assets-export/items/       90 个物品图标（10 房间 × 9 件）
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9501;
const OUT = path.join(ROOT, 'assets-export');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(u) {
    this.ws = new WebSocket(u);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', () => rej(new Error('ws')));
    });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error('timeout ' + method));
        }
      }, 30000);
    });
  }
  async ev(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: !!awaitPromise,
      userGesture: true
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result.value;
  }
}

/** 把一个 SVG 字符串渲染成 PNG，尺寸可控 */
async function svgToPng(cdp, svg, outPath, w, h) {
  // 视口必须至少和目标一样大，否则超出部分会被裁成空白
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: Math.max(w, 320),
    height: Math.max(h, 320),
    deviceScaleFactor: 1,
    mobile: false
  });

  const html =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    'html,body{margin:0;padding:0;background:transparent;overflow:hidden}' +
    '#wrap{width:' + w + 'px;height:' + h + 'px;display:flex;align-items:center;justify-content:center}' +
    '#wrap svg{width:100%;height:100%;display:block}' +
    '</style></head><body><div id="wrap">' + svg + '</div></body></html>';

  const b64 = Buffer.from(html, 'utf8').toString('base64');
  await cdp.send('Page.navigate', { url: 'data:text/html;base64,' + b64 });
  await sleep(240);

  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: w, height: h, scale: 1 },
    captureBeyondViewport: true,
    omitBackground: true
  });
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
}

(async () => {
  const F = require('../js/furniture.js');
  const S = require('../js/scenery.js');
  const E = require('../js/engine.js');

  for (const d of ['furniture', 'scenes', 'items']) {
    const p = path.join(OUT, d);
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  }

  const dd = path.join(os.tmpdir(), 'rimg-export-' + Date.now());
  const proc = spawn(
    CHROME,
    ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
     '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank'],
    { stdio: 'ignore' }
  );

  let page = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await r.json();
      page = list.find((t) => t.type === 'page');
      if (page) break;
    } catch (e) { /* 等 */ }
    await sleep(300);
  }
  if (!page) throw new Error('Chrome 未就绪');

  const cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1024, height: 1024, deviceScaleFactor: 1, mobile: false
  });

  /* ---------------- 1. 家具 ---------------- */
  console.log('\n[1/3] 导出家具...');
  const R3 = require('../js/room3d.js');
  const pal = R3.palette('bedroom');
  let n = 0;
  for (const key of Object.keys(F.FURN)) {
    const svg = F.FURN[key](pal);
    const out = path.join(OUT, 'furniture', key + '.png');
    await svgToPng(cdp, svg, out, 256, 256);
    n++;
    process.stdout.write('  ' + key + (n % 4 === 0 ? '\n' : '  '));
  }
  console.log('\n  共 ' + n + ' 件');

  /* ---------------- 2. 房间场景 ---------------- */
  console.log('\n[2/3] 导出房间场景...');
  n = 0;
  for (const key of S.keys) {
    const svg = S.render(key);
    const out = path.join(OUT, 'scenes', key + '.png');
    await svgToPng(cdp, svg, out, 720, 1500);
    n++;
    console.log('  ' + key);
  }
  console.log('  共 ' + n + ' 个');

  /* ---------------- 3. 物品图标 ---------------- */
  console.log('\n[3/3] 导出物品图标...');
  n = 0;
  for (let ri = 0; ri < E.ROOMS.length; ri++) {
    const room = E.ROOMS[ri];
    for (let ii = 0; ii < room.items.length; ii++) {
      const item = room.items[ii];
      // 做成圆角方块 + emoji，与游戏内卡片一致
      const svg =
        '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="2" y="2" width="96" height="96" rx="20" fill="' + item.color + '" ' +
        'stroke="#ffffff" stroke-width="4"/>' +
        '<text x="50" y="50" font-size="54" text-anchor="middle" dominant-baseline="central">' +
        item.icon + '</text>' +
        '</svg>';
      const out = path.join(OUT, 'items', room.key + '-' + ii + '.png');
      await svgToPng(cdp, svg, out, 192, 192);
      n++;
    }
    console.log('  ' + room.name + '  ' + room.items.length + ' 件');
  }
  console.log('  共 ' + n + ' 个图标');

  /* ---------------- 汇总 ---------------- */
  const count = (d) => fs.readdirSync(path.join(OUT, d)).length;
  console.log('\n' + '='.repeat(46));
  console.log('导出完成 → ' + OUT);
  console.log('  furniture/  ' + count('furniture') + ' 个');
  console.log('  scenes/     ' + count('scenes') + ' 个');
  console.log('  items/      ' + count('items') + ' 个');
  console.log('='.repeat(46));

  cdp.ws.close();
  proc.kill();
  await sleep(500);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
