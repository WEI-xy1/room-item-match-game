/* 严谨性能测试：每个用例前预热，避免"第一个最慢"的测量偏差 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.PORT || 9902);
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
      }, 30000);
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

/* 一次完整的"点击 N 张牌"，统计每张的处理耗时 */
const BENCH = (n) => `
  (async () => {
    const S = window.__RIMG;
    const times = [];
    for (let k = 0; k < ${n}; k++) {
      const tiles = document.querySelectorAll('#board .tile.free');
      if (!tiles.length) break;
      const id = Number(tiles[0].dataset.id);
      const t0 = performance.now();
      S.onTileClick(id);
      void document.body.offsetHeight;   // 把异步渲染也计入
      times.push(performance.now() - t0);
    }
    if (!times.length) return null;
    times.sort((a, b) => a - b);
    const sum = times.reduce((a, b) => a + b, 0);
    return {
      n: times.length,
      avg: +(sum / times.length).toFixed(1),
      p50: +times[Math.floor(times.length * 0.5)].toFixed(1),
      p90: +times[Math.min(times.length - 1, Math.floor(times.length * 0.9))].toFixed(1),
      max: +times[times.length - 1].toFixed(1)
    };
  })()
`;

(async () => {
  const dd = path.join(os.tmpdir(), 'rimg-perf2-' + Date.now());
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
  await c.send('Network.enable');
  await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  const enterLevel = async (lv) => {
    await c.send('Page.navigate', { url: BASE + '/?nocache=' + Date.now() });
    await sleep(2200);
    await c.ev(`
      Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save();
      window.__RIMG.startLevel(${lv});
    `, true);
    await sleep(1500);
  };

  // CPU 降速 4x 模拟中低端手机
  await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  console.log('CPU 降速 4x，第 30 关（162 张牌）');
  console.log('每个用例前先预热一轮，避免首次加载开销污染结果\n');

  // 预热
  await enterLevel(30);
  await c.ev(BENCH(3), true);
  console.log('已预热\n');

  // 正式测 3 轮，取第 2、3 轮（第 1 轮仍可能受残留影响）
  const runs = [];
  for (let i = 1; i <= 3; i++) {
    await enterLevel(30);
    const r = await c.ev(BENCH(20), true);
    if (r) runs.push(r);
    console.log('  第 ' + i + ' 轮: avg ' + r.avg + 'ms  p50 ' + r.p50 + 'ms  p90 ' + r.p90 + 'ms  max ' + r.max + 'ms');
  }

  const valid = runs.slice(1);
  if (valid.length) {
    const avg = (valid.reduce((a, b) => a + b.avg, 0) / valid.length).toFixed(1);
    const p90 = (valid.reduce((a, b) => a + b.p90, 0) / valid.length).toFixed(1);
    const max = Math.max(...valid.map((r) => r.max));
    console.log('\n稳定值（排除首轮）: avg ' + avg + 'ms   p90 ' + p90 + 'ms   max ' + max + 'ms');
    console.log(Number(avg) < 30 ? '\n✅ 点击响应流畅（<30ms）' : '\n⚠️ 仍偏慢');
  }

  // 对比：注入禁用动画后
  await enterLevel(30);
  await c.ev(`
    (() => {
      const s = document.createElement('style');
      s.textContent = '*{animation:none!important;transition:none!important}';
      document.head.appendChild(s);
    })()
  `);
  await sleep(400);
  const noAnim = await c.ev(BENCH(20), true);
  console.log('\n对照（禁用全部动画）: avg ' + noAnim.avg + 'ms  max ' + noAnim.max + 'ms');

  c.ws.close();
  proc.kill();
  await sleep(500);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch((e) => { console.error(e); process.exit(1); });
