/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏平台适配层
 * -------------------------------------------------------------------------
 * 抖音小游戏没有 DOM / window；只有 tt.* API 和一块上屏 canvas。
 * 本文件把「平台相关」的东西全部收口在这里，后面的界面/逻辑只调 Platform：
 *
 *   Platform.init()            → 建上屏 Canvas、读系统信息、算 dpr / 安全区
 *   Platform.ctx / env         → 2D 绘制上下文 + {w,h,dpr,safeTop,safeBottom}
 *   Platform.onTouch({...})    → tt.onTouchStart / Move / End / Cancel
 *   Platform.storage.get/set   → tt.getStorageSync / setStorageSync
 *   Platform.loadImage(src)    → tt.createImage() 的 Promise 包装
 *   Platform.onShow/onHide     → tt.onShow / tt.onHide（用于暂停计时）
 *   Platform.frame(cb)         → requestAnimationFrame
 *   Platform.vibrate()         → tt.vibrateShort
 *
 * 浏览器里开发时用 src/tt-shim.js 假装有 tt（见 dev.html），
 * 所以同一份 game.js 既能在抖音开发者工具里跑，也能在 Chrome 里跑自动化验收。
 * ========================================================================= */
(function (global) {
  'use strict';

  var _tt = (typeof tt !== 'undefined' && tt) ? tt : (global.tt || null);
  var isShim = !!(_tt && _tt.__shim);
  var isTT = !!(_tt && !isShim && typeof _tt.createCanvas === 'function');

  var state = {
    inited: false,
    canvas: null,
    ctx: null,
    env: null
  };

  /**
   * 抖音右上角「胶囊」菜单按钮的矩形（… ◎）。
   * ⚠ 刚启动时这个 API 可能还返回未就绪的旧值（top=10）；
   *   界面层会定期调它，直到 top >= safeTop 为止（见 app.js loop）。
   */
  function getMenuRect() {
    try {
      if (_tt && typeof _tt.getMenuButtonBoundingClientRect === 'function') {
        var mr = _tt.getMenuButtonBoundingClientRect();
        if (mr && typeof mr.left === 'number' && mr.width > 0) {
          return { left: mr.left, top: mr.top, right: mr.right, bottom: mr.bottom, width: mr.width, height: mr.height };
        }
      }
    } catch (e) {}
    return null;
  }

  function init() {
    if (state.inited) return state.env;
    if (!_tt) throw new Error('tt 环境不存在：请在抖音小游戏或 dev.html (tt-shim) 中运行');

    /* 第一次 tt.createCanvas() 拿到的就是「上屏 canvas」，与屏幕等宽等高。
       整个小游戏只有这一块；后续再 createCanvas 都是离屏画布。 */
    var canvas = _tt.createCanvas();
    var info = {};
    try { info = _tt.getSystemInfoSync() || {}; } catch (e) { /* 用兜底值 */ }

    var w = info.windowWidth || info.screenWidth || 390;
    var h = info.windowHeight || info.screenHeight || 844;
    var dpr = info.pixelRatio || 1;
    // 限制到 2：dpr 3 的机型 × 全屏重绘代价太高，画质肉眼差别很小
    if (dpr > 2) dpr = 2;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    var ctx = canvas.getContext('2d');
    // 之后所有绘制都用「CSS 像素」坐标，和设计稿 / H5 版一致
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = 'middle';

    var sa = info.safeArea || {};
    var safeTop = (typeof sa.top === 'number') ? sa.top : 0;
    var safeBottom = (typeof sa.bottom === 'number') ? Math.max(0, h - sa.bottom) : 0;

    state.inited = true;
    state.canvas = canvas;
    state.ctx = ctx;
    state.env = {
      w: w,
      h: h,
      dpr: dpr,
      safeTop: safeTop,
      safeBottom: safeBottom,
      statusBarHeight: info.statusBarHeight || 0,
      platform: info.platform || '',
      model: info.model || ''
    };
    // 右上角「胶囊」菜单的矩形：界面据此避让（浏览器 shim 没有这个 API → menuRect = null）
    state.env.menuRect = getMenuRect();
    return state.env;
  }

  /* ------------------------------ 触摸 ------------------------------ */

  function touchPoint(e, useChanged) {
    if (!e) return null;
    var list = (useChanged && e.changedTouches && e.changedTouches.length) ? e.changedTouches : e.touches;
    if (!list || !list.length) return null;
    var t = list[0];
    return { x: t.clientX != null ? t.clientX : t.x, y: t.clientY != null ? t.clientY : t.y, id: t.identifier };
  }

  /**
   * handlers: { start(x,y,raw), move(x,y,raw), end(x,y,raw), cancel() }
   */
  function onTouch(handlers) {
    handlers = handlers || {};
    if (typeof _tt.onTouchStart === 'function') {
      _tt.onTouchStart(function (e) {
        var p = touchPoint(e, false);
        if (p && handlers.start) handlers.start(p.x, p.y, e);
      });
      _tt.onTouchMove(function (e) {
        var p = touchPoint(e, false);
        if (p && handlers.move) handlers.move(p.x, p.y, e);
      });
      _tt.onTouchEnd(function (e) {
        var p = touchPoint(e, true);
        if (p && handlers.end) handlers.end(p.x, p.y, e);
      });
      if (typeof _tt.onTouchCancel === 'function') {
        _tt.onTouchCancel(function (e) { if (handlers.cancel) handlers.cancel(e); });
      }
    } else if (global.addEventListener) {
      // 浏览器安全兜底（dev）
      global.addEventListener('pointerdown', function (e) { handlers.start && handlers.start(e.clientX, e.clientY, e); });
      global.addEventListener('pointermove', function (e) { handlers.move && handlers.move(e.clientX, e.clientY, e); });
      global.addEventListener('pointerup', function (e) { handlers.end && handlers.end(e.clientX, e.clientY, e); });
      global.addEventListener('pointercancel', function (e) { handlers.cancel && handlers.cancel(e); });
    }
  }

  /* ------------------------------ 存储 ------------------------------ */

  var storage = {
    get: function (key) {
      try {
        var v = _tt.getStorageSync(key);
        if (v === undefined || v === null || v === '') return null;
        return v;
      } catch (e) { return null; }
    },
    set: function (key, value) {
      try { _tt.setStorageSync(key, value); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      try {
        if (typeof _tt.removeStorageSync === 'function') _tt.removeStorageSync(key);
        else _tt.setStorageSync(key, '');
        return true;
      } catch (e) { return false; }
    }
  };

  /* ------------------------------ 图片 ------------------------------ */

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = null;
      try { img = _tt.createImage(); } catch (e) { reject(e); return; }
      img.onload = function () { resolve(img); };
      img.onerror = function (e) { reject(new Error('图片加载失败: ' + src)); };
      img.src = src;
    });
  }

  /* ------------------------------ 声音 ------------------------------ */

  /** 抖音小游戏可用的短音效：tt.createInnerAudioContext() + mp3 */
  function createAudio(src) {
    var audio = _tt.createInnerAudioContext();
    audio.src = src;
    return audio;
  }

  /* ------------------------------ 激励视频广告 ------------------------------ */

  /**
   * tt.createRewardedVideoAd 包装。没有这个 API（或参数错误）时返回 null，
   * 上层用 Ads.show(...) 会走「广告不可用」分支，不会卡流程。
   * 抖音的激励视频：ad.onClose(res => res.isEnded) / ad.show() / ad.load()
   */
  function createRewardedVideoAd(adUnitId) {
    if (!_tt || typeof _tt.createRewardedVideoAd !== 'function') return null;
    try {
      return _tt.createRewardedVideoAd({ adUnitId: adUnitId });
    } catch (e) { return null; }
  }

  /* ------------------------------ 生命周期 ------------------------------ */

  function onShow(cb) {
    if (_tt && typeof _tt.onShow === 'function') return _tt.onShow(cb);
    if (global.document && global.document.addEventListener) {
      global.document.addEventListener('visibilitychange', function () { if (!global.document.hidden) cb(); });
    }
  }
  function onHide(cb) {
    if (_tt && typeof _tt.onHide === 'function') return _tt.onHide(cb);
    if (global.document && global.document.addEventListener) {
      global.document.addEventListener('visibilitychange', function () { if (global.document.hidden) cb(); });
    }
  }

  /* ------------------------------ 杂项 ------------------------------ */

  function frame(cb) {
    if (typeof global.requestAnimationFrame === 'function') return global.requestAnimationFrame(cb);
    return setTimeout(function () { cb(Date.now()); }, 16);
  }

  function vibrate() {
    try { if (_tt && typeof _tt.vibrateShort === 'function') _tt.vibrateShort({ type: 'medium' }); } catch (e) {}
  }

  function getSystemInfo() {
    try { return _tt.getSystemInfoSync() || {}; } catch (e) { return {}; }
  }

  var Platform = {
    isTT: isTT,
    isShim: isShim,
    init: init,
    get canvas() { return state.canvas; },
    get ctx() { return state.ctx; },
    get env() { return state.env; },
    onTouch: onTouch,
    storage: storage,
    loadImage: loadImage,
    createAudio: createAudio,
    createRewardedVideoAd: createRewardedVideoAd,
    getMenuRect: getMenuRect,
    onShow: onShow,
    onHide: onHide,
    frame: frame,
    vibrate: vibrate,
    getSystemInfo: getSystemInfo
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Platform;
  else global.MiniGamePlatform = Platform;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
