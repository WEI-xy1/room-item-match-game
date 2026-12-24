/* =========================================================================
 * 房间物品消消乐 · 主程序
 * -------------------------------------------------------------------------
 * 目录：
 *   1. 常量与工具
 *   2. 页面与浮层
 *   3. 关卡地图
 *   4. 开局与棋盘布局
 *   5. 卡片渲染
 *   6. 卡槽与消除
 *   7. 道具
 *   8. 广告（激励视频占位）
 *   9. 结算
 *  10. 事件分发
 * ========================================================================= */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.prototype.slice.call(document.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ==================== 1. 常量与工具 ==================== */

  const SLOT_TOTAL = 9; // 卡槽 9 格
  const SLOT_FREE = 7; // 默认开放 7 格
  const SLOT_AD = [7, 8]; // 需要看广告解锁的格子（0 基下标）

  /**
   * 开发者模式：URL 带 ?dev=1 时开启。
   * 开启后设置页会多出「本机数据」入口，可以看埋点统计。
   * 普通玩家看不到这个入口。
   */
  const DEV_MODE = (function () {
    try {
      return new URLSearchParams(location.search).get('dev') === '1';
    } catch (e) {
      return false;
    }
  })();

  /** 道具初始次数 */
  const PROP_INIT = { undo: 1, remove: 1, shuffle: 1, hint: 1 };

  /** 关卡星级奖励 */
  const COIN_PER_STAR = 12;

  const state = {
    screen: 'home',
    level: 1,
    h: 0.4,
    board: null,
    cfg: null,
    items: [], // 每张牌的运行时状态
    slot: [], // 卡槽 [{id, type}]
    freeCount: 0,
    history: [],
    props: Object.assign({}, PROP_INIT),
    combo: 0,
    maxCombo: 0,
    over: false,
    busy: false,
    startedAt: 0,
    layout: null,
    hintId: -1,
    slotUnlockedCount: 0, // 本局通过广告额外解锁的格数（0~2）
    slotAdUsedThisLevel: false,
    pendingRoom: null, // 通关后待展示的房间 {idx, piece}
    tutorialStep: 0,

    /* ---- 倒计时 ---- */
    timeLimit: 60,      // 本关总时长（秒）
    timeLeft: 60,       // 剩余秒数（含加时）
    timeBonus: 0,       // 加时累计（秒），用于统计
    timeUp: false,      // 时间是否已耗尽
    loseReason: ''      // 'slot' | 'time'，失败弹窗据此决定展示哪些救援按钮
  };

  /* 倒计时计时器 */
  let timeTicker = 0;
  let timeDeadline = 0;   // 结束时间戳（毫秒），用时间戳而非计数保证精度
  let timePaused = false;

  let toastTimer = null;
  let overlayCloser = null;

  function roomOf(level) {
    return Engine.ROOMS[Levels.roomOf(level)];
  }

  function levelData(level) {
    const arr = window.LEVEL_DATA || [];
    const row = arr[Math.max(0, Math.min(arr.length - 1, level - 1))];
    return row || { level: level, h: 0.5, target: 0.3, measured: 0.3 };
  }

  function fmtPct(v) {
    return Math.round(v * 100) + '%';
  }

  /**
   * 估算棋盘区域的长宽比。
   * 棋盘的格子形状直接按这个比例来选，卡片才能把区域填满，
   * 不会出现“上下大片留白 + 卡片偏小”的观感问题。
   *
   * ★ 2026-12-24 修正：手机上 Chrome 的地址栏/底部工具栏会占掉 ~170px，
   *   innerHeight 往往只有 650~700（测试用的 390×844 是不带浏览器栏的尺寸）。
   *   实测：390×675 时 #board 实际为 384×328，而旧公式
   *   (844→ 384×497) 估的是 378×405 —— 明明棋盘“横宽竖矮”，却按竖长来选
   *   5 列 × 6 行，于是卡片被高度压到 53px（实机截图同款）。
   *   这里改用实测常量：棋盘上下真正被占掉的是 345px（头52+HUD52+底部237+间距），
   *   左右各只留 3px margin。
   *   （390×844 → 0.769 ≈ 实测 0.773；390×675 → 1.164 ≈ 实测 1.171）
   *
   * 这个值必须和 tools/calibrate.js 里的 ASPECT 保持一致，
   * 否则地图上显示的件数会跟实际开局对不上。
   * 0.6635 与 0.77 选出的网格完全一样（窄屏分支），标定数据不受影响。
   */
  function estimateBoardAspect() {
    const appW = Math.min(460, window.innerWidth || 430);
    const appH = Math.min(
      940,
      (window.visualViewport && window.visualViewport.height) || window.innerHeight || 900
    );
    const boardW = appW - 6; // .board 左右 margin 各 3px
    const boardH = Math.max(260, appH - 345); // 实测：头52 + HUD52 + 底部237 + 间距 ≈ 345
    return boardW / boardH;
  }

  /* ==================== 2. 页面与浮层 ==================== */

  function go(screen) {
    // 离开游戏页时停表，避免在首页/地图上空跑计时器
    if (state.screen === 'game' && screen !== 'game') {
      stopTimer();
    }
    state.screen = screen;
    $$('.screen').forEach((el) => {
      el.classList.toggle('active', el.id === 'screen-' + screen);
    });
    // 切屏时收起残留的提示条，避免挡住新页面
    const t = $('#toast');
    if (t) {
      t.classList.remove('show');
      clearTimeout(toastTimer);
    }
    const map = { home: 'screen-home', map: 'screen-map', game: 'screen-game' };
    if (map[screen]) {
      // 让屏幕切换时有轻微滚动复位
      const el = document.getElementById(map[screen]);
      if (el) el.scrollTop = 0;
    }
  }

  function toast(msg, cls) {
    const el = $('#toast');
    if (!el) return;
    // 提示条只属于游戏页，别在首页/地图上冒出来
    if (state.screen !== 'game') return;
    el.textContent = msg;
    el.className = 'toast show' + (cls ? ' ' + cls : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 1700);
  }

  /**
   * 浮层：传入 innerHTML，返回一个 {close} 句柄。
   * 点击遮罩默认关闭（除非 sticky）。
   */
  function showOverlay(html, opts) {
    const o = opts || {};
    const overlay = $('#overlay');
    overlay.innerHTML = '<div class="sheet' + (o.wide ? ' wide' : '') + '">' + html + '</div>';
    overlay.classList.add('show');

    const closer = () => hideOverlay();
    overlayCloser = closer;
    overlay.dataset.sticky = o.sticky ? '1' : '';

    // 入场动画
    const sheet = overlay.querySelector('.sheet');
    if (sheet) {
      sheet.style.animation = 'none';
      void sheet.offsetWidth;
      sheet.style.animation = '';
    }
    return { close: closer, el: sheet };
  }

  function hideOverlay() {
    const overlay = $('#overlay');
    overlay.classList.remove('show');
    overlay.dataset.sticky = '';
    overlayCloser = null;
    // 房间浮层挂了全局拖拽监听，关闭时必须摘掉
    if (ovCleanup) {
      try {
        ovCleanup();
      } catch (e) {
        /* 忽略 */
      }
      ovCleanup = null;
    }
    // 等待淡出后再清空，避免闪一下
    setTimeout(() => {
      if (!overlay.classList.contains('show')) overlay.innerHTML = '';
    }, 220);
  }

  function isOverlayOpen() {
    return $('#overlay').classList.contains('show');
  }

  /* ==================== 3. 关卡地图 ==================== */

  const ROOM_THEME = {
    bedroom: '#e9dcff',
    kitchen: '#ffe4bc',
    bathroom: '#d6f0ff',
    study: '#ffeecb',
    living: '#ffdfd0',
    balcony: '#d7f5df',
    entry: '#ffe6d4',
    kids: '#ffdcee',
    laundry: '#dde9ff',
    attic: '#eddfc9'
  };

  /** 该关大概有多少件物品（用于地图上的信息展示，取标定后的典型值） */
  function levelTileCount(level) {
    const row = levelData(level);
    try {
      // 必须用和真正开局相同的长宽比，否则地图上的件数会跟实际对不上
      const cfg = Levels.realizeConfig(
        Levels.levelConfig(level, row.h),
        Engine.mulberry32(1),
        estimateBoardAspect()
      );
      return cfg.tiles;
    } catch (e) {
      return 30;
    }
  }

  function renderMap() {
    const store = Store.state;
    const grid = $('#levelGrid');
    if (!grid) return;

    const html = [];
    for (let lv = 1; lv <= Levels.TOTAL_LEVELS; lv++) {
      const room = roomOf(lv);
      const locked = lv > store.unlocked;
      const stars = store.stars[lv] || 0;
      const tag = Levels.difficultyTag(lv);

      if ((lv - 1) % 3 === 0) {
        const roomIdx = Levels.roomOf(lv);
        const done = roomClearedCount(roomIdx);
        const first = lv;
        html.push(
          '<div class="map-section">' +
            '<span class="map-section-icon">' + room.icon + '</span>' +
            '<span class="map-section-name">' + room.name + '</span>' +
            '<span class="map-section-count">第 ' + first + '–' + (first + 2) + ' 关</span>' +
            '<span class="map-section-line"></span>' +
            '</div>'
        );
        // 房间 3D 展示入口
        html.push(roomEntryHtml(room, roomIdx, done));
      }

      const starHtml = locked
        ? '<span class="lv-stars muted">· · ·</span>'
        : '<span class="lv-stars">' +
          [1, 2, 3].map((i) => (i <= stars ? '★' : '☆')).join('') +
          '</span>';

      // 副标题用“本关物品件数”，比重复房间名更有信息量
      const sub = locked ? '未解锁' : levelTileCount(lv) + ' 件';

      html.push(
        '<button class="lv-card' + (locked ? ' locked' : '') + '" ' +
          (locked ? 'disabled ' : '') +
          'data-action="level" data-arg="' + lv + '" ' +
          'style="--theme:' + (ROOM_THEME[room.key] || '#eee') + '">' +
          '<span class="lv-body">' +
          '<span class="lv-no">' + (locked ? '🔒' : lv) + '</span>' +
          '<span class="lv-room">' + sub + '</span>' +
          starHtml +
          '<span class="lv-tag ' + tag.cls + '">' + tag.text + '</span>' +
          '</span>' +
          '</button>'
      );
    }

    // 补齐到最后一个 section 的尾部
    grid.innerHTML = html.join('');

    const subEl = $('#mapSub');
    if (subEl) subEl.textContent = '已收拾 ' + Store.clearedCount + ' / ' + Levels.TOTAL_LEVELS;
    const coin = $('#coinCount');
    if (coin) coin.textContent = String(store.coins);
  }

  /** 刷新界面上的金币数字（地图页、首页都有一处） */
  function updateCoinDisplay() {
    const n = String(Store.state.coins || 0);
    const a = $('#coinCount');
    if (a) a.textContent = n;
    const b = $('#coinNum');
    if (b) b.textContent = n;
  }

  /** 某个房间已通关的关卡数（0~3） */
  function roomClearedCount(roomIdx) {
    let n = 0;
    for (let i = 0; i < 3; i++) {
      const lv = roomIdx * 3 + 1 + i;
      const stars = Store.state.stars[lv] || 0;
      if (stars > 0) n++;
    }
    return n;
  }

  /** 房间是否已经可以查看（第一个关卡已解锁） */
  function roomAccessible(roomIdx) {
    return Store.state.unlocked > roomIdx * 3;
  }

  /** 地图上的房间 3D 展示入口 */
  function roomEntryHtml(room, roomIdx, done) {
    const accessible = roomAccessible(roomIdx);
    const full = done >= 3;
    const title = full ? room.name + ' · 已完成' : room.name + ' · ' + done + '/3';
    const goText = full ? '查看 3D' : accessible ? '预览' : '未解锁';
    let pips = '';
    for (let i = 0; i < 3; i++) {
      pips += '<span class="re-pip' + (i < done ? ' on' : '') + '"></span>';
    }
    return (
      '<button class="room-entry' + (accessible ? '' : ' locked') + '" ' +
        (accessible ? '' : 'disabled ') +
        'data-action="room" data-arg="' + roomIdx + '" ' +
        'style="--thumb-bg:' + (ROOM_THEME[room.key] || '#eee') + '">' +
        '<span class="re-thumb">' + room.icon + '</span>' +
        '<span class="re-main">' +
        '<span class="re-title">' + title + '</span>' +
        '<span class="re-pips">' + pips + '</span>' +
        '</span>' +
        '<span class="re-go">' + (accessible ? '🧊 ' : '🔒 ') + goText + '</span>' +
        '</button>'
    );
  }

  /* ==================== 3D 房间展示 ==================== */

  /** 当前房间浮层的旋转角，拖拽时更新 */
  let roomRot = -24;
  let roomDrag = null;

  /**
   * 打开房间 3D 展示。
   * @param {number} roomIdx 房间序号 0~9
   * @param {object} opts    {justUnlocked: 刚解锁第几块拼图(0~2) | -1}
   */
  function showRoom(roomIdx, opts) {
    const o = opts || {};
    const room = Engine.ROOMS[roomIdx];
    if (!room) return;
    if (!roomAccessible(roomIdx)) {
      toast('先通过前面的关卡');
      return;
    }

    const done = roomClearedCount(roomIdx);
    const full = done >= 3;
    const justUnlocked = o.justUnlocked == null ? -1 : o.justUnlocked;
    roomRot = -24;

    const html =
      '<div class="pop room-sheet">' +
        '<h3>' + room.icon + ' ' + room.name + '</h3>' +
        '<p class="rs-sub">' +
          (full
            ? '三关全部通过，房间完整归位 ✨'
            : '已归位 ' + done + '/3 · 通过第 ' + (done + 1) + ' 关解锁下一件家具') +
        '</p>' +
        Room3D.render(room.key, done, roomRot) +
        Room3D.puzzleBar(done) +
        '<p class="rs-hint">按住并左右拖动，可以旋转查看房间</p>' +
        '<div class="rs-actions">' +
          (full
            ? '<button class="btn ghost" data-action="close-overlay">收起</button>'
            : '<button class="btn primary" data-action="room-play" data-arg="' + (roomIdx * 3 + done + 1) + '">' +
              '去第 ' + (roomIdx * 3 + done + 1) + ' 关</button>') +
          (full ? '<button class="btn primary" data-action="close-overlay">知道了</button>' : '') +
        '</div>' +
        '</div>';

    const ov = showOverlay(html, { sticky: true });
    if (justUnlocked >= 0) {
      const nodes = ov.el.querySelectorAll('.r3-node');
      // 找出刚解锁的那件家具（furn 类里第 N 个）
      let idx = 0;
      for (const node of nodes) {
        if (node.classList.contains('wall')) continue;
        if (idx === justUnlocked) {
          node.classList.add('just-on');
          setTimeout(() => node.classList.remove('just-on'), 950);
          break;
        }
        idx++;
      }
      Sound.unlockSlot();
    }
    bindRoomDrag(ov.el, roomIdx, done);
  }

  /**
   * 拖拽旋转房间。
   * 新渲染器是"按角度重画整张 SVG"，所以拖动时直接重绘即可——
   * 投影由 JS 计算，任何角度都保证墙面/地面/家具的遮挡关系正确。
   *
   * 重要：不能把 .r3-stage 元素整个替换掉。
   * replaceWith 之后新元素身上没有事件监听，第一次拖动结束就再也拖不动了。
   * 正确做法是保留同一个 .r3-stage 容器，只替换它内部的 SVG。
   */
  function bindRoomDrag(sheet, roomIdx, done) {
    const stage = sheet.querySelector('.r3-stage');
    if (!stage) return;

    let startX = 0;
    let startRot = roomRot;
    let dragging = false;
    let raf = 0;

    const redraw = (deg) => {
      roomRot = Math.max(-62, Math.min(62, deg));
      const room = Engine.ROOMS[roomIdx];
      if (!room) return;

      // 容器不变，只换里面的 svg
      const html = Room3D.render(room.key, done, roomRot);
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      const fresh = tmp.firstElementChild;      // 新的 .r3-stage
      const newSvg = fresh && fresh.querySelector('svg');
      const oldSvg = stage.querySelector('svg');
      if (newSvg && oldSvg) {
        stage.replaceChild(newSvg, oldSvg);
      } else if (fresh) {
        stage.innerHTML = fresh.innerHTML;
      }
    };

    const onDown = (e) => {
      const p = e.touches ? e.touches[0] : e;
      dragging = true;
      startX = p.clientX;
      startRot = roomRot;
      stage.classList.add('dragging');
      if (e.cancelable) e.preventDefault();
    };

    const onMove = (e) => {
      if (!dragging) return;
      const p = e.touches ? e.touches[0] : e;
      const dx = p.clientX - startX;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        redraw(startRot + dx * 0.5);
      });
      if (e.cancelable) e.preventDefault();
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove('dragging');
    };

    const bindTo = (el) => {
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('touchstart', onDown, { passive: false });
    };

    bindTo(stage);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    window.addEventListener('touchcancel', onUp);

    ovCleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
      window.removeEventListener('touchcancel', onUp);
      if (raf) cancelAnimationFrame(raf);
    };
  }

  let ovCleanup = null;

  /* ==================== 4. 开局与布局 ==================== */

  /** 房间场景背景缓存，避免每次开局都重新拼 SVG 字符串 */
  const sceneCache = Object.create(null);

  /**
   * 切换当前房间的背景插画。
   * 每个房间一张独立的 SVG 场景（墙面、地板、家具），
   * 用淡入过渡切换，避免生硬跳变。
   */
  function renderSceneBackground(roomKey) {
    const host = $('#sceneBg');
    if (!host || !window.Scenery) return;

    if (!sceneCache[roomKey]) {
      sceneCache[roomKey] = window.Scenery.render(roomKey);
    }
    if (host.dataset.room === roomKey) return;

    host.dataset.room = roomKey;
    host.innerHTML = sceneCache[roomKey];

    // 重放淡入动画
    host.classList.remove('scene-fade');
    void host.offsetWidth;
    host.classList.add('scene-fade');
  }

  function startLevel(level) {
    const store = Store.state;
    level = clamp(level, 1, Levels.TOTAL_LEVELS);

    if (level > store.unlocked) {
      toast('先通过前面的关卡');
      return;
    }

    // 开局前清掉残留的弹窗（失败弹窗、通关弹窗等）
    hideOverlay();

    const row = levelData(level);
    // 每局用关卡号+随机数生成不同但同难度的棋盘
    const seed = (Engine.hash2(level, (Math.random() * 1e9) | 0) >>> 0) || 1;
    const rnd = Engine.mulberry32(seed);
    const aspect = estimateBoardAspect();
    const cfg = Levels.realizeConfig(Levels.levelConfig(level, row.h), rnd, aspect);

    let board = null;
    try {
      board = Engine.buildBoardStable(cfg, seed);
    } catch (e) {
      console.error('生成棋盘失败', e);
      toast('生成失败，请再试一次');
      return;
    }

    state.level = level;
    state.h = row.h;
    state.cfg = cfg;
    state.board = board;
    state.items = board.tiles.map((t, id) => ({
      id: id,
      type: t.type,
      x: t.x,
      y: t.y,
      z: t.z,
      alive: true
    }));
    state.slot = [];
    state.freeCount = board.tiles.length;
    state.history = [];
    state.props = Object.assign({}, PROP_INIT);
    state.combo = 0;
    state.maxCombo = 0;
    state.over = false;
    state.busy = false;
    state.hintId = -1;
    state.startedAt = Date.now();
    state.slotUnlockedCount = 0;
    state.slotAdUsedThisLevel = false;
    state.layout = null;

    /* ---- 初始化倒计时 ---- */
    state.timeLimit = Levels.timeLimit(level);
    state.timeLeft = state.timeLimit;
    state.timeBonus = 0;
    state.timeUp = false;
    state.loseReason = '';

    Store.state.stats.plays++;

    // 埋点：进入关卡
    if (window.Analytics) {
      Analytics.track('level_start', {
        level: level,
        sid: Analytics.session(),
        types: cfg.types,
        tiles: cfg.tiles
      });
    }

    // 先切屏，再布局（需要真实尺寸）
    const room = roomOf(level);
    $('#levelName').textContent = '第 ' + level + ' 关';
    $('#roomIcon').textContent = room.icon;
    $('#roomName').textContent = room.name;
    document.documentElement.style.setProperty('--scene-a', room.bg[0]);
    document.documentElement.style.setProperty('--scene-b', room.bg[1]);

    // 换上这个房间的场景插画
    renderSceneBackground(room.key);

    go('game');
    renderProps();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        /*
         * 顺序很重要（2026-12 修正）：
         * 原来先 layoutBoard() 再 renderSlot()。但卡槽是"两行 5 列"网格，
         * 空的时候高度为 0，renderSlot 塞进 9 个格子后卡槽会突然长到 144px，
         * 把棋盘压矮 —— 而布局是按"有空卡槽"时的高度算的，卡片就溢出了棋盘。
         * 现在先 renderSlot 把卡槽撑开，再量尺寸做布局。
         */
        renderSlot();
        layoutBoard();
        renderBoard(true);
        updateHud();
        startTimer();
        if (level === 1 && !Store.state.tutorialDone) {
          setTimeout(showTutorial, 420);
        }
      });
    });
  }

  /* ==================== 倒计时 ==================== */

  /** 启动计时器（每关开局调用一次） */
  function startTimer() {
    stopTimer();
    timePaused = false;
    state.timeUp = false;
    timeDeadline = Date.now() + state.timeLeft * 1000;
    renderTimer();

    // 250ms 一次：既保证秒数跳动及时，又不至于太耗电
    timeTicker = setInterval(() => {
      if (timePaused || state.over) return;
      tickTimer();
    }, 250);
  }

  /** 停止计时器 */
  function stopTimer() {
    if (timeTicker) {
      clearInterval(timeTicker);
      timeTicker = 0;
    }
  }

  /**
   * 暂停计时（看广告、加时弹窗等临时场景用），把当前剩余秒数冻结下来。
   * 与 stopTimer 的区别：stopTimer 用于一局结束（判负/通关），
   * pauseTimer 只是暂时停，之后 resumeTimer 会接着走。
   */
  function pauseTimer() {
    if (timePaused) return;
    if (timeTicker) {
      // 只有计时器还在跑时才需要从死线回算，否则 state.timeLeft 本身就是最新的
      state.timeLeft = Math.max(0, Math.ceil((timeDeadline - Date.now()) / 1000));
      stopTimer();
    }
    timePaused = true;
    renderTimer();
  }

  /** 恢复计时（广告结束等场景） */
  function resumeTimer() {
    if (!timePaused) return;
    timePaused = false;
    // 已经判负（失败弹窗里看广告）或时间已经耗尽时不要自作主张重开，
    // 那两种情况由各自的复活逻辑负责 startTimer()
    if (state.over || state.timeUp) return;
    startTimer();
  }

  /** 每秒推进 */
  function tickTimer() {
    const leftMs = timeDeadline - Date.now();
    const left = Math.max(0, leftMs / 1000);

    // 只在秒数变化时更新 DOM，减少无谓重排
    const whole = Math.ceil(left);
    if (whole !== state.timeLeft) {
      state.timeLeft = whole;
      renderTimer();
    }

    if (leftMs <= 0 && !state.timeUp) {
      state.timeUp = true;
      stopTimer();
      renderTimer();
      onTimeUp();
    }
  }

  /** 渲染倒计时大数字（只保留时间，去掉进度条） */
  function renderTimer() {
    const txt = $('#timeText');
    const row = $('#timeRow');
    if (!txt) return;

    const total = Math.max(1, state.timeLimit + state.timeBonus);
    const left = Math.max(0, state.timeLeft);
    const m = Math.floor(left / 60);
    const s = Math.floor(left % 60);
    txt.textContent = m + ':' + (s < 10 ? '0' + s : s);

    // 剩余 < 20% 变红，< 40% 变黄
    const ratio = left / total;
    txt.classList.toggle('danger', ratio <= 0.2);
    txt.classList.toggle('warn', ratio > 0.2 && ratio <= 0.4);
    if (row) row.classList.toggle('depleted', left <= 0);
  }

  /** 加时（秒），返回实际增加量 */
  function addTime(seconds) {
    if (seconds <= 0) return 0;
    state.timeLeft += seconds;
    state.timeBonus += seconds;

    // 死线顺延，这样已流逝的时间不会被"追回"
    if (timeDeadline && !state.timeUp) {
      timeDeadline += seconds * 1000;
    } else {
      // 时间已耗尽后又加时：从现在起重新计时
      state.timeUp = false;
      timeDeadline = Date.now() + state.timeLeft * 1000;
      startTimer();
    }
    renderTimer();

    // 加时后如果重新获得时间，且之前判负了，恢复游戏
    if (state.timeUp) {
      state.timeUp = false;
    }
    if (state.over && state.loseReason === 'time') {
      state.over = false;
      state.loseReason = '';
      hideOverlay();
      startTimer();
    }
    return seconds;
  }

  /** 时间耗尽 */
  function onTimeUp() {
    if (state.over) return;
    loseLevel('时间到了', 'time');
  }

  /** 打开加时面板 */
  function openTimeOffer() {
    if (state.over && state.loseReason !== 'time') return;

    /* 打开加时面板时暂停倒计时：玩家在思考要不要花金币/看广告时，
       不应该被白扣时间。关闭面板（或加时完成）时会 resumeTimer()。 */
    pauseTimer();

    const coins = Store.state.coins || 0;
    const canCoin = coins >= Levels.COIN_TIME_COST;
    const left = Math.max(0, state.timeLeft);

    showOverlay(
      '<div class="pop">' +
        '<div class="pop-emoji">⏱️</div>' +
        '<h3>时间不够？</h3>' +
        '<p>当前还剩 <b>' + left + '</b> 秒，可以加一点时间继续。</p>' +
        '<div class="time-options">' +
          '<button class="time-opt primary" data-action="time-ad"' +
            (state.over ? '' : '') + '>' +
            '<span class="to-ico">📺</span>' +
            '<span class="to-main">' +
              '<span class="to-title">看广告 +' + Levels.AD_TIME_GAIN + ' 秒</span>' +
              '<span class="to-sub">免费，看完立即到账</span>' +
            '</span>' +
          '</button>' +
          '<button class="time-opt' + (canCoin ? '' : ' disabled') + '" ' +
            'data-action="' + (canCoin ? 'time-coin' : 'time-coin-lack') + '">' +
            '<span class="to-ico">🪙</span>' +
            '<span class="to-main">' +
              '<span class="to-title">用金币 +' + Levels.COIN_TIME_GAIN + ' 秒</span>' +
              '<span class="to-sub">当前金币 ' + coins + ' 枚</span>' +
            '</span>' +
            '<span class="to-cost">' + Levels.COIN_TIME_COST + ' 金币</span>' +
          '</button>' +
        '</div>' +
        '<div class="pop-actions" style="margin-top:14px">' +
          '<button class="btn ghost" data-action="time-close">' +
            (state.over ? '放弃本局' : '继续加油') +
          '</button>' +
        '</div>' +
      '</div>',
      { sticky: true }
    );
  }

  /**
   * 固定的棋盘"取景跨度"。
   * -------------------------------------------------------------------------
   * 之前 layoutBoard 用的是「当前这一关棋盘的实际跨度」来算格子大小。
   * 结果是：第 1 关牌少、跨度小（4.3×6.2）→ 卡片 73px；
   *        第 2 关牌多、跨度大（5.4×7.3）→ 卡片 62px；
   *        第 13 关（6.3×8.4）→ 卡片 55px。
   * 玩家看到的就是"第 1 关还挺大，第 2 关突然变小"，同一个游戏卡片大小跳来跳去。
   *
   * 现在改成：按当前屏幕长宽比，取 30 关里"最大网格"对应的跨度作为固定取景。
   * 这样同一台设备上不管哪一关，卡片大小都完全一致；换设备也能用满屏幕。
   * 网格上限在 Levels.fitGrid 里固定为 5 列 × 6 行（30 格，见 levels.js），
   * 所以 390 宽的手机上卡片能到 ~75px（≈第 1 关原来的 73px）。
   */
  const K_TILE = 0.98;
  const FRAME_CACHE = Object.create(null);

  /**
   * 按长宽比算固定取景跨度。
   * 网格最大列/行来自 Levels.fitGrid（与真正开局同一套逻辑），
   * 跨度 = (列数-1) + 最大抖动(2×jitter) + 卡片系数(K)。
   */
  function boardFrame(aspect) {
    const key = aspect.toFixed(3);
    if (FRAME_CACHE[key]) return FRAME_CACHE[key];

    let maxCols = 3, maxRows = 3;
    let jitter = 0.08;
    for (let lv = 1; lv <= Levels.TOTAL_LEVELS; lv++) {
      const row = levelData(lv);
      let area = 30;
      try {
        const cfg = Levels.levelConfig(lv, row.h);
        area = Math.ceil(cfg.areaF);
        jitter = Math.max(jitter, cfg.jitter || 0);
      } catch (e) { /* 保持默认 */ }
      const g = Levels.fitGrid(Math.max(16, area), aspect);
      if (g.cols > maxCols) maxCols = g.cols;
      if (g.rows > maxRows) maxRows = g.rows;
    }

    const frame = {
      spanX: maxCols - 1 + jitter * 2 + K_TILE,
      spanY: maxRows - 1 + jitter * 2 + K_TILE,
      cols: maxCols,
      rows: maxRows,
      k: K_TILE
    };
    FRAME_CACHE[key] = frame;
    return frame;
  }

  /**
   * 计算每张卡的像素位置。
   * 用「固定取景跨度」把格子大小算成一个和关卡无关的常数，
   * 保证：
   *   - 每一关的卡片大小完全一致（不会第 1 关大、第 2 关小）
   *   - 卡片永远完整落在棋盘区内，不会被裁掉
   *   - 棋盘在这块固定的格子上居中
   */
  function layoutBoard() {
    const board = $('#board');
    if (!board || !state.board || !state.cfg) {
      state.layout = null;
      return;
    }
    const w = board.clientWidth;
    const h = board.clientHeight;
    if (!w || !h) {
      state.layout = null;
      return;
    }

    const items = state.items;
    if (!items.length) {
      state.layout = null;
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.x < minX) minX = it.x;
      if (it.x > maxX) maxX = it.x;
      if (it.y < minY) minY = it.y;
      if (it.y > maxY) maxY = it.y;
    }

    // 按当前屏幕长宽比取固定取景（同一设备上各关一致）
    const frame = boardFrame(estimateBoardAspect());
    const K = frame.k;

    // 卡片相对格子的尺寸系数（0.95 表示略小于格子，能看出层叠）
    const padX = 4;
    const padY = 4;

    // 用固定跨度算格子，而不是这一关的实际跨度
    const cell = Math.max(24, Math.min(
      (w - padX * 2) / frame.spanX,
      (h - padY * 2) / frame.spanY
    ));

    // 这一关的牌可能比固定跨度小：按实际跨度居中
    const spanX = maxX - minX + K;
    const spanY = maxY - minY + K;

    state.layout = {
      cell: cell,
      k: K,
      // 让卡片包围盒在棋盘区里居中（用实际跨度，不是固定跨度）
      ox: (w - spanX * cell) / 2 - minX * cell,
      oy: (h - spanY * cell) / 2 - minY * cell,
      size: cell * K
    };
  }

  /* ==================== 5. 卡片渲染 ==================== */

  function itemScreenPos(item) {
    const L = state.layout;
    if (!L) return { x: 0, y: 0, size: 40 };
    return {
      x: L.ox + item.x * L.cell,
      y: L.oy + item.y * L.cell,
      size: L.size
    };
  }

  /**
   * 渲染棋盘。
   * 用「整块重建」保证 z 顺序正确，但只重建存在牌的位置，
   * 牌数 ≤ 96，重建成本可以接受。
   */
  function renderBoard(animateIn) {
    const board = $('#board');
    if (!board) return;
    if (!state.layout) {
      board.innerHTML = '';
      return;
    }

    const room = roomOf(state.level);
    const palette = room.items;
    const L = state.layout;
    const frag = document.createDocumentFragment();

    // 按 z 升序：后面的盖住前面的
    const sorted = state.items.slice().sort((a, b) => a.z - b.z);

    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      if (!item.alive) continue;
      const p = palette[item.type % palette.length];
      const isFree = isItemFree(item.id);

      const el = document.createElement('button');
      el.className = 'tile' + (isFree ? ' free' : ' locked') + (state.hintId === item.id ? ' hinted' : '');
      el.dataset.id = String(item.id);
      el.style.setProperty('--c', p.color);
      el.style.left = L.ox + item.x * L.cell + 'px';
      el.style.top = L.oy + item.y * L.cell + 'px';
      el.style.width = L.size + 'px';
      el.style.height = L.size + 'px';
      el.style.zIndex = String(10 + item.z);
      /* 图标占卡片的比例。原来是 0.5（51px 的卡片里图标只有 34px），
         玩家反馈"挑东西费劲"。提高到 0.62，图标约 42px，更好认。 */
      el.style.fontSize = Math.round(L.size * 0.62) + 'px';
      el.style.setProperty('--rot', ((item.id * 37) % 9 - 4) * 0.6 + 'deg');

      el.innerHTML = '<span class="tile-ico">' + p.icon + '</span>';

      if (animateIn) {
        el.style.setProperty('--delay', (item.z % 12) * 14 + 'ms');
        el.classList.add('drop-in');
      }

      // 点击统一由 #board 上的事件委托处理（见 bind()），
      // 这样每张牌都不需要单独挂监听，也避免了"后来变可点的牌没绑定"的问题

      frag.appendChild(el);
    }

    board.innerHTML = '';
    board.appendChild(frag);
  }

  function isItemFree(id) {
    const item = state.items[id];
    if (!item || !item.alive) return false;
    const ups = state.board.blockedBy[id];
    for (let k = 0; k < ups.length; k++) {
      if (state.items[ups[k]].alive) return false;
    }
    return true;
  }

  /**
   * 刷新所有卡片的「可点 / 被压」状态。
   *
   * 性能要点（2026-12 修复）：
   * 原实现在循环里对每张新露出的牌读一次 el.offsetWidth 来重放动画。
   * 读取 offsetWidth 会强制浏览器做一次完整的同步重排——棋盘有 162 张牌，
   * 只要一次点击同时露出 5 张，就要重排 5 遍，每遍都要遍历全部卡片。
   * 这是点击发黏的主因之一（实测刷新一次 12ms，CPU 降速后更明显）。
   *
   * 现在分两步：
   *   1) 先只改 class，不读任何布局信息；
   *   2) 全部改完后统一读一次 offsetWidth，再统一加动画。
   * 重排次数从 N 降到 1。
   */
  function refreshFreeState() {
    const nodes = $$('#board .tile');
    /** 刚变成可点的卡片，稍后统一播动画 */
    const revealed = [];

    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const id = Number(el.dataset.id);
      const free = isItemFree(id);
      const wasFree = el.classList.contains('free');

      if (free === wasFree) continue;   // 状态没变，不必碰 DOM

      el.classList.toggle('free', free);
      el.classList.toggle('locked', !free);
      if (free) {
        el.classList.remove('reveal');
        revealed.push(el);
      }
    }

    // 统一触发一次重排，再统一加动画
    if (revealed.length) {
      void nodes[0] && void nodes[0].offsetWidth;
      for (let i = 0; i < revealed.length; i++) revealed[i].classList.add('reveal');
    }
  }

  /* ==================== 6. 卡槽与消除 ==================== */

  function renderSlot() {
    const tray = $('#tray');
    if (!tray) return;
    const room = roomOf(state.level);
    const palette = room.items;
    // 广告槽位上锁的起始下标：7 个免费格 → 第 8 格是 SLOT_AD_START
    const firstLocked = SLOT_FREE + state.slotUnlockedCount;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < SLOT_TOTAL; i++) {
      const isAd = SLOT_AD.indexOf(i) >= 0;
      const locked = isAd && i >= firstLocked;

      const box = document.createElement('div');
      box.className = 'slot';
      box.dataset.index = String(i);

      if (locked) {
        box.classList.add('slot-ad');
        // 只允许按顺序解锁：只有“下一个”广告位可以点
        if (i === firstLocked) {
          box.classList.add('slot-ad-next');
          const tag = document.createElement('span');
          tag.className = 'slot-lock';
          tag.textContent = '🎬';
          box.appendChild(tag);
          box.addEventListener('click', () => openSlotAdOffer());
        } else {
          box.classList.add('slot-ad-wait');
          const tag = document.createElement('span');
          tag.className = 'slot-lock';
          tag.textContent = '🔒';
          box.appendChild(tag);
        }
        frag.appendChild(box);
        continue;
      }

      const entry = state.slot[i];
      if (entry) {
        const p = palette[entry.type % palette.length];
        const t = document.createElement('div');
        t.className = 'slot-tile';
        t.style.setProperty('--c', p.color);
        t.innerHTML = '<span>' + p.icon + '</span>';
        box.appendChild(t);
      }
      if (isAd) box.classList.add('slot-ad-open');
      frag.appendChild(box);
    }

    tray.innerHTML = '';
    tray.appendChild(frag);
    updateSlotWarning();
  }

  function updateSlotWarning() {
    const warn = $('#slotWarn');
    if (!warn) return;
    const cap = slotCapacity();
    const n = state.slot.length;
    const left = cap - n;

    const prevLeft = updateSlotWarning.prev;
    updateSlotWarning.prev = left;

    // 卡槽托盘同步变色，让"快满了"更醒目
    const tray = $('#tray');
    if (tray) {
      tray.classList.toggle('tray-danger', left <= 1);
      tray.classList.toggle('tray-caution', left === 2);
    }
    // 卡槽标题顺带显示"已放 N/9"，玩家能一眼看清放了多少
    const label = document.querySelector('.tray-label');
    if (label) label.textContent = '暂存卡槽 · 已放 ' + n + '/' + cap;

    warn.className = 'slot-warn';
    if (left <= 1) {
      warn.classList.add('danger');
      warn.textContent = left <= 0 ? '卡槽已满' : '只剩 1 格！';
      // 卡槽告急要有声音提醒（只在首次进入告急状态时响，避免每次都响）
      if (left === 1 && prevLeft !== 1 && prevLeft !== 0) Sound.warn();
    } else if (left === 2) {
      warn.classList.add('caution');
      warn.textContent = '只剩 2 格';
      if (prevLeft !== 2) Sound.warn();
    } else {
      warn.textContent = '';
    }
  }

  function slotCapacity() {
    // 7 格免费 + 每看一次广告多 1 格（最多 9 格）
    return SLOT_FREE + state.slotUnlockedCount;
  }

  function updateHud() {
    const remain = state.items.filter((it) => it.alive).length;
    const inSlot = state.slot.length;

    const leftEl = $('#leftCount');
    if (leftEl) leftEl.textContent = '还剩 ' + remain + ' 件 · 槽内 ' + inSlot;

    const comboEl = $('#comboTag');
    if (comboEl) {
      if (state.combo >= 2) {
        comboEl.textContent = '连消 ×' + state.combo;
        comboEl.classList.add('show');
      } else {
        comboEl.classList.remove('show');
        comboEl.textContent = '';
      }
    }
  }

  function onTileClick(id) {
    if (state.busy || state.over) return;
    const item = state.items[id];
    if (!item || !item.alive) return;
    if (!isItemFree(id)) {
      toast('上面还有东西压着');
      return;
    }
    const cap = slotCapacity();
    if (state.slot.length >= cap) return;

    Sound.tap();
    haptic(8);          // 点一张牌：轻微一震
    pushHistory();

    state.hintId = -1;
    item.alive = false;
    state.freeCount--;

    const entry = { id: id, type: item.type };
    state.slot.push(entry);

    // 视觉：卡片飞进卡槽
    flyToSlot(id, entry.type);

    // 立刻从棋盘移除
    const node = $('#board .tile[data-id="' + id + '"]');
    if (node) {
      node.classList.add('taken');
      setTimeout(() => node.remove(), 180);
    }

    refreshFreeState();
    renderSlot();
    updateHud();

    // 三连判断：立刻做（不阻塞下一次点击），只是把动画留一点时间
    resolveSlot();
  }

  function flyToSlot(id, type) {
    const node = $('#board .tile[data-id="' + id + '"]');
    const tray = $('#tray');
    if (!node || !tray) return;

    const room = roomOf(state.level);
    const p = room.items[type % room.items.length];

    const a = node.getBoundingClientRect();
    const box = $('#slotWarn');
    // 找到目标格子：即将进入的那一格
    const targetIndex = state.slot.length - 1;
    const targetBox = tray.children[targetIndex] || tray.children[0];
    const b = targetBox ? targetBox.getBoundingClientRect() : (box ? box.getBoundingClientRect() : a);

    const ghost = document.createElement('div');
    ghost.className = 'fly-tile';
    ghost.style.setProperty('--c', p.color);
    ghost.textContent = p.icon;
    ghost.style.left = a.left + 'px';
    ghost.style.top = a.top + 'px';
    ghost.style.width = a.width + 'px';
    ghost.style.height = a.height + 'px';
    ghost.style.fontSize = Math.round(a.width * 0.62) + 'px';

    const cx = b.left + b.width / 2 - (a.left + a.width / 2);
    const cy = b.top + b.height / 2 - (a.top + a.height / 2);
    const scale = Math.max(0.4, b.width / Math.max(1, a.width));

    ghost.style.setProperty('--dx', cx.toFixed(1) + 'px');
    ghost.style.setProperty('--dy', cy.toFixed(1) + 'px');
    ghost.style.setProperty('--sc', scale.toFixed(3));

    document.body.appendChild(ghost);
    Sound.drop();

    setTimeout(() => ghost.remove(), 420);
  }

  async function resolveSlot() {
    if (state.over) return;

    const counts = new Map();
    for (const s of state.slot) counts.set(s.type, (counts.get(s.type) || 0) + 1);

    let tripleType = -1;
    for (const [t, n] of counts) {
      if (n >= 3) {
        tripleType = t;
        break;
      }
    }

    if (tripleType < 0) {
      state.combo = 0;
      updateHud();
      checkGameState();
      return;
    }

    // 找出 3 个并消除
    const idxs = [];
    state.slot.forEach((s, i) => {
      if (s.type === tripleType) idxs.push(i);
    });
    const removeIdx = idxs.slice(0, 3);

    state.busy = true;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    const tray = $('#tray');
    removeIdx.forEach((i) => {
      const box = tray.children[i];
      const tile = box && box.querySelector('.slot-tile');
      if (tile) {
        tile.classList.add('clearing');
        burstAt(box, state.slot[i].type);
      }
    });

    Sound.match(state.combo);
    haptic(state.combo >= 2 ? [12, 28, 12, 28, 12] : [14, 24, 14]);

    await wait(260);
    const set = new Set(removeIdx);
    state.slot = state.slot.filter((_, i) => !set.has(i));
    renderSlot();
    updateHud();
    state.busy = false;

    // 连锁：消除后可能继续凑成三连（理论上一次只消一组，这里留扩展位）
    if (state.slot.length && counts.get(tripleType) >= 6) {
      resolveSlot();
      return;
    }
    checkGameState();
  }

  function burstAt(box, type) {
    const rect = box.getBoundingClientRect();
    const room = roomOf(state.level);
    const p = room.items[type % room.items.length];

    for (let i = 0; i < 6; i++) {
      const dot = document.createElement('div');
      dot.className = 'spark';
      dot.style.setProperty('--c', p.color);
      dot.style.left = rect.left + rect.width / 2 + 'px';
      dot.style.top = rect.top + rect.height / 2 + 'px';
      const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
      const dist = 22 + Math.random() * 18;
      dot.style.setProperty('--tx', Math.cos(ang) * dist + 'px');
      dot.style.setProperty('--ty', Math.sin(ang) * dist + 'px');
      document.body.appendChild(dot);
      setTimeout(() => dot.remove(), 520);
    }
  }

  function checkGameState() {
    if (state.over) return;

    const remain = state.items.filter((it) => it.alive).length;
    const cap = slotCapacity();

    // 通关：棋盘清空 + 卡槽清空
    if (remain === 0 && state.slot.length === 0) {
      winLevel();
      return;
    }

    // 失败：卡槽满且无法消除
    if (state.slot.length >= cap) {
      loseLevel('卡槽满了');
      return;
    }

    // 棋盘空但槽里还有牌（理论上不会发生，作为兜底）
    if (remain === 0 && state.slot.length > 0) {
      loseLevel('没有可拿的物品了');
    }
  }

  /* ==================== 7. 道具 ==================== */

  function renderProps() {
    const map = { undo: 'cnt-undo', remove: 'cnt-remove', shuffle: 'cnt-shuffle', hint: 'cnt-hint' };
    for (const k in map) {
      const el = document.getElementById(map[k]);
      if (el) {
        el.textContent = String(state.props[k]);
        el.parentElement.classList.toggle('empty', state.props[k] <= 0);
      }
    }
  }

  function pushHistory() {
    if (state.over) return;
    const snap = {
      slot: state.slot.map((s) => ({ id: s.id, type: s.type })),
      alive: state.items.map((it) => it.alive),
      freeCount: state.freeCount
    };
    state.history.push(snap);
    if (state.history.length > 60) state.history.shift();
  }

  function useProp(kind) {
    if (state.busy || state.over || isOverlayOpen()) return;

    if (state.props[kind] <= 0) {
      offerPropAd(kind);
      return;
    }

    // 埋点：使用道具
    if (window.Analytics) {
      Analytics.track('prop_use', {
        level: state.level,
        sid: Analytics.session(),
        prop: kind
      });
    }

    if (kind === 'undo') return doUndo();
    if (kind === 'remove') return doRemove();
    if (kind === 'shuffle') return doShuffle();
    if (kind === 'hint') return doHint();
  }

  function consume(kind) {
    state.props[kind] = Math.max(0, state.props[kind] - 1);
    renderProps();
  }

  function doUndo() {
    if (!state.history.length) {
      toast('没有可撤销的操作');
      return;
    }
    consume('undo');
    const snap = state.history.pop();

    // 还原棋盘
    state.items.forEach((it, i) => {
      it.alive = snap.alive[i];
    });
    state.slot = snap.slot;
    state.freeCount = snap.freeCount;
    state.combo = 0;

    Sound.click();
    renderBoard();
    renderSlot();
    updateHud();
    toast('退回上一步');
  }

  function doRemove() {
    if (!state.slot.length) {
      toast('卡槽是空的');
      return;
    }
    consume('remove');
    pushHistory();

    const n = Math.min(3, state.slot.length);
    for (let k = 0; k < n; k++) {
      const entry = state.slot.pop();
      const item = state.items[entry.id];
      if (item) item.alive = true;
    }
    state.freeCount += n;
    state.combo = 0;

    Sound.unlockSlot();
    renderBoard();
    renderSlot();
    updateHud();
    toast('取回 ' + n + ' 件物品');
  }

  function doShuffle() {
    const aliveMask = new Uint8Array(state.items.length);
    let aliveCount = 0;
    for (let i = 0; i < state.items.length; i++) {
      if (state.items[i].alive) {
        aliveMask[i] = 1;
        aliveCount++;
      }
    }
    if (aliveCount < 3) {
      toast('没有可洗的物品');
      return;
    }

    // 用反向生成在“存活牌”子图上重新分配图案
    // → 洗完之后依然有一条必定成立的解法，不会洗出死局
    const newTypes = Engine.regenerateTypesStable(state.board, aliveMask, state.cfg.types, Math.random);
    if (!newTypes) {
      toast('这次洗不动，再试一次');
      return;
    }

    consume('shuffle');
    pushHistory();

    for (let i = 0; i < state.items.length; i++) {
      if (newTypes[i] >= 0) state.items[i].type = newTypes[i];
    }

    state.combo = 0;
    state.hintId = -1;
    Sound.click();
    renderBoard();
    renderSlot();
    updateHud();

    toast('已重新摆放');
    checkGameState();
  }

  function doHint() {
    // 优先提示能立刻凑成三连的牌
    const aliveIds = [];
    for (let i = 0; i < state.items.length; i++) {
      if (state.items[i].alive && isItemFree(i)) aliveIds.push(i);
    }
    if (!aliveIds.length) {
      toast('没有可点的物品了');
      return;
    }
    consume('hint');

    const cap = slotCapacity();
    const counts = new Map();
    for (const s of state.slot) counts.set(s.type, (counts.get(s.type) || 0) + 1);

    let pick = -1;
    let bestScore = -Infinity;
    for (const id of aliveIds) {
      const t = state.items[id].type;
      const c = counts.get(t) || 0;
      let score = c * 100;
      if (c === 0 && state.slot.length >= cap - 1) score -= 500;
      // 露出下面已有的图案，加分
      const downs = state.board.covers[id];
      for (const d of downs) {
        if (state.items[d].alive && (counts.get(state.items[d].type) || 0) > 0) score += 10;
      }
      if (score > bestScore) {
        bestScore = score;
        pick = id;
      }
    }

    state.hintId = pick;
    renderBoard();
    refreshFreeState();
    Sound.click();
    toast('试试高亮的这件');
    setTimeout(() => {
      if (state.hintId === pick) {
        state.hintId = -1;
        const el = $('#board .tile.hinted');
        if (el) el.classList.remove('hinted');
      }
    }, 2400);
  }

  /* ==================== 8. 广告 ==================== */

  const AD_SECONDS = 5;

  /**
   * 激励视频占位：倒计时结束后回调。
   * 正式接入抖音/微信时，把这里替换成平台 SDK 的 rewardedVideoAd。
   */
  function playAd(reason, onDone) {
    Store.state.stats.ads++;
    Store.save();

    /* 看广告时暂停倒计时：
       否则玩家看 5 秒广告会被白扣 5 秒，这既不公平，
       也会让人看到"看广告时倒计时还在走"而不敢看。
       注意：失败态（state.over）下计时器本来就已经停了，pauseTimer 是幂等的。 */
    pauseTimer();

    // 埋点：广告开始
    if (window.Analytics) {
      Analytics.track('ad_show', {
        level: state.level,
        sid: Analytics.session(),
        reason: reason || ''
      });
    }

    let left = AD_SECONDS;
    const ov = showOverlay(
      '<div class="ad-wrap">' +
        '<div class="ad-tag">广告</div>' +
        '<div class="ad-title">' + (reason || '观看广告') + '</div>' +
        '<div class="ad-stage">' +
        '<div class="ad-ring"><span id="adLeft">' + left + '</span></div>' +
        '<div class="ad-note">原型占位 · 正式版接入平台激励视频</div>' +
        '</div>' +
        '<div class="ad-bar"><i id="adBar"></i></div>' +
        '</div>',
      { sticky: true }
    );

    const bar = document.getElementById('adBar');
    const num = document.getElementById('adLeft');
    if (bar) {
      bar.style.transition = 'width ' + AD_SECONDS + 's linear';
      requestAnimationFrame(() => {
        bar.style.width = '100%';
      });
    }

    const timer = setInterval(() => {
      left--;
      if (num) num.textContent = String(Math.max(0, left));
      if (left <= 0) {
        clearInterval(timer);
        ov.close();
        // 埋点：广告看完
        if (window.Analytics) {
          Analytics.track('ad_complete', {
            level: state.level,
            sid: Analytics.session(),
            reason: reason || ''
          });
        }
        setTimeout(() => {
          // 先恢复计时，再执行奖励回调。
          // 如果当前是失败态（over=true），resumeTimer 不会重开计时，
          // 由回调里各自的复活逻辑去 startTimer()。
          resumeTimer();
          onDone && onDone();
        }, 180);
      }
    }, 1000);

    // 中途关闭视为放弃
    adAbort = () => {
      clearInterval(timer);
      ov.close();
      // 埋点：广告中途关闭——这个比例很关键，太高说明广告体验差
      if (window.Analytics) {
        Analytics.track('ad_abort', {
          level: state.level,
          sid: Analytics.session(),
          reason: reason || ''
        });
      }
      // 中途关掉也一样要恢复计时
      resumeTimer();
      toast('已跳过广告');
    };
  }

  let adAbort = null;

  function offerPropAd(kind) {
    const names = { undo: '撤销', remove: '移出', shuffle: '洗牌', hint: '提示' };
    showOverlay(
      '<div class="pop">' +
        '<div class="pop-emoji">🎬</div>' +
        '<h3>' + names[kind] + '用完了</h3>' +
        '<p>看一段短广告，换 1 次「' + names[kind] + '」</p>' +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="prop-ad" data-arg="' + kind + '">看广告 +1 次</button>' +
        '<button class="btn ghost" data-action="close-overlay">算了</button>' +
        '</div>' +
        '</div>'
    );
  }

  function openSlotAdOffer() {
    const cap = slotCapacity();
    if (cap >= SLOT_TOTAL) {
      toast('卡槽已经全部解锁了');
      return;
    }
    showOverlay(
      '<div class="pop">' +
        '<div class="pop-emoji">🎬</div>' +
        '<h3>解锁卡槽</h3>' +
        '<p>看一段短广告，本局卡槽会多出一格。</p>' +
        '<p class="pop-note">两个广告位需分别解锁，本局有效</p>' +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="slot-ad">看广告解锁卡槽</button>' +
        '<button class="btn ghost" data-action="close-overlay">先不用</button>' +
        '</div>' +
        '</div>'
    );
  }

  /* ==================== 9. 结算 ==================== */

  function winLevel() {
    state.over = true;
    state.busy = false;
    stopTimer();
    const level = state.level;
    const secs = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));

    // 星级：剩余槽位越多、连消越高，星级越高
    const cap = slotCapacity();
    const freeSlot = cap - state.slot.length;
    let stars = 1;
    if (state.maxCombo >= 3 && secs < 240) stars = 3;
    else if (freeSlot >= 3 && secs < 400) stars = 2;
    stars = clamp(stars, 1, 3);

    const reward = stars * COIN_PER_STAR + (state.maxCombo >= 3 ? 10 : 0);
    const rec = Store.recordWin(level, stars, reward);

    // 埋点：通关
    if (window.Analytics) {
      Analytics.track('level_win', {
        level: level,
        sid: Analytics.session(),
        secs: secs,
        stars: stars,
        combo: state.maxCombo,
        slotUsed: state.slot.length,
        cap: slotCapacity()
      });
    }

    Sound.win();
    haptic([18, 40, 18]);

    const isLast = level >= Levels.TOTAL_LEVELS;
    const nextLevel = Math.min(Levels.TOTAL_LEVELS, level + 1);

    // 本关是否解锁了新的房间拼图（房间进度 0→1→2→3）
    const roomIdx = Levels.roomOf(level);
    const roomDone = roomClearedCount(roomIdx);
    const roomFull = roomDone >= 3;
    const justPiece = roomDone - 1; // 刚点亮的是第几块

    const roomName = Engine.ROOMS[roomIdx].name;

    // 三关全部通过：直接给出 3D 房间展示（这是本房间的高光时刻）
    if (roomFull) {
      showRoomComplete(roomIdx, {
        stars: stars,
        reward: reward,
        secs: secs,
        maxCombo: state.maxCombo,
        isNewBest: rec.isNewBest,
        justPiece: justPiece,
        isLast: isLast,
        nextLevel: nextLevel
      });
      updateHomeProgress();
      return;
    }

    const roomCta = '查看 ' + roomName + ' · 已归位 ' + roomDone + '/3';

    showOverlay(
      '<div class="pop pop-win">' +
        '<div class="win-rays"></div>' +
        '<div class="pop-emoji">🎉</div>' +
        '<h3>收拾干净！</h3>' +
        '<div class="stars-big">' +
        [1, 2, 3].map((i) => '<span class="' + (i <= stars ? 'on' : '') + '" style="--d:' + i * 90 + 'ms">★</span>').join('') +
        '</div>' +
        '<div class="win-stats">' +
        '<div><b>' + secs + '</b><span>用时(秒)</span></div>' +
        '<div><b>' + (state.combo >= 2 ? '×' + state.maxCombo : '—') + '</b><span>最高连消</span></div>' +
        '<div><b>+' + reward + '</b><span>金币</span></div>' +
        '</div>' +
        // 每过一关都展示房间拼图进度
        '<div class="win-puzzle">' +
        '<div class="wp-title">' + roomName + ' · 房间拼图 ' + roomDone + '/3</div>' +
        Room3D.puzzleBar(roomDone) +
        '</div>' +
        (rec.isNewBest ? '<p class="pop-note good">刷新了本关最好成绩</p>' : '') +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="next">下一关 · 第 ' + nextLevel + ' 关</button>' +
        '<button class="btn ghost" data-action="room" data-arg="' + roomIdx + '">' + roomCta + '</button>' +
        '</div>' +
        '<p class="pop-note">再通过 ' + (3 - roomDone) + ' 关，就能看到这个房间的 3D 全景</p>' +
        '</div>',
      { sticky: true }
    );

    state.pendingRoom = null;
    updateHomeProgress();
  }

  /**
   * 房间三关全部通关时的庆祝页：
   * 直接呈现实时 3D 房间，并保留星级与奖励信息。
   */
  function showRoomComplete(roomIdx, info) {
    const room = Engine.ROOMS[roomIdx];
    roomRot = -24;

    showOverlay(
      '<div class="pop room-sheet room-complete">' +
        '<div class="win-rays"></div>' +
        '<div class="rc-badge">房间完成</div>' +
        '<h3>' + room.icon + ' ' + room.name + '</h3>' +
        '<div class="stars-big rc-stars">' +
        [1, 2, 3].map((i) => '<span class="' + (i <= info.stars ? 'on' : '') + '" style="--d:' + i * 90 + 'ms">★</span>').join('') +
        '</div>' +
        Room3D.render(room.key, 3, roomRot) +
        Room3D.puzzleBar(3) +
        '<p class="rs-hint">按住并左右拖动，可以旋转查看整个房间</p>' +
        '<div class="win-stats rc-stats">' +
        '<div><b>' + info.secs + '</b><span>用时(秒)</span></div>' +
        '<div><b>' + (info.maxCombo >= 2 ? '×' + info.maxCombo : '—') + '</b><span>最高连消</span></div>' +
        '<div><b>+' + info.reward + '</b><span>金币</span></div>' +
        '</div>' +
        (info.isNewBest ? '<p class="pop-note good">刷新了本关最好成绩</p>' : '') +
        '<div class="pop-actions">' +
        (info.isLast
          ? '<button class="btn primary" data-action="map">回到关卡地图</button>'
          : '<button class="btn primary" data-action="next">下一关 · 第 ' + info.nextLevel + ' 关</button>') +
        '<button class="btn ghost" data-action="close-overlay">收下这个房间</button>' +
        '</div>' +
        '</div>',
      { sticky: true }
    );

    const sheet = document.querySelector('#overlay .sheet');
    if (sheet) {
      // 让刚点亮的家具播放入场动画
      const nodes = sheet.querySelectorAll('.r3-node');
      let idx = 0;
      for (const node of nodes) {
        if (node.classList.contains('wall')) continue;
        if (idx === info.justPiece) {
          node.classList.add('just-on');
          setTimeout(() => node.classList.remove('just-on'), 950);
          break;
        }
        idx++;
      }
      bindRoomDrag(sheet, roomIdx, 3);
    }

    Sound.unlockSlot();
    haptic([20, 50, 20, 50, 20]);
    state.pendingRoom = null;
  }

  function loseLevel(reason, cause) {
    if (state.over) return;
    state.over = true;
    state.busy = false;
    state.loseReason = cause || 'slot';
    stopTimer();
    Store.recordLose(state.maxCombo);
    Sound.lose();
    haptic([30, 60, 30]);

    const remain = state.items.filter((it) => it.alive).length;
    const cap = slotCapacity();
    const canAd = state.screen === 'game';
    const isTimeout = state.loseReason === 'time';

    // 埋点：失败（记录原因与卡槽状态，方便判断是不是卡槽不够）
    if (window.Analytics) {
      Analytics.track('level_lose', {
        level: state.level,
        sid: Analytics.session(),
        reason: reason,
        cause: state.loseReason,
        cap: cap,
        remain: remain,
        secs: Math.max(1, Math.round((Date.now() - state.startedAt) / 1000))
      });
    }
    const slotFull = cap >= SLOT_TOTAL;         // 卡槽已到 9 格上限

    // 只有「还有卡槽可解锁」时才展示扩容按钮。
    // 9 格全开之后没有可解锁的格子，按钮必须整个隐藏，不能留一个点不动的占位。
    let rescueBtn = '';
    if (canAd && !slotFull && !isTimeout) {
      rescueBtn =
        '<button class="btn ghost" data-action="lose-slot-ad">' +
        '📺 看广告解锁卡槽</button>';
    }

    // 失败原因细分，给更有用的建议
    let tip = '先清掉能凑成三连的，再动其他的';
    if (isTimeout) {
      tip = '时间到了 —— 下次优先清掉卡槽里已有的对子，能省不少时间';
    } else if (slotFull) {
      tip = '卡槽已是最大 ' + SLOT_TOTAL + ' 格 —— 试着先消掉槽里的对子，再点新图案';
    } else if (cap === SLOT_FREE) {
      tip = '两个广告位还没解锁，扩到 9 格会宽松不少';
    }

    showOverlay(
      '<div class="pop pop-lose">' +
        '<div class="pop-emoji">' + (isTimeout ? '⏰' : '😵') + '</div>' +
        '<h3>' + reason + '</h3>' +
        '<p>' + (isTimeout
          ? '还剩 <b>' + remain + '</b> 件没收拾，时间不够用了。'
          : '还剩 <b>' + remain + '</b> 件没收拾，差一点点。') + '</p>' +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="restart">再来一次</button>' +
        (isTimeout ? '<button class="btn ghost" data-action="time-add">⏱️ 加时间继续</button>' : '') +
        rescueBtn +
        '<button class="btn ghost" data-action="map">返回地图</button>' +
        '</div>' +
        '<p class="pop-note">小提示：' + tip + '</p>' +
        '</div>',
      { sticky: true }
    );
  }

  /* ==================== 10. 首页 / 教程 / 设置 ==================== */

  function updateHomeProgress() {
    const el = $('#homeProgress');
    const btn = $('#playBtnText');
    const store = Store.state;
    if (el) {
      if (store.stats.wins === 0) {
        el.textContent = '一共 ' + Levels.TOTAL_LEVELS + ' 关 · 进度存在本机';
      } else {
        el.textContent =
          '已收拾 ' + Store.clearedCount + ' 个房间 · ' + Store.totalStars + ' 颗星 · 🪙 ' + store.coins;
      }
    }
    if (btn) {
      btn.textContent = store.unlocked > 1 ? '继续第 ' + store.unlocked + ' 关' : '开始收拾';
    }
  }

  function showTutorial() {
    showOverlay(
      '<div class="pop pop-tutorial">' +
        '<div class="pop-emoji">🧺</div>' +
        '<h3>怎么收拾</h3>' +
        '<ul class="howto-list">' +
        '<li><b>点</b>最上面能拿的物品，它会进到底部卡槽。</li>' +
        '<li>卡槽里凑够 <b>3 个一样</b>的，自动消除。</li>' +
        '<li>卡槽 <b>9 格</b>，默认开放 7 格，满了就失败。</li>' +
        '<li>道具能救急：撤销、移出、洗牌、提示。</li>' +
        '</ul>' +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="tutorial-ok">开始吧</button>' +
        '</div>' +
        '</div>'
    );
    void wait;
  }

  function showSettings() {
    const s = Store.state;
    showOverlay(
      '<div class="pop">' +
        '<h3>设置</h3>' +
        '<div class="setting-list">' +
        '<div class="setting-row"><span>音效</span>' +
        '<button class="switch' + (s.sound ? ' on' : '') + '" data-action="toggle-sound"><i></i></button></div>' +
        '<div class="setting-row"><span>震动反馈</span>' +
        '<button class="switch' + (s.haptic ? ' on' : '') + '" data-action="toggle-haptic"><i></i></button></div>' +
        '</div>' +
        '<div class="legal-box">' +
        '<div class="legal-row" data-action="about">' +
        '<span>ℹ️ 关于本游戏</span><span class="legal-arrow">›</span></div>' +
        '<div class="legal-row" data-action="terms">' +
        '<span>📄 用户协议</span><span class="legal-arrow">›</span></div>' +
        // 开发者自查数据面板：只在带 ?dev=1 时出现，普通玩家看不到
        (DEV_MODE
          ? '<div class="legal-row" data-action="devstats">' +
            '<span>📊 本机数据（开发者）</span><span class="legal-arrow">›</span></div>'
          : '') +
        '</div>' +
        '<p class="ai-notice">本游戏部分美术素材由 AI 辅助生成，已做人工审核与修改。</p>' +
        '<div class="pop-actions">' +
        '<button class="btn ghost danger" data-action="reset-ask">清空进度</button>' +
        '<button class="btn primary" data-action="close-overlay">关闭</button>' +
        '</div>' +
        '</div>'
    );
  }

  /* ---------- 开发者数据面板 ---------- */

  function showDevStats() {
    if (!window.Analytics) {
      toast('埋点模块未加载');
      return;
    }

    const s = Analytics.summary();
    const rates = Analytics.passRates();

    // 关卡漏斗：把进入 / 通关 / 失败并列出来
    const levelSet = new Set();
    Object.keys(s.levelStart).forEach((k) => levelSet.add(Number(k)));
    Object.keys(s.levelWin).forEach((k) => levelSet.add(Number(k)));
    Object.keys(s.levelLose).forEach((k) => levelSet.add(Number(k)));
    const levels = Array.from(levelSet).sort((a, b) => a - b).slice(0, 12);

    let funnel = '';
    if (!levels.length) {
      funnel = '<p class="dev-empty">还没有对局数据。先去玩几局再回来看。</p>';
    } else {
      funnel = '<table class="dev-table"><thead><tr>' +
        '<th>关卡</th><th>进入</th><th>通关</th><th>失败</th><th>通过率</th>' +
        '</tr></thead><tbody>';
      for (const lv of levels) {
        const st = s.levelStart[lv] || 0;
        const w = s.levelWin[lv] || 0;
        const l = s.levelLose[lv] || 0;
        const rate = w + l ? Math.round((w / (w + l)) * 100) : 0;
        funnel += '<tr><td>' + lv + '</td><td>' + st + '</td><td>' + w +
          '</td><td>' + l + '</td><td>' + rate + '%</td></tr>';
      }
      funnel += '</tbody></table>';
    }

    // 广告完成率
    const adRate = s.adWatch ? Math.round((s.adComplete / s.adWatch) * 100) : 0;

    const html =
      '<div class="pop dev-sheet">' +
        '<h3>本机数据</h3>' +
        '<p class="dev-note">以下数据只存在这台设备上，不会上传。</p>' +

        '<div class="dev-cards">' +
          '<div class="dev-card"><b>' + s.total + '</b><span>事件总数</span></div>' +
          '<div class="dev-card"><b>' + s.sessions + '</b><span>对局会话</span></div>' +
          '<div class="dev-card"><b>' + s.adWatch + '</b><span>广告次数</span></div>' +
          '<div class="dev-card"><b>' + adRate + '%</b><span>广告看完率</span></div>' +
        '</div>' +

        '<h4 class="dev-h4">关卡漏斗</h4>' +
        funnel +

        '<div class="dev-actions">' +
          '<button class="btn ghost" data-action="dev-export">导出 JSON</button>' +
          '<button class="btn ghost danger" data-action="dev-clear">清空数据</button>' +
          '<button class="btn primary" data-action="back-settings">返回</button>' +
        '</div>' +
      '</div>';

    showOverlay(html, { sticky: true });
  }

  /** 导出埋点数据为 JSON 文件 */
  function exportDevData() {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        summary: Analytics.summary(),
        passRates: Analytics.passRates(),
        raw: JSON.parse(localStorage.getItem('room_item_match_events_v1') || '[]')
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'room-item-match-stats-' + Date.now() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('已导出 JSON');
    } catch (e) {
      toast('导出失败');
    }
  }

  /* ---------- 关于 / 用户协议 ---------- */

  function showAbout() {
    showOverlay(
      '<div class="pop about-sheet">' +
        '<div class="pop-emoji">🧺</div>' +
        '<h3>房间物品消消乐</h3>' +
        '<p class="about-ver">版本 1.0.0</p>' +
        '<div class="about-list">' +
        '<div class="about-row"><span>游戏类型</span><b>堆叠三消 / 休闲益智</b></div>' +
        '<div class="about-row"><span>关卡数量</span><b>30 关 · 10 个房间</b></div>' +
        '<div class="about-row"><span>数据存储</span><b>仅保存在本机，不联网</b></div>' +
        '</div>' +
        '<div class="ai-block">' +
        '<div class="ai-block-title">🤖 AI 素材标识</div>' +
        '<p>本游戏部分美术素材由 AI 辅助生成，已做人工审核与修改。</p>' +
        '<p class="ai-sub">所有 AI 辅助素材均经人工筛选、调整与二次绘制，不包含第三方受版权保护的内容。</p>' +
        '</div>' +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="terms">查看用户协议</button>' +
        '<button class="btn ghost" data-action="back-settings">返回设置</button>' +
        '</div>' +
        '</div>'
    );
  }

  function showTerms() {
    showOverlay(
      '<div class="pop terms-sheet">' +
        '<h3>用户协议</h3>' +
        '<div class="terms-body">' +
        '<p class="terms-updated">最近更新：2026 年 11 月</p>' +

        '<h4>1. 协议的接受</h4>' +
        '<p>本协议是您与本游戏之间关于使用「房间物品消消乐」（以下简称"本游戏"）所订立的协议。' +
        '您开始游玩、点击同意或继续使用本游戏，即视为已阅读并同意本协议全部内容。</p>' +

        '<h4>2. 游戏服务</h4>' +
        '<p>本游戏为单机休闲游戏，无需注册账号，不收集您的个人身份信息。' +
        '游戏进度、星级、金币等数据仅保存在您的设备本地，卸载或清除浏览器数据后将无法恢复。</p>' +

        '<h4>3. 虚拟物品与广告</h4>' +
        '<p>游戏内的金币、道具、卡槽解锁等均为游戏内虚拟内容，不具有现实货币价值。' +
        '本游戏通过激励视频广告提供部分增益（如卡槽扩容、道具补充）。' +
        '广告均为用户主动选择观看，不设置强制观看或诱导点击。</p>' +

        '<h4>4. AI 辅助生成内容说明</h4>' +
        '<p><b>4.1</b> 本游戏的部分美术素材（包括房间场景插画、图标等）由人工智能技术辅助生成，' +
        '并已由人工进行筛选、审核与修改，确保内容健康、无侵权、符合相关法律法规要求。</p>' +
        '<p><b>4.2</b> 依据《互联网信息服务深度合成管理规定》《生成式人工智能服务管理暂行办法》等规定，' +
        '本游戏对所涉及的 AI 辅助生成内容作出明确标识，您可在游戏内「设置 — 关于本游戏」页面查看相关说明。</p>' +
        '<p><b>4.3</b> 本游戏不使用 AI 技术生成或合成任何真实人物的肖像、声音或身份信息，' +
        '不涉及深度合成人物形象。</p>' +
        '<p><b>4.4</b> 游戏的核心玩法逻辑、关卡生成算法、数值难度体系均为人工设计与实现，' +
        'AI 仅辅助部分视觉素材的生产。</p>' +
        '<p><b>4.5</b> 如您认为游戏内任何内容侵犯了您的合法权益，可通过下方联系方式反馈，' +
        '我们将在核实后及时处理。</p>' +

        '<h4>5. 用户行为规范</h4>' +
        '<p>您承诺不利用本游戏从事任何违法违规活动，不通过技术手段破解、篡改游戏数据，' +
        '不以任何方式干扰游戏正常运行。</p>' +

        '<h4>6. 知识产权</h4>' +
        '<p>本游戏的程序代码、玩法设计、关卡结构、界面设计及美术素材的知识产权归开发者所有。' +
        '未经书面许可，不得复制、传播、反编译或用于商业用途。</p>' +

        '<h4>7. 免责声明</h4>' +
        '<p>本游戏按"现状"提供。因设备故障、系统升级、浏览器限制等不可抗力导致的进度丢失或服务中断，' +
        '我们不承担赔偿责任，但会尽力提供技术支持。</p>' +

        '<h4>8. 未成年人保护</h4>' +
        '<p>未成年人应在监护人指导下使用本游戏，合理安排游戏时间。' +
        '本游戏不含内购，不诱导消费。</p>' +

        '<h4>9. 协议变更</h4>' +
        '<p>我们可能根据法律法规或业务调整更新本协议，更新后将在游戏内公示。' +
        '继续使用即视为接受变更后的协议。</p>' +

        '<h4>10. 联系方式</h4>' +
        '<p>如对本协议有任何疑问，或需反馈内容问题，请通过游戏发布平台的反馈渠道联系我们。</p>' +

        '</div>' +
        '<div class="pop-actions">' +
        '<button class="btn primary" data-action="back-settings">返回</button>' +
        '</div>' +
        '</div>',
      { sticky: true, wide: true }
    );
  }

  /**
   * 触感反馈。
   *
   * 2026-12 增强：
   *  - iOS Safari 一直没有 navigator.vibrate，之前等于"完全没震动"。
   *    现在给一个降级方案：用一次 4px 的快速抖屏（.haptic-hit）模拟"顿一下"。
   *  - 部分安卓浏览器需要用户手势后才能震动，这里不额外处理（调用点都在手势内）。
   *  - 安卓上把强度调大一点，短促单次更"脆"，连消用两次短震。
   */
  function haptic(pattern) {
    if (!Store.state.haptic) return;

    let done = false;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
        done = true;
      } catch (e) {
        /* 忽略 */
      }
    }

    // 没有 vibrate 的设备（iPhone / 部分桌面浏览器）：用视觉抖动代替
    if (!done) {
      const el = document.getElementById('app');
      if (el) {
        el.classList.remove('haptic-hit');
        void el.offsetWidth;
        el.classList.add('haptic-hit');
        setTimeout(() => el.classList.remove('haptic-hit'), 130);
      }
    }
  }

  /* ==================== 11. 事件 ==================== */

  function bind() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;

      // 关闭浮层
      if (t.id === 'overlay') {
        if (t.dataset.sticky !== '1') hideOverlay();
        return;
      }

      /*
       * 棋盘卡片：事件委托。
       * 卡片数量最多 162 张，若每张都挂监听，重建棋盘时会产生大量
       * 新建/销毁开销；而且牌的可点状态是动态变化的，逐张绑定容易漏。
       * 这里统一在 document 上判断，只在真正点到可点的牌时才处理。
       */
      const tile = t.closest('.tile');
      if (tile && !tile.classList.contains('locked')) {
        const id = Number(tile.dataset.id);
        if (!Number.isNaN(id)) {
          onTileClick(id);
          return;
        }
      }

      const btn = t.closest('[data-action]');
      if (!btn) return;
      e.preventDefault();
      handleAction(btn.dataset.action, btn.dataset.arg, btn);
    });

    window.addEventListener('resize', debounce(() => {
      if (state.screen === 'game' && state.board) {
        layoutBoard();
        renderBoard();
      }
    }, 140));

    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        if (state.screen === 'game' && state.board) {
          layoutBoard();
          renderBoard();
        }
      }, 260);
    });

    // 阻止双击缩放
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  }

  function debounce(fn, ms) {
    let t = null;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }

  function handleAction(action, arg, btn) {
    switch (action) {
      case 'play':
        Sound.unlock();
        Sound.click();
        go('map');
        renderMap();
        break;

      case 'home':
        Sound.click();
        hideOverlay();
        go('home');
        updateHomeProgress();
        break;

      case 'map':
        Sound.click();
        hideOverlay();
        go('map');
        renderMap();
        break;

      case 'howto':
        Sound.click();
        showTutorial();
        break;

      case 'tutorial-ok':
        Store.state.tutorialDone = true;
        Store.save();
        hideOverlay();
        break;

      case 'level':
        Sound.unlock();
        Sound.click();
        startLevel(Number(arg));
        break;

      case 'room': {
        Sound.click();
        const idx = Number(arg);
        const p = state.pendingRoom;
        state.pendingRoom = null;
        hideOverlay();
        setTimeout(() => showRoom(idx, p && p.idx === idx ? { justUnlocked: p.piece } : null), 200);
        break;
      }

      case 'room-play': {
        Sound.click();
        hideOverlay();
        startLevel(Number(arg));
        break;
      }

      case 'next':
        hideOverlay();
        startLevel(state.level + 1);
        break;

      case 'restart':
        Sound.click();
        hideOverlay();
        startLevel(state.level);
        break;

      /* ---------- 倒计时 ---------- */

      case 'time-add':
        Sound.click();
        openTimeOffer();
        break;

      case 'time-ad': {
        hideOverlay();
        const wasOver = state.over;
        playAd('观看广告加 ' + Levels.AD_TIME_GAIN + ' 秒', () => {
          const gained = addTime(Levels.AD_TIME_GAIN);
          if (wasOver) {
            // 从失败态复活：清掉失败标记，重开计时
            state.over = false;
            state.loseReason = '';
            state.timeUp = false;
            startTimer();
            updateHud();
            checkGameState();
          }
          toast('+' + gained + ' 秒');
          if (window.Analytics) {
            Analytics.track('time_bonus', {
              level: state.level,
              sid: Analytics.session(),
              via: 'ad',
              secs: gained
            });
          }
        });
        break;
      }

      case 'time-coin': {
        const cost = Levels.COIN_TIME_COST;
        if ((Store.state.coins || 0) < cost) {
          toast('金币不够，还差 ' + (cost - (Store.state.coins || 0)) + ' 枚');
          break;
        }
        Store.state.coins -= cost;
        Store.save();
        updateCoinDisplay();

        const wasLost = state.over;
        const gained = addTime(Levels.COIN_TIME_GAIN);
        if (wasLost) {
          state.over = false;
          state.loseReason = '';
          state.timeUp = false;
          startTimer();
          updateHud();
          checkGameState();
        }
        hideOverlay();
        Sound.coin ? Sound.coin() : Sound.click();
        // 加时面板里点了金币加时：面板关闭后要把计时恢复（openTimeOffer 时暂停过）
        resumeTimer();
        toast('花了 ' + cost + ' 金币，+' + gained + ' 秒');
        if (window.Analytics) {
          Analytics.track('time_bonus', {
            level: state.level,
            sid: Analytics.session(),
            via: 'coin',
            secs: gained,
            cost: cost
          });
        }
        break;
      }

      case 'time-coin-lack': {
        const need = Levels.COIN_TIME_COST - (Store.state.coins || 0);
        toast('金币不够，还差 ' + need + ' 枚');
        break;
      }

      case 'time-close':
        Sound.click();
        if (state.over && state.loseReason === 'time') {
          // 时间耗尽的失败弹窗点"放弃本局"：回地图
          hideOverlay();
          go('map');
          renderMap();
        } else {
          hideOverlay();
          // 关掉加时面板 → 计时继续走
          resumeTimer();
        }
        break;

      case 'prop':
        useProp(arg);
        break;

      case 'prop-ad': {
        hideOverlay();
        playAd('观看广告获得道具', () => {
          state.props[arg] = (state.props[arg] || 0) + 1;
          renderProps();
          toast('获得 1 次道具');
        });
        break;
      }

      case 'slot-ad': {
        hideOverlay();
        const lost = state.over;
        playAd('观看广告解锁一格卡槽', () => {
          // 一次广告只解锁一格，最多到 9 格。
          // 只在本局有效：难度曲线是按 7 格标定的，
          // 若永久解锁，后面所有关卡都会变得过于简单。
          state.slotUnlockedCount = Math.min(SLOT_AD.length, state.slotUnlockedCount + 1);
          state.slotAdUsedThisLevel = true;
          Sound.unlockSlot();
          const cap = slotCapacity();
          if (lost) {
            // 从失败状态复活：扩容后继续
            state.over = false;
            state.loseReason = '';
            /* 关键修复（2026-12）：失败时 loseLevel 调用了 stopTimer()，
               这里复活后必须把计时器重新起来，否则倒计时会一直停在
               死亡那一刻的秒数（玩家看到的就是"停住不动"）。 */
            startTimer();
            renderSlot();
            updateHud();
            toast('已解锁一格卡槽，继续！');
            checkGameState();
          } else {
            renderSlot();
            updateHud();
            toast('已解锁一格卡槽');
          }
        });
        break;
      }

      /* 失败弹窗里的扩容：多一层上限校验，防止 9 格时白看广告 */
      case 'lose-slot-ad': {
        if (slotCapacity() >= SLOT_TOTAL) {
          toast('卡槽已经是最大 ' + SLOT_TOTAL + ' 格了');
          break;
        }
        hideOverlay();
        playAd('观看广告解锁卡槽', () => {
          const cap = slotCapacity();
          if (cap >= SLOT_TOTAL) return; // 极端情况下再次兜底
          state.slotUnlockedCount = Math.min(SLOT_AD.length, state.slotUnlockedCount + 1);
          state.slotAdUsedThisLevel = true;
          Sound.unlockSlot();
          state.over = false;
          state.loseReason = '';
          // 同上：失败复活后要重新计时
          startTimer();
          renderSlot();
          updateHud();
          toast('已解锁一格卡槽，继续！');
          checkGameState();
        });
        break;
      }

      case 'settings':
        Sound.click();
        showSettings();
        break;

      case 'about':
        Sound.click();
        showAbout();
        break;

      case 'terms':
        Sound.click();
        showTerms();
        break;

      case 'back-settings':
        Sound.click();
        showSettings();
        break;

      case 'devstats':
        Sound.click();
        showDevStats();
        break;

      case 'dev-export':
        Sound.click();
        exportDevData();
        break;

      case 'dev-clear':
        if (window.Analytics) Analytics.clear();
        hideOverlay();
        toast('埋点数据已清空');
        break;

      case 'toggle-sound':
        Store.state.sound = !Store.state.sound;
        Store.save();
        Sound.setEnabled(Store.state.sound);
        if (btn) btn.classList.toggle('on', Store.state.sound);
        break;

      case 'toggle-haptic':
        Store.state.haptic = !Store.state.haptic;
        Store.save();
        if (btn) btn.classList.toggle('on', Store.state.haptic);
        break;

      case 'reset-ask':
        showOverlay(
          '<div class="pop">' +
            '<div class="pop-emoji">⚠️</div>' +
            '<h3>清空进度？</h3>' +
            '<p>关卡、星星、金币都会清零，无法恢复。</p>' +
            '<div class="pop-actions">' +
            '<button class="btn danger" data-action="reset-do">确认清空</button>' +
            '<button class="btn ghost" data-action="close-overlay">取消</button>' +
            '</div>' +
            '</div>'
        );
        break;

      case 'reset-do':
        Store.reset();
        Sound.setEnabled(true);
        hideOverlay();
        go('home');
        updateHomeProgress();
        toast('进度已清空');
        break;

      case 'close-overlay':
        hideOverlay();
        break;

      default:
        break;
    }
  }

  /* ==================== 12. 启动 ==================== */

  function init() {
    Store.load();
    Sound.setEnabled(Store.state.sound);
    bind();
    updateHomeProgress();
    renderMap();

    /*
     * 音频解锁（2026-12 修正）
     * ---------------------------------------------------------------------
     * 原来只在第一次 pointerdown 时调用一次 Sound.unlock() 然后就解绑了。
     * 手机上这个单次时机很容易失效：
     *   - 首次手势可能发生在音频还没准备好的时候；
     *   - 切到后台再回来，浏览器会把 AudioContext 挂起（suspended）；
     *   - iOS 对"手势内同步 resume"的要求更严格。
     * 结果就是玩家全程听不到声音。
     *
     * 现在改成：每次按下都尝试解锁（unlock 内部是幂等的，
     * 已在 running 时不做事），并且页面重新可见时也恢复一次。
     */
    const tryUnlock = () => Sound.unlock();
    window.addEventListener('pointerdown', tryUnlock, { passive: true });
    window.addEventListener('touchstart', tryUnlock, { passive: true });
    window.addEventListener('keydown', tryUnlock);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) Sound.unlock();
    });

    // 调试参数：?level=5 直接进关，?screen=map 直接看地图
    const q = new URLSearchParams(location.search);
    const lv = Number(q.get('level'));
    if (lv >= 1 && lv <= Levels.TOTAL_LEVELS) {
      Store.state.unlocked = Math.max(Store.state.unlocked, lv);
      startLevel(lv);
    } else if (q.get('screen') === 'map') {
      go('map');
      renderMap();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 调试接口（正式发布可删除）
  window.__RIMG = {
    state: state,
    startLevel: startLevel,
    isItemFree: isItemFree,
    onTileClick: onTileClick,
    slotCapacity: slotCapacity,
    resolveSlot: resolveSlot,
    checkGameState: checkGameState,
    renderBoard: renderBoard,
    renderSlot: renderSlot,
    updateHud: updateHud,
    winLevel: winLevel,
    loseLevel: loseLevel,
    renderProps: renderProps,
    useProp: useProp,
    showRoom: showRoom,
    roomClearedCount: roomClearedCount,
    renderMap: renderMap,
    // 倒计时
    addTime: addTime,
    openTimeOffer: openTimeOffer,
    renderTimer: renderTimer,
    stopTimer: stopTimer
  };
})();
