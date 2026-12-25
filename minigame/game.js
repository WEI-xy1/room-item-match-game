/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏入口（game.js）
 * -------------------------------------------------------------------------
 * 抖音开发者工具会从根目录的 game.js 启动。
 * 第 1 阶段：建上屏 Canvas → 初始化平台层 → 接入原 H5 的核心逻辑
 *（engine.js / levels.js / levels.data.js 原样复用）→ 画一张启动占位画面。
 *
 * 后续阶段会把 H5 的界面逐个搬到 Canvas 上（本文件作为总入口保持不变）。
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

  var env = Platform.init();
  var ctx = Platform.ctx;
  var W = env.w;
  var H = env.h;

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawBootScreen() {
    // 背景
    var g = ctx.createLinearGradient(0, 0, W * 0.3, H);
    g.addColorStop(0, '#fff7ec');
    g.addColorStop(1, '#efe2ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 标题
    ctx.textAlign = 'center';
    ctx.fillStyle = '#47311f';
    ctx.font = '900 ' + Math.round(W * 0.085) + 'px sans-serif';
    ctx.fillText('房间物品碰碰碰', W / 2, H * 0.33);

    ctx.fillStyle = '#8b7159';
    ctx.font = '600 ' + Math.round(W * 0.036) + 'px sans-serif';
    ctx.fillText('抖音小游戏版 · Canvas 2D', W / 2, H * 0.33 + W * 0.07);

    // 三张小卡片（占位）
    var tile = Math.round(W * 0.16);
    var gap = Math.round(W * 0.03);
    var colors = ['#ffe7b8', '#d8e4ff', '#ffd9e6'];
    var icons = ['🛏️', '🧸', '🪞'];
    for (var i = 0; i < 3; i++) {
      var x = W / 2 - (tile * 3 + gap * 2) / 2 + i * (tile + gap);
      var y = H * 0.42;
      roundRect(ctx, x, y, tile, tile, tile * 0.2);
      ctx.fillStyle = colors[i];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.stroke();
      ctx.font = Math.round(tile * 0.55) + 'px sans-serif';
      ctx.fillStyle = '#000';
      ctx.fillText(icons[i], x + tile / 2, y + tile * 0.53);
    }

    // 进度说明
    ctx.fillStyle = '#7a6853';
    ctx.font = Math.round(W * 0.034) + 'px sans-serif';
    ctx.fillText('第 1 阶段：平台层 + 核心逻辑就绪', W / 2, H * 0.63);

    ctx.fillStyle = '#a99986';
    ctx.font = Math.round(W * 0.028) + 'px sans-serif';
    ctx.fillText('30 关 · 难度标定数据 ' + (DATA ? DATA.length : 0) + ' 条', W / 2, H * 0.63 + W * 0.06);

    ctx.fillText(W + ' × ' + H + ' · dpr ' + env.dpr, W / 2, H * 0.63 + W * 0.11);
  }

  /** 用 30 关的标定数据各生成一局，确认核心逻辑在抖音运行时可用 */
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

  drawBootScreen();

  // 开发/自动化测试用的句柄：只在浏览器 shim 环境暴露，抖音真机不挂
  if (Platform.isShim) {
    global.__MINIGAME__ = {
      phase: 1,
      env: env,
      engine: !!Engine,
      levels: !!Levels,
      dataCount: DATA ? DATA.length : 0,
      startLevelCount: smokeLevels()
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
