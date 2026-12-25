/* =========================================================================
 * 抖音小游戏版 · 第 1 阶段验收
 *   node tools/audit-minigame.js
 * 在 Chrome 里通过 tt-shim 加载 minigame/dev.html（与抖音里跑的同一份 game.js）：
 *   - 平台层初始化成功：上屏 canvas 780×1688（390×844@2x）、env/dpr/safeArea 正确
 *   - 核心三件套可加载：30 关都能用标定数据生成出合法棋盘
 *   - 启动画面真的画出来了（canvas 有内容）
 *   - 存储封装可用（tt.setStorageSync → get）
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9966;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';
const OUT = path.join(__dirname, '..', 'preview', 'minigame-phase2.png');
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
      setTimeout(() => { if (this.p.has(id)) { this.p.delete(id); rej(new Error('timeout ' + method)); } }, 25000);
    });
  }
  async ev(e, a) {
    const r = await this.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: !!a, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

(async () => {
  const dd = path.join(os.tmpdir(), 'rimg-mg-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/list'); const l = await r.json(); page = l.find((t) => t.type === 'page'); if (page) break; } catch (e) {}
    await sleep(300);
  }
  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Page.navigate', { url: BASE + '/tools/minigame-dev/dev.html' });

  let ready = false;
  for (let i = 0; i < 60; i++) {
    ready = await c.ev('!!(window.__MINIGAME__ && window.__MINIGAME__.phase)');
    if (ready) break;
    await sleep(300);
  }
  log(!!ready, 'dev.html 里 minigame/game.js 启动成功（tt-shim）');

  const info = await c.ev(`(() => {
    const m = window.__MINIGAME__ || {};
    const cv = document.getElementById('gameCanvas');
    let darkPixels = 0, total = 0;
    if (cv) {
      const ctx = cv.getContext('2d');
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      total = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] < 130 && d[i+1] < 120 && d[i+2] < 110) darkPixels++;
      }
    }
    return {
      phase: m.phase, engine: m.engine, levels: m.levels, dataCount: m.dataCount,
      startLevelCount: m.startLevelCount, env: m.env || null,
      canvasW: cv ? cv.width : 0, canvasH: cv ? cv.height : 0,
      darkPixels, total
    };
  })()`);

  log(info.engine && info.levels && info.dataCount === 30, '核心逻辑三件套已加载', `engine=${info.engine} levels=${info.levels} data=${info.dataCount}`);
  log(info.startLevelCount === 30, '30 关用标定数据都能生成合法棋盘', 'ok=' + info.startLevelCount + '/30');
  log(info.env && info.env.w === 390 && info.env.h === 844, 'env 读到 390×844', JSON.stringify(info.env));
  log(info.canvasW === 780 && info.canvasH === 1688, '上屏 canvas 为 780×1688（390×844 @2x）', info.canvasW + '×' + info.canvasH);
  log(info.darkPixels > 1000, '启动画面确实画出来了（有深色文字像素）', 'dark=' + info.darkPixels + ' / ' + info.total);

  const st = await c.ev(`(() => {
    const P = window.MiniGamePlatform;
    P.storage.set('__mg_test', { a: 1, b: 'x' });
    const v = P.storage.get('__mg_test');
    P.storage.remove('__mg_test');
    const after = P.storage.get('__mg_test');
    return { v, after };
  })()`);
  log(st && st.v && st.v.a === 1 && st.v.b === 'x' && st.after === null, 'Platform.storage 存取往返正常', JSON.stringify(st));

  /* ---------- 第 2 阶段：Canvas UI 工具层 ---------- */
  const phase = await c.ev('window.__MINIGAME__.phase');
  log(phase === 2, '第 2 阶段：UI 工具层已加载', 'phase=' + phase);

  const before = await c.ev('window.__MINIGAME__.getCounter()');
  const bb = await c.ev('window.__MINIGAME__.demoButton');
  const cx = Math.round(bb.x + bb.w / 2), cy = Math.round(bb.y + bb.h / 2);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
  await sleep(80);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
  await sleep(200);
  const after = await c.ev('window.__MINIGAME__.getCounter()');
  log(after === before + 1, 'Canvas 按钮热区生效：点一下计数器 +1', before + ' → ' + after);

  let animDone = false;
  for (let i = 0; i < 30; i++) {
    animDone = await c.ev('window.__MINIGAME__.getAnimDone()');
    if (animDone) break;
    await sleep(60);
  }
  log(animDone, '点击后补间动画（tween）跑完', 'animSeq=' + (await c.ev('window.__MINIGAME__.getAnimSeq()')));

  const s = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(s.data, 'base64'));
  log(fs.existsSync(OUT), '截图已保存', OUT);

  c.ws.close();
  proc.kill();
  await sleep(300);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) { failed.forEach((f) => console.log('  ✗ ' + f.name)); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
