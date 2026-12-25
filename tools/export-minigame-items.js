/* =========================================================================
 * 给抖音小游戏导出物品图标（透明底 PNG）
 *   node tools/export-minigame-items.js
 * 与 assets-export/items 的 SVG 配方一致（圆角色块 + 物品图案），
 * 但显式把 Chrome 默认背景设成透明，输出的 PNG 带 alpha（旧文件是白底）。
 * 输出：minigame/assets/items/<roomKey>-<index>.png（90 张）
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.EXPORT_PORT || 9913);
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'minigame', 'assets', 'items');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(u) {
    this.ws = new WebSocket(u);
    this.id = 0;
    this.p = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', () => rej(new Error('ws')));
    });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.p.has(m.id)) {
        const q = this.p.get(m.id); this.p.delete(m.id);
        m.error ? q.reject(new Error(JSON.stringify(m.error))) : q.resolve(m.result);
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.p.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => { if (this.p.has(id)) { this.p.delete(id); rej(new Error('timeout ' + method)); } }, 30000);
    });
  }
}

async function svgToPng(cdp, svg, outPath, w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const html =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    'html,body{margin:0;padding:0;background:transparent;overflow:hidden}' +
    '#wrap{width:' + w + 'px;height:' + h + 'px;display:flex;align-items:center;justify-content:center}' +
    '#wrap svg{width:100%;height:100%;display:block}' +
    '</style></head><body><div id="wrap">' + svg + '</div></body></html>';
  const b64 = Buffer.from(html, 'utf8').toString('base64');
  await cdp.send('Page.navigate', { url: 'data:text/html;base64,' + b64 });
  await sleep(160);
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: w, height: h, scale: 1 },
    captureBeyondViewport: true,
    omitBackground: true
  });
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
}

(async () => {
  const E = require(path.join(ROOT, 'js', 'engine.js'));
  fs.mkdirSync(OUT, { recursive: true });

  const dd = path.join(os.tmpdir(), 'rimg-mg-items-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  let page = null;
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/list'); const l = await r.json(); page = l.find((t) => t.type === 'page'); if (page) break; } catch (e) {}
    await sleep(300);
  }
  const cdp = new CDP(page.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Runtime.enable'); await cdp.send('Page.enable');

  let n = 0;
  for (const room of E.ROOMS) {
    for (let i = 0; i < room.items.length; i++) {
      const item = room.items[i];
      const svg =
        '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="2" y="2" width="96" height="96" rx="20" fill="' + item.color + '" ' +
        'stroke="#ffffff" stroke-width="4"/>' +
        '<text x="50" y="50" font-size="54" text-anchor="middle" dominant-baseline="central">' +
        item.icon + '</text>' +
        '</svg>';
      const dst = path.join(OUT, room.key + '-' + i + '.png');
      await svgToPng(cdp, svg, dst, 192, 192);
      n++;
    }
    console.log(room.key + ': done');
  }
  console.log('共导出 ' + n + ' 张透明图标 → ' + OUT);

  try { await cdp.send('Browser.close'); } catch (e) {}
  try { proc.kill(); } catch (e) {}
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
