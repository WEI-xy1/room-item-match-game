/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏版本地存档
 * -------------------------------------------------------------------------
 * 逻辑与 H5 的 js/store.js 完全一致，只是存储改成 Platform.storage
 *（tt.setStorageSync / tt.getStorageSync）。
 * 只存进度，不存棋盘；数据只在本机，不上传。
 * ========================================================================= */
(function (global) {
  'use strict';

  var Platform = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('./platform.js')
    : global.MiniGamePlatform;

  var KEY = 'room_item_match_save_v1';
  var TOTAL = 30;

  var DEFAULTS = {
    unlocked: 1,
    stars: {},
    coins: 0,
    sound: true,
    haptic: true,
    stats: { plays: 0, wins: 0, fails: 0, ads: 0, bestCombo: 0 },
    tutorialDone: false
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var state = clone(DEFAULTS);

  function sanitize(raw) {
    var d = clone(DEFAULTS);
    if (!raw || typeof raw !== 'object') return d;

    d.unlocked = Math.min(TOTAL, Math.max(1, Number(raw.unlocked) || 1));
    d.coins = Math.max(0, Math.min(9999999, Number(raw.coins) || 0));
    d.sound = raw.sound !== false;
    d.haptic = raw.haptic !== false;
    d.tutorialDone = !!raw.tutorialDone;

    if (raw.stars && typeof raw.stars === 'object') {
      Object.keys(raw.stars).forEach(function (k) {
        var lv = Number(k), v = Number(raw.stars[k]);
        if (lv >= 1 && lv <= TOTAL && v >= 1 && v <= 3) d.stars[lv] = v;
      });
    }
    if (raw.stats && typeof raw.stats === 'object') {
      Object.keys(d.stats).forEach(function (k) {
        var v = Number(raw.stats[k]);
        if (isFinite(v) && v >= 0) d.stats[k] = Math.floor(v);
      });
    }
    return d;
  }

  var Store = {
    get state() { return state; },

    load: function () {
      try {
        var raw = Platform.storage.get(KEY);
        state = sanitize(raw);
      } catch (e) {
        state = clone(DEFAULTS);
      }
      return state;
    },

    save: function () {
      return Platform.storage.set(KEY, state);
    },

    reset: function () {
      state = clone(DEFAULTS);
      this.save();
    },

    recordWin: function (level, stars, coins) {
      var prev = state.stars[level] || 0;
      state.stars[level] = Math.max(prev, stars);
      state.unlocked = Math.min(TOTAL, Math.max(state.unlocked, level + 1));
      state.coins += coins;
      state.stats.wins++;
      this.save();
      return { prev: prev, now: state.stars[level], isNewBest: stars > prev };
    },

    recordLose: function (combo) {
      state.stats.fails++;
      if (combo > state.stats.bestCombo) state.stats.bestCombo = combo;
      this.save();
    },

    addCoins: function (n) { state.coins = Math.max(0, state.coins + n); this.save(); },

    spendCoins: function (n) {
      if (state.coins < n) return false;
      state.coins -= n; this.save(); return true;
    },

    get clearedCount() { return Object.keys(state.stars).length; },
    get totalStars() {
      var t = 0;
      Object.keys(state.stars).forEach(function (k) { t += state.stars[k]; });
      return t;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Store;
  else global.Store = Store;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
