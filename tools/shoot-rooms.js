/* 把 3D 房间渲染成 PNG，用于肉眼检查 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9810;
const OUT = path.join(ROOT, 'preview', 'repro');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// room3d.js 在浏览器里靠全局 Furniture 取家具图形；
// 在 Node 里要求手动挂到 globalThis 上，否则会退化成白色方块。
globalThis.Furniture = require('../js/furniture.js');
const R = require('../js/room3d.js');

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
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); }
      }, 20000);
    });
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });

  const dd = path.join(os.tmpdir(), 'rimg-r3-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await r.json();
      page = list.find((t) => t.type === 'page');
      if (page) break;
    } catch (e) {}
    await sleep(300);
  }

  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 400, height: 330, deviceScaleFactor: 2, mobile: false });

  const css = `
    html,body{margin:0;padding:0;background:#fffaf2;overflow:hidden}
    .r3-stage{width:400px;height:330px}
    .r3-canvas{width:100%;height:100%;display:block}
    .r3-node.off{opacity:.35;filter:grayscale(1)}
  `;

  const shoots = [
    ['room-a-default', 'bedroom', 3, -24],
    ['room-b-front', 'bedroom', 3, 0],
    ['room-c-left', 'bedroom', 3, 40],
    ['room-d-right', 'bedroom', 3, -55],
    ['room-kitchen', 'kitchen', 3, -18],
    ['room-living', 'living', 3, -18],
    ['room-balcony', 'balcony', 3, -18],
    ['room-attic', 'attic', 3, -18]
  ];

  for (const [name, key, cleared, rot] of shoots) {
    const svg = R.render(key, cleared, rot);
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + css + '</style></head><body>' + svg + '</body></html>';
    const b64 = Buffer.from(html, 'utf8').toString('base64');
    await c.send('Page.navigate', { url: 'data:text/html;base64,' + b64 });
    await sleep(350);
    const s = await c.send('Page.captureScreenshot', {
      format: 'png', clip: { x: 0, y: 0, width: 400, height: 330, scale: 1 }
    });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(s.data, 'base64'));
    console.log('  saved ' + name + '.png  (rot=' + rot + ')');
  }

  c.ws.close();
  proc.kill();
  await sleep(500);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
