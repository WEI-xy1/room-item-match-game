/* =========================================================================
 * 抖音小游戏版 · 自动验收（Chrome + tt-shim）
 *   node tools/audit-minigame.js
 * 在 Chrome 里用 tt-shim 加载 tools/minigame-dev/dev.html，
 * 跑的是与抖音里同一份 minigame/game.js + src/app.js：
 *   1) 平台层：canvas 780×1688、env 390×844、storage 往返
 *   2) 核心逻辑：30 关都能生成合法棋盘
 *   3) 首页 → 点「开始收拾」→ 地图 → 点第 1 关 → 游戏
 *   4) 用真实鼠标事件点一张可点的牌 → 进卡槽
 *   5) 倒计时在走
 *   6) 按生成解法点完 → 通关弹窗（win overlay）
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9966;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';
const PREVIEW = path.join(__dirname, '..', 'preview');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const log = (ok, name, detail) => {
  results.push({ ok, name, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? '  — ' + detail : ''}`);
};

async function tap(c, x, y) {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(280);
}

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

async function shot(c, name) {
  const s = await c.send('Page.captureScreenshot', { format: 'png' });
  const out = path.join(PREVIEW, name);
  fs.writeFileSync(out, Buffer.from(s.data, 'base64'));
  return out;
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

  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: "try { localStorage.removeItem('room_item_match_save_v1'); } catch (e) {}"
  });
  await c.send('Page.navigate', { url: BASE + '/tools/minigame-dev/dev.html' });

  let ready = false;
  for (let i = 0; i < 60; i++) {
    ready = await c.ev('!!(window.__MINIGAME__ && window.__MINIGAME__.phase)');
    if (ready) break;
    await sleep(300);
  }
  log(!!ready, 'dev.html 里 minigame/game.js 启动成功（tt-shim）');
  if (!ready) throw new Error('minigame 未启动');

  const info = await c.ev(`(() => {
    const m = window.__MINIGAME__ || {};
    const cv = document.getElementById('gameCanvas');
    return {
      phase: m.phase, engine: m.engine, levels: m.levels, dataCount: m.dataCount,
      startLevelCount: m.startLevelCount, env: m.env || null,
      canvasW: cv ? cv.width : 0, canvasH: cv ? cv.height : 0, screen: m.getScreen ? m.getScreen() : null
    };
  })()`);
  log(info.phase === 3 && info.engine && info.levels && info.dataCount === 30, '第 3 阶段：app 已加载、核心三件套在', 'phase=' + info.phase);
  log(info.startLevelCount === 30, '30 关用标定数据都能生成合法棋盘', 'ok=' + info.startLevelCount + '/30');
  log(info.env && info.env.w === 390 && info.env.h === 844, 'env 读到 390×844', JSON.stringify(info.env));
  log(info.canvasW === 780 && info.canvasH === 1688, '上屏 canvas 为 780×1688', info.canvasW + '×' + info.canvasH);
  log(info.screen === 'home', '启动后停在首页', 'screen=' + info.screen);
  const p0 = await shot(c, 'minigame-phase3-home.png');

  const st0 = await c.ev(`(() => {
    const P = window.MiniGamePlatform;
    P.storage.set('__mg_test', { a: 1, b: 'x' });
    const v = P.storage.get('__mg_test');
    P.storage.remove('__mg_test');
    return { v, after: P.storage.get('__mg_test') };
  })()`);
  log(st0 && st0.v && st0.v.a === 1 && st0.after === null, 'Platform.storage 存取往返正常');

  /* ---------- 第 4 阶段(下)：设置 / 关于 / 用户协议 弹窗 ---------- */
  await tap(c, 356, 30);   // 首页右上角齿轮
  let ov1 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ov1 && ov1.kind === 'settings', '首页齿轮 → 设置弹窗', ov1 && ov1.kind);
  await shot(c, 'minigame-phase4-settings.png');

  const snd0 = await c.ev('Store.state.sound');
  await tap(c, 315, 259);  // 音效开关
  const snd1 = await c.ev('Store.state.sound');
  log(snd0 !== snd1, '设置里「音效」开关可切换', snd0 + ' → ' + snd1);
  await tap(c, 315, 259);  // 再点一下恢复音效（后面要测音效层）

  await tap(c, 195, 348);  // 关于本游戏
  ov1 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ov1 && ov1.kind === 'about', '设置 → 关于本游戏', ov1 && ov1.kind);
  await shot(c, 'minigame-phase4-about.png');

  await tap(c, 195, 575);  // 查看用户协议
  ov1 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ov1 && ov1.kind === 'terms', '关于 → 用户协议', ov1 && ov1.kind);
  await shot(c, 'minigame-phase4-terms.png');

  // 用户协议正文较长 → 必须能滚动。从文本区中间往上拖
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 195, y: 500 });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y: 500, button: 'left', clickCount: 1 });
  await sleep(50);
  for (let yy = 480; yy >= 300; yy -= 20) {
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 195, y: yy, button: 'left', buttons: 1 });
    await sleep(15);
  }
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 195, y: 300, button: 'left', clickCount: 1 });
  await sleep(200);
  const tScroll = await c.ev('window.__MINIGAME__.getTermsScroll()');
  log(tScroll > 0, '用户协议可上下拖动滚动', 'scrollTop=' + tScroll);
  await shot(c, 'minigame-phase4-terms-scrolled.png');

  await tap(c, 195, 759);  // 返回 → 关于
  ov1 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ov1 && ov1.kind === 'about', '协议「返回」→ 关于', ov1 && ov1.kind);
  await tap(c, 195, 622);  // 返回设置
  ov1 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ov1 && ov1.kind === 'settings', '关于「返回设置」→ 设置', ov1 && ov1.kind);
  await tap(c, 195, 538);  // 关闭
  const ovAfterClose = await c.ev('window.__MINIGAME__.getOverlay()');
  const scrAfterClose = await c.ev('window.__MINIGAME__.getScreen()');
  log(!ovAfterClose && scrAfterClose === 'home', '关闭设置回到首页', 'screen=' + scrAfterClose);

  /* ---------- 首页 → 点「开始收拾」→ 地图 ---------- */
  const homeBtn = await c.ev(`(() => {
    // 首页的「开始收拾」：居中、y=268+26（无安全区）
    return { x: 195, y: 294 };
  })()`);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: homeBtn.x, y: homeBtn.y });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: homeBtn.x, y: homeBtn.y, button: 'left', clickCount: 1 });
  await sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: homeBtn.x, y: homeBtn.y, button: 'left', clickCount: 1 });
  await sleep(300);
  const screen1 = await c.ev('window.__MINIGAME__.getScreen()');
  log(screen1 === 'map', '点首页「开始收拾」→ 进入关卡地图', 'screen=' + screen1);
  await shot(c, 'minigame-phase3-map.png');

  /* ---------- 地图房间入口 → 3D 房间（Canvas 自绘）+ 拖拽旋转 ---------- */
  await tap(c, 76, 81);   // 新地图：卧室卡片名字行（点名字看 3D）
  let ovR = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovR && ovR.kind === 'room3d', '地图房间入口 → 3D 房间弹窗', ovR && ovR.kind);
  await sleep(900);         // 等家具 PNG 加载
  await shot(c, 'minigame-phase4-room3d.png');

  const yawBefore = ovR ? ovR.yaw : 0;
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 195, y: 363 });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y: 363, button: 'left', clickCount: 1 });
  await sleep(40);
  for (let xx = 205; xx <= 305; xx += 20) {
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: xx, y: 363, button: 'left', buttons: 1 });
    await sleep(15);
  }
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 305, y: 363, button: 'left', clickCount: 1 });
  await sleep(200);
  const ovR2 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovR2 && ovR2.kind === 'room3d' && ovR2.yaw > yawBefore, '3D 房间可左右拖动旋转', 'yaw ' + yawBefore + ' → ' + (ovR2 && ovR2.yaw));
  await shot(c, 'minigame-phase4-room3d-rotated.png');

  /* ---------- 飞书反馈 #5：双指捏合缩放 + 缩放按钮 ---------- */
  const zoom0 = await c.ev('window.__MINIGAME__.getOverlay().zoom || 1');
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 350 }, { x: 240, y: 350 }] });
  await sleep(60);
  await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 110, y: 350 }, { x: 280, y: 350 }] });
  await sleep(60);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(200);
  const zoomPinch = await c.ev('window.__MINIGAME__.getOverlay().zoom || 1');
  log(zoomPinch > zoom0 + 0.3, '双指捏合放大 3D 房间', 'zoom ' + zoom0 + ' → ' + zoomPinch);
  await tap(c, 298, 503);   // 「−」按钮
  const zoomMinus = await c.ev('window.__MINIGAME__.getOverlay().zoom || 1');
  log(zoomMinus < zoomPinch, '「−」按钮缩小', zoomPinch + ' → ' + zoomMinus);
  await tap(c, 338, 503);   // 「+」按钮
  const zoomPlus = await c.ev('window.__MINIGAME__.getOverlay().zoom || 1');
  log(zoomPlus > zoomMinus, '「+」按钮放大', zoomMinus + ' → ' + zoomPlus);
  await shot(c, 'minigame-phase7-room-zoom.png');

  await tap(c, 275, 649);   // 「关闭」按钮（右侧半宽按钮）
  const afterRoomClose = await c.ev('({ ov: window.__MINIGAME__.getOverlay(), screen: window.__MINIGAME__.getScreen() })');
  log(!afterRoomClose.ov && afterRoomClose.screen === 'map', '关闭 3D 房间 → 回到地图', JSON.stringify(afterRoomClose));

  // 房间弹窗里的「开始第 1 关」按钮：直接开局
  await tap(c, 76, 81);   // 再开卧室房间
  await tap(c, 115, 649);   // 「开始第 1 关」
  const fromRoom = await c.ev('({ screen: window.__MINIGAME__.getScreen(), level: window.__MINIGAME__.getState().level })');
  log(fromRoom.screen === 'game' && fromRoom.level === 1, '房间弹窗「开始第 1 关」→ 直接开局', JSON.stringify(fromRoom));
  await c.ev("window.__MINIGAME__.go('map')");
  await sleep(200);

  /* ---------- 地图 → 点第 1 关 → 游戏 ---------- */
  await tap(c, 50, 152);   // 新地图：卧室卡片里第 1 关按钮

  const g0 = await c.ev(`(() => {
    const s = window.__MINIGAME__.getState();
    return {
      screen: window.__MINIGAME__.getScreen(), level: s.level, items: s.items.length,
      tiles: s.cfg.tiles, timeLeft: s.timeLeft, freeCount: s.freeCount,
      hasLayout: !!s.layout, cell: s.layout && Math.round(s.layout.cell * 10) / 10,
      shell: Math.round(s.layout ? s.layout.size : 0)
    };
  })()`);
  log(g0.screen === 'game' && g0.level === 1, '地图点第 1 关 → 进入游戏', JSON.stringify(g0));
  log(g0.items === g0.tiles && g0.items > 0, '棋盘已生成（items = cfg.tiles）', g0.items + ' 张');
  log(g0.hasLayout && g0.shell >= 45, '棋盘布局已算好（卡片尺寸 ' + g0.shell + 'px）', 'cell=' + g0.cell);
  const p3 = await shot(c, 'minigame-phase3-game.png');

  /* ---------- 第 1 关自动弹「怎么玩」教程（第 4 阶段） ---------- */
  await sleep(900);
  const tut = await c.ev('window.__MINIGAME__.getOverlay()');
  log(!!(tut && tut.kind === 'tutorial'), '第 1 关开局自动弹「怎么玩」教程', tut && tut.kind);
  await shot(c, 'minigame-phase4-tutorial.png');
  // 「开始吧」按钮：dw=330 → dx=30, dh=340 → dy=232, 按钮 y=dy+262=494, 高 46
  const tutBtn = { x: 195, y: 517 };
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tutBtn.x, y: tutBtn.y });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: tutBtn.x, y: tutBtn.y, button: 'left', clickCount: 1 });
  await sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tutBtn.x, y: tutBtn.y, button: 'left', clickCount: 1 });
  await sleep(300);
  const tutAfter = await c.ev(`(() => { return { ov: window.__MINIGAME__.getOverlay(), done: Store.state.tutorialDone }; })()`);
  log(!tutAfter.ov && tutAfter.done === true, '点「开始吧」关闭教程，并记住下次不再弹', JSON.stringify(tutAfter));
  await sleep(350);
  const assets0 = await c.ev('window.__MINIGAME__.debugAssets()');
  log(assets0.scenesLoaded >= 1 && assets0.itemsLoaded >= 9, '场景背景 JPG + 9 张物品图标 PNG 已加载', JSON.stringify(assets0));

  /* ---------- 道具：提示（点道具按钮 → 消耗 1 次，出现高亮） ---------- */
  // 道具按钮：4 个 hot 区，第 4 个「提示」中心约 (332, 808)
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 332, y: 808 });
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 332, y: 808, button: 'left', clickCount: 1 });
  await sleep(60);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 332, y: 808, button: 'left', clickCount: 1 });
  await sleep(300);
  const hintState = await c.ev(`(() => { const s = window.__MINIGAME__.getState(); return { hintProp: s.props.hint, hintId: s.hintId }; })()`);
  log(hintState.hintProp === 0 && hintState.hintId >= 0, '提示道具生效：次数 1→0，某张牌被高亮', JSON.stringify(hintState));
  const sndDbg = await c.ev('window.MiniGameSound._debug');
  log(sndDbg.plays > 0, '音效层被触发（点击/道具）', JSON.stringify(sndDbg));

  /* ---------- 第 6 阶段：激励视频广告（dev shim 用模拟广告） ---------- */

  // 1) 道具用完 → 看广告 +1 次
  await tap(c, 332, 808);      // 提示按钮（次数已 0）
  let ovA = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovA && ovA.kind === 'propAdOffer', '道具用完 → 「看广告 +1 次」弹窗', ovA && ovA.kind);
  await tap(c, 195, 430);      // 看广告 +1 次
  ovA = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovA && ovA.kind === 'mockAd', '点看广告 → 模拟激励视频', ovA && ovA.kind);
  await shot(c, 'minigame-phase6-mockad.png');
  await sleep(1500);
  const afterPropAd = await c.ev('(() => { const s = window.__MINIGAME__.getState(); return { hint: s.props.hint, ov: window.__MINIGAME__.getOverlay() }; })()');
  log(afterPropAd.hint === 1 && !afterPropAd.ov, '看完广告 → 道具 +1、回到游戏', JSON.stringify(afterPropAd));

  // 2) 加时：看广告 +30 秒
  const tBeforeAd = await c.ev('window.__MINIGAME__.getState().timeLeft');
  await tap(c, 270, 81);
  await tap(c, 195, 392);      // 「看广告 +30 秒」卡
  ovA = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovA && ovA.kind === 'mockAd', '加时弹窗「看广告 +30 秒」→ 模拟广告', ovA && ovA.kind);
  await sleep(1500);
  const afterTimeAd = await c.ev('window.__MINIGAME__.getState().timeLeft');
  log(afterTimeAd >= tBeforeAd + 28, '看完广告加时 → 时间 +30 秒', tBeforeAd + ' → ' + afterTimeAd);

  // 3) 卡槽广告位 → 看广告解锁一格（本局）
  await tap(c, 195, 739);      // 卡槽第 8 格「看广告」
  ovA = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovA && ovA.kind === 'slotAdOffer', '卡槽广告位 → 「解锁卡槽」弹窗', ovA && ovA.kind);
  await tap(c, 195, 436);      // 看广告解锁卡槽
  await sleep(1500);
  const afterSlotAd = await c.ev('(function(){ var s = window.__MINIGAME__.getState(); return { n: s.slotUnlockedCount, cap: window.__MINIGAME__.slotCapacity(), ov: window.__MINIGAME__.getOverlay() }; })()');
  log(afterSlotAd.n === 1 && afterSlotAd.cap === 8 && !afterSlotAd.ov, '看完广告 → 本局卡槽 7→8 格', JSON.stringify(afterSlotAd));

  /* ---------- 加时弹窗（第 4 阶段 剩余） ---------- */
  await tap(c, 270, 81);   // 倒计时旁边的「＋」
  let ovT = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovT && ovT.kind === 'timeOffer', '倒计时「＋」→ 加时弹窗', ovT && ovT.kind);
  await shot(c, 'minigame-phase4-timeoffer.png');

  await tap(c, 195, 462);  // 金币加时（此时 coins=0 → 金币不足）
  ovT = await c.ev('window.__MINIGAME__.getOverlay()');
  const coins0 = await c.ev('Store.state.coins');
  log(coins0 === 0 && ovT && ovT.kind === 'timeOffer', '金币不足时只提示、弹窗不关', 'coins=' + coins0);

  await tap(c, 195, 531);  // 「继续加油」关掉
  ovT = await c.ev('window.__MINIGAME__.getOverlay()');
  log(!ovT, '加时弹窗「继续加油」关闭 → 回到游戏');

  await c.ev('Store.state.coins = 200; Store.save();');
  await tap(c, 270, 81);   // 再开一次
  const tBefore = await c.ev('window.__MINIGAME__.getState().timeLeft');
  await tap(c, 195, 462);  // 100 金币 +10 秒
  const afterCoin = await c.ev('(() => { const s = window.__MINIGAME__.getState(); return { timeLeft: s.timeLeft, coins: Store.state.coins, overlay: window.__MINIGAME__.getOverlay() }; })()');
  log(afterCoin.coins === 100 && afterCoin.timeLeft >= tBefore + 8 && !afterCoin.overlay,
    '花 100 金币 +10 秒：金币 200→100、时间 +10s、弹窗关闭', 't ' + tBefore + ' → ' + afterCoin.timeLeft);

  /* ---------- 倒计时在走 ---------- */
  const t1 = await c.ev('window.__MINIGAME__.getState().timeLeft');
  await sleep(1300);
  const t2 = await c.ev('window.__MINIGAME__.getState().timeLeft');
  log(t2 < t1, '倒计时在走', t1 + ' → ' + t2);

  /* ---------- 用真实鼠标点一张可点的牌 → 进卡槽 ---------- */
  const tile = await c.ev(`(() => {
    const M = window.__MINIGAME__, s = M.getState(), L = s.layout;
    let id = -1;
    for (let i = 0; i < s.items.length; i++) if (s.items[i].alive && M.isItemFree(i)) { id = i; break; }
    if (id < 0) return null;
    const it = s.items[id];
    // 与 app.js 的 drawGame 常量一致：BOARD_X=3, BOARD_Y=108
    const x = 3 + L.ox + it.x * L.cell + L.size / 2;
    const y = 108 + L.oy + it.y * L.cell + L.size / 2;
    return { id: id, x: x, y: y };
  })()`);
  log(!!tile, '找到一张可点的牌', tile ? 'id=' + tile.id : 'none');

  if (tile) {
    const bx = Math.round(tile.x), by = Math.round(tile.y);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bx, y: by });
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bx, y: by, button: 'left', clickCount: 1 });
    await sleep(60);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bx, y: by, button: 'left', clickCount: 1 });
    await sleep(300);
    const after = await c.ev(`(() => { const s = window.__MINIGAME__.getState(); return { slot: s.slot.length, alive: s.items[${tile.id}].alive, remain: s.freeCount }; })()`);
    log(after.slot === 1 && after.alive === false, '点击卡片 → 进卡槽、棋盘移除', JSON.stringify(after));
    const vib = await c.ev('window.tt.__vibrations || 0');
    log(vib > 0, '点牌触发震动反馈（tt.vibrateShort 被调用）', 'vibrations=' + vib);

    /* ---------- 撤销道具（第 1 个道具按钮，中心约 56,808） ---------- */
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 56, y: 808 });
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 56, y: 808, button: 'left', clickCount: 1 });
    await sleep(60);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 56, y: 808, button: 'left', clickCount: 1 });
    await sleep(300);
    const undoState = await c.ev(`(() => { const s = window.__MINIGAME__.getState(); return { slot: s.slot.length, undo: s.props.undo, alive: s.items[${tile.id}].alive, remain: s.freeCount }; })()`);
    log(undoState.slot === 0 && undoState.undo === 0 && undoState.alive === true, '撤销道具：退回上一步、牌回棋盘', JSON.stringify(undoState));
  }

  /* ---------- 用生成解法整关点完 → 通关弹窗 ---------- */
  const win = await c.ev(`(async () => {
    const M = window.__MINIGAME__;
    const s = M.getState();
    // 已经点过一张，如果已经在槽里就从解法序列里跳过
    const order = s.board.order.slice();
    for (const id of order) {
      if (s.over) break;
      const it = s.items[id];
      if (it && it.alive) {
        M.onTileClick(id);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    await new Promise(r => setTimeout(r, 200));
    const o = M.getOverlay();
    return { over: s.over, kind: o && o.kind, stars: o && o.stars, reward: o && o.reward,
      roomDone: o && o.roomDone, roomIdx: o && o.roomIdx };
  })()`, true);
  log(win.over && win.kind === 'win', '按解法点完 → 通关', JSON.stringify(win));
  log(win.roomDone === 1 && win.roomIdx === 0, '通关弹窗带本房间进度（roomDone=1, roomIdx=0）', 'room ' + win.roomIdx + ' ' + win.roomDone + '/3');
  await shot(c, 'minigame-phase3-win.png');

  /* ---------- 安全区：模拟刘海屏 safeTop=44 / safeBottom=34 ---------- */
  const layoutBefore = await c.ev('window.__MINIGAME__.getLayout()');
  await c.ev('(function(){ var p = window.MiniGamePlatform; p.env.safeTop = 44; p.env.safeBottom = 34; window.__MINIGAME__.reapplyEnv(); })()');
  await c.ev('window.__MINIGAME__.startLevel(1)');
  await sleep(400);
  const layoutSafe = await c.ev('window.__MINIGAME__.getLayout()');
  log(layoutSafe.boardY === 152 && layoutSafe.boardH === 421,
    '安全区生效：safeTop=44 / safeBottom=34 时棋盘整体下移、让出底部',
    'before ' + layoutBefore.boardY + '/' + layoutBefore.boardH + ' → ' + layoutSafe.boardY + '/' + layoutSafe.boardH);
  await shot(c, 'minigame-phase5-safearea.png');

  /* ---------- 飞书反馈 #1：卡槽满失败 → 解锁弹窗「先不用」应退回地图 ---------- */
  await c.ev('window.__MINIGAME__.startLevel(1)');
  await sleep(300);
  const loseSetup = await c.ev(`(() => {
    const M = window.__MINIGAME__, s = M.getState();
    M.forceLose();   // 调试钩子：直接构造「卡槽满」失败态，专测弹窗导航
    return { n: s.slot.length, over: s.over, ov: M.getOverlay() && M.getOverlay().kind };
  })()`);
  log(loseSetup.over === true && loseSetup.ov === 'lose', '构造卡槽满失败态', JSON.stringify(loseSetup));
  await tap(c, 195, 379);   // 失败弹窗「看广告 · 扩充 1 格卡槽」
  const ovSlot = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovSlot && ovSlot.kind === 'slotAdOffer', '失败 → 解锁卡槽弹窗', ovSlot && ovSlot.kind);
  await tap(c, 195, 492);   // 「先不用」
  const afterNo = await c.ev('({ ov: window.__MINIGAME__.getOverlay(), screen: window.__MINIGAME__.getScreen() })');
  log(!afterNo.ov && afterNo.screen === 'map', '「先不用」→ 退出关卡回地图（不再留在失败关卡页）', JSON.stringify(afterNo));

  /* ---------- 飞书反馈 #6：30 关通关后三层小洋楼 ---------- */
  await c.ev("Store.state.unlocked = 30; for (let i = 1; i <= 30; i++) Store.state.stars[i] = 3; Store.save(); window.__MINIGAME__.go('map');");
  await sleep(250);
  await tap(c, 195, 792);   // 地图底部「查看我的小洋楼」（此时 safeBottom=34）
  const ovH = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovH && ovH.kind === 'house', '30 关全通 → 地图出现小洋楼入口', ovH && ovH.kind);
  await sleep(300);
  await shot(c, 'minigame-phase7-house.png');
  await tap(c, 88, 425);    // 2F 卧室窗户
  const ovH2 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovH2 && ovH2.kind === 'room3d' && ovH2.returnTo === 'house', '点洋楼窗户 → 进对应房间', ovH2 && ovH2.kind);
  await tap(c, 195, 649);   // 房间「关闭」→ 应回到洋楼
  const ovH3 = await c.ev('window.__MINIGAME__.getOverlay()');
  log(ovH3 && ovH3.kind === 'house', '房间关闭 → 回到小洋楼', ovH3 && ovH3.kind);
  await tap(c, 195, 695);   // 洋楼「关闭」
  const ovH4 = await c.ev('({ ov: window.__MINIGAME__.getOverlay(), screen: window.__MINIGAME__.getScreen() })');
  log(!ovH4.ov && ovH4.screen === 'map', '洋楼关闭 → 回地图', JSON.stringify(ovH4));

  c.ws.close(); proc.kill(); await sleep(300);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) { failed.forEach((f) => console.log('  ✗ ' + f.name)); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
