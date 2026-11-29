/* =========================================================================
 * 房间物品消消乐 · 本地存档
 * -------------------------------------------------------------------------
 * 只存进度，不存棋盘。所有数据都在浏览器本机（localStorage），
 * 不上传、不联网。隐私模式下写入失败也不会影响游戏。
 * ========================================================================= */
(function (global) {
  'use strict';

  const KEY = 'room_item_match_save_v1';
  const TOTAL = 30;

  const DEFAULTS = {
    unlocked: 1, // 已解锁到第几关
    stars: {}, // { 关卡号: 1~3 }
    coins: 0,
    sound: true,
    haptic: true,
    stats: {
      plays: 0,
      wins: 0,
      fails: 0,
      ads: 0,
      bestCombo: 0
    },
    tutorialDone: false
  };

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  let state = clone(DEFAULTS);

  function sanitize(raw) {
    const d = clone(DEFAULTS);
    if (!raw || typeof raw !== 'object') return d;

    d.unlocked = Math.min(TOTAL, Math.max(1, Number(raw.unlocked) || 1));
    d.coins = Math.max(0, Math.min(9_999_999, Number(raw.coins) || 0));
    d.sound = raw.sound !== false;
    d.haptic = raw.haptic !== false;
    d.tutorialDone = !!raw.tutorialDone;

    if (raw.stars && typeof raw.stars === 'object') {
      for (const k of Object.keys(raw.stars)) {
        const lv = Number(k);
        const v = Number(raw.stars[k]);
        if (lv >= 1 && lv <= TOTAL && v >= 1 && v <= 3) d.stars[lv] = v;
      }
    }
    if (raw.stats && typeof raw.stats === 'object') {
      for (const k of Object.keys(d.stats)) {
        const v = Number(raw.stats[k]);
        if (Number.isFinite(v) && v >= 0) d.stats[k] = Math.floor(v);
      }
    }
    return d;
  }

  const Store = {
    get state() {
      return state;
    },

    load() {
      try {
        const raw = global.localStorage.getItem(KEY);
        state = sanitize(raw ? JSON.parse(raw) : null);
      } catch (e) {
        state = clone(DEFAULTS);
      }
      return state;
    },

    save() {
      try {
        global.localStorage.setItem(KEY, JSON.stringify(state));
        return true;
      } catch (e) {
        return false;
      }
    },

    reset() {
      state = clone(DEFAULTS);
      this.save();
    },

    /** 通关：记录星级、解锁下一关、发金币 */
    recordWin(level, stars, coins) {
      const prev = state.stars[level] || 0;
      state.stars[level] = Math.max(prev, stars);
      state.unlocked = Math.min(TOTAL, Math.max(state.unlocked, level + 1));
      state.coins += coins;
      state.stats.wins++;
      this.save();
      return { prev, now: state.stars[level], isNewBest: stars > prev };
    },

    recordLose(combo) {
      state.stats.fails++;
      if (combo > state.stats.bestCombo) state.stats.bestCombo = combo;
      this.save();
    },

    addCoins(n) {
      state.coins = Math.max(0, state.coins + n);
      this.save();
    },

    spendCoins(n) {
      if (state.coins < n) return false;
      state.coins -= n;
      this.save();
      return true;
    },

    get clearedCount() {
      return Object.keys(state.stars).length;
    },

    get totalStars() {
      return Object.values(state.stars).reduce((a, b) => a + b, 0);
    }
  };

  global.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
