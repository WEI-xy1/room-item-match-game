/* =========================================================================
 * 线上验收：从 http://127.0.0.1:8000 真实加载游戏，跑完整流程并截图
 *   node tools/verify-live.js
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9777;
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
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error('timeout ' + method));
        }
      }, 25000);
    });
  }
  async ev(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: !!awaitPromise,
      userGesture: true
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

(async () => {
  const dd = path.join(os.tmpdir(), 'rimg-live-' + Date.now());
  const proc = spawn(
    CHROME,
    ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
     '--no-first-run', '--disable-gpu', '--window-size=430,900', '--hide-scrollbars', '--mute-audio', 'about:blank'],
    { stdio: 'ignore' }
  );

  let page = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await r.json();
      page = list.find((t) => t.type === 'page');
      if (page) break;
    } catch (e) { /* wait */ }
    await sleep(300);
  }
  if (!page) throw new Error('Chrome 未就绪');

  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Network.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });

  const errors = [];
  const failedReq = [];
  c.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
    if (m.method === 'Network.loadingFailed') failedReq.push(m.params.errorText);
    if (m.method === 'Network.responseReceived') {
      const s = m.params.response.status;
      if (s >= 400) failedReq.push(s + ' ' + m.params.response.url);
    }
  });

  // ---------- 从 HTTP 加载 ----------
  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(2000);

  const booted = await c.ev('!!(window.Engine && window.Levels && window.Store && window.__RIMG && window.LEVEL_DATA)');
  log(booted, 'HTTP 加载：模块全部就绪');
  log(errors.length === 0, 'HTTP 加载：无 JS 异常', errors.slice(0, 2).join(' | '));
  log(failedReq.length === 0, 'HTTP 加载：无失败请求（无 404）', failedReq.slice(0, 3).join(' | '));

  const home = await c.ev(`
    (() => ({
      title: document.title,
      screen: document.querySelector('.screen.active')?.id,
      hasPlayBtn: !!document.querySelector('[data-action="play"]'),
      badge: document.querySelector('.home-badge')?.textContent.trim()
    }))()
  `);
  log(home.screen === 'screen-home' && home.hasPlayBtn, '首页正常渲染', JSON.stringify(home));

  // ---------- 点「开始收拾」进地图 ----------
  await c.ev('document.querySelector("[data-action=play]").click()');
  await sleep(800);
  const mapInfo = await c.ev(`
    (() => {
      const cards = [...document.querySelectorAll('#levelGrid .lv-card')];
      return {
        screen: document.querySelector('.screen.active')?.id,
        cards: cards.length,
        sections: document.querySelectorAll('#levelGrid .map-section').length,
        firstTileInfo: cards[0]?.querySelector('.lv-room')?.textContent.trim()
      };
    })()
  `);
  log(mapInfo.screen === 'screen-map' && mapInfo.cards === 30, '地图 30 关渲染', JSON.stringify(mapInfo));

  // ---------- 进第 1 关，检查 9 格卡槽 ----------
  await c.ev('window.__RIMG.startLevel(1)');
  await sleep(1100);
  const gameInfo = await c.ev(`
    (() => {
      const S = window.__RIMG;
      return {
        screen: document.querySelector('.screen.active')?.id,
        tiles: document.querySelectorAll('#board .tile').length,
        free: document.querySelectorAll('#board .tile.free').length,
        slots: document.querySelectorAll('#tray .slot').length,
        adSlots: document.querySelectorAll('#tray .slot.slot-ad').length,
        capacity: S.slotCapacity(),
        props: document.querySelectorAll('.props .prop').length
      };
    })()
  `);
  log(gameInfo.screen === 'screen-game', '进入游戏页', JSON.stringify(gameInfo));
  log(gameInfo.slots === 9 && gameInfo.adSlots === 2 && gameInfo.capacity === 7, '9 格卡槽 + 2 格广告锁', JSON.stringify(gameInfo));
  log(gameInfo.free > 0 && gameInfo.free < gameInfo.tiles, '遮挡生效（部分可点）', `${gameInfo.free}/${gameInfo.tiles} 可点`);

  // ---------- 实际点击玩几步 ----------
  const play = await c.ev(`
    (async () => {
      const S = window.__RIMG, st = S.state;
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const order = st.board.order.slice(0, 12);
      for (const id of order) {
        if (st.over) break;
        let g = 0;
        while (st.busy && g++ < 200) await sleep(8);
        S.onTileClick(id);
        await sleep(30);
      }
      let g2 = 0;
      while (st.busy && g2++ < 300) await sleep(10);
      return {
        remain: st.items.filter(i => i.alive).length,
        slot: st.slot.length,
        progress: document.getElementById('progressText').textContent,
        left: document.getElementById('leftCount').textContent
      };
    })()
  `, true);
  log(play.remain < gameInfo.tiles, '点击交互生效（牌在减少）', JSON.stringify(play));

  // ---------- 存档写入 localStorage ----------
  const saved = await c.ev(`
    (() => {
      Store.state.coins = 123; Store.save();
      const raw = localStorage.getItem('room_item_match_save_v1');
      const d = raw ? JSON.parse(raw) : null;
      return { hasSave: !!raw, coins: d ? d.coins : null };
    })()
  `);
  log(saved.hasSave && saved.coins === 123, 'localStorage 存读正常（HTTP 环境下）', JSON.stringify(saved));

  // ---------- 截图 ----------
  const dir = path.join(ROOT, 'preview');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);
  const snap = async (n) => {
    const s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(dir, n + '.png'), Buffer.from(s.data, 'base64'));
  };

  await c.ev('document.getElementById("overlay").classList.remove("show"); document.querySelectorAll(".screen").forEach(e=>e.classList.remove("active")); document.getElementById("screen-home").classList.add("active");');
  await sleep(600);
  await snap('live-home');

  await c.ev('document.querySelector("[data-action=play]").click()');
  await sleep(700);
  await snap('live-map');

  await c.ev('document.getElementById("overlay").classList.remove("show"); window.__RIMG.startLevel(12)');
  await sleep(1200);
  await c.ev(`
    (async () => {
      const S = window.__RIMG, st = S.state;
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const order = st.board.order.slice(0, Math.floor(st.board.order.length * 0.4));
      for (const id of order) {
        if (st.over) break;
        let g = 0; while (st.busy && g++ < 200) await sleep(8);
        S.onTileClick(id); await sleep(25);
      }
      let g2 = 0; while (st.busy && g2++ < 300) await sleep(10);
    })()
  `, true);
  await sleep(600);
  await snap('live-playing');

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
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
