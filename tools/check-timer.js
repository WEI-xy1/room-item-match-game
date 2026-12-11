/* 检查倒计时 UI 与进度条重叠问题 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9820;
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
  const dd = path.join(os.tmpdir(), 'rimg-timer-' + Date.now());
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

  const dir = path.join(ROOT, 'preview', 'repro');
  fs.mkdirSync(dir, { recursive: true });
  const snap = async (n) => {
    const s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(dir, n + '.png'), Buffer.from(s.data, 'base64'));
    console.log('  saved ' + n);
  };

  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(2400);

  await c.ev(`
    Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30;
    Store.state.coins = 250; Store.save();
    window.__RIMG.startLevel(3);
  `);
  await sleep(1800);
  await snap('20-game-timer');

  const hud = await c.ev(`
    (() => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), ri: Math.round(r.right),
          w: Math.round(r.width), h: Math.round(r.height),
          bg: cs.backgroundColor, fs: cs.fontSize, color: cs.color, z: cs.zIndex
        };
      };
      const out = {
        header: box('#screen-game > header'),
        hud: box('.hud'),
        progRow: box('.hud-row'),
        progTrack: box('.hud-track'),
        timeRow: box('#timeRow'),
        timeTrack: box('.hud-track-time'),
        board: box('#board'),
        tray: box('#tray'),
        timeText: (document.querySelector('#timeText') || {}).textContent,
        progText: (document.querySelector('#progressText') || {}).textContent
      };
      // 检查重叠：进度条底部 vs 棋盘顶部
      if (out.hud && out.board) out.gapHudBoard = out.board.t - out.hud.b;
      return out;
    })()
  `);
  console.log('\n布局测量:');
  console.log(JSON.stringify(hud, null, 2));

  // 等 3 秒看计时
  await sleep(3200);
  const t2 = await c.ev("document.querySelector('#timeText').textContent");
  console.log('\n3 秒后时间显示: ' + t2);

  // 测试加时面板
  await c.ev("window.__RIMG.openTimeOffer()");
  await sleep(700);
  await snap('21-time-offer');

  // 点金币加时
  const before = await c.ev("window.__RIMG.state.timeLeft");
  await c.ev("document.querySelector('[data-action=time-coin]').click()");
  await sleep(800);
  const after = await c.ev("window.__RIMG.state.timeLeft");
  console.log('金币加时: ' + before + 's → ' + after + 's');
  await snap('22-after-time-coin');

  c.ws.close();
  proc.kill();
  await sleep(500);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
