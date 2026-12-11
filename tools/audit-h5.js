/* =========================================================================
 * H5 上线自查
 *   验证埋点、适龄提示、分享卡片、开发者面板
 *   node tools/audit-h5.js
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9600;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';

const results = [];
const log = (ok, name, detail) => {
  results.push({ ok, name, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? '  — ' + detail : ''}`);
};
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
  const dd = path.join(os.tmpdir(), 'rimg-h5-' + Date.now());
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
    } catch (e) { /* 等 */ }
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

  /* 线上环境的网络延迟比本地高，固定等待不可靠 —— 改成轮询直到模块就绪 */
  const waitForModules = async (timeoutMs) => {
    const deadline = Date.now() + (timeoutMs || 15000);
    while (Date.now() < deadline) {
      const ok = await c.ev(
        "!!(window.Engine && window.Levels && window.Store && window.Analytics && window.__RIMG)"
      );
      if (ok) return true;
      await sleep(300);
    }
    return false;
  };

  const booted = await waitForModules(20000);
  log(booted, '全部模块加载完成', booted ? '' : '20 秒内未就绪');

  /* ---------- 1. 模块加载 ---------- */
  log(await c.ev('!!window.Analytics'), '埋点模块已加载');

  /* ---------- 2. 适龄提示 ---------- */
  const age = await c.ev(`
    (() => {
      const el = document.querySelector('.age-rating');
      if (!el) return { ok: false };
      const rect = el.getBoundingClientRect();
      return {
        ok: true,
        visible: rect.width > 0 && rect.height > 0,
        badge: (el.querySelector('.age-badge') || {}).textContent,
        text: (el.querySelector('.age-text') || {}).textContent,
        bottom: Math.round(rect.bottom),
        viewH: window.innerHeight
      };
    })()
  `);
  log(age.ok && age.visible, '首页有适龄提示', JSON.stringify(age));
  log((age.badge || '').indexOf('8') >= 0, '标注 8+', age.badge);
  log(age.bottom <= age.viewH, '适龄提示在首屏内可见', `bottom=${age.bottom} 视口=${age.viewH}`);

  /* ---------- 3. 分享卡片 ---------- */
  const meta = await c.ev(`
    (() => {
      const g = (p) => {
        const el = document.querySelector('meta[property="' + p + '"]');
        return el ? el.getAttribute('content') : null;
      };
      return { title: g('og:title'), desc: g('og:description'), image: g('og:image') };
    })()
  `);
  log(meta.title && meta.desc && meta.image, 'H5 分享卡片 meta 齐全', JSON.stringify(meta));

  /* ---------- 4. 埋点事件写入 ---------- */
  const track = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      Analytics.clear();
      Store.reset(); Store.state.tutorialDone = true;
      Store.state.unlocked = 30; Store.save();
      await sleep(150);

      // 玩三局：通关一局、失败一局、再用一次道具
      const S = window.__RIMG;
      S.startLevel(1);
      await sleep(800);
      S.state.maxCombo = 3;
      S.state.startedAt = Date.now() - 60000;
      S.winLevel();
      await sleep(500);
      document.getElementById('overlay').classList.remove('show');

      S.startLevel(4);
      await sleep(800);
      S.state.slot.length = 7;
      S.state.over = false;
      S.loseLevel('卡槽满了');
      await sleep(500);
      document.getElementById('overlay').classList.remove('show');

      S.startLevel(7);
      await sleep(800);
      S.useProp('hint');
      await sleep(300);

      const sum = Analytics.summary();
      return {
        total: sum.total,
        levelStart: Object.keys(sum.levelStart).length,
        hasWin: Object.keys(sum.levelWin).length > 0,
        hasLose: Object.keys(sum.levelLose).length > 0,
        propUse: sum.propUse,
        rates: Analytics.passRates()
      };
    })()
  `, true);
  log(track.levelStart >= 3, '记录了 3 次进入关卡', JSON.stringify({ start: track.levelStart }));
  log(track.hasWin, '记录了通关事件');
  log(track.hasLose, '记录了失败事件');
  log((track.propUse.hint || 0) >= 1, '记录了道具使用', JSON.stringify(track.propUse));

  /* ---------- 5. 通过率统计 ---------- */
  log(track.rates.length > 0, '能算出各关通过率',
    JSON.stringify(track.rates.map((r) => `L${r.level}:${Math.round(r.rate * 100)}%`)));

  /* ---------- 6. 数据面板（?dev=1） ---------- */
  await c.send('Page.navigate', { url: BASE + '/?dev=1' });
  await sleep(800);
  await waitForModules(15000);

  const devPanel = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      Store.state.tutorialDone = true; Store.save();
      document.querySelectorAll('.screen').forEach(e => e.classList.remove('active'));
      document.getElementById('screen-home').classList.add('active');
      document.querySelector('[data-action=settings]').click();
      await sleep(500);
      const entry = document.querySelector('[data-action=devstats]');
      if (!entry) return { hasEntry: false };
      entry.click();
      await sleep(600);
      const sheet = document.querySelector('.dev-sheet');
      return {
        hasEntry: true,
        hasSheet: !!sheet,
        hasTable: !!document.querySelector('.dev-table'),
        cards: document.querySelectorAll('.dev-card').length,
        text: sheet ? sheet.textContent.replace(/\\s+/g, ' ').slice(0, 80) : ''
      };
    })()
  `, true);
  log(devPanel.hasEntry, '?dev=1 时设置页出现数据入口');
  log(devPanel.hasSheet && devPanel.cards === 4, '数据面板正常显示', JSON.stringify(devPanel));

  /* ---------- 7. 普通模式不显示入口 ---------- */
  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(800);
  await waitForModules(15000);
  const normal = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      Store.state.tutorialDone = true; Store.save();
      document.querySelectorAll('.screen').forEach(e => e.classList.remove('active'));
      document.getElementById('screen-home').classList.add('active');
      document.querySelector('[data-action=settings]').click();
      await sleep(500);
      return { hasEntry: !!document.querySelector('[data-action=devstats]') };
    })()
  `, true);
  log(!normal.hasEntry, '普通模式（无 ?dev=1）不显示数据入口');

  /* ---------- 8. 无 JS 异常 ---------- */
  log(errors.length === 0, '全流程无 JS 异常', errors.slice(0, 2).join(' | '));

  /* ---------- 截图 ---------- */
  const dir = path.join(ROOT, 'preview');
  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(800);
  await waitForModules(15000);
  const shot1 = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(dir, 'h5-home.png'), Buffer.from(shot1.data, 'base64'));

  c.ws.close();
  proc.kill();
  await sleep(600);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) failed.forEach((f) => console.log('  ✗ ' + f.name + (f.detail ? ': ' + f.detail : '')));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
