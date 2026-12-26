/* =========================================================================
 * 给抖音小游戏 Canvas 3D 房间导出家具贴图
 *   node tools/export-minigame-furniture.js
 *
 * 与 assets-export 的区别：
 *   1) 每个房间用自己的 palette（H5 的 3D 房间就是按房间调色板上色）
 *   2) 透明底（设置默认背景色为透明，Chrome 才能输出 RGBA）
 *   3) 只导出该房间实际用到的家具类型（共 95 张）
 * 输出：minigame/assets/furniture/<roomKey>/<type>.png
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.EXPORT_PORT || 9912);
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'minigame', 'assets', 'furniture');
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
  await sleep(180);
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: 0, y: 0, width: w, height: h, scale: 1 },
    captureBeyondViewport: true,
    omitBackground: true
  });
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
}

(async () => {
  const F = require(path.join(ROOT, 'js', 'furniture.js'));
  const R3 = require(path.join(ROOT, 'js', 'room3d.js'));
  const Enrich = require(path.join(ROOT, 'minigame', 'src', 'room-enrich.js'));

  const dd = path.join(os.tmpdir(), 'rimg-mg-export-' + Date.now());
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

  let total = 0;
  for (const key of Object.keys(R3.ROOMS)) {
    const r = R3.ROOMS[key];
    const types = new Set();
    [].concat(r.decor || [], r.extras || [], r.furn || []).forEach((it) => types.add(it.t));
    // 小游戏版「加料」家具也要有对应房间调色板的透明贴图
    Enrich.additionsFor(key, Array.from(types)).forEach((a) => types.add(a.t));
    const dir = path.join(OUT, key);
    fs.mkdirSync(dir, { recursive: true });
    const pal = R3.palette(key);
    for (const t of types) {
      if (!F.FURN[t]) { console.log('  skip (no furniture svg) ' + key + '/' + t); continue; }
      const svg = F.FURN[t](pal);
      await svgToPng(cdp, svg, path.join(dir, t + '.png'), 256, 256);
      total++;
    }
    console.log(key + ': ' + types.size + ' 张');
  }
  console.log('共导出 ' + total + ' 张透明家具贴图 → ' + OUT);

  // 清掉旧的“单房间调色 + 白底”那 36 张（已改用 per-room 目录）
  for (const f of fs.readdirSync(OUT)) {
    if (f.endsWith('.png')) fs.unlinkSync(path.join(OUT, f));
  }

  try { await cdp.send('Browser.close'); } catch (e) {}
  try { proc.kill(); } catch (e) {}
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
