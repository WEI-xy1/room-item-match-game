/* =========================================================================
 * 房间物品消消乐 · 音效（WebAudio 合成，无需素材文件）
 * -------------------------------------------------------------------------
 * 全部用振荡器实时合成：点击的「哒」、消除的「啵」、卡槽告急的「滴滴」、
 * 通关的「叮咚」。没有音频文件，不会 404，也不占体积。
 * ========================================================================= */
(function (global) {
  'use strict';

  let ctx = null;
  let master = null;
  let enabled = true;
  let unlocked = false;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.34;
        master.connect(ctx.destination);
      } catch (e) {
        return null;
      }
    }
    return ctx;
  }

  /** 浏览器要求首次交互后才能出声 */
  function unlock() {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    unlocked = true;
  }

  function tone(opts) {
    const c = ensure();
    if (!c || !unlocked) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, now + (opts.delay || 0));

    if (opts.slide) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.slide),
        now + (opts.delay || 0) + (opts.dur || 0.12)
      );
    }

    const peak = opts.gain == null ? 0.5 : opts.gain;
    const t0 = now + (opts.delay || 0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.12));

    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + (opts.dur || 0.12) + 0.02);
  }

  const Sound = {
    unlock: unlock,
    setEnabled(v) {
      enabled = !!v;
      if (!enabled && ctx) {
        try {
          ctx.suspend();
        } catch (e) {
          /* 忽略 */
        }
      } else if (enabled && ctx) {
        try {
          ctx.resume();
        } catch (e) {
          /* 忽略 */
        }
      }
    },
    isEnabled() {
      return enabled;
    },

    /** 点物品：短促的木质「哒」 */
    tap() {
      tone({ freq: 620, slide: 380, dur: 0.07, type: 'triangle', gain: 0.32 });
    },

    /** 物品入槽 */
    drop() {
      tone({ freq: 340, slide: 210, dur: 0.1, type: 'sine', gain: 0.28 });
    },

    /** 三消：明亮的「啵」 */
    match(combo) {
      const base = 680 + Math.min(4, combo || 0) * 90;
      tone({ freq: base, slide: base * 1.9, dur: 0.16, type: 'sine', gain: 0.42 });
      tone({ freq: base * 1.5, dur: 0.1, type: 'triangle', gain: 0.18, delay: 0.04 });
    },

    /** 卡槽告急 */
    warn() {
      tone({ freq: 300, dur: 0.09, type: 'square', gain: 0.12 });
      tone({ freq: 300, dur: 0.09, type: 'square', gain: 0.12, delay: 0.14 });
    },

    /** 解锁卡槽成功 */
    unlockSlot() {
      [523, 659, 784, 1046].forEach((f, i) => {
        tone({ freq: f, dur: 0.16, type: 'sine', gain: 0.3, delay: i * 0.07 });
      });
    },

    /** 通关：上行琶音 */
    win() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => {
        tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.32, delay: i * 0.09 });
      });
    },

    /** 失败：下行 */
    lose() {
      [440, 370, 300, 240].forEach((f, i) => {
        tone({ freq: f, dur: 0.24, type: 'sine', gain: 0.3, delay: i * 0.1 });
      });
    },

    /** 金币 */
    coin() {
      tone({ freq: 1100, dur: 0.07, type: 'square', gain: 0.14 });
      tone({ freq: 1500, dur: 0.09, type: 'square', gain: 0.12, delay: 0.06 });
    },

    /** 按钮 */
    click() {
      tone({ freq: 880, slide: 700, dur: 0.05, type: 'sine', gain: 0.2 });
    }
  };

  global.Sound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
