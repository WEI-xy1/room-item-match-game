/* 连续多次拖动，确认旋转可持续 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9851;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';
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
      }, 20000);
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
  const dd = path.join(os.tmpdir(), 'rimg-rot2-' + Date.now());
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
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });

  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(2400);

  await c.ev(`
    Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30;
    Store.state.stars = { 1: 3, 2: 3, 3: 3 }; Store.state.wins = 3; Store.save();
    window.__RIMG.showRoom(0);
  `);
  await sleep(1200);

  /*
   * 注意：viewBox 现在被故意固定住（防"旋转时画面拉伸变形"），
   * 所以不能再靠"viewBox 变没变"来判断有没有转。
   * 改成取 SVG 内容（家具的屏幕坐标会变）作为指纹。
   */
  const readSig = () => c.ev(
    "(function(){var s=document.querySelector('.r3-stage svg'); if(!s) return ''; " +
    "var g=s.querySelector('.r3-node'); return g ? g.getAttribute('style') + '|' + s.innerHTML.length : ''; })()"
  );

  let prev = await readSig();
  console.log('起始: ' + prev);

  // 连续拖 4 次，每次都应该生效
  for (let round = 1; round <= 4; round++) {
    const rect = await c.ev(`
      (() => { const r = document.querySelector('.r3-stage').getBoundingClientRect();
        return { l: r.left, t: r.top, w: r.width, h: r.height }; })()
    `);
    const cx = rect.l + rect.w / 2;
    const cy = rect.t + rect.h / 2;
    const dir = round % 2 === 1 ? 1 : -1;

    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
    await sleep(50);
    for (let i = 1; i <= 10; i++) {
      await c.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: cx + dir * i * 13, y: cy, id: 1 }]
      });
      await sleep(30);
    }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(350);

    const now = await readSig();
    console.log('第 ' + round + ' 次拖动: ' + now + '  ' + (now !== prev ? '✅ 变化' : '❌ 无变化'));
    prev = now;

    const s = await c.send('Page.captureScreenshot', { format: 'png', clip: { x: rect.l - 4, y: rect.t - 4, width: rect.w + 8, height: rect.h + 8, scale: 1 } });
    fs.writeFileSync('preview/repro/rot-' + round + '.png', Buffer.from(s.data, 'base64'));
  }

  c.ws.close();
  proc.kill();
  await sleep(500);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
