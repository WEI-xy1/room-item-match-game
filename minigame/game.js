/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏入口（game.js）
 * -------------------------------------------------------------------------
 * 抖音开发者工具会从根目录的 game.js 启动。
 *   第 1 阶段：上屏 Canvas + 平台适配层 + 原 H5 核心逻辑
 *   第 2 阶段：Canvas UI 工具层（ui.js）
 *   第 3 阶段：app.js —— 首页 / 关卡地图 / 游戏界面（卡片、卡槽、HUD、倒计时）
 * ========================================================================= */
(function (global) {
  'use strict';

  function load(name, path) {
    if (typeof require === 'function') return require(path);
    return global[name];
  }

  var Platform = load('MiniGamePlatform', './src/platform.js');
  var Engine = load('Engine', './src/core/engine.js');
  var Levels = load('Levels', './src/core/levels.js');
  var DATA = load('LEVEL_DATA', './src/core/levels.data.js');
  var UI = load('MiniGameUI', './src/ui.js');

  // 先建画布、读系统信息 —— app.js 模块加载时会读 Platform.env，必须在此之前
  var env = Platform.init();
  UI.init(Platform);

  var App = load('MiniGameApp', './src/app.js');
  App.start();

  /** 核心逻辑冒烟：30 关都能用标定数据生成合法棋盘 */
  function smokeLevels() {
    var ok = 0;
    for (var lv = 1; lv <= 30; lv++) {
      try {
        var row = DATA[lv - 1];
        var rnd = Engine.mulberry32(Engine.hash2(lv, 7777));
        var cfg = Levels.realizeConfig(Levels.levelConfig(lv, row.h), rnd, 0.6635);
        var board = Engine.buildBoardStable(cfg, Engine.hash2(lv, 42));
        if (board && board.tiles.length === cfg.tiles) ok++;
      } catch (e) { /* 计数即可 */ }
    }
    return ok;
  }

  // 开发/自动化测试用的句柄：浏览器 shim 默认暴露；抖音模拟器要探针时，
  // 先往本地存储写 __mg_dev_hook__ = 1 再重载（正式发布不写这个 key，就什么也不挂）。
  var devHook = Platform.isShim;
  try {
    if (!devHook && typeof tt !== 'undefined' && tt.getStorageSync) {
      devHook = !!tt.getStorageSync('__mg_dev_hook__');
    }
  } catch (e) { /* 忽略 */ }
  if (devHook) {
    global.__MINIGAME__ = {
      phase: 3,
      env: env,
      engine: !!Engine,
      levels: !!Levels,
      dataCount: DATA ? DATA.length : 0,
      startLevelCount: smokeLevels(),
      uiReady: !!UI,
      appReady: !!App,
      startLevel: function (lv) { App.startLevel(lv); },
      go: function (s) { App.go(s); },
      getScreen: function () { return App.screen; },
      getOverlay: function () { return App.overlay; },
      getState: function () { return App.state; },
      isItemFree: function (id) { return App.isItemFree(id); },
      onTileClick: function (id) { App.onTileClick(id); },
      getLayout: function () { return App.state.layout; },
      getTermsScroll: function () { return App.getTermsScroll(); },
      reapplyEnv: function () { App.reapplyEnv(); },
      forceLose: function () { App.forceLose(); },
      winAll: function () { App.winAll(); },
      debugAssets: function () { return App.debugAssets(); },
      slotCapacity: function () { return App.slotCapacity(); }
    };
    // 抖音模拟器里 miniapp-execute-js 的 globalThis 与游戏模块的不是同一个对象，
    // 但 tt 是同一个：把探针也挂一份在 tt 上，模拟器脚本用 tt.__MINIGAME__ 读取。
    try {
      tt.__MINIGAME__ = global.__MINIGAME__;
    } catch (e) { /* 忽略 */ }
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
