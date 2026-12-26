/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏主程序（Canvas 2D）
 * -------------------------------------------------------------------------
 * 当前状态（第 1~5 阶段已完成）：首页 / 地图 / 游戏三屏 + 弹窗（教程/设置/关于/协议/加时）+
 * 道具 + 补间动画 + 3D 房间 + 场景背景 + 音效 + 安全区；激励视频广告仍为占位。
 * ========================================================================= */
(function (global) {
  'use strict';

  function req(path) { return require(path); }

  var Platform, Engine, Levels, DATA, UI, Store, R3Canvas, Sound, Ads;
  if (typeof require === 'function') {
    Platform = req('./platform.js');
    Engine = req('./core/engine.js');
    Levels = req('./core/levels.js');
    DATA = req('./core/levels.data.js');
    UI = req('./ui.js');
    Store = req('./store.js');
    R3Canvas = req('./room3d-canvas.js');
    Sound = req('./sound.js');
    Ads = req('./ads.js');
  } else {
    Platform = global.MiniGamePlatform;
    Engine = global.Engine;
    Levels = global.Levels;
    DATA = global.LEVEL_DATA;
    UI = global.MiniGameUI;
    Store = global.Store;
    R3Canvas = global.Room3DCanvas;
    Sound = global.MiniGameSound;
    Ads = global.MiniGameAds;
  }

  // env / 尺寸在 start() 里再从 Platform.env 取：浏览器 dev 壳是按 <script> 顺序加载的，
  // 模块执行时可能还没 Platform.init()（抖音里 game.js 会先 init 再 require，本也没问题）。
  var env = null;
  var W = 390, H = 844, U = 1;           // 以 390 宽为基准的缩放
  var K_TILE = 0.98;                     // 卡片占格子的比例（与 H5 一致）
  var SLOT_FREE = Levels.SLOT_FREE;      // 7
  var SLOT_TOTAL = Levels.SLOT_TOTAL;    // 9
  var COIN_PER_STAR = 12;

  /* 用户协议正文（与 H5 版 showTerms 一字不差） */
  var TERMS_BLOCKS = [
    { t: 'note', s: '最近更新：2026 年 11 月' },
    { t: 'h', s: '1. 协议的接受' },
    { t: 'p', s: '本协议是您与本游戏之间关于使用「房间物品碰碰碰」（以下简称"本游戏"）所订立的协议。您开始游玩、点击同意或继续使用本游戏，即视为已阅读并同意本协议全部内容。' },
    { t: 'h', s: '2. 游戏服务' },
    { t: 'p', s: '本游戏为单机休闲游戏，无需注册账号，不收集您的个人身份信息。游戏进度、星级、金币等数据仅保存在您的设备本地，卸载或清除浏览器数据后将无法恢复。' },
    { t: 'h', s: '3. 虚拟物品与广告' },
    { t: 'p', s: '游戏内的金币、道具、卡槽解锁等均为游戏内虚拟内容，不具有现实货币价值。本游戏通过激励视频广告提供部分增益（如卡槽扩容、道具补充）。广告均为用户主动选择观看，不设置强制观看或诱导点击。' },
    { t: 'h', s: '4. AI 辅助生成内容说明' },
    { t: 'p', s: '4.1 本游戏的部分美术素材（包括房间场景插画、图标等）由人工智能技术辅助生成，并已由人工进行筛选、审核与修改，确保内容健康、无侵权、符合相关法律法规要求。' },
    { t: 'p', s: '4.2 依据《互联网信息服务深度合成管理规定》《生成式人工智能服务管理暂行办法》等规定，本游戏对所涉及的 AI 辅助生成内容作出明确标识，您可在游戏内「设置 — 关于本游戏」页面查看相关说明。' },
    { t: 'p', s: '4.3 本游戏不使用 AI 技术生成或合成任何真实人物的肖像、声音或身份信息，不涉及深度合成人物形象。' },
    { t: 'p', s: '4.4 游戏的核心玩法逻辑、关卡生成算法、数值难度体系均为人工设计与实现，AI 仅辅助部分视觉素材的生产。' },
    { t: 'p', s: '4.5 如您认为游戏内任何内容侵犯了您的合法权益，可通过下方联系方式反馈，我们将在核实后及时处理。' },
    { t: 'h', s: '5. 用户行为规范' },
    { t: 'p', s: '您承诺不利用本游戏从事任何违法违规活动，不通过技术手段破解、篡改游戏数据，不以任何方式干扰游戏正常运行。' },
    { t: 'h', s: '6. 知识产权' },
    { t: 'p', s: '本游戏的程序代码、玩法设计、关卡结构、界面设计及美术素材的知识产权归开发者所有。未经书面许可，不得复制、传播、反编译或用于商业用途。' },
    { t: 'h', s: '7. 免责声明' },
    { t: 'p', s: '本游戏按"现状"提供。因设备故障、系统升级、浏览器限制等不可抗力导致的进度丢失或服务中断，我们不承担赔偿责任，但会尽力提供技术支持。' },
    { t: 'h', s: '8. 未成年人保护' },
    { t: 'p', s: '未成年人应在监护人指导下使用本游戏，合理安排游戏时间。本游戏不含内购，不诱导消费。' },
    { t: 'h', s: '9. 协议变更' },
    { t: 'p', s: '我们可能根据法律法规或业务调整更新本协议，更新后将在游戏内公示。继续使用即视为接受变更后的协议。' },
    { t: 'h', s: '10. 联系方式' },
    { t: 'p', s: '如对本协议有任何疑问，或需反馈内容问题，请通过游戏发布平台的反馈渠道联系我们。' }
  ];

  /* ---------------- 图片资源：场景背景 / 物品图标（异步加载缓存） ---------------- */

  var sceneImgCache = {};
  var itemImgCache = {};

  function assetUrl(rel) {
    return (Platform.isShim ? '/minigame/' : '') + rel;
  }

  function getSceneImg(key) {
    if (sceneImgCache[key]) return sceneImgCache[key];
    var e = sceneImgCache[key] = { img: null, loaded: false, failed: false };
    Platform.loadImage(assetUrl('assets/scenes/' + key + '.jpg')).then(function (img) {
      e.img = img; e.loaded = true;
    }).catch(function () { e.failed = true; });
    return e;
  }

  function getItemImg(roomKey, idx) {
    var ck = roomKey + '-' + idx;
    if (itemImgCache[ck]) return itemImgCache[ck];
    var e = itemImgCache[ck] = { img: null, loaded: false, failed: false };
    Platform.loadImage(assetUrl('assets/items/' + ck + '.png')).then(function (img) {
      e.img = img; e.loaded = true;
    }).catch(function () { e.failed = true; });
    return e;
  }

  var HEAD_H = 52, HUD_H = 52, BOTTOM_H = 237;
  var BOARD_X = 3, BOARD_W = 384;
  var BOARD_Y = 108;                     // HEAD_H + HUD_H + 4
  var BOARD_H = 497;

  var screen = 'home';
  var overlay = null;                    // 结算弹窗 {kind:'win'|'lose',...}
  var toastMsg = '', toastUntil = 0;
  var timeDeadline = 0, timePaused = false;
  var lastTimeShown = -1;
  var fx = [];             // 飞入卡槽 / 消除火花 等动画
  var hintUntil = 0;       // 提示高亮到期时间
  var pendingTutorial = 0; // 开局后延迟弹教程的时间戳
  var menuRectChecked = 0; // 上次查询「胶囊」按钮矩形的时间
  var pinchActive = false; // 双指捏合进行中（抑制单指旋转）
  var pinch0 = null;

  var state = {
    level: 1, h: 0.4, board: null, cfg: null,
    items: [], slot: [], freeCount: 0, history: [],
    props: { undo: 1, remove: 1, shuffle: 1, hint: 1 },
    combo: 0, maxCombo: 0, over: false, busy: false,
    startedAt: 0, layout: null, hintId: -1,
    slotUnlockedCount: 0,
    timeLimit: 60, timeLeft: 60, timeBonus: 0, timeUp: false, loseReason: ''
  };

  /* ---------------- 小工具 ---------------- */

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function roomOfLevel(lv) { return Engine.ROOMS[Levels.roomOf(lv)]; }
  function levelData(lv) {
    var arr = DATA || [];
    var row = arr[Math.max(0, Math.min(arr.length - 1, lv - 1))];
    return row || { level: lv, h: 0.5, target: 0.3, measured: 0.3 };
  }
  function toast(msg) { toastMsg = msg; toastUntil = Date.now() + 1500; }

  /** 震动反馈（设置里可关）：tt.vibrateShort */
  function haptic() {
    if (Store.state.haptic === false) return;
    try { Platform.vibrate(); } catch (e) {}
  }

  function go(s) {
    screen = s;
    overlay = null;
    if (s !== 'game') { /* 计时器自然停止：tickTimer 只在 game 里跑 */ }
  }

  function slotCapacity() { return SLOT_FREE + state.slotUnlockedCount; }

  function estimateAspect() {
    // 与 H5 的 estimateBoardAspect 同一条公式（见 js/app.js 注释）
    var appW = Math.min(460, W);
    var appH = Math.min(940, H);
    var bw = appW - 6;
    var bh = Math.max(260, appH - 345);
    return bw / bh;
  }

  /* ---------------- 棋盘取景（和 H5 的 boardFrame/layoutBoard 一致） ---------------- */

  var FRAME_CACHE = {};

  function boardFrame(aspect) {
    var key = aspect.toFixed(3);
    if (FRAME_CACHE[key]) return FRAME_CACHE[key];
    var maxCols = 3, maxRows = 3, jitter = 0.08;
    for (var lv = 1; lv <= Levels.TOTAL_LEVELS; lv++) {
      var row = levelData(lv);
      var area = 30;
      try {
        var cfg = Levels.levelConfig(lv, row.h);
        area = Math.ceil(cfg.areaF);
        jitter = Math.max(jitter, cfg.jitter || 0);
      } catch (e) {}
      var g = Levels.fitGrid(Math.max(16, area), aspect);
      if (g.cols > maxCols) maxCols = g.cols;
      if (g.rows > maxRows) maxRows = g.rows;
    }
    var frame = {
      spanX: maxCols - 1 + jitter * 2 + K_TILE,
      spanY: maxRows - 1 + jitter * 2 + K_TILE,
      cols: maxCols, rows: maxRows, k: K_TILE
    };
    FRAME_CACHE[key] = frame;
    return frame;
  }

  function computeLayout() {
    var items = state.items;
    if (!items.length) { state.layout = null; return; }
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.x < minX) minX = it.x; if (it.x > maxX) maxX = it.x;
      if (it.y < minY) minY = it.y; if (it.y > maxY) maxY = it.y;
    }
    var frame = boardFrame(estimateAspect());
    var cell = Math.max(24, Math.min(
      (BOARD_W - 8) / frame.spanX,
      (BOARD_H - 8) / frame.spanY
    ));
    var spanX = maxX - minX + K_TILE;
    var spanY = maxY - minY + K_TILE;
    state.layout = {
      cell: cell, k: K_TILE, size: cell * K_TILE,
      ox: (BOARD_W - spanX * cell) / 2 - minX * cell,
      oy: (BOARD_H - spanY * cell) / 2 - minY * cell,
      boardY: BOARD_Y, boardH: BOARD_H
    };
    // 画牌顺序：z 从小到大
    var order = [];
    for (var j = 0; j < items.length; j++) order.push(j);
    order.sort(function (a, b) { return items[a].z - items[b].z; });
    state._order = order;
  }

  /* ---------------- 入场 / 开局 ---------------- */

  function startLevel(level) {
    level = clamp(level | 0, 1, Levels.TOTAL_LEVELS);
    if (level > Store.state.unlocked) { toast('先通过前面的关卡'); return; }
    overlay = null;
    var row = levelData(level);
    var seed = (Engine.hash2(level, (Math.random() * 1e9) | 0) >>> 0) || 1;
    var rnd = Engine.mulberry32(seed);
    var aspect = estimateAspect();
    var cfg = Levels.realizeConfig(Levels.levelConfig(level, row.h), rnd, aspect);
    var board = null;
    try { board = Engine.buildBoardStable(cfg, seed); } catch (e) { toast('生成失败，请再试一次'); return; }
    if (!board) { toast('生成失败，请再试一次'); return; }

    state.level = level;
    state.h = row.h;
    // 预加载本房间的场景背景 + 9 个物品图标
    var preRoom = roomOfLevel(level);
    getSceneImg(preRoom.key);
    for (var pi = 0; pi < preRoom.items.length; pi++) getItemImg(preRoom.key, pi);
    state.cfg = cfg;
    state.board = board;
    state.items = board.tiles.map(function (t, id) {
      return { id: id, type: t.type, x: t.x, y: t.y, z: t.z, alive: true };
    });
    state.slot = [];
    state.freeCount = board.tiles.length;
    state.history = [];
    state.props = { undo: 1, remove: 1, shuffle: 1, hint: 1 };
    state.combo = 0;
    state.maxCombo = 0;
    state.over = false;
    state.busy = false;
    state.hintId = -1;
    state.startedAt = Date.now();
    state.slotUnlockedCount = 0;
    state.timeLimit = Levels.timeLimit(level);
    state.timeLeft = state.timeLimit;
    state.timeBonus = 0;
    state.timeUp = false;
    state.loseReason = '';
    state.layout = null;

    computeLayout();

    Store.state.stats.plays++;
    Store.save();

    timePaused = false;
    timeDeadline = Date.now() + state.timeLeft * 1000;
    lastTimeShown = state.timeLeft;
    fx.length = 0;
    hintUntil = 0;
    pendingTutorial = (level === 1 && !Store.state.tutorialDone) ? Date.now() + 700 : 0;
    screen = 'game';
  }

  /* ---------------- 可点判定 / 点击 ---------------- */

  function isItemFree(id) {
    var item = state.items[id];
    if (!item || !item.alive) return false;
    var ups = state.board.blockedBy[id] || [];
    for (var k = 0; k < ups.length; k++) {
      if (state.items[ups[k]].alive) return false;
    }
    return true;
  }

  function pushHistory() {
    if (state.over) return;
    state.history.push({
      slot: state.slot.map(function (s) { return { id: s.id, type: s.type }; }),
      alive: state.items.map(function (it) { return it.alive; }),
      freeCount: state.freeCount
    });
    if (state.history.length > 60) state.history.shift();
  }

  function onTileClick(id) {
    if (state.busy || state.over || overlay) return;
    var item = state.items[id];
    if (!item || !item.alive) return;
    if (!isItemFree(id)) { toast('上面还有东西压着'); return; }
    if (state.slot.length >= slotCapacity()) return;

    Sound.tap();
    haptic();
    pushHistory();
    state.hintId = -1;
    item.alive = false;
    state.freeCount--;
    state.slot.push({ id: id, type: item.type });

    // 飞入卡槽的幽灵卡片（Canvas 版补间动画）
    var L = state.layout;
    if (L) {
      var tc = slotCenter(state.slot.length - 1);
      if (tc) {
        Sound.drop();
        spawnFly(
          BOARD_X + L.ox + item.x * L.cell + L.size / 2,
          BOARD_Y + L.oy + item.y * L.cell + L.size / 2, L.size,
          tc.x, tc.y, tc.size, tileColor(item.type)
        );
      }
    }
    resolveSlot();
  }

  function resolveSlot() {
    if (state.over) return;
    var counts = {};
    for (var i = 0; i < state.slot.length; i++) {
      var t = state.slot[i].type;
      counts[t] = (counts[t] || 0) + 1;
    }
    var tripleType = -1;
    for (var k in counts) if (counts[k] >= 3) { tripleType = Number(k); break; }

    if (tripleType < 0) {
      state.combo = 0;
      if (state.slot.length === slotCapacity() - 1) Sound.warn();
      checkGameState();
      return;
    }

    var idxs = [];
    state.slot.forEach(function (s, i) { if (s.type === tripleType) idxs.push(i); });
    var removeIdx = idxs.slice(0, 3);
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    Sound.match(state.combo);
    haptic();
    removeIdx.forEach(function (i) {
      var sc = slotCenter(i);
      if (sc) spawnBurst(sc.x, sc.y, tileColor(tripleType));
    });
    var set = {};
    removeIdx.forEach(function (i) { set[i] = true; });
    state.slot = state.slot.filter(function (_, i) { return !set[i]; });
    // 连锁（理论上一次只消一组，保留扩展位，和 H5 一致）
    checkGameState();
  }

  function checkGameState() {
    if (state.over) return;
    var remain = 0;
    for (var i = 0; i < state.items.length; i++) if (state.items[i].alive) remain++;
    var cap = slotCapacity();
    if (remain === 0 && state.slot.length === 0) { winLevel(); return; }
    if (state.slot.length >= cap) { loseLevel('卡槽满了', 'slot'); return; }
    if (remain === 0 && state.slot.length > 0) loseLevel('没有可拿的物品了', 'slot');
  }

  /* ---------------- 道具（与 H5 同一套逻辑） ---------------- */

  function consume(kind) { state.props[kind] = Math.max(0, state.props[kind] - 1); }

  function useProp(kind) {
    if (state.busy || state.over || overlay) return;
    if (state.props[kind] <= 0) { openPropAdOffer(kind); return; }
    if (kind === 'undo') return doUndo();
    if (kind === 'remove') return doRemove();
    if (kind === 'shuffle') return doShuffle();
    if (kind === 'hint') return doHint();
  }

  function doUndo() {
    if (!state.history.length) { toast('没有可撤销的操作'); return; }
    consume('undo');
    Sound.click();
    var snap = state.history.pop();
    for (var i = 0; i < state.items.length; i++) state.items[i].alive = snap.alive[i];
    state.slot = snap.slot;
    state.freeCount = snap.freeCount;
    state.combo = 0;
    state.hintId = -1;
    toast('退回上一步');
  }

  function doRemove() {
    if (!state.slot.length) { toast('卡槽是空的'); return; }
    consume('remove');
    Sound.unlockSlot();
    pushHistory();
    var n = Math.min(3, state.slot.length);
    for (var k = 0; k < n; k++) {
      var entry = state.slot.pop();
      var item = state.items[entry.id];
      if (item) item.alive = true;
    }
    state.freeCount += n;
    state.combo = 0;
    state.hintId = -1;
    toast('取回 ' + n + ' 件物品');
  }

  function doShuffle() {
    var aliveMask = new Uint8Array(state.items.length);
    var aliveCount = 0;
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i].alive) { aliveMask[i] = 1; aliveCount++; }
    }
    if (aliveCount < 3) { toast('没有可洗的物品'); return; }
    var newTypes = Engine.regenerateTypesStable(state.board, aliveMask, state.cfg.types, Math.random);
    if (!newTypes) { toast('这次洗不动，再试一次'); return; }
    consume('shuffle');
    Sound.click();
    pushHistory();
    for (var j = 0; j < state.items.length; j++) {
      if (newTypes[j] >= 0) state.items[j].type = newTypes[j];
    }
    state.combo = 0;
    state.hintId = -1;
    toast('已重新摆放');
    checkGameState();
  }

  function doHint() {
    var aliveIds = [];
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i].alive && isItemFree(i)) aliveIds.push(i);
    }
    if (!aliveIds.length) { toast('没有可点的物品了'); return; }
    consume('hint');
    Sound.click();

    var cap = slotCapacity();
    var counts = {};
    for (var s = 0; s < state.slot.length; s++) {
      var tt = state.slot[s].type;
      counts[tt] = (counts[tt] || 0) + 1;
    }
    var pick = -1, bestScore = -Infinity;
    for (var k = 0; k < aliveIds.length; k++) {
      var id = aliveIds[k];
      var t = state.items[id].type;
      var c = counts[t] || 0;
      var score = c * 100;
      if (c === 0 && state.slot.length >= cap - 1) score -= 500;
      var downs = state.board.covers[id] || [];
      for (var d = 0; d < downs.length; d++) {
        var dn = state.items[downs[d]];
        if (dn.alive && (counts[dn.type] || 0) > 0) score += 10;
      }
      if (score > bestScore) { bestScore = score; pick = id; }
    }
    state.hintId = pick;
    hintUntil = Date.now() + 2400;
    toast('试试高亮的这件');
  }

  /* ---------------- 胜负 ---------------- */

  function winLevel() {
    state.over = true;
    state.busy = false;
    var level = state.level;
    var secs = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));
    var cap = slotCapacity();
    var freeSlot = cap - state.slot.length;
    var stars = 1;
    if (state.maxCombo >= 3 && secs < 240) stars = 3;
    else if (freeSlot >= 3 && secs < 400) stars = 2;
    stars = clamp(stars, 1, 3);
    var reward = stars * COIN_PER_STAR + (state.maxCombo >= 3 ? 10 : 0);
    Sound.win();
    haptic();
    var rec = Store.recordWin(level, stars, reward);
    var winRoomIdx = Levels.roomOf(level);
    var winRoomDone = roomClearedCount(winRoomIdx);
    overlay = {
      kind: 'win', level: level, stars: stars, reward: reward, secs: secs,
      maxCombo: state.maxCombo, isNewBest: rec.isNewBest,
      roomIdx: winRoomIdx, roomDone: winRoomDone,
      isLast: level >= Levels.TOTAL_LEVELS,
      nextLevel: Math.min(Levels.TOTAL_LEVELS, level + 1)
    };
  }

  function loseLevel(reason, cause) {
    if (state.over) return;
    state.over = true;
    state.busy = false;
    state.loseReason = cause || 'slot';
    Sound.lose();
    haptic();
    Store.recordLose(state.maxCombo);
    var remain = 0;
    for (var i = 0; i < state.items.length; i++) if (state.items[i].alive) remain++;
    overlay = {
      kind: 'lose', reason: reason, cause: state.loseReason,
      remain: remain, isTimeout: state.loseReason === 'time'
    };
  }

  /* ---------------- 计时 ---------------- */

  function tickTimer() {
    if (screen !== 'game' || state.over || overlay || timePaused) return;
    var leftMs = timeDeadline - Date.now();
    var whole = Math.ceil(leftMs / 1000);
    if (whole < 0) whole = 0;
    if (whole !== state.timeLeft) state.timeLeft = whole;
    if (leftMs <= 0 && !state.timeUp) {
      state.timeUp = true;
      state.timeLeft = 0;
      loseLevel('时间到了', 'time');
    }
  }

  /** 暂停倒计时（打开弹窗时冻住，不白扣时间）—— 与 H5 的 pauseTimer 同义 */
  function pauseTimer() {
    if (timePaused) return;
    state.timeLeft = Math.max(0, Math.ceil((timeDeadline - Date.now()) / 1000));
    timePaused = true;
  }

  function resumeTimer() {
    if (!timePaused) return;
    timePaused = false;
    if (state.over || state.timeUp) return;
    timeDeadline = Date.now() + state.timeLeft * 1000;
  }

  function addTime(seconds) {
    if (seconds <= 0) return 0;
    var wasUp = state.timeUp || (state.over && state.loseReason === 'time');
    state.timeLeft += seconds;
    state.timeBonus += seconds;
    if (wasUp) {
      // 时间已耗尽：从现在起按新的剩余秒数重新计时
      state.timeUp = false;
      timeDeadline = Date.now() + state.timeLeft * 1000;
      timePaused = false;
    } else {
      timeDeadline += seconds * 1000;
    }
    if (state.over && state.loseReason === 'time') {
      state.over = false;
      state.loseReason = '';
      overlay = null;
    }
    return seconds;
  }

  /* ==================== 绘制：首页 ==================== */

  function drawHome() {
    ctxBg('#fff7ec');

    // 顶部小标
    UI.text('堆叠三消 · 30 关', W / 2, 40 * U + env.safeTop, { size: 12, weight: 700, align: 'center', color: '#b4815a' });

    // 标题
    UI.text('房间物品', W / 2, 92 + env.safeTop, { size: 32, weight: 900, align: 'center', color: '#47311f' });
    UI.text('碰碰碰', W / 2, 132 + env.safeTop, { size: 32, weight: 900, align: 'center', color: '#d9652f' });
    UI.text('把乱糟糟的房间，一件件收拾干净', W / 2, 168 + env.safeTop, { size: 13, align: 'center', color: '#8b7159' });

    // 5 个装饰小牌
    var art = ['🧸', '📚', '🪴', '☕', '🕯️'];
    var artBg = ['#ffd9e6', '#d7ecff', '#e3f7d9', '#fff0bf', '#e8dcff'];
    var aw = 40, ag = 8, total = art.length * aw + (art.length - 1) * ag;
    var ax = (W - total) / 2, ay = 195 + env.safeTop;
    for (var i = 0; i < art.length; i++) {
      var x = ax + i * (aw + ag);
      UI.fillRoundRectShadow(x, ay, aw, aw, 10, artBg[i], { blur: 6, y: 3 });
      UI.text(art[i], x + aw / 2, ay + aw / 2 + 1, { size: 24, align: 'center' });
    }

    // 按钮
    var hasProgress = Store.state.unlocked > 1 || Store.clearedCount > 0;
    var playLabel = hasProgress ? ('继续第 ' + Store.state.unlocked + ' 关') : '开始收拾';
    var bw = 200, bh = 52;
    UI.button('home-play', (W - bw) / 2, 268 + env.safeTop, bw, bh, playLabel, function () {
      go('map');
    }, {
      fill: UI.linearGradient(0, 268, 0, 320, [[0, '#ffab7d'], [1, '#ff7d4d']]),
      color: '#fff', size: 19, weight: 900, radius: 16
    });

    UI.button('home-howto', (W - 140) / 2, 334 + env.safeTop, 140, 40, '怎么玩', function () {
      openTutorial();
    }, {
      fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 15, weight: 700, radius: 12
    });

    // 进度
    UI.text('已收拾 ' + Store.clearedCount + ' / 30 关 · ★ ' + Store.totalStars + ' · 🪙 ' + Store.state.coins,
      W / 2, 410 + env.safeTop, { size: 12, align: 'center', color: '#8b7159' });
    UI.text('进度保存在本机', W / 2, 430 + env.safeTop, { size: 11, align: 'center', color: '#b0a090' });

    // 设置按钮：抖音右上角有胶囊菜单，避让（没有胶囊时保持原位）
    var gearCx = W - 32, gearCy = 32 + env.safeTop;
    if (env.menuRect) gearCy = env.menuRect.bottom + 24;
    UI.text('⚙️', gearCx, gearCy, { size: 22, align: 'center' });
    UI.hit('home-settings', gearCx - 22, gearCy - 22, 44, 44, function () { openSettings(); });

    // ---- 适龄提示 + 健康游戏忠告（合规项，首页显著位置） ----
    var base = H - 158 * U - (env.safeBottom || 0);
    // 8+ 徽章
    UI.fillRoundRect(W / 2 - 130, base, 34, 26, 6, '#f4a259');
    UI.text('8+', W / 2 - 113, base + 14, { size: 13, weight: 800, color: '#fff', align: 'center' });
    UI.text('适龄提示：本游戏适合 8 岁以上用户', W / 2 - 88, base + 14, { size: 11.5, align: 'left', color: '#7a6a58' });

    UI.text('健康游戏忠告', W / 2, base + 44, { size: 11, weight: 800, align: 'center', color: '#7a6a58' });
    UI.paragraph('抵制不良游戏，拒绝盗版游戏。\n注意自我保护，谨防受骗上当。\n适度游戏益脑，沉迷游戏伤身。\n合理安排时间，享受健康生活。',
      W / 2 - 108, base + 54, 216, { size: 10, lineHeight: 14, align: 'center', color: '#8c7b69' });
    UI.text('著作权登记号：登记中', W / 2, H - 14 - (env.safeBottom || 0), { size: 9, align: 'center', color: '#b0a090' });
  }

  /* ==================== 绘制：地图 ==================== */

  function drawMap() {
    ctxBg('#f7f0e4');
    var st = env.safeTop || 0;
    var sb = env.safeBottom || 0;

    // 顶部栏
    UI.text('←', 26, 32 + st, { size: 24, weight: 800, color: '#47311f', align: 'center' });
    UI.hit('map-back', 4, 8 + st, 48, 48, function () { go('home'); });
    UI.text('选择房间', W / 2, 26 + st, { size: 17, weight: 900, align: 'center', color: '#47311f' });
    // 副标题 + 金币放同一行（金币右对齐且下移到胶囊下方，避免与标题/胶囊重叠，飞书反馈 #3）
    UI.text('已收拾 ' + Store.clearedCount + ' / 30 · ★ ' + Store.totalStars, W / 2 - 24, 48 + st, { size: 11, align: 'center', color: '#8b7159' });
    UI.text('🪙 ' + Store.state.coins, W - 18, 48 + st, { size: 11, weight: 700, align: 'right', color: '#8b7159' });

    // ---- 按房间分组：10 个房间卡片（2 列 × 5 行），每卡片内 3 个关卡（飞书反馈 #4） ----
    var gx = 16, gy = 66 + st;
    var gapX = 10, gapY = 8, rows = 5;
    var cw = (W - 32 - gapX) / 2;
    var availH = H - gy - sb - 40;
    var ch = Math.min(118, (availH - (rows - 1) * gapY) / rows);
    for (var ri = 0; ri < Engine.ROOMS.length; ri++) {
      var rcol = ri % 2, rrow = Math.floor(ri / 2);
      var x = gx + rcol * (cw + gapX), y = gy + rrow * (ch + gapY);
      var rm = Engine.ROOMS[ri];
      var done = roomClearedCount(ri);
      var accessible = Store.state.unlocked > ri * 3;

      UI.fillRoundRect(x, y, cw, ch, 12, accessible ? '#fffaf2' : '#efe7db');
      UI.strokeRoundRect(x + 0.5, y + 0.5, cw - 1, ch - 1, 12, accessible ? '#e8d7c4' : '#d8cdbf', 1.2);

      // 房间名行：点名字看 3D 房间
      UI.text(rm.icon + ' ' + rm.name, x + 10, y + 17, { size: 12.5, weight: 800, color: '#47311f' });
      UI.text(done + '/3' + (done >= 3 ? ' 🏆' : ''), x + cw - 10, y + 17,
        { size: 10.5, align: 'right', weight: 700, color: done >= 3 ? '#d9652f' : '#8b7159' });
      (function (ri) {
        UI.hit('map-room-' + ri, x, y, cw, 30, function () { openRoom3D(ri); });
      })(ri);

      // 3 个关卡按钮
      var chipW = (cw - 20 - 12) / 3;
      var chipH = Math.min(44, ch - 56);
      var chipY = y + ch - chipH - 10;
      for (var k = 0; k < 3; k++) {
        var lv = ri * 3 + 1 + k;
        var cx = x + 10 + k * (chipW + 6);
        var unlocked = lv <= Store.state.unlocked;
        var stars = Store.state.stars[lv] || 0;
        UI.fillRoundRect(cx, chipY, chipW, chipH, 8, unlocked ? '#fff3e3' : '#e5dccf');
        if (unlocked) {
          UI.text(String(lv), cx + chipW / 2, chipY + chipH * 0.32, { size: 13, weight: 800, align: 'center', color: '#47311f' });
          var ss = '';
          for (var s2 = 0; s2 < 3; s2++) ss += (s2 < stars ? '★' : '☆');
          UI.text(ss, cx + chipW / 2, chipY + chipH * 0.74, { size: 8.5, align: 'center', color: stars ? '#e8a33c' : '#c4b6a4' });
          (function (lv) {
            UI.hit('map-lv-' + lv, cx, chipY, chipW, chipH, function () { startLevel(lv); });
          })(lv);
        } else {
          UI.text('🔒', cx + chipW / 2, chipY + chipH / 2, { size: 12, align: 'center' });
        }
      }
    }

    if (Store.clearedCount >= 30) {
      UI.button('map-house', (W - 230) / 2, H - sb - 32, 230, 28, '🏠 查看我的小洋楼', function () { openHouse(); },
        { fill: UI.linearGradient(0, H - sb - 32, 0, H - sb - 4, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 13, weight: 800, radius: 14 });
    } else {
      UI.text('通过当前关卡解锁下一关 · 每 3 关一个房间', W / 2, H - 18 - sb, { size: 10.5, align: 'center', color: '#a99986' });
    }
  }

  function ctxBg(color) {
    var ctx = UI.ctx;
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /* ---------------- 卡槽几何 / 飞入与消除动画 ---------------- */

  function slotGeom() {
    var slotSize = (W - 56) / 5;
    var trayX = 14, trayY = H - BOTTOM_H + 22 - (env.safeBottom || 0);
    return { slotSize: slotSize, trayX: trayX, trayY: trayY, trayW: W - 28, trayH: slotSize * 2 + 16 };
  }

  /** 第 i 个卡槽格子的中心坐标（给飞入动画/消除火花用） */
  function slotCenter(i) {
    if (i < 0 || i >= SLOT_TOTAL) return null;
    var g = slotGeom();
    var col = i % 5, row = Math.floor(i / 5);
    var x = g.trayX + 6 + col * (g.slotSize + 4) + g.slotSize / 2;
    var y = g.trayY + 6 + row * (g.slotSize + 4) + g.slotSize / 2;
    return { x: x, y: y, size: g.slotSize - 4 };
  }

  function spawnFly(x0, y0, s0, x1, y1, s1, pal) {
    fx.push({ kind: 'fly', t0: Date.now(), dur: 300, x0: x0, y0: y0, s0: s0, x1: x1, y1: y1, s1: s1, pal: pal });
  }

  function spawnBurst(cx, cy, pal) {
    var dots = [];
    for (var i = 0; i < 6; i++) {
      var a = Math.PI * 2 * i / 6 + Math.random() * 0.5;
      var dist = 22 + Math.random() * 18;
      dots.push({ dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, r: 2 + Math.random() * 2 });
    }
    fx.push({ kind: 'spark', t0: Date.now(), dur: 420, cx: cx, cy: cy, dots: dots, pal: pal });
  }

  function drawFx() {
    if (!fx.length) return;
    var ctx = UI.ctx;
    var now = Date.now();
    for (var i = fx.length - 1; i >= 0; i--) {
      var e = fx[i];
      var t = (now - e.t0) / e.dur;
      if (t >= 1) { fx.splice(i, 1); continue; }
      if (e.kind === 'fly') {
        var p = 1 - Math.pow(1 - t, 3);
        var cx = e.x0 + (e.x1 - e.x0) * p;
        var cy = e.y0 + (e.y1 - e.y0) * p;
        var s = e.s0 + (e.s1 - e.s0) * p;
        var rr = s * 0.16;
        ctx.save();
        ctx.globalAlpha = 1 - Math.pow(t, 3) * 0.45;
        UI.fillRoundRect(cx - s / 2, cy - s / 2, s, s, rr, e.pal.color);
        UI.roundRectPath(ctx, cx - s / 2, cy - s / 2, s, s, rr);
        ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke();
        UI.text(e.pal.icon, cx, cy + 1, { size: Math.max(8, s * 0.55), align: 'center' });
        ctx.restore();
      } else if (e.kind === 'spark') {
        for (var j = 0; j < e.dots.length; j++) {
          var d = e.dots[j];
          var dx = e.cx + d.dx * t, dy = e.cy + d.dy * t + t * t * 26;
          ctx.save();
          ctx.globalAlpha = 1 - t;
          ctx.fillStyle = e.pal.color;
          ctx.beginPath(); ctx.arc(dx, dy, d.r, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  function tileColor(type) {
    var room = roomOfLevel(state.level);
    var p = room.items[type % room.items.length];
    return p;
  }

  function drawTile(it, x, y, size, free) {
    var room = roomOfLevel(state.level);
    var idx = it.type % room.items.length;
    var p = room.items[idx];
    var e = getItemImg(room.key, idx);
    var r = size * 0.16;
    var ctx = UI.ctx;
    ctx.save();
    if (free) { ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = 6; }
    if (e.loaded && e.img) {
      ctx.drawImage(e.img, x, y, size, size);
    } else {
      UI.fillRoundRect(x, y, size, size, r, p.color);
      UI.roundRectPath(ctx, x, y, size, size, r);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = free ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.40)';
      ctx.stroke();
      UI.text(p.icon, x + size / 2, y + size / 2 + 1, { size: Math.max(10, size * 0.62), align: 'center' });
    }
    ctx.restore();
    if (!free) {
      UI.fillRoundRect(x, y, size, size, r, 'rgba(58,38,20,0.28)');
    }
  }

  /** 游戏页背景：房间场景 JPG（cover） + 顶部/底部柔白蒙层（同 H5 的 .scene-veil） */
  function drawSceneBg(room) {
    var ctx = UI.ctx;
    var e = getSceneImg(room.key);
    if (e.loaded && e.img) {
      var iw = e.img.width || 540, ih = e.img.height || 1125;
      var s = Math.max(W / iw, H / ih);
      var dw = iw * s, dh = ih * s;
      ctx.drawImage(e.img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      var g1 = ctx.createLinearGradient(0, 0, 0, H * 0.28);
      g1.addColorStop(0, 'rgba(255,253,248,0.94)');
      g1.addColorStop(0.45, 'rgba(255,253,248,0.72)');
      g1.addColorStop(1, 'rgba(255,253,248,0)');
      ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H * 0.28);
      var g2 = ctx.createLinearGradient(0, H * 0.8, 0, H);
      g2.addColorStop(0, 'rgba(255,253,248,0)');
      g2.addColorStop(1, 'rgba(255,253,248,0.7)');
      ctx.fillStyle = g2; ctx.fillRect(0, H * 0.8, W, H * 0.2);
    } else {
      ctxBg('#f4ecff');
    }
  }

  function drawGame(active) {
    var ctx = UI.ctx;
    var room = roomOfLevel(state.level);
    drawSceneBg(room);
    var st = env.safeTop || 0;
    var sb = env.safeBottom || 0;
    // ----- 顶部栏 -----
    UI.text('←', 26, 26 + st, { size: 23, weight: 800, color: '#47311f', align: 'center' });
    if (active) UI.hit('g-back', 4, 4 + st, 48, 44, function () { go('map'); });

    UI.text('第 ' + state.level + ' 关', W / 2, 20 + st, { size: 17, weight: 900, align: 'center', color: '#47311f' });
    UI.text(room.icon + ' ' + room.name, W / 2, 38 + st, { size: 11, align: 'center', color: '#8b7159' });

    // ----- HUD -----
    var remain = 0;
    for (var i = 0; i < state.items.length; i++) if (state.items[i].alive) remain++;
    UI.text('还剩 ' + remain + ' 件 · 槽内 ' + state.slot.length, 14, 78 + st, { size: 12, color: '#5e4a3a' });

    var totalT = Math.max(1, state.timeLimit + state.timeBonus);
    var ratio = state.timeLeft / totalT;
    var timeColor = ratio <= 0.2 ? '#c93a22' : (ratio <= 0.4 ? '#b87a11' : '#2f6b45');
    var mm = Math.floor(state.timeLeft / 60), ss = state.timeLeft % 60;
    UI.text(mm + ':' + (ss < 10 ? '0' + ss : ss), W / 2, 80 + st, { size: 34, weight: 900, align: 'center', color: timeColor });

    // 加时按钮
    UI.strokeRoundRect(W / 2 + 62, 68 + st, 26, 26, 13, '#7fa88f', 1.6);
    UI.text('+', W / 2 + 75, 81 + st, { size: 17, weight: 800, align: 'center', color: '#2f6b45' });
    if (active) UI.hit('g-time-add', W / 2 + 56, 62 + st, 38, 38, function () { openTimeOffer(); });

    if (state.combo >= 2) {
      UI.text('连消 ×' + state.combo, W - 14, 78 + st, { size: 11, weight: 800, align: 'right', color: '#d9652f' });
    }

    // ----- 棋盘 -----
    if (state.layout && state.items.length) {
      var L = state.layout;
      var order = state._order || [];
      for (var oi = 0; oi < order.length; oi++) {
        var id = order[oi];
        var it = state.items[id];
        if (!it.alive) continue;
        var x = BOARD_X + L.ox + it.x * L.cell;
        var y = BOARD_Y + L.oy + it.y * L.cell;
        var free = isItemFree(id);
        drawTile(it, x, y, L.size, free);
        if (state.hintId === id) {
          // 提示高亮：金色描边 + 轻微脉动
          var pulse = 1 + Math.sin(Date.now() / 180) * 0.5;
          UI.strokeRoundRect(x - 2, y - 2, L.size + 4, L.size + 4, L.size * 0.2, 'rgba(255,176,40,0.95)', 2.5 * pulse);
        }
        if (active) {
          (function (id, x, y) {
            UI.hit('tile-' + id, x, y, L.size, L.size, function () { onTileClick(id); });
          })(id, x, y);
        }
      }
    }

    // ----- 底部：卡槽 + 道具 -----
    var slotSize = (W - 56) / 5;           // 5 列
    var trayX = 14, trayY = H - BOTTOM_H + 22 - sb;
    var trayW = W - 28, trayH = slotSize * 2 + 16;

    UI.text('暂存卡槽 · 已放 ' + state.slot.length + '/' + slotCapacity(), trayX + 4, trayY - 12, { size: 10.5, weight: 800, color: '#8b6a4f' });

    var cap = slotCapacity();
    var left = cap - state.slot.length;
    var warn = left <= 0 ? '卡槽已满' : (left === 1 ? '只剩 1 格！' : (left === 2 ? '只剩 2 格' : ''));
    if (warn) UI.text(warn, W - 18, trayY - 12, { size: 10.5, weight: 800, align: 'right', color: left <= 1 ? '#e04b3a' : '#f0a020' });

    UI.fillRoundRect(trayX, trayY, trayW, trayH, 14, 'rgba(255,255,255,0.66)');
    UI.strokeRoundRect(trayX + 0.5, trayY + 0.5, trayW - 1, trayH - 1, 14, 'rgba(200,172,148,0.75)', 1.5);

    var firstLocked = SLOT_FREE + state.slotUnlockedCount;
    for (var si = 0; si < SLOT_TOTAL; si++) {
      var col = si % 5, row = Math.floor(si / 5);
      var sx = trayX + 6 + col * (slotSize + 4);
      var sy = trayY + 6 + row * (slotSize + 4);
      var isAd = si >= SLOT_FREE;
      var locked = isAd && si >= firstLocked;

      UI.fillRoundRect(sx, sy, slotSize, slotSize, 9, 'rgba(255,255,255,0.35)');
      UI.roundRectPath(ctx, sx + 0.5, sy + 0.5, slotSize - 1, slotSize - 1, 9);
      ctx.setLineDash([4, 3]); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(205,178,152,0.95)'; ctx.stroke(); ctx.setLineDash([]);

      if (locked) {
        UI.text(si === firstLocked ? '看广告' : '🔒', sx + slotSize / 2, sy + slotSize / 2,
          { size: si === firstLocked ? 10 : 14, align: 'center', color: '#b06a18', weight: 800 });
        if (active && si === firstLocked) UI.hit('slot-ad', sx, sy, slotSize, slotSize, function () { openSlotAdOffer(); });
        continue;
      }

      var entry = state.slot[si];
      if (entry) {
        var pp = tileColor(entry.type);
        var slotE = getItemImg(room.key, entry.type % room.items.length);
        if (slotE.loaded && slotE.img) {
          ctx.drawImage(slotE.img, sx + 2, sy + 2, slotSize - 4, slotSize - 4);
        } else {
          UI.fillRoundRect(sx + 2, sy + 2, slotSize - 4, slotSize - 4, 8, pp.color);
          UI.text(pp.icon, sx + slotSize / 2, sy + slotSize / 2 + 1, { size: Math.max(10, slotSize * 0.5), align: 'center' });
        }
      }
    }

    // 道具行
    var props = [
      ['undo', '↩️', '撤销'], ['remove', '📤', '移出'], ['shuffle', '🔀', '洗牌'], ['hint', '💡', '提示']
    ];
    var gap = 8, pw = (W - 28 - 3 * gap) / 4, ph = 46;
    var py = trayY + trayH + 6;
    for (var pi = 0; pi < props.length; pi++) {
      var kind = props[pi][0], ico = props[pi][1], lbl = props[pi][2];
      var bx = 14 + pi * (pw + gap);
      UI.fillRoundRect(bx, py, pw, ph, 11, 'rgba(255,255,255,0.82)');
      UI.strokeRoundRect(bx + .5, py + .5, pw - 1, ph - 1, 11, 'rgba(205,178,152,0.9)', 1.3);
      UI.text(ico, bx + pw / 2, py + 15, { size: 16, align: 'center' });
      UI.text(lbl, bx + pw / 2, py + 33, { size: 10.5, align: 'center', color: '#6b4a36' });
      // 次数角标
      UI.fillRoundRect(bx + pw - 18, py - 5, 20, 14, 7, '#ff7d4d');
      UI.text(String(state.props[kind]), bx + pw - 8, py + 2, { size: 9, weight: 800, align: 'center', color: '#fff' });
      if (active) {
        (function (kind) {
          UI.hit('prop-' + kind, bx, py, pw, ph, function () { useProp(kind); });
        })(kind);
      }
    }
  }

  /* ==================== 弹窗 ==================== */

  /* ---------------- 弹窗体系 ---------------- */

  var overlayPaused = false;
  var termsScroll = 0;
  var termsDrag = null;
  var timeOfferFromLose = null;

  /**
   * 打开一个弹窗。在游戏进行中打开弹窗会暂停倒计时（避免白扣时间），
   * 关闭时由 closeDialog 恢复。
   */
  function openDialog(o) {
    if (overlay) { overlay = o; return; }   // 弹窗内跳转（设置→关于→协议）：只换内容，不动计时
    overlay = o;
    if (screen === 'game' && !state.over && !timePaused) { pauseTimer(); overlayPaused = true; }
    else overlayPaused = false;
  }

  function closeDialog() {
    overlay = null;
    if (overlayPaused) { overlayPaused = false; resumeTimer(); }
  }

  function openTutorial() { openDialog({ kind: 'tutorial' }); }
  function openSettings() { openDialog({ kind: 'settings' }); }
  function openAbout() { openDialog({ kind: 'about' }); }
  function openTerms(returnTo) { termsScroll = 0; openDialog({ kind: 'terms', termsReturn: returnTo || 'settings' }); }
  function openTimeOffer() {
    if (overlay && overlay.kind === 'lose') timeOfferFromLose = overlay;
    openDialog({ kind: 'timeOffer' });
  }

  /** 某个房间 3 关里已点亮几件家具（与 H5 同义） */
  function roomClearedCount(roomIdx) {
    var n = 0;
    for (var i = 0; i < 3; i++) {
      var lv = roomIdx * 3 + 1 + i;
      if ((Store.state.stars[lv] || 0) > 0) n++;
    }
    return n;
  }

  /** 打开某个房间的 3D 展示（Canvas 自绘） */
  function openRoom3D(roomIdx, returnTo) {
    openDialog({ kind: 'room3d', room: roomIdx, yaw: -24, zoom: 1, cleared: roomClearedCount(roomIdx), drag: null, returnTo: returnTo || null });
  }

  /** 30 关全部通关后的「三层小洋楼」整合展示（飞书反馈 #6） */
  function openHouse() {
    openDialog({ kind: 'house' });
  }

  /* ---------------- 激励视频广告（真机 tt 激励视频 / dev 模拟广告） ---------------- */

  /** 统一广告入口：真机走 Ads（tt.createRewardedVideoAd），dev shim 走模拟广告弹窗 */
  function playRewardedAd(reason, onDone) {
    if (Platform.isShim) {
      openDialog({ kind: 'mockAd', t0: Date.now(), dur: 1200, onDone: onDone, reason: reason || '' });
      return;
    }
    Ads.show(reason, onDone);
  }

  /** 道具用完 → 看广告 +1 次 */
  function openPropAdOffer(kind) {
    openDialog({ kind: 'propAdOffer', prop: kind });
  }

  /** 点卡槽广告位 / 失败弹窗 → 看广告解锁一格卡槽（本局有效，最多 9 格） */
  function openSlotAdOffer() {
    if (slotCapacity() >= SLOT_TOTAL) { toast('卡槽已经全部解锁了'); return; }
    openDialog({ kind: 'slotAdOffer' });
  }

  /** 广告看完的奖励：本局卡槽 +1 格；失败态则复活继续 */
  function unlockSlotByAd() {
    if (slotCapacity() >= SLOT_TOTAL) return;
    state.slotUnlockedCount = Math.min(SLOT_TOTAL - SLOT_FREE, state.slotUnlockedCount + 1);
    Sound.unlockSlot();
    if (state.over && state.loseReason === 'slot') {
      state.over = false;
      state.loseReason = '';
      timePaused = false;
      timeDeadline = Date.now() + state.timeLeft * 1000;
      toast('已解锁一格卡槽，继续！');
    } else {
      toast('已解锁一格卡槽');
    }
    checkGameState();
  }

  /** 教程弹窗（首页「怎么玩」与第 1 关开局自动弹共用） */
  function drawTutorialDialog() {
    var ctx = UI.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(25,16,8,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    var dw = Math.min(W - 48, 330), dh = 340;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 20;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    UI.text('🧺', W / 2, dy + 42, { size: 38, align: 'center' });
    UI.text('怎么收拾', W / 2, dy + 82, { size: 22, weight: 900, align: 'center', color: '#47311f' });
    UI.paragraph(
      '• 点最上面能拿的物品，它会进到底部卡槽。\n' +
      '• 卡槽里凑够 3 个一样的，自动消除。\n' +
      '• 卡槽 9 格，默认开放 7 格，满了就失败。\n' +
      '• 道具能救急：撤销、移出、洗牌、提示。',
      dx + 24, dy + 108, dw - 48, { size: 13, lineHeight: 26, color: '#5a4636' }
    );
    UI.button('tutorial-ok', dx + 24, dy + 262, dw - 48, 46, '开始吧', function () {
      closeDialog();
      Store.state.tutorialDone = true;
      Store.save();
    }, {
      fill: UI.linearGradient(0, dy + 262, 0, dy + 308, [[0, '#ffab7d'], [1, '#ff7d4d']]),
      color: '#fff', size: 16, weight: 800
    });
  }

  /** 小开关（设置用）：胶囊 + 圆钮 at (cx, cy) */
  function drawSwitch(cx, cy, on) {
    var ctx = UI.ctx;
    UI.fillRoundRect(cx - 23, cy - 13, 46, 26, 13, on ? '#4aa96c' : '#cfc2b3');
    ctx.save();
    ctx.beginPath();
    ctx.arc(on ? cx + 10 : cx - 10, cy, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }

  function drawSettingsDialog() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 48, 330), dh = 470;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 10;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);
    UI.text('设置', W / 2, dy + 34, { size: 20, weight: 900, align: 'center', color: '#47311f' });

    var s = Store.state;
    var y1 = dy + 82, y2 = dy + 124;
    UI.text('音效', dx + 28, y1, { size: 15, color: '#47311f' });
    drawSwitch(dx + dw - 46, y1, s.sound);
    UI.hit('set-sound', dx + dw - 84, y1 - 22, 78, 44, function () { Store.state.sound = !Store.state.sound; Store.save(); Sound.setEnabled(Store.state.sound); });

    UI.text('震动反馈', dx + 28, y2, { size: 15, color: '#47311f' });
    drawSwitch(dx + dw - 46, y2, s.haptic);
    UI.hit('set-haptic', dx + dw - 84, y2 - 22, 78, 44, function () { Store.state.haptic = !Store.state.haptic; Store.save(); });

    // 合规入口
    UI.fillRoundRect(dx + 20, dy + 150, dw - 40, 86, 12, '#fff3e3');
    UI.strokeRoundRect(dx + 20, dy + 150, dw - 40, 86, 12, '#ecd9c0', 1.2);
    UI.text('ℹ️ 关于本游戏', dx + 34, dy + 178, { size: 13.5, color: '#47311f' });
    UI.text('›', dx + dw - 34, dy + 178, { size: 18, color: '#b09a86', align: 'right' });
    UI.text('📄 用户协议', dx + 34, dy + 212, { size: 13.5, color: '#47311f' });
    UI.text('›', dx + dw - 34, dy + 212, { size: 18, color: '#b09a86', align: 'right' });
    UI.hit('set-about', dx + 20, dy + 150, dw - 40, 43, function () { openAbout(); });
    UI.hit('set-terms', dx + 20, dy + 193, dw - 40, 43, function () { openTerms('settings'); });

    UI.paragraph('本游戏部分美术素材由 AI 辅助生成，已做人工审核与修改。',
      dx + 24, dy + 244, dw - 48, { size: 10.5, lineHeight: 16, color: '#8b7159' });

    UI.button('set-reset', dx + 24, dy + 286, dw - 48, 42, '清空进度', function () { openDialog({ kind: 'resetConfirm' }); },
      { fill: 'rgba(255,255,255,0.85)', color: '#c94d3f', border: '#e8c9bd', size: 14, weight: 700 });
    UI.button('set-close', dx + 24, dy + 338, dw - 48, 46, '关闭', function () { closeDialog(); },
      { fill: UI.linearGradient(0, dy + 338, 0, dy + 384, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 16, weight: 800 });
  }

  function drawAboutDialog() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 48, 330), dh = 500;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 10;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    UI.text('🧺', W / 2, dy + 46, { size: 38, align: 'center' });
    UI.text('房间物品碰碰碰', W / 2, dy + 92, { size: 20, weight: 900, align: 'center', color: '#47311f' });
    UI.text('版本 1.0.0', W / 2, dy + 118, { size: 11.5, align: 'center', color: '#8b7159' });

    var rows = [
      ['游戏类型', '堆叠三消 / 休闲益智'],
      ['关卡数量', '30 关 · 10 个房间'],
      ['数据存储', '仅保存在本机，不联网']
    ];
    for (var i = 0; i < rows.length; i++) {
      var ry = dy + 146 + i * 24;
      UI.text(rows[i][0], dx + 30, ry, { size: 12.5, color: '#8b7159' });
      UI.text(rows[i][1], dx + dw - 30, ry, { size: 12.5, color: '#47311f', align: 'right', weight: 700 });
    }

    UI.fillRoundRect(dx + 20, dy + 216, dw - 40, 164, 12, '#fff3e3');
    UI.strokeRoundRect(dx + 20, dy + 216, dw - 40, 164, 12, '#ecd9c0', 1.2);
    UI.text('🤖 AI 素材标识', dx + 32, dy + 240, { size: 13, weight: 800, color: '#47311f' });
    UI.paragraph('本游戏部分美术素材由 AI 辅助生成，已做人工审核与修改。',
      dx + 32, dy + 256, dw - 64, { size: 12, lineHeight: 18, color: '#5a4636' });
    UI.paragraph('所有 AI 辅助素材均经人工筛选、调整与二次绘制，不包含第三方受版权保护的内容。',
      dx + 32, dy + 300, dw - 64, { size: 10.5, lineHeight: 16, color: '#8b7159' });

    UI.button('about-terms', dx + 24, dy + 392, dw - 48, 42, '查看用户协议', function () { openTerms('about'); },
      { fill: UI.linearGradient(0, dy + 392, 0, dy + 434, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 14, weight: 800 });
    UI.button('about-back', dx + 24, dy + 440, dw - 48, 40, '返回设置', function () { openSettings(); },
      { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
  }

  function drawResetConfirm() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 64, 300), dh = 210;
    var dx = (W - dw) / 2, dy = (H - dh) / 2;
    UI.fillRoundRect(dx, dy, dw, dh, 20, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 20, '#ecd9c0', 1.5);
    UI.text('清空进度？', W / 2, dy + 40, { size: 18, weight: 900, align: 'center', color: '#47311f' });
    UI.text('所有关卡、星星、金币都会清零', W / 2, dy + 70, { size: 12, align: 'center', color: '#8b7159' });
    UI.button('reset-no', dx + 18, dy + 108, (dw - 46) / 2, 44, '取消', function () { openSettings(); },
      { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
    UI.button('reset-yes', dx + 18 + (dw - 46) / 2 + 10, dy + 108, (dw - 46) / 2, 44, '确认清空', function () {
      Store.reset();
      closeDialog();
      go('home');
      toast('进度已清空');
    }, { fill: '#e04b3a', color: '#fff', size: 14, weight: 800 });
  }

  function drawTermsDialog() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dx = 16, dy = 44 + (env.safeTop || 0), dw = W - 32;
    var dh = H - 88 - (env.safeTop || 0) - (env.safeBottom || 0);
    UI.fillRoundRect(dx, dy, dw, dh, 20, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 20, '#ecd9c0', 1.5);
    UI.text('用户协议', W / 2, dy + 30, { size: 19, weight: 900, align: 'center', color: '#47311f' });

    var bodyX = dx + 18, bodyW = dw - 36;
    var viewY = dy + 58, viewH = dh - 58 - 96;
    var sizeP = 12, lhP = 20, lhH = 24;

    function bh(b) {
      if (b.t === 'h') return lhH + 2;
      if (b.t === 'note') return 20;
      return UI.paragraphHeight(b.s, bodyW, { size: sizeP, lineHeight: lhP }) + 6;
    }
    var total = 0;
    for (var i = 0; i < TERMS_BLOCKS.length; i++) total += bh(TERMS_BLOCKS[i]);
    var maxScroll = Math.max(0, total - viewH);
    termsScroll = clamp(termsScroll, 0, maxScroll);

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx + 6, viewY, dw - 12, viewH);
    ctx.clip();
    var yy = viewY - termsScroll;
    for (var k = 0; k < TERMS_BLOCKS.length; k++) {
      var b = TERMS_BLOCKS[k];
      if (b.t === 'h') {
        UI.text(b.s, bodyX, yy + lhH / 2, { size: 14, weight: 800, color: '#47311f' });
        yy += lhH + 2;
      } else if (b.t === 'note') {
        UI.text(b.s, bodyX, yy + 10, { size: 11, color: '#a08d79' });
        yy += 20;
      } else {
        var hh = UI.paragraph(b.s, bodyX, yy, bodyW, { size: sizeP, lineHeight: lhP, color: '#5a4636' });
        yy += hh + 6;
      }
    }
    ctx.restore();

    if (maxScroll > 0) {
      UI.text('上下拖动查看全文', W / 2, viewY + viewH + 12,
        { size: 10.5, align: 'center', color: '#a99a88' });
    }

    UI.hit('terms-scroll', dx + 6, viewY, dw - 12, viewH, null, {
      onDown: function (x, y) { termsDrag = { y0: y, scroll0: termsScroll, max: maxScroll }; },
      onMove: function (x, y) {
        if (termsDrag) termsScroll = clamp(termsDrag.scroll0 - (y - termsDrag.y0), 0, termsDrag.max);
      },
      onUp: function () { termsDrag = null; },
      onCancel: function () { termsDrag = null; }
    });

    UI.button('terms-back', dx + 20, dy + dh - 62, dw - 40, 42, '返回', function () {
      if (overlay && overlay.termsReturn === 'about') openAbout();
      else openSettings();
    }, { fill: UI.linearGradient(0, dy + dh - 62, 0, dy + dh - 20, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 15, weight: 800 });
  }

  /** 加时弹窗：看广告 +30 秒 / 100 金币 +10 秒 */
  function drawTimeOfferDialog() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 48, 330), dh = 350;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 10;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    UI.text('⏱️', W / 2, dy + 40, { size: 36, align: 'center' });
    UI.text('时间不够？', W / 2, dy + 80, { size: 20, weight: 900, align: 'center', color: '#47311f' });
    UI.text('当前还剩 ' + Math.max(0, state.timeLeft) + ' 秒，可以加一点时间继续。', W / 2, dy + 106,
      { size: 12, align: 'center', color: '#8b7159' });

    UI.fillRoundRect(dx + 20, dy + 124, dw - 40, 62, 12, '#ffe9d2');
    UI.text('📺', dx + 46, dy + 155, { size: 22, align: 'center' });
    UI.text('看广告 +' + Levels.AD_TIME_GAIN + ' 秒', dx + 70, dy + 146, { size: 14.5, weight: 800, color: '#47311f' });
    UI.text('免费，看完立即到账', dx + 70, dy + 168, { size: 11, color: '#8b7159' });
    UI.hit('to-ad', dx + 20, dy + 124, dw - 40, 62, function () {
      playRewardedAd('观看广告加时', function (ok) {
        if (ok) addTime(Levels.AD_TIME_GAIN);
        else toast('未看完广告，没有获得奖励');
        closeDialog();
      });
    });

    var coin = Store.state.coins || 0;
    var canCoin = coin >= Levels.COIN_TIME_COST;
    UI.fillRoundRect(dx + 20, dy + 194, dw - 40, 62, 12, canCoin ? '#fff6e0' : '#ece2d4');
    UI.text('🪙', dx + 46, dy + 225, { size: 22, align: 'center' });
    UI.text('用金币 +' + Levels.COIN_TIME_GAIN + ' 秒', dx + 70, dy + 216, { size: 14.5, weight: 800, color: canCoin ? '#47311f' : '#a39382' });
    UI.text('当前金币 ' + coin + ' 枚', dx + 70, dy + 238, { size: 11, color: '#8b7159' });
    UI.text(Levels.COIN_TIME_COST + ' 金币', dx + dw - 28, dy + 225, { size: 12, weight: 800, align: 'right', color: canCoin ? '#d9652f' : '#b3a493' });
    UI.hit('to-coin', dx + 20, dy + 194, dw - 40, 62, function () {
      if (!Store.spendCoins(Levels.COIN_TIME_COST)) { toast('金币不足'); return; }
      addTime(Levels.COIN_TIME_GAIN);
      closeDialog();
    });

    UI.button('to-close', dx + 20, dy + 272, dw - 40, 44, state.over ? '放弃本局' : '继续加油', function () {
      if (state.over && timeOfferFromLose) { overlay = timeOfferFromLose; timeOfferFromLose = null; }
      else closeDialog();
    }, { fill: 'rgba(255,255,250,0.9)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
  }

  /** 3D 房间弹窗：Canvas 自绘 + 左右拖动旋转 */
  function drawRoom3DOverlay() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var room = Engine.ROOMS[overlay.room];
    var dw = Math.min(W - 24, 360), dh = 560;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 10;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    UI.text(room.icon + ' ' + room.name, W / 2, dy + 30, { size: 19, weight: 900, align: 'center', color: '#47311f' });
    UI.text('已归位 ' + overlay.cleared + ' / 3', W / 2, dy + 52, { size: 11.5, align: 'center', color: '#8b7159' });

    var sx = dx + 14, sy = dy + 66, sw = dw - 28, sh = 330;
    UI.fillRoundRect(sx, sy, sw, sh, 16, '#f3ecff');
    R3Canvas.draw(ctx, room.key, overlay.cleared, overlay.yaw, sx, sy, sw, sh, overlay.zoom || 1);

    UI.hit('r3-stage', sx, sy, sw, sh, null, {
      onDown: function (x) { if (!pinchActive) overlay.drag = { x: x, yaw: overlay.yaw }; },
      onMove: function (x) {
        if (overlay.drag && !pinchActive) overlay.yaw = clamp(overlay.drag.yaw + (x - overlay.drag.x) * 0.55, -62, 62);
      },
      onUp: function () { overlay.drag = null; },
      onCancel: function () { overlay.drag = null; }
    });

    // 缩放按钮（双指捏合也可以，飞书反馈 #5）
    var zb = 34;
    UI.button('r3-zoom-out', sx + sw - zb * 2 - 12, sy + sh - zb - 8, zb, zb, '−', function () {
      overlay.zoom = clamp((overlay.zoom || 1) / 1.25, 0.6, 3);
    }, { fill: 'rgba(255,255,255,0.92)', color: '#6b4a36', border: '#e7d8c7', size: 18, weight: 800, radius: 10, noShadow: true });
    UI.button('r3-zoom-in', sx + sw - zb - 6, sy + sh - zb - 8, zb, zb, '+', function () {
      overlay.zoom = clamp((overlay.zoom || 1) * 1.25, 0.6, 3);
    }, { fill: 'rgba(255,255,255,0.92)', color: '#6b4a36', border: '#e7d8c7', size: 18, weight: 800, radius: 10, noShadow: true });

    UI.text('拖动旋转 · 双指或 +/− 缩放（放大看物品，缩小看格局）', W / 2, sy + sh + 16,
      { size: 11, align: 'center', color: '#8b7159' });

    // 3 块拼图进度
    var by = sy + sh + 34;
    var bw = (sw - 16) / 3;
    for (var i = 0; i < 3; i++) {
      var on = i < overlay.cleared;
      var bx = sx + i * (bw + 8);
      UI.fillRoundRect(bx, by, bw, 32, 9, on ? '#ffe7c4' : '#f0e8dc');
      UI.text((i + 1) + (on ? ' 已归位' : ' 未归位'), bx + bw / 2, by + 16,
        { size: 10.5, align: 'center', color: on ? '#8b5a1e' : '#a99986' });
    }

    var roomIdx = overlay.room;
    var nextLv = roomIdx * 3 + overlay.cleared + 1;
    var accessible = Store.state.unlocked > roomIdx * 3;
    if (accessible && overlay.cleared < 3) {
      var halfW = (dw - 56) / 2;
      UI.button('r3-play', dx + 24, dy + dh - 66, halfW, 46, '开始第 ' + nextLv + ' 关', function () {
        closeDialog(); startLevel(nextLv);
      }, { fill: UI.linearGradient(0, dy + dh - 66, 0, dy + dh - 20, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 14, weight: 800 });
      UI.button('r3-close', dx + 32 + halfW, dy + dh - 66, halfW, 46, '关闭', function () { leaveRoom3D(); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
    } else {
      UI.button('r3-close', dx + 24, dy + dh - 66, dw - 48, 46, '关闭', function () { leaveRoom3D(); },
        { fill: UI.linearGradient(0, dy + dh - 66, 0, dy + dh - 20, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 15, weight: 800 });
    }
  }

  function leaveRoom3D() {
    if (overlay && overlay.returnTo === 'house') openHouse();
    else closeDialog();
  }

  /* ---------------- 三层小洋楼（30 关通关整合展示，飞书反馈 #6） ---------------- */

  /** 楼层分配：顶层→底层，每层放哪些房间（Engine.ROOMS 下标） */
  var HOUSE_FLOORS = [
    [9, 7, 5],        // 3F：阁楼 / 儿童房 / 阳台
    [0, 3, 2],        // 2F：卧室 / 书房 / 浴室
    [4, 1, 6, 8]      // 1F：客厅 / 厨房 / 玄关 / 洗衣房
  ];

  function drawHouse() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 24, 360), dh = Math.min(620, H - 30);
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 6;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    UI.text('🏠 我的小洋楼', W / 2, dy + 28, { size: 19, weight: 900, align: 'center', color: '#47311f' });
    UI.text('30 关全部通关 · 10 个房间都收拾干净了', W / 2, dy + 50, { size: 11, align: 'center', color: '#8b7159' });

    var hx = dx + 16, hy = dy + 66, hw = dw - 32, hh = dh - 66 - 66;
    // 天空
    var sky = ctx.createLinearGradient(0, hy, 0, hy + hh);
    sky.addColorStop(0, '#cfe8ff'); sky.addColorStop(1, '#eaf6ff');
    UI.fillRoundRect(hx - 6, hy - 6, hw + 12, hh + 12, 16, sky);

    // 屋顶
    var roofY = hy + 58;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx - 8, roofY);
    ctx.lineTo(hx + hw / 2, hy + 2);
    ctx.lineTo(hx + hw + 8, roofY);
    ctx.closePath();
    ctx.fillStyle = '#e2704a'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#c95b39'; ctx.stroke();
    ctx.restore();

    // 楼体
    var bodyY = roofY, bodyH = hh - 58;
    UI.fillRoundRect(hx, bodyY, hw, bodyH, 6, '#fff3e0');
    UI.strokeRoundRect(hx + 0.5, bodyY + 0.5, hw - 1, bodyH - 1, 6, '#d9b98f', 1.5);

    var doorH = 42;
    var floorH = (bodyH - doorH - 10) / 3;
    for (var f = 0; f < 3; f++) {
      var list = HOUSE_FLOORS[f];
      var fy = bodyY + 6 + f * floorH;
      if (f > 0) {
        ctx.save(); ctx.strokeStyle = 'rgba(217,185,143,0.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(hx + 4, fy - 3); ctx.lineTo(hx + hw - 4, fy - 3); ctx.stroke(); ctx.restore();
      }
      var n = list.length;
      var ww = (hw - 16 - (n - 1) * 8) / n;
      var wh = Math.min(86, floorH - 12);
      for (var i = 0; i < n; i++) {
        var ri = list[i];
        var rm = Engine.ROOMS[ri];
        var done = roomClearedCount(ri);
        var wx = hx + 8 + i * (ww + 8);
        var wy = fy + (floorH - wh) / 2;
        UI.fillRoundRect(wx, wy, ww, wh, 8, done >= 3 ? '#ffe9b8' : '#e3d9cc');
        UI.strokeRoundRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1, 8, done >= 3 ? '#c9a06a' : '#c4b6a4', 1.3);
        UI.text(rm.icon, wx + ww / 2, wy + wh * 0.3, { size: 20, align: 'center' });
        UI.text(rm.name, wx + ww / 2, wy + wh * 0.62, { size: 9.5, weight: 700, align: 'center', color: '#5e4a3a' });
        var ss = '';
        for (var s3 = 0; s3 < 3; s3++) ss += (s3 < done ? '★' : '☆');
        UI.text(ss, wx + ww / 2, wy + wh * 0.84, { size: 8, align: 'center', color: done ? '#e8a33c' : '#b3a493' });
        (function (ri) {
          UI.hit('house-room-' + ri, wx, wy, ww, wh, function () { openRoom3D(ri, 'house'); });
        })(ri);
      }
    }

    // 门
    var doorW = 40;
    UI.fillRoundRect(hx + hw / 2 - doorW / 2, bodyY + bodyH - doorH, doorW, doorH, 6, '#b4653a');
    ctx.save(); ctx.fillStyle = '#ffe9b8';
    ctx.beginPath(); ctx.arc(hx + hw / 2 + doorW / 2 - 8, bodyY + bodyH - doorH / 2, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    UI.text('点任意窗户，进对应房间看看', W / 2, dy + dh - 62, { size: 10.5, align: 'center', color: '#a99986' });
    UI.button('house-close', dx + 24, dy + dh - 52, dw - 48, 42, '关闭', function () { closeDialog(); },
      { fill: UI.linearGradient(0, dy + dh - 52, 0, dy + dh - 10, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 15, weight: 800 });
  }

  /* ---------------- 广告相关弹窗 ---------------- */

  /** dev shim 用的模拟激励视频（1.2 秒）；真机不会走这里 */
  function drawMockAd() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(10,8,6,0.86)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 40, 330), dh = 280;
    var dx = (W - dw) / 2, dy = (H - dh) / 2;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');

    UI.text('📺', W / 2, dy + 50, { size: 42, align: 'center' });
    UI.text('激励视频广告', W / 2, dy + 98, { size: 20, weight: 900, align: 'center', color: '#47311f' });
    UI.text('开发环境模拟 · 真机调用 tt.createRewardedVideoAd', W / 2, dy + 122, { size: 10, align: 'center', color: '#8b7159' });

    var leftMs = Math.max(0, overlay.t0 + overlay.dur - Date.now());
    var left = Math.ceil(leftMs / 1000);
    UI.text(left > 0 ? ('广告播放中… ' + left + ' 秒') : '广告播完，正在发放奖励…', W / 2, dy + 160,
      { size: 12.5, align: 'center', color: '#5e4a3a' });

    var pw = dw - 56, px = dx + 28, py = dy + 182;
    UI.fillRoundRect(px, py, pw, 8, 4, '#e9ddcf');
    var prog = clamp(1 - leftMs / overlay.dur, 0, 1);
    if (prog > 0.02) UI.fillRoundRect(px, py, Math.max(8, pw * prog), 8, 4, '#ff9a64');

    UI.button('mockad-skip', dx + 24, dy + 212, dw - 48, 40, '跳过（不发奖励）', function () {
      var cb = overlay.onDone;
      overlay = null;
      toast('未看完广告，没有获得奖励');
      if (cb) cb(false);
    }, { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 13, weight: 700 });
  }

  var PROP_NAMES = { undo: '撤销', remove: '移出', shuffle: '洗牌', hint: '提示' };

  function drawPropAdOffer() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 48, 330), dh = 290;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 10;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    var nm = PROP_NAMES[overlay.prop] || '道具';
    UI.text('🎬', W / 2, dy + 44, { size: 38, align: 'center' });
    UI.text(nm + '用完了', W / 2, dy + 86, { size: 20, weight: 900, align: 'center', color: '#47311f' });
    UI.text('看一段短广告，换 1 次「' + nm + '」', W / 2, dy + 114, { size: 12.5, align: 'center', color: '#8b7159' });
    UI.button('prop-ad-go', dx + 24, dy + 140, dw - 48, 46, '看广告 +1 次', function () {
      var kind = overlay.prop;
      playRewardedAd('观看广告获得道具', function (ok) {
        if (ok) { state.props[kind] = (state.props[kind] || 0) + 1; toast('获得 1 次道具'); }
        else toast('未看完广告，没有获得奖励');
        closeDialog();
      });
    }, { fill: UI.linearGradient(0, dy + 140, 0, dy + 186, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 15, weight: 800 });
    UI.button('prop-ad-no', dx + 24, dy + 198, dw - 48, 42, '算了', function () { closeDialog(); },
      { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
  }

  function drawSlotAdOffer() {
    var ctx = UI.ctx;
    ctx.save(); ctx.fillStyle = 'rgba(25,16,8,0.55)'; ctx.fillRect(0, 0, W, H); ctx.restore();

    var dw = Math.min(W - 48, 330), dh = 310;
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 10;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    UI.text('🎬', W / 2, dy + 44, { size: 38, align: 'center' });
    UI.text('解锁卡槽', W / 2, dy + 86, { size: 20, weight: 900, align: 'center', color: '#47311f' });
    UI.text('看一段短广告，本局卡槽会多出一格。', W / 2, dy + 112, { size: 12.5, align: 'center', color: '#8b7159' });
    UI.text('两个广告位需分别解锁，本局有效', W / 2, dy + 132, { size: 11, align: 'center', color: '#a99986' });
    UI.button('slot-ad-go', dx + 24, dy + 156, dw - 48, 46, '看广告解锁卡槽', function () {
      playRewardedAd('观看广告解锁一格卡槽', function (ok) {
        if (ok) unlockSlotByAd();
        else toast('未看完广告，没有获得奖励');
        leaveSlotOffer();
      });
    }, { fill: UI.linearGradient(0, dy + 156, 0, dy + 202, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 15, weight: 800 });
    UI.button('slot-ad-no', dx + 24, dy + 214, dw - 48, 42, '先不用', function () { leaveSlotOffer(); },
      { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
  }

  /** 解锁卡槽弹窗的退出：若本局已失败（从失败弹窗进来），放弃后应退出关卡回地图，
   *  而不是把玩家留在已结束的关卡页面上（飞书反馈 #1）。 */
  function leaveSlotOffer() {
    if (state.over) { go('map'); }
    else closeDialog();
  }

  function drawOverlay() {
    if (overlay.kind === 'tutorial') { drawTutorialDialog(); return; }
    if (overlay.kind === 'settings') { drawSettingsDialog(); return; }
    if (overlay.kind === 'about') { drawAboutDialog(); return; }
    if (overlay.kind === 'terms') { drawTermsDialog(); return; }
    if (overlay.kind === 'resetConfirm') { drawResetConfirm(); return; }
    if (overlay.kind === 'timeOffer') { drawTimeOfferDialog(); return; }
    if (overlay.kind === 'room3d') { drawRoom3DOverlay(); return; }
    if (overlay.kind === 'house') { drawHouse(); return; }
    if (overlay.kind === 'mockAd') { drawMockAd(); return; }
    if (overlay.kind === 'propAdOffer') { drawPropAdOffer(); return; }
    if (overlay.kind === 'slotAdOffer') { drawSlotAdOffer(); return; }

    var ctx = UI.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(25,16,8,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    var dw = Math.min(W - 48, 330);
    var loseWithSlotAd = overlay.kind === 'lose' && !overlay.isTimeout && slotCapacity() < SLOT_TOTAL;
    var winWithRoom = overlay.kind === 'win' && overlay.roomDone > 0;
    var winHouse = overlay.kind === 'win' && overlay.isLast;
    var dh = overlay.kind === 'win' ? (360 + (winWithRoom ? 40 : 0) + (winHouse ? 46 : 0))
      : ((overlay.kind === 'lose' && (overlay.isTimeout || loseWithSlotAd)) ? 400 : 300);
    var dx = (W - dw) / 2, dy = (H - dh) / 2 - 20;
    UI.fillRoundRect(dx, dy, dw, dh, 22, '#fffaf2');
    UI.strokeRoundRect(dx + 1, dy + 1, dw - 2, dh - 2, 22, '#ecd9c0', 1.5);

    if (overlay.kind === 'win') {
      UI.text('🎉', W / 2, dy + 42, { size: 40, align: 'center' });
      UI.text('收拾干净！', W / 2, dy + 86, { size: 22, weight: 900, align: 'center', color: '#47311f' });
      // 星星
      var starStr = '';
      for (var i = 1; i <= 3; i++) starStr += (i <= overlay.stars ? '★' : '☆');
      UI.text(starStr, W / 2, dy + 122, { size: 30, align: 'center', color: '#e8a33c' });

      // 数据行
      var cols = [['用时(秒) ' + overlay.secs], ['最高连消 ' + (overlay.maxCombo >= 2 ? '×' + overlay.maxCombo : '—')], ['金币 +' + overlay.reward]];
      var cw = dw / 3;
      for (var ci = 0; ci < 3; ci++) {
        UI.text(cols[ci], dx + cw * ci + cw / 2, dy + 168, { size: 11.5, align: 'center', color: '#8b7159' });
      }
      if (overlay.isNewBest) UI.text('刷新了本关最好成绩', W / 2, dy + 194, { size: 11, weight: 700, align: 'center', color: '#4aa96c' });

      if (!overlay.isLast) {
        UI.button('ov-next', dx + 24, dy + 222, dw - 48, 46, '下一关 · 第 ' + overlay.nextLevel + ' 关', function () {
          startLevel(overlay.nextLevel);
        }, { fill: UI.linearGradient(0, dy + 222, 0, dy + 268, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 16, weight: 800 });
      } else {
        UI.button('ov-map', dx + 24, dy + 222, dw - 48, 46, '回到关卡地图', function () { go('map'); },
          { fill: UI.linearGradient(0, dy + 222, 0, dy + 268, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 16, weight: 800 });
      }
      UI.button('ov-win-map', dx + 24, dy + 284, dw - 48, 40, '返回地图', function () { go('map'); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
      if (overlay.roomDone > 0) {
        var winRoom = Engine.ROOMS[overlay.roomIdx];
        UI.button('ov-room', dx + 24, dy + 332, dw - 48, 38,
          (overlay.roomDone >= 3 ? '🏆 ' : '🏠 ') + winRoom.name + ' · 已归位 ' + overlay.roomDone + '/3',
          function () { openRoom3D(overlay.roomIdx); },
          { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 13, weight: 700 });
      }
      if (overlay.isLast) {
        UI.button('ov-house', dx + 24, dy + dh - 54, dw - 48, 40, '🏠 查看我的小洋楼', function () { openHouse(); },
          { fill: UI.linearGradient(0, dy + dh - 54, 0, dy + dh - 14, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 14, weight: 800 });
      }
    } else if (overlay.isTimeout) {
      UI.text('⏱️', W / 2, dy + 44, { size: 42, align: 'center' });
      UI.text('时间到了', W / 2, dy + 90, { size: 22, weight: 900, align: 'center', color: '#47311f' });
      UI.text('还剩 ' + overlay.remain + ' 件没收拾', W / 2, dy + 124, { size: 13, align: 'center', color: '#8b7159' });
      UI.button('ov-timeadd', dx + 24, dy + 154, dw - 48, 46, '⏱️ 加时间继续', function () { openTimeOffer(); },
        { fill: UI.linearGradient(0, dy + 154, 0, dy + 200, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 16, weight: 800 });
      UI.button('ov-retry', dx + 24, dy + 210, dw - 48, 42, '再来一次', function () { startLevel(state.level); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
      UI.button('ov-map', dx + 24, dy + 262, dw - 48, 42, '返回地图', function () { go('map'); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
    } else if (loseWithSlotAd) {
      UI.text('😵', W / 2, dy + 44, { size: 42, align: 'center' });
      UI.text('卡槽满了', W / 2, dy + 90, { size: 22, weight: 900, align: 'center', color: '#47311f' });
      UI.text('还剩 ' + overlay.remain + ' 件没收拾，差一点点。', W / 2, dy + 124, { size: 13, align: 'center', color: '#8b7159' });
      UI.button('ov-slotad', dx + 24, dy + 154, dw - 48, 46, '🎬 看广告 · 扩充 1 格卡槽', function () { openSlotAdOffer(); },
        { fill: UI.linearGradient(0, dy + 154, 0, dy + 200, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 16, weight: 800 });
      UI.button('ov-retry', dx + 24, dy + 210, dw - 48, 42, '再来一次', function () { startLevel(state.level); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
      UI.button('ov-map', dx + 24, dy + 262, dw - 48, 42, '返回地图', function () { go('map'); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
    } else {
      UI.text('😵', W / 2, dy + 44, { size: 42, align: 'center' });
      UI.text('卡槽满了', W / 2, dy + 90, { size: 22, weight: 900, align: 'center', color: '#47311f' });
      UI.text('还剩 ' + overlay.remain + ' 件没收拾，差一点点。', W / 2, dy + 124, { size: 13, align: 'center', color: '#8b7159' });
      UI.button('ov-retry', dx + 24, dy + 156, dw - 48, 46, '再来一次', function () { startLevel(state.level); },
        { fill: UI.linearGradient(0, dy + 156, 0, dy + 202, [[0, '#ffab7d'], [1, '#ff7d4d']]), color: '#fff', size: 16, weight: 800 });
      UI.button('ov-map', dx + 24, dy + 214, dw - 48, 42, '返回地图', function () { go('map'); },
        { fill: 'rgba(255,255,255,0.85)', color: '#6b4a36', border: '#e7d8c7', size: 14, weight: 700 });
    }
  }

  /* ==================== 主循环 ==================== */

  function drawToast() {
    if (!toastMsg || Date.now() > toastUntil) return;
    var tw = Math.min(W - 40, 40 + toastMsg.length * 14);
    var tx = (W - tw) / 2, ty = H - 90;
    UI.fillRoundRect(tx, ty, tw, 30, 12, 'rgba(40,28,18,0.82)');
    UI.text(toastMsg, W / 2, ty + 15, { size: 12, align: 'center', color: '#fff' });
  }

  function drawAll() {
    UI.beginFrame();
    if (screen === 'home') drawHome();
    else if (screen === 'map') drawMap();
    else if (screen === 'game') drawGame(!overlay);
    drawFx();
    if (overlay) drawOverlay();
    drawToast();
    UI.endFrame();
  }

  function loop() {
    UI.updateTweens(Date.now());
    // 抖音启动初期 getMenuButtonBoundingClientRect 可能还没就绪（top=0/10）；
    // 每隔 300ms 复核一次，直到拿到落在安全区内的真实位置为止。
    if (!env.menuRect || env.menuRect.top < (env.safeTop || 0)) {
      if (Date.now() - menuRectChecked > 300) {
        menuRectChecked = Date.now();
        var mrNow = Platform.getMenuRect();
        if (mrNow) env.menuRect = mrNow;
      }
    }
    if (state.hintId >= 0 && Date.now() > hintUntil) state.hintId = -1;
    if (pendingTutorial && Date.now() >= pendingTutorial && !overlay && screen === 'game' && !state.over) {
      pendingTutorial = 0;
      openTutorial();
    }
    if (overlay && overlay.kind === 'mockAd' && Date.now() - overlay.t0 >= overlay.dur) {
      var mockCb = overlay.onDone;
      overlay = null;
      if (mockCb) mockCb(true);
    }
    tickTimer();
    drawAll();
    Platform.frame(loop);
  }

  /** 把 env（含安全区）应用到布局常量上；start() 与调试重新应用都会调 */
  function applyEnv() {
    env = Platform.env;
    W = env.w; H = env.h; U = W / 390;
    BOARD_W = W - 6;
    BOARD_Y = HEAD_H + HUD_H + 4 + (env.safeTop || 0);
    BOARD_H = H - BOARD_Y - BOTTOM_H - (env.safeBottom || 0);
  }

  /** 开发/测试用：改了 env.safeTop/safeBottom 后重新算布局（不重启循环） */
  function reapplyEnv() {
    applyEnv();
    if (state.items.length) computeLayout();
  }

  function start() {
    applyEnv();
    Store.load();
    Sound.setEnabled(Store.state.sound !== false);
    Ads.preload();
    // 双指捏合缩放 3D 房间（飞书反馈 #5）。UI 的单指拖拽负责旋转，捏合时抑制旋转。
    Platform.onTouch({
      start: function (x, y, e) {
        if (e && e.touches && e.touches.length >= 2) {
          pinchActive = true;
          pinch0 = { d: touchDist(e.touches), z: (overlay && overlay.zoom) || 1 };
        }
      },
      move: function (x, y, e) {
        if (pinchActive && e && e.touches && e.touches.length >= 2 && overlay && overlay.kind === 'room3d') {
          overlay.zoom = clamp(pinch0.z * touchDist(e.touches) / Math.max(20, pinch0.d), 0.6, 3);
        }
      },
      end: function (x, y, e) {
        if (!e || !e.touches || e.touches.length < 2) pinchActive = false;
      },
      cancel: function () { pinchActive = false; }
    });
    // 所有按钮/弹窗点击播 click 音；点牌另有 tap 音（不重复播 click）
    UI.setTapSound(function (h) {
      if (h && h.id && String(h.id).indexOf('tile-') === 0) return;
      Sound.click();
    });
    loop();
  }

  function touchDist(ts) {
    var dx = ts[0].clientX - ts[1].clientX, dy = ts[0].clientY - ts[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  var App = {
    start: start,
    go: go,
    startLevel: startLevel,
    onTileClick: onTileClick,
    state: state,
    get screen() { return screen; },
    get overlay() { return overlay; },
    addTime: addTime,
    slotCapacity: slotCapacity,
    isItemFree: isItemFree,
    getTermsScroll: function () { return termsScroll; },
    reapplyEnv: reapplyEnv,
    forceLose: function () { if (!state.over) loseLevel('卡槽满了', 'slot'); },
    winAll: function () {
      Store.state.unlocked = Levels.TOTAL_LEVELS;
      for (var i = 1; i <= Levels.TOTAL_LEVELS; i++) Store.state.stars[i] = 3;
      Store.save();
    },
    debugAssets: function () {
      var sl = 0, il = 0, it = 0, k;
      for (k in sceneImgCache) if (sceneImgCache[k].loaded) sl++;
      for (k in itemImgCache) { it++; if (itemImgCache[k].loaded) il++; }
      return {
        scenesLoaded: sl, itemsLoaded: il, itemsRequested: it,
        soundPlays: Sound._debug.plays, soundLast: Sound._debug.last, soundErrors: Sound._debug.errors
      };
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = App;
  else global.MiniGameApp = App;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
