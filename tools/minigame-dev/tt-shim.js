/* =========================================================================
 * 房间物品碰碰碰 · 浏览器开发用 tt-shim
 * -------------------------------------------------------------------------
 * 仅用于在 Chrome 里跑「抖音小游戏版」的代码（dev.html / 自动化测试）。
 * 抖音开发者工具里不会加载它：真实环境有全局 tt。
 * 实现的 API 只覆盖 Platform 用到的部分，行为尽量贴 tt。
 * ========================================================================= */
(function (global) {
  'use strict';
  if (global.tt && !global.tt.__shim) return; // 真 tt 环境不覆盖

  var canvasEl = null;
  var showingCbs = [];
  var hidingCbs = [];
  var touchHandlers = [];

  function makeTouch(x, y) {
    return { clientX: x, clientY: y, pageX: x, pageY: y, identifier: 1 };
  }

  /* 多指跟踪：把 DOM pointer 事件聚合成 tt 的 touches/changedTouches 形状，
     支持双指捏合（自动化测试用 CDP 多点触控触发）。 */
  var activePointers = {};
  function allTouches() {
    var a = [];
    for (var k in activePointers) {
      var p = activePointers[k];
      a.push({ clientX: p.x, clientY: p.y, pageX: p.x, pageY: p.y, identifier: +k });
    }
    return a;
  }
  function emit(kind, x, y, id) {
    var changed = [{ clientX: x, clientY: y, pageX: x, pageY: y, identifier: id == null ? 1 : id }];
    var e = { touches: allTouches(), changedTouches: changed };
    for (var i = 0; i < touchHandlers.length; i++) {
      var h = touchHandlers[i];
      if (h[kind]) h[kind](e);
    }
  }

  var shim = {
    __shim: true,

    createCanvas: function () {
      if (canvasEl) return canvasEl;
      canvasEl = document.createElement('canvas');
      canvasEl.id = 'gameCanvas';
      canvasEl.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;display:block;';
      (document.body || document.documentElement).appendChild(canvasEl);
      return canvasEl;
    },

    getSystemInfoSync: function () {
      var w = global.innerWidth || 390, h = global.innerHeight || 844;
      return {
        windowWidth: w, windowHeight: h,
        screenWidth: w, screenHeight: h,
        pixelRatio: global.devicePixelRatio || 1,
        statusBarHeight: 0,
        platform: 'dev',
        model: 'chrome-shim',
        safeArea: { top: 0, left: 0, right: w, bottom: h }
      };
    },

    /* 把 DOM 的 pointer 事件转成 tt 的 touch 事件形状 */
    onTouchStart: function (cb) { touchHandlers.push({ start: cb }); },
    onTouchMove: function (cb) { touchHandlers.push({ move: cb }); },
    onTouchEnd: function (cb) { touchHandlers.push({ end: cb }); },
    onTouchCancel: function (cb) { touchHandlers.push({ cancel: cb }); },

    setStorageSync: function (k, v) {
      try { global.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    },
    getStorageSync: function (k) {
      try {
        var s = global.localStorage.getItem(k);
        return s == null ? '' : JSON.parse(s);
      } catch (e) { return ''; }
    },
    removeStorageSync: function (k) { try { global.localStorage.removeItem(k); } catch (e) {} },

    createImage: function () { return new global.Image(); },

    createInnerAudioContext: function () {
      var a = new global.Audio();
      var obj = {
        loop: false, volume: 1,
        play: function () { try { a.currentTime = 0; a.play().catch(function () {}); } catch (e) {} },
        pause: function () { try { a.pause(); } catch (e) {} },
        stop: function () { try { a.pause(); a.currentTime = 0; } catch (e) {} },
        destroy: function () { try { a.pause(); a.src = ''; } catch (e) {} },
        onEnded: function (cb) { a.addEventListener('ended', cb); },
        onError: function (cb) { a.addEventListener('error', cb); }
      };
      Object.defineProperty(obj, 'src', {
        get: function () { return a.src; },
        set: function (v) { a.src = v; }
      });
      return obj;
    },

    onShow: function (cb) { showingCbs.push(cb); },
    onHide: function (cb) { hidingCbs.push(cb); },

    __vibrations: 0,
    vibrateShort: function () { shim.__vibrations++; try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {} }
  };

  global.tt = shim;

  /* ===== DOM 事件 → tt 触摸事件 ===== */
  global.addEventListener('pointerdown', function (e) {
    activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    emit('start', e.clientX, e.clientY, e.pointerId);
  });
  global.addEventListener('pointermove', function (e) {
    if (activePointers[e.pointerId]) activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    emit('move', e.clientX, e.clientY, e.pointerId);
  });
  global.addEventListener('pointerup', function (e) {
    delete activePointers[e.pointerId];
    emit('end', e.clientX, e.clientY, e.pointerId);
  });
  global.addEventListener('pointercancel', function (e) {
    delete activePointers[e.pointerId];
    emit('cancel', e.clientX, e.clientY, e.pointerId);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) hidingCbs.forEach(function (f) { f(); });
    else showingCbs.forEach(function (f) { f(); });
  });

  /* 禁掉浏览器默认手势，避免影响自动化测试 */
  document.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
})(typeof window !== 'undefined' ? window : globalThis);
