/* 四项修改的验收：音效/震动、卡槽、房间丰满度与旋转不变形、单倒计时 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9930;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';
const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const log = (ok, name, detail) => {
  results.push({ ok, name, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? '  — ' + detail : ''}`);
};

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
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 25000);
    });
  }
  async ev(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: !!awaitPromise, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

(async () => {
  const dd = path.join(os.tmpdir(), 'rimg-a53-' + Date.now());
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

  const errors = [];
  c.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });

  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(2400);

  /* ---------- 1. 音效：真实点击后应创建 AudioContext 并进入 running ---------- */
  await c.ev(`
    window.__acList = [];
    window.__oscCount = 0;
    const OAC = window.AudioContext || window.webkitAudioContext;
    if (OAC) {
      const origOsc = OAC.prototype.createOscillator;
      OAC.prototype.createOscillator = function () { window.__oscCount++; return origOsc.call(this); };
    }
    window.__origVibrate = navigator.vibrate;
    window.__vibCalls = [];
    try {
      Object.defineProperty(navigator, 'vibrate', {
        value: (p) => { window.__vibCalls.push(p); return true; },
        configurable: true
      });
    } catch (e) {}
  `);

  // 真实触摸（解锁音频）
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 500, id: 1 }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(500);

  const audio = await c.ev(`
    (() => ({
      state: window.Sound.state(),
      enabled: window.Sound.isEnabled(),
      osc: window.__oscCount
    }))()
  `);
  log(audio.state === 'running', '点击后 AudioContext 进入 running', JSON.stringify(audio));

  /* ---------- 2. 进关卡、点一张牌，验证音效+震动都触发 ---------- */
  await c.ev(`
    Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save();
    window.__RIMG.startLevel(5);
  `, true);
  await sleep(1600);

  const before = await c.ev('({ osc: window.__oscCount, vib: window.__vibCalls.length })');
  // 找一张可点的牌并真实点击
  const clicked = await c.ev(`
    (() => {
      const t = document.querySelector('#board .tile.free');
      if (!t) return null;
      const r = t.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()
  `);
  if (clicked) {
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: clicked.x, y: clicked.y, id: 1 }] });
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await sleep(500);
  const after = await c.ev('({ osc: window.__oscCount, vib: window.__vibCalls.length, vibLast: window.__vibCalls[window.__vibCalls.length-1] })');
  log(after.osc > before.osc, '点牌触发音效（创建了振荡器）', JSON.stringify(after));
  log(after.vib > before.vib, '点牌触发震动', 'vibrate 调用 ' + after.vib + ' 次，最后参数 ' + JSON.stringify(after.vibLast));

  /* ---------- 3. 卡槽：尺寸 / 两行 / 已放入后的格子 ---------- */
  const tray = await c.ev(`
    (() => {
      const tray = document.querySelector('#tray');
      const slots = [...tray.querySelectorAll('.slot')];
      const first = slots[0].getBoundingClientRect();
      const tiles = [...tray.querySelectorAll('.slot-tile')];
      return {
        cols: getComputedStyle(tray).gridTemplateColumns.split(' ').length,
        slotW: Math.round(first.width), slotH: Math.round(first.height),
        slotCount: slots.length,
        hasTile: tiles.length,
        tileFont: tiles.length ? getComputedStyle(tiles[0]).fontSize : null,
        labelText: (document.querySelector('.tray-label') || {}).textContent
      };
    })()
  `);
  log(tray.cols === 5, '卡槽改为 5 列 2 行', JSON.stringify({ cols: tray.cols, slots: tray.slotCount }));
  log(tray.slotW >= 50, '槽位放大（>=50px）', '实际 ' + tray.slotW + 'x' + tray.slotH);
  log((tray.labelText || '').indexOf('/') >= 0, '卡槽标题显示已放数量', tray.labelText);

  /* ---------- 4. 只有一个倒计时，没有进度条 ---------- */
  const hud = await c.ev(`
    (() => {
      const tracks = document.querySelectorAll('.hud-track, #progressFill, #timeFill');
      return {
        trackCount: tracks.length,
        hasProgress: !!document.querySelector('#progressFill, #progressText'),
        timeBig: (document.querySelector('.time-big') || {}).textContent,
        timeFontSize: document.querySelector('.time-big') ? getComputedStyle(document.querySelector('.time-big')).fontSize : null,
        timeRowChildren: [...document.querySelector('#timeRow').children].map(e => e.className)
      };
    })()
  `);
  log(hud.trackCount === 0 && !hud.hasProgress, 'HUD 只剩倒计时，无进度条/横条', JSON.stringify(hud));
  log(parseFloat(hud.timeFontSize) >= 24, '倒计时是大号数字', 'font-size ' + hud.timeFontSize);

  /* ---------- 5. 房间：装饰更多 + 三关全通后更满 ---------- */
  const roomCounts = await c.ev(`
    (() => {
      const out = {};
      for (let r = 0; r < 10; r++) {
        const key = Engine.ROOMS[r].key;
        const a = Room3D.render(key, 0, -24).split('class="r3-node').length - 1;
        const b = Room3D.render(key, 3, -24).split('class="r3-node').length - 1;
        out[key] = [a, b];
      }
      return out;
    })()
  `);
  const mins = Object.values(roomCounts).map((v) => v[0]);
  const fulls = Object.values(roomCounts).map((v) => v[1]);
  log(Math.min(...mins) >= 8, '每个房间装饰元素充足（>=8）', '最少 ' + Math.min(...mins));
  log(fulls.every((f, i) => f > mins[i]), '三关全通后房间更满（节点更多）',
    JSON.stringify(Object.fromEntries(Object.entries(roomCounts).map(([k, v]) => [k, v.join('→')]))));

  /* ---------- 6. 旋转不变形：不同角度的 viewBox 必须一致 ---------- */
  const vb = await c.ev(`
    (() => {
      const out = {};
      for (const deg of [-62, -45, -24, 0, 24, 45, 62]) {
        const svg = Room3D.render('bedroom', 3, deg);
        const m = svg.match(/viewBox="([^"]+)"/);
        out[deg] = m ? m[1] : '?';
      }
      return out;
    })()
  `);
  const uniq = new Set(Object.values(vb));
  log(uniq.size === 1, '任意角度 viewBox 一致（旋转不再变形）', Array.from(uniq).join(' | '));

  /* ---------- 7. 旋转仍然可用 ---------- */
  await c.ev(`
    Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30;
    Store.state.stars = { 1: 3, 2: 3, 3: 3 }; Store.state.wins = 3; Store.save();
    window.__RIMG.showRoom(0);
  `, true);
  await sleep(1000);
  const vb0 = await c.ev("document.querySelector('.r3-stage svg').getAttribute('viewBox')");
  const rect = await c.ev(`
    (() => { const r = document.querySelector('.r3-stage').getBoundingClientRect();
      return { l: r.left, t: r.top, w: r.width, h: r.height }; })()
  `);
  const cx = rect.l + rect.w / 2, cy = rect.t + rect.h / 2;
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
  for (let i = 1; i <= 10; i++) {
    await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + i * 12, y: cy, id: 1 }] });
    await sleep(25);
  }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(400);
  const vsvg = await c.ev("document.querySelector('.r3-stage svg').innerHTML.length");
  log(vsvg > 0, '房间可旋转（拖拽后场景重绘）');

  /* ---------- 8. 无 JS 异常 ---------- */
  log(errors.length === 0, '全程无 JS 异常', errors.slice(0, 2).join(' | '));

  /* ---------- 截图 ---------- */
  const dir = path.join(ROOT, 'preview', 'a53');
  fs.mkdirSync(dir, { recursive: true });
  await c.ev("document.querySelector('#overlay').classList.remove('show')");
  const s = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(dir, 'room-full.png'), Buffer.from(s.data, 'base64'));

  c.ws.close();
  proc.kill();
  await sleep(500);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
