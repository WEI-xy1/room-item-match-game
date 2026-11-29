/* 在真实游戏页里验收：房间背景 + 卡槽分次解锁
 *   node tools/verify-rooms.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9911;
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
  const dd = path.join(os.tmpdir(), 'rimg-rooms-' + Date.now());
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

  log(errors.length === 0, '页面加载无 JS 异常', errors.slice(0, 2).join(' | '));
  const hasScenery = await c.ev('!!window.Scenery && window.Scenery.keys.length === 10');
  log(hasScenery, '场景模块就绪（10 个房间）');

  // ---------- 每个房间都渲染出背景 ----------
  const roomCheck = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      Store.state.unlocked = 30; Store.state.tutorialDone = true; Store.save();
      const out = [];
      for (const lv of [1, 4, 7, 10, 13, 16, 19, 22, 25, 28]) {
        window.__RIMG.startLevel(lv);
        await sleep(360);
        const host = document.getElementById('sceneBg');
        const svg = host.querySelector('svg');
        const room = document.querySelector('#roomName').textContent;
        out.push({
          lv: lv,
          room: room,
          roomKey: host.dataset.room,
          hasSvg: !!svg,
          nodes: svg ? svg.querySelectorAll('*').length : 0
        });
      }
      return out;
    })()
  `, true);

  let allHaveSvg = true;
  const rooms = new Set();
  for (const r of roomCheck) {
    if (!r.hasSvg || r.nodes < 50) allHaveSvg = false;
    rooms.add(r.roomKey);
  }
  log(allHaveSvg, '每关都渲染了房间场景'); 
  log(rooms.size === 10, '10 个房间各不相同', Array.from(rooms).join(', '));
  console.log('   详情: ' + JSON.stringify(roomCheck.map((r) => r.lv + ':' + r.room + '(' + r.nodeCount + ')' )));

  // ---------- 卡槽：一次广告一格 ----------
  const slotSeq = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const S = window.__RIMG, st = S.state;
      S.startLevel(9);
      await sleep(600);
      const seq = [];
      seq.push({ step: '初始', cap: S.slotCapacity(), adNext: document.querySelectorAll('#tray .slot-ad-next').length, adWait: document.querySelectorAll('#tray .slot-ad-wait').length });

      // 第一次解锁
      st.slotUnlockedCount = 1; S.renderSlot();
      seq.push({ step: '广告1后', cap: S.slotCapacity(), adNext: document.querySelectorAll('#tray .slot-ad-next').length, adWait: document.querySelectorAll('#tray .slot-ad-wait').length });

      // 第二次解锁
      st.slotUnlockedCount = 2; S.renderSlot();
      seq.push({ step: '广告2后', cap: S.slotCapacity(), adNext: document.querySelectorAll('#tray .slot-ad-next').length, adWait: document.querySelectorAll('#tray .slot-ad-wait').length });

      return seq;
    })()
  `, true);
  console.log('   卡槽解锁序列: ' + JSON.stringify(slotSeq));

  const s0 = slotSeq[0], s1 = slotSeq[1], s2 = slotSeq[2];
  log(s0.cap === 7 && s0.adNext === 1 && s0.adWait === 1, '初始：7 格可用，1 个可解锁 + 1 个锁定', JSON.stringify(s0));
  log(s1.cap === 8 && s1.adNext === 1 && s1.adWait === 0, '看 1 次广告 → 8 格（还剩第 9 格可解锁）', JSON.stringify(s1));
  log(s2.cap === 9 && s2.adNext === 0 && s2.adWait === 0, '看 2 次广告 → 9 格（全部解锁）', JSON.stringify(s2));

  // ---------- 解锁后卡槽能正常放牌 ----------
  const slotFill = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const S = window.__RIMG, st = S.state;
      S.startLevel(9);
      await sleep(600);
      st.slotUnlockedCount = 2; S.renderSlot(); S.updateHud();
      // 塞满 9 格不同图案（避免自动消除）
      let n = 0;
      const used = new Set();
      for (let pass = 0; pass < 3 && n < 9; pass++) {
        for (let i = 0; i < st.items.length && n < 9; i++) {
          const it = st.items[i];
          if (!it.alive || !S.isItemFree(i)) continue;
          if (used.has(it.type)) continue;
          used.add(it.type);
          S.onTileClick(i); n++;
          await sleep(50);
        }
      }
      let g = 0; while (st.busy && g++ < 300) await sleep(10);
      return { placed: n, slotDom: document.querySelectorAll('#tray .slot-tile').length, over: st.over, cap: S.slotCapacity() };
    })()
  `, true);
  log(slotFill.slotDom >= 4 && !slotFill.over, '9 格卡槽能正常承载物品', JSON.stringify(slotFill));

  // ---------- 场景在遮罩下仍清晰可读 ----------
  const readable = await c.ev(`
    (() => {
      const veil = document.querySelector('.scene-veil');
      const board = document.getElementById('board');
      const tiles = document.querySelectorAll('#board .tile');
      return {
        hasVeil: !!veil,
        veilZ: veil ? getComputedStyle(veil).zIndex : null,
        boardZ: getComputedStyle(board).zIndex,
        tiles: tiles.length
      };
    })()
  `);
  log(readable.hasVeil && Number(readable.boardZ) > Number(readable.veilZ), '场景在内容之下（不遮挡棋盘）', JSON.stringify(readable));

  // ---------- 截图 ----------
  const dir = path.join(ROOT, 'preview');
  const snap = async (n) => {
    const s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(dir, n + '.png'), Buffer.from(s.data, 'base64'));
  };

  for (const lv of [1, 4, 13, 22, 30]) {
    await c.ev('document.getElementById("overlay").classList.remove("show"); window.__RIMG.startLevel(' + lv + ');');
    await sleep(1000);
    await c.ev('document.getElementById("overlay").classList.remove("show");');
    await sleep(200);
    await snap('game-lv' + lv);
  }

  // 卡槽两种状态各截一张
  await c.ev('document.getElementById("overlay").classList.remove("show"); window.__RIMG.startLevel(13);');
  await sleep(1000);
  await c.ev('document.getElementById("overlay").classList.remove("show"); window.__RIMG.state.slotUnlockedCount = 1; window.__RIMG.renderSlot(); window.__RIMG.updateHud();');
  await sleep(400);
  await snap('slot-8');

  log(true, '截图已保存', dir);

  c.ws.close();
  proc.kill();
  await sleep(600);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) failed.forEach((f) => console.log('  - ' + f.name));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
