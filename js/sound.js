/* =========================================================================
 * 房间物品消消乐 · 音效（WebAudio 合成，无需素材文件）
 * -------------------------------------------------------------------------
 * 2026-12 重做：
 *  - 手机（尤其 iOS / 微信内置浏览器）上原来几乎听不到声音，原因有四个：
 *      1) AudioContext 只在 pointerdown 里 resume 一次，若那一次创建失败或
 *         被系统 suspend，后面再也不会尝试恢复；
 *      2) tone() 在 !unlocked 时直接 return，而 unlocked 只由 pointerdown 置位，
 *         某些路径（比如直接点场景里的东西）可能没走到；
 *      3) iOS 需要"在手指按下时同步创建+resume"才允许出声；
 *      4) 音量偏小（master 0.34），加上单振荡器音色很薄，听感不"带劲"。
 *  - 现在：每次播放前都尝试恢复 context；增加和弦/噪声/包络让声音更厚；
 *    音量提高；并补上 combo / 连击升调 / 金色闪光音等。
 * ========================================================================= */
(function (global) {
  'use strict';

  let ctx = null;
  let master = null;
  let enabled = true;
  let unlocked = false;

  /** 暖机用的静音 buffer（iOS 上必须在手势内实际播放一次音频才算"解锁"） */
  let warmBuffer = null;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);

        // 生成一个 1 帧的静音 buffer，用来做 iOS 的"解锁"。
        const len = Math.max(1, Math.floor(ctx.sampleRate * 0.02));
        warmBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    return ctx;
  }

  /**
   * 解锁音频。可以在任意用户手势里反复调用（幂等）。
   * iOS 的要求是：AudioContext 必须在用户手势的同步调用栈里创建/resume。
   */
  function unlock() {
    const c = ensure();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        /* 忽略 */
      }
    }
    unlocked = true;

    // 在手势里真正播一次静音，iOS 才肯放行后续声音
    try {
      if (warmBuffer) {
        const src = c.createBufferSource();
        src.buffer = warmBuffer;
        const g = c.createGain();
        g.gain.value = 0;
        src.connect(g);
        g.connect(c.destination);
        src.start(0);
      }
    } catch (e) {
      /* 忽略 */
    }
  }

  /** 播放前确保 context 处于 running；不行就尝试 resume */
  function ready() {
    const c = ensure();
    if (!c) return null;
    if (c.state === 'suspended') {
      try {
        c.resume();
      } catch (e) {
        /* 忽略 */
      }
    }
    // 有些浏览器在不允许时仍会返回 suspended，此时放弃这次播放
    return c;
  }

  function tone(opts) {
    const c = ready();
    if (!c) return;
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
    const dur = opts.dur || 0.12;
    gain.gain.setValueAtTime(0.0001, t0);
    // 起音快、尾巴稍长，更有"手感"
    gain.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack || 0.008));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /** 一段短噪声（做"沙沙"的打击感） */
  function noise(dur, gain, delay, hp) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const len = Math.max(8, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hp || 1200;

    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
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
    state() {
      return ctx ? ctx.state : 'none';
    },

    /** 点物品：清脆的"啵" + 一点木质敲击感 */
    tap() {
      tone({ freq: 720, slide: 460, dur: 0.07, type: 'triangle', gain: 0.5 });
      tone({ freq: 1400, dur: 0.035, type: 'sine', gain: 0.16 });
      noise(0.03, 0.09, 0, 2200);
    },

    /** 物品入槽 */
    drop() {
      tone({ freq: 340, slide: 200, dur: 0.11, type: 'sine', gain: 0.4 });
    },

    /** 三消：明亮的"啵"+和弦，连击越高音高越高 */
    match(combo) {
      const c0 = Math.max(0, Math.min(6, combo || 0));
      const base = 620 + c0 * 70;
      tone({ freq: base, slide: base * 1.7, dur: 0.17, type: 'sine', gain: 0.55 });
      tone({ freq: base * 1.25, dur: 0.13, type: 'triangle', gain: 0.28, delay: 0.02 });
      tone({ freq: base * 1.5, dur: 0.1, type: 'triangle', gain: 0.2, delay: 0.04 });
      noise(0.06, 0.12, 0.01, 1500);
      // 连击时额外上行音
      if (c0 >= 2) {
        tone({ freq: base * 2, dur: 0.18, type: 'sine', gain: 0.26, delay: 0.05 });
      }
    },

    /** 卡槽告急：两声短促提示 */
    warn() {
      tone({ freq: 320, dur: 0.08, type: 'square', gain: 0.18 });
      tone({ freq: 320, dur: 0.08, type: 'square', gain: 0.18, delay: 0.13 });
    },

    /** 解锁卡槽成功 */
    unlockSlot() {
      [523, 659, 784, 1046].forEach((f, i) => {
        tone({ freq: f, dur: 0.18, type: 'sine', gain: 0.38, delay: i * 0.07 });
        tone({ freq: f * 2, dur: 0.12, type: 'triangle', gain: 0.14, delay: i * 0.07 });
      });
    },

    /** 通关：上行琶音 + 亮铃 */
    win() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => {
        tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.4, delay: i * 0.085 });
        tone({ freq: f * 2, dur: 0.22, type: 'sine', gain: 0.15, delay: i * 0.085 + 0.01 });
      });
      noise(0.12, 0.14, 0.5, 1800);
    },

    /** 失败：下行 */
    lose() {
      [494, 440, 392, 330, 262].forEach((f, i) => {
        tone({ freq: f, dur: 0.26, type: 'sine', gain: 0.36, delay: i * 0.09 });
      });
    },

    /** 金币 */
    coin() {
      tone({ freq: 1100, dur: 0.07, type: 'square', gain: 0.2 });
      tone({ freq: 1450, dur: 0.09, type: 'square', gain: 0.18, delay: 0.055 });
      tone({ freq: 1900, dur: 0.08, type: 'sine', gain: 0.16, delay: 0.11 });
    },

    /** 加时 */
    timeUp() {
      tone({ freq: 880, dur: 0.09, type: 'sine', gain: 0.34 });
      tone({ freq: 1174, dur: 0.12, type: 'sine', gain: 0.3, delay: 0.07 });
    },

    /** 按钮 */
    click() {
      tone({ freq: 900, slide: 700, dur: 0.05, type: 'sine', gain: 0.3 });
    }
  };

  global.Sound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
