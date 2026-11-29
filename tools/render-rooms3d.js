/* 渲染全部房间的 3D 效果，抓图供确认
 *   node tools/render-rooms3d.js
 * 输出到 preview/rooms3d/
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9966;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';
const OUT = path.join(ROOT, 'preview', 'rooms3d');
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
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); }
      }, 25000);
    });
  }
  async ev(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: !!awaitPromise, userGesture: true
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

(async () => {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  const dd = path.join(os.tmpdir(), 'rimg-r3dshot-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--window-size=430,900', '--hide-scrollbars', '--mute-audio', 'about:blank'],
    { stdio: 'ignore' });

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
  if (!page) throw new Error('Chrome 未就绪');

  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });

  const errors = [];
  c.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });

  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(1800);

  // 进入一个干净存档
  await c.ev(`
    Store.reset(); Store.state.tutorialDone = true;
    Store.state.unlocked = 30;
    var stars = {};
    for (var i = 1; i <= 30; i++) stars[i] = 3;
    Store.state.stars = stars;
    Store.save();
  `);

  const keys = await c.ev('Object.keys(window.Room3D.ROOMS)');
  const names = await c.ev('Object.keys(window.Room3D.ROOMS).map(function(k){return window.Room3D.ROOMS[k].name;})');

  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const nm = names[i];

    // 全解锁
    await c.ev(
      "(function(){var o=document.getElementById('overlay');" +
      "o.innerHTML='<div class=\"sheet\" style=\"max-width:392px;padding:14px\">'+" +
      "window.Room3D.render('" + k + "',3,-22)+" +
      "'<div style=\"text-align:center;font:700 13px sans-serif;color:#5c4230;margin-top:6px\">" +
      nm + "</div></div>'; o.classList.add('show');})()"
    );
    await sleep(520);
    let s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'full-' + k + '.png'), Buffer.from(s.data, 'base64'));

    // 部分解锁（1/3）
    await c.ev(
      "(function(){var o=document.getElementById('overlay');" +
      "o.innerHTML='<div class=\"sheet\" style=\"max-width:392px;padding:14px\">'+" +
      "window.Room3D.render('" + k + "',1,-22)+" +
      "'</div>'; o.classList.add('show');})()"
    );
    await sleep(420);
    s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'part-' + k + '.png'), Buffer.from(s.data, 'base64'));

    console.log('  saved ' + k);
  }

  console.log('\nJS 错误: ' + (errors.length ? errors.slice(0, 3).join(' | ') : '无'));
  console.log('输出目录: ' + OUT);

  c.ws.close();
  proc.kill();
  await sleep(600);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
