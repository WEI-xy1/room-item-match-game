/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏入口（game.js）
 * -------------------------------------------------------------------------
 * 抖音开发者工具会从根目录的 game.js 启动。
 *
 * 第 1 阶段：上屏 Canvas + 平台适配层 + 原 H5 核心逻辑（engine/levels/data）。
 * 第 2 阶段：Canvas UI 工具层（ui.js）——本文件画一个「UI 工具验收页」：
 *            圆角块 / 自动换行段落 / 按钮热区 + 按下反馈 / 补间动画。
 *            点按钮能 +1 并触发一次补间，证明整套点击链路可用。
 *
 * 后续阶段会把 H5 的界面逐个搬上来（本文件作为总入口）。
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

  var env = Platform.init();
  UI.init(Platform);
  var ctx = Platform.ctx;
  var W = env.w, H = env.h;

  /* ---------------- 演示状态 ---------------- */
  var demo = {
    counter: 0,
    anim: 0,         // 0..1 的补间进度（按钮点击后跑一次）
    animSeq: 1
  };
  var bounceTile = { x: 0 };

  function onHitButton() {
    demo.counter++;
    demo.animSeq++;
    demo.anim = 0;
    UI.tween(520, function (p) {
      demo.anim = p;
      // 补间：卡片从左边滑到右边再回来（easeOutBack 有点回弹）
      bounceTile.x = 20 + 150 * p;
    }, function () {
      demo.anim = 1;
    }, 'easeOutBack');
  }

  /* ---------------- 画一帧 ---------------- */
  function draw() {
    UI.beginFrame();

    // 背景渐变
    ctx.fillStyle = UI.linearGradient(0, 0, W * 0.35, H, [
      [0, '#fff7ec'], [1, '#efe2ff']
    ]);
    ctx.fillRect(0, 0, W, H);

    // 标题
    UI.text('房间物品碰碰碰', W / 2, 64, { size: 26, weight: 900, align: 'center', color: UI.THEME.ink });
    UI.text('第 2 阶段 · Canvas UI 工具层', W / 2, 100, { size: 14, weight: 600, align: 'center', color: UI.THEME.inkSoft });

    // 段落自动换行
    var px = 24, pw = W - 48, py = 130, ph = 118;
    UI.fillRoundRectShadow(px, py, pw, ph, 18, '#fffaf2', { blur: 10, y: 4 });
    UI.strokeRoundRect(px, py, pw, ph, 18, UI.THEME.line, 1.5);
    UI.paragraph(
      '这一层负责：圆角矩形、渐变、文字自动换行、按钮热区、按下反馈，' +
      '以及基于时间的补间动画（不用 CSS transition）。' +
      '接下来首页、地图、游戏界面的所有按钮和弹窗，都用这一套来画。',
      px + 16, py + 12, pw - 32, { size: 13.5, lineHeight: 22, color: UI.THEME.ink }
    );

    // 按钮（点一下 +1）
    var bw = Math.min(260, W - 80), bh = 48;
    var bx = (W - bw) / 2, by = 282;
    UI.button('demo-inc', bx, by, bw, bh,
      '点我 +1（当前 ' + demo.counter + '）', onHitButton, {
        fill: UI.linearGradient(bx, by, bx, by + bh, [[0, '#ffab7d'], [1, '#ff7d4d']]),
        fillPressed: UI.linearGradient(bx, by, bx, by + bh, [[0, '#f18e5e'], [1, '#e76a3a']]),
        color: '#fff', size: 17, weight: 800, radius: 16
      });

    // 补间动画的小卡片
    var ty = 380;
    UI.fillRoundRect(px, ty, pw, 140, 18, 'rgba(255,255,255,0.55)');
    UI.strokeRoundRect(px, ty, pw, 140, 18, UI.THEME.line, 1.5);
    if (demo.animSeq === 1 && demo.anim === 0 && bounceTile.x === 0) bounceTile.x = 20;
    var tile = 64;
    var tx = px + bounceTile.x;
    UI.fillRoundRectShadow(tx, ty + 34, tile, tile, 16, '#ffe7b8', { blur: 8, y: 4 });
    UI.strokeRoundRect(tx, ty + 34, tile, tile, 16, '#fff', 2);
    UI.text('🛏️', tx + tile / 2, ty + 34 + tile / 2 + 2, { size: 34, align: 'center' });

    UI.text('点击上面的按钮，这张卡片会跑一次补间动画', W / 2, ty + 122,
      { size: 12, align: 'center', color: UI.THEME.inkSoft });

    // 底部小字
    UI.text('canvas ' + Math.round(W * env.dpr) + '×' + Math.round(H * env.dpr) + ' · dpr ' + env.dpr,
      W / 2, H - 60, { size: 11.5, align: 'center', color: UI.THEME.inkSoft });

    UI.endFrame();
  }

  function loop() {
    UI.updateTweens(Date.now());
    draw();
    Platform.frame(loop);
  }
  loop();

  /* ---------------- 核心逻辑冒烟（30 关都能生成） ---------------- */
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

  if (Platform.isShim) {
    global.__MINIGAME__ = {
      phase: 2,
      env: env,
      engine: !!Engine,
      levels: !!Levels,
      dataCount: DATA ? DATA.length : 0,
      startLevelCount: smokeLevels(),
      uiReady: !!UI,
      getCounter: function () { return demo.counter; },
      getAnimSeq: function () { return demo.animSeq; },
      getAnimDone: function () { return demo.animSeq > 1 && demo.anim === 1; },
      demoButton: { x: (W - Math.min(260, W - 80)) / 2, y: 282, w: Math.min(260, W - 80), h: 48 }
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
