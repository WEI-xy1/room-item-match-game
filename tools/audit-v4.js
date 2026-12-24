/* 两个必测场景的专项验证：
   1) 1~30 关的卡片尺寸必须完全一致
   2) 看广告解锁卡槽 & 失败后复活：倒计时不能停住，且广告期间不扣时间
*/
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9970;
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
    this.p = new Map();
    this.ready = new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', () => rej(new Error('ws'))); });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.p.has(m.id)) { const q = this.p.get(m.id); this.p.delete(m.id); m.error ? q.reject(new Error(JSON.stringify(m.error))) : q.resolve(m.result); }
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
  const dd = path.join(os.tmpdir(), 'rimg-qa-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/list'); const l = await r.json(); page = l.find((t) => t.type === 'page'); if (page) break; } catch (e) {}
    await sleep(300);
  }

  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready; await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(2300);

  // 线上网络慢，轮询等模块就绪（本地一般是立刻好）
  for (let i = 0; i < 60; i++) {
    const ok = await c.ev("!!(window.Engine && window.Levels && window.Store && window.__RIMG)");
    if (ok) break;
    await sleep(400);
  }

  /* ---------- 1. 全 30 关卡片尺寸一致 ---------- */
  const sizes = [];
  for (let lv = 1; lv <= 30; lv++) {
    await c.ev(`Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save(); window.__RIMG.startLevel(${lv});`, true);
    await sleep(lv <= 3 ? 1300 : 900);
    const m = await c.ev(`(() => {
      const t = document.querySelector('#board .tile');
      return { tile: t ? Math.round(t.getBoundingClientRect().width * 10) / 10 : null, font: t ? getComputedStyle(t).fontSize : null };
    })()`);
    sizes.push({ lv, ...m });
  }
  const uniqTile = [...new Set(sizes.map((s) => s.tile))];
  const uniqFont = [...new Set(sizes.map((s) => s.font))];
  log(uniqTile.length === 1, '30 关卡片尺寸完全一致', 'sizes=' + uniqTile.join(','));
  log(uniqFont.length === 1, '30 关图标字号完全一致', 'fonts=' + uniqFont.join(','));
  log(sizes[0].tile >= 65, '卡片够大（>=65px，第 1 关不再被压小）', 'L1=' + sizes[0].tile + 'px, L30=' + sizes[29].tile + 'px');

  /* ---------- 2. 卡槽解锁广告：倒计时暂停，广告后恢复 ---------- */
  await c.ev(`Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save(); window.__RIMG.startLevel(2);`, true);
  await sleep(1400);

  await c.ev("document.querySelector('#tray .slot-ad-next').click()");
  await sleep(600);
  await c.ev("document.querySelector('[data-action=slot-ad]').click()");
  await sleep(300);

  const adTime1 = await c.ev("document.querySelector('#timeText').textContent");
  await sleep(2200);
  const adTime2 = await c.ev("document.querySelector('#timeText').textContent");
  log(adTime1 === adTime2, '看广告期间倒计时暂停（不扣时间）', adTime1 + ' → ' + adTime2);

  await sleep(3500);
  const afterAd = await c.ev("document.querySelector('#timeText').textContent");
  await sleep(2200);
  const afterAd2 = await c.ev("document.querySelector('#timeText').textContent");
  log(afterAd !== afterAd2, '广告结束后倒计时恢复走动', afterAd + ' → ' + afterAd2);

  /* ---------- 3. 失败后看广告复活：倒计时必须恢复 ---------- */
  await c.ev(`Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save(); window.__RIMG.startLevel(2);`, true);
  await sleep(1400);
  await c.ev(`(() => {
    const S = window.__RIMG, st = S.state;
    st.slot = [];
    for (let i = 0; i < 7; i++) st.slot.push({ id: 9000 + i, type: i % 4 });
    S.loseLevel('卡槽满了', 'slot');
  })()`, true);
  await sleep(700);
  const tDead = await c.ev("document.querySelector('#timeText').textContent");

  await c.ev("document.querySelector('[data-action=lose-slot-ad]').click()");
  await sleep(6200);

  const tRevive = await c.ev("document.querySelector('#timeText').textContent");
  await sleep(2400);
  const tRevive2 = await c.ev("document.querySelector('#timeText').textContent");
  log(tRevive !== tRevive2, '失败→看广告复活后倒计时恢复走动', tDead + ' → ' + tRevive + ' → ' + tRevive2);

  /* ---------- 4. 时间耗尽后复活 ---------- */
  await c.ev(`Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save(); window.__RIMG.startLevel(2);`, true);
  await sleep(1300);
  await c.ev(`(() => { window.__RIMG.state.timeLeft = 0; window.__RIMG.loseLevel('时间到了', 'time'); })()`);
  await sleep(600);
  const hasTimeBtn = await c.ev("!!document.querySelector('[data-action=time-add]')");
  log(hasTimeBtn, '时间耗尽弹窗有「加时间」按钮');

  /* ---------- 5. 真机视口（浏览器地址栏占位 → innerHeight 只有 675） ---------- */
  // 玩家截图：4 列 x 5 行只有 53px。根因是 estimateBoardAspect 把棋盘高度当成
  // innerHeight-270；带地址栏时实际只剩 innerHeight-345，棋盘是“横宽竖矮”，
  // 却按 5列×6行 去选格子。现在应自动切到 6列×5行，卡片 ≥60px。
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 675, deviceScaleFactor: 2, mobile: true });
  await c.ev(`Store.reset(); Store.state.tutorialDone = true; Store.state.unlocked = 30; Store.save(); window.__RIMG.startLevel(1);`, true);
  await sleep(1300);
  const mob1 = await c.ev(`(() => { const t = document.querySelector('#board .tile'); return t ? Math.round(t.getBoundingClientRect().width * 10) / 10 : null; })()`);
  await c.ev(`window.__RIMG.startLevel(13);`, true);
  await sleep(1100);
  const mob13 = await c.ev(`(() => { const t = document.querySelector('#board .tile'); return t ? Math.round(t.getBoundingClientRect().width * 10) / 10 : null; })()`);
  log(mob1 !== null && mob1 >= 60, '真机视口 390×675 卡片够大（>=60px，之前 53px）', 'L1=' + mob1 + 'px');
  log(mob1 === mob13, '真机视口 390×675 各关卡片仍然一致', 'L1=' + mob1 + 'px, L13=' + mob13 + 'px');

  c.ws.close(); proc.kill(); await sleep(400);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) { failed.forEach((f) => console.log('  ✗ ' + f.name)); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
