/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏 Canvas UI 工具层
 * -------------------------------------------------------------------------
 * 抖音小游戏没有 DOM：按钮 = 画出来的矩形 + 自己做的点击热区。
 * 这一层提供：
 *   绘制：roundRect / 圆角填充描边 / 渐变 / 阴影 / 文字 / 自动换行
 *   控件：button（含按下反馈） / 热区注册
 *   触摸：pointerDown/Move/Up/Cancel → 找最上面的热区 → 调回调
 *   动画：基于时间的 tween + easing（不依赖 CSS transition）
 *
 * 用法（立即模式，每帧重新画）：
 *   UI.beginFrame()            // 清屏 + 清空本帧热区
 *   UI.fillRoundRect(...); UI.button('play', x,y,w,h,'开始', onPlay);
 *   UI.endFrame()              // 提交本帧热区
 * 触摸事件由 Platform.onTouch 进来，UI 自己维护“哪个热区被按住了”。
 * ========================================================================= */
(function (global) {
  'use strict';

  var ctx = null;
  var env = null;

  /* ---------------- 主题（从 H5 的 CSS 变量搬过来） ---------------- */
  var THEME = {
    paper: '#fffaf2',
    ink: '#43301f',
    inkSoft: '#8b7159',
    line: 'rgba(190,160,130,0.35)',
    accent: '#ff7d4d',
    accentDeep: '#d95f36',
    danger: '#e04b3a',
    warn: '#f0a020',
    ok: '#4aa96c',
    white: '#ffffff'
  };

  /* ---------------- 热区 + 触摸 ---------------- */
  var hits = [];          // 上一帧提交的热区（触摸事件用）
  var building = null;    // 本帧正在画的热区
  var tapSound = null;    // 可选：每次点击热区时的音效钩子（app.js 里设成 Sound.click）
  var pressedId = null;
  var pressedHit = null;
  var lastTouch = { x: 0, y: 0 };

  function beginFrame() {
    building = [];
  }
  function endFrame() {
    hits = building || [];
    building = null;
    // 按住的热区如果这一帧没出现了，自动松开
    if (pressedId != null && !hits.some(function (h) { return h.id === pressedId; })) {
      pressedId = null; pressedHit = null;
    }
  }

  function hit(id, x, y, w, h, onTap, opts) {
    opts = opts || {};
    var item = {
      id: id, x: x, y: y, w: w, h: h, onTap: onTap,
      onDown: opts.onDown || null, onMove: opts.onMove || null,
      onUp: opts.onUp || null, onCancel: opts.onCancel || null
    };
    if (building) building.push(item);
    else hits.push(item);
    return item;
  }

  function hitAt(x, y) {
    for (var i = hits.length - 1; i >= 0; i--) {
      var h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  function pointerDown(x, y) {
    lastTouch.x = x; lastTouch.y = y;
    var h = hitAt(x, y);
    pressedId = h ? h.id : null;
    pressedHit = h;
    if (h && h.onDown) h.onDown(x, y);
    return h;
  }

  function pointerMove(x, y) {
    lastTouch.x = x; lastTouch.y = y;
    if (pressedHit && pressedHit.onMove) pressedHit.onMove(x, y);
  }

  function pointerUp(x, y) {
    lastTouch.x = x; lastTouch.y = y;
    var h = hitAt(x, y);
    var was = pressedHit;
    pressedId = null; pressedHit = null;
    if (h && h.onTap) { if (tapSound) tapSound(h); h.onTap(x, y); }
    if (was && was.onUp) was.onUp(x, y, h === was);
    return h;
  }

  function pointerCancel() {
    var was = pressedHit;
    pressedId = null; pressedHit = null;
    if (was && was.onCancel) was.onCancel();
  }

  function isPressed(id) { return pressedId === id; }

  function bindTouch(platform) {
    platform.onTouch({
      start: function (x, y, e) {
        // 第二根手指落下（捏合）时不切换按压热区
        if (e && e.touches && e.touches.length > 1) return;
        pointerDown(x, y);
      },
      move: function (x, y) { pointerMove(x, y); },
      end: function (x, y, e) {
        // 还有手指没抬起时不触发 tap（避免捏合松指误点按钮）
        if (e && e.touches && e.touches.length > 0) return;
        pointerUp(x, y);
      },
      cancel: function () { pointerCancel(); }
    });
  }

  /* ---------------- 基础图形 ---------------- */

  function roundRectPath(c, x, y, w, h, r) {
    r = Math.min(r == null ? 12 : r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function fillRoundRect(x, y, w, h, r, fill) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill != null) { ctx.fillStyle = fill; ctx.fill(); }
  }

  function strokeRoundRect(x, y, w, h, r, stroke, lw) {
    roundRectPath(ctx, x, y, w, h, r);
    ctx.lineWidth = lw || 1;
    ctx.strokeStyle = stroke || '#000';
    ctx.stroke();
  }

  function fillRect(x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }

  /** 线性渐变：stops = [[偏移0-1, 颜色], ...] */
  function linearGradient(x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  /** 带阴影绘制一个圆角块（会恢复阴影状态） */
  function fillRoundRectShadow(x, y, w, h, r, fill, shadow) {
    ctx.save();
    ctx.shadowColor = shadow.color || 'rgba(120,82,52,0.22)';
    ctx.shadowBlur = shadow.blur == null ? 8 : shadow.blur;
    ctx.shadowOffsetX = shadow.x || 0;
    ctx.shadowOffsetY = shadow.y == null ? 3 : shadow.y;
    fillRoundRect(x, y, w, h, r, fill);
    ctx.restore();
  }

  /* ---------------- 文字 ---------------- */

  function fontStr(weight, size) {
    return (weight || 400) + ' ' + Math.round(size) + 'px sans-serif';
  }

  function text(str, x, y, o) {
    o = o || {};
    ctx.save();
    if (o.font) ctx.font = o.font;
    else ctx.font = fontStr(o.weight || 400, o.size || 16);
    ctx.fillStyle = o.color || THEME.ink;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'middle';
    var prevAlpha = ctx.globalAlpha;
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.maxWidth) ctx.fillText(str, x, y, o.maxWidth);
    else ctx.fillText(str, x, y);
    ctx.globalAlpha = prevAlpha;
    ctx.restore();
  }

  /**
   * 自动换行绘制段落。支持 \n；中文按字符断，英文按空格。
   * 返回实际占用的高度（px）。
   */
  function paragraph(str, x, y, maxWidth, o) {
    o = o || {};
    var size = o.size || 14;
    var lineHeight = o.lineHeight || Math.round(size * 1.5);
    var font = o.font || fontStr(o.weight || 400, size);
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = o.color || THEME.ink;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = 'middle';

    var lines = [];
    var paras = String(str).split('\n');
    for (var pi = 0; pi < paras.length; pi++) {
      var s = paras[pi];
      if (s === '') { lines.push(''); continue; }
      var line = '';
      // 逐字符（中文友好）
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        if (ctx.measureText(line + ch).width > maxWidth && line !== '') {
          lines.push(line); line = ch;
        } else line += ch;
      }
      if (line !== '') lines.push(line);
    }

    var align = o.align || 'left';
    var tx = align === 'center' ? x + maxWidth / 2 : (align === 'right' ? x + maxWidth : x);
    var yy = y + lineHeight / 2;
    for (var li = 0; li < lines.length; li++) {
      ctx.fillText(lines[li], tx, yy + li * lineHeight);
    }
    ctx.restore();
    return lines.length * lineHeight;
  }

  /** 只算换行后高度（不绘制）——给滚动内容预先量尺寸用 */
  function paragraphHeight(str, maxWidth, o) {
    o = o || {};
    var size = o.size || 14;
    var lineHeight = o.lineHeight || Math.round(size * 1.5);
    ctx.save();
    ctx.font = o.font || fontStr(o.weight || 400, size);
    var n = 0;
    var paras = String(str).split('\n');
    for (var pi = 0; pi < paras.length; pi++) {
      var s = paras[pi];
      if (s === '') { n++; continue; }
      var line = '';
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        if (ctx.measureText(line + ch).width > maxWidth && line !== '') { n++; line = ch; }
        else line += ch;
      }
      if (line !== '') n++;
    }
    ctx.restore();
    return n * lineHeight;
  }

  /* ---------------- 控件 ---------------- */

  /**
   * 通用按钮：画一个圆角块 + 文字 + 热区（带按下反馈）
   * opts: { fill, fillPressed, border, borderPressed, color, size, weight, radius, shadow }
   */
  function button(id, x, y, w, h, label, onTap, opts) {
    opts = opts || {};
    var down = isPressed(id);
    var r = opts.radius == null ? Math.min(16, h * 0.35) : opts.radius;
    var fill = down ? (opts.fillPressed || opts.fill || THEME.accent) : (opts.fill || THEME.accent);
    var textColor = opts.color || '#fff';
    var dy = down ? 2 : 0;

    if (!opts.noShadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(120,82,52,0.25)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = down ? 1 : 4;
      fillRoundRect(x, y, w, h, r, fill);
      ctx.restore();
    } else {
      fillRoundRect(x, y, w, h, r, fill);
    }
    if (opts.border) strokeRoundRect(x + 0.5, y + 0.5, w - 1, h - 1, r, opts.border, opts.borderWidth || 1.5);

    text(label, x + w / 2, y + h / 2 + dy, {
      size: opts.size || 16, weight: opts.weight || 800,
      color: textColor, align: 'center'
    });

    hit(id, x, y, w, h, onTap);
    return down;
  }

  /* ---------------- 动画（无 CSS transition，纯 JS 补间） ---------------- */

  var tweens = [];

  function ease(name, t) {
    switch (name) {
      case 'easeOutCubic': return 1 - Math.pow(1 - t, 3);
      case 'easeOutQuad': return 1 - (1 - t) * (1 - t);
      case 'easeInQuad': return t * t;
      case 'easeOutBack': {
        var c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      }
      default: return t;
    }
  }

  /**
   * 补间：duration(ms)，onUpdate(progress 0..1)，可选 easing 名、onDone。
   * 需要在主循环里调 UI.updateTweens(Date.now())。
   */
  function tween(duration, onUpdate, onDone, easing) {
    var tw = { t0: Date.now(), duration: duration, onUpdate: onUpdate, onDone: onDone, easing: easing || 'linear', done: false };
    tweens.push(tw);
    return tw;
  }

  function updateTweens(now) {
    if (!tweens.length) return false;
    now = now == null ? Date.now() : now;
    for (var i = 0; i < tweens.length; i++) {
      var tw = tweens[i];
      if (tw.done) continue;
      var p = Math.min(1, (now - tw.t0) / tw.duration);
      tw.onUpdate(ease(tw.easing, p));
      if (p >= 1) { tw.done = true; if (tw.onDone) tw.onDone(); }
    }
    if (tweens.some(function (t) { return t.done; })) {
      tweens = tweens.filter(function (t) { return !t.done; });
    }
    return tweens.length > 0;
  }

  /** 延时调用（基于 tween，不直接依赖 setTimeout） */
  function after(ms, cb) {
    return tween(ms, function () {}, cb, 'linear');
  }

  /* ---------------- 其他小工具 ---------------- */

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var UI = {
    THEME: THEME,
    init: function (platform) {
      ctx = platform.ctx;
      env = platform.env;
      bindTouch(platform);
      return UI;
    },
    get ctx() { return ctx; },
    get env() { return env; },
    /* 热区 + 触摸 */
    setTapSound: function (fn) { tapSound = fn; },
    hit: hit,
    hitAt: hitAt,
    isPressed: isPressed,
    beginFrame: beginFrame,
    endFrame: endFrame,
    pointerDown: pointerDown,
    pointerMove: pointerMove,
    pointerUp: pointerUp,
    pointerCancel: pointerCancel,
    /* 图形 */
    roundRectPath: roundRectPath,
    fillRoundRect: fillRoundRect,
    strokeRoundRect: strokeRoundRect,
    fillRect: fillRect,
    linearGradient: linearGradient,
    fillRoundRectShadow: fillRoundRectShadow,
    /* 文字 */
    fontStr: fontStr,
    text: text,
    paragraph: paragraph,
    paragraphHeight: paragraphHeight,
    /* 控件 */
    button: button,
    /* 动画 */
    tween: tween,
    updateTweens: updateTweens,
    after: after,
    /* 工具 */
    clamp: clamp,
    lerp: lerp
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = UI;
  else global.MiniGameUI = UI;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
