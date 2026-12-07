/* =========================================================================
 * 房间物品消消乐 · 数据埋点
 * -------------------------------------------------------------------------
 * 目的：H5 版本先跑起来，需要知道玩家到底怎么玩——
 *   哪一关流失最多、平均玩几局、有没有人看完广告还继续。
 *
 * 设计原则（重要）：
 *   1. 默认纯本地：事件存在玩家设备的 localStorage 里，不上传任何数据。
 *      这样不需要隐私政策授权弹窗，也不会被平台判为违规收集。
 *   2. 可选上报：只有在 config.endpoint 被填上时才真正发请求。
 *   3. 永不阻塞游戏：所有写入都是 try/catch 包裹，失败不影响玩法。
 *
 * 数据结构：
 *   events  [{ t: 时间戳, e: 事件名, d: 附加字段 }]
 *   上限 500 条，超出后丢弃最旧的，避免把玩家存储撑爆。
 * ========================================================================= */
(function (global) {
  'use strict';

  const KEY = 'room_item_match_events_v1';
  const MAX_EVENTS = 500;
  const MAX_AGE_MS = 30 * 24 * 3600 * 1000; // 只留 30 天

  /**
   * 想接入真实后台时，把 endpoint 填成你的接收地址即可。
   * 留空 = 纯本地模式（默认）。
   */
  const config = {
    endpoint: '',        // 例：'https://your-api.com/collect'
    enabled: true,       // 总开关
    batchSize: 20        // 攒够多少条发一次
  };

  let queue = [];
  let loaded = false;
  let sessionId = '';

  function newSessionId() {
    return (
      Date.now().toString(36) +
      '-' +
      Math.random().toString(36).slice(2, 8)
    );
  }

  /** 安全读取 */
  function readStore() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  /** 安全写入 */
  function writeStore(list) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      // 隐私模式 / 容量满：静默失败，绝不影响游戏
      return false;
    }
  }

  function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    sessionId = newSessionId();

    const now = Date.now();
    // 清理过期事件
    queue = readStore().filter((ev) => ev && now - ev.t < MAX_AGE_MS);
  }

  /**
   * 记录一个事件
   * @param {string} name 事件名，见下方 EVENTS 常量
   * @param {object} data 附加数据（保持扁平、字段少）
   */
  function track(name, data) {
    if (!config.enabled) return;
    try {
      ensureLoaded();

      const ev = { t: Date.now(), e: String(name) };
      if (data && typeof data === 'object') ev.d = data;
      queue.push(ev);

      // 超出上限时丢最旧的
      if (queue.length > MAX_EVENTS) {
        queue = queue.slice(queue.length - MAX_EVENTS);
      }

      writeStore(queue);

      // 有配置上报地址时，攒够一批发一次
      if (config.endpoint && queue.length % config.batchSize === 0) {
        flush();
      }
    } catch (e) {
      /* 埋点永远不能让游戏崩 */
    }
  }

  /** 把队列发到后台（如果配了 endpoint） */
  function flush() {
    if (!config.endpoint) return Promise.resolve(false);
    if (typeof fetch !== 'function') return Promise.resolve(false);

    try {
      ensureLoaded();
      if (!queue.length) return Promise.resolve(true);

      const payload = JSON.stringify({ sid: sessionId, events: queue });

      // 用 sendBeacon 更可靠（页面关闭时也能发出去）
      if (global.navigator && typeof global.navigator.sendBeacon === 'function') {
        const ok = global.navigator.sendBeacon(
          config.endpoint,
          new Blob([payload], { type: 'application/json' })
        );
        if (ok) return Promise.resolve(true);
      }

      return fetch(config.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      })
        .then((r) => r.ok)
        .catch(() => false);
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  /** 汇总统计：给「数据」面板用 */
  function summary() {
    ensureLoaded();

    const s = {
      total: queue.length,
      sessions: 0,
      levelStart: {},   // { 关卡号: 次数 }
      levelWin: {},
      levelLose: {},
      adWatch: 0,
      adComplete: 0,
      propUse: {},
      firstTs: 0,
      lastTs: 0
    };

    const sessions = new Set();

    for (const ev of queue) {
      if (ev.t) {
        if (!s.firstTs || ev.t < s.firstTs) s.firstTs = ev.t;
        if (ev.t > s.lastTs) s.lastTs = ev.t;
      }
      const d = ev.d || {};
      if (d.sid) sessions.add(d.sid);

      switch (ev.e) {
        case 'level_start':
          s.levelStart[d.level] = (s.levelStart[d.level] || 0) + 1;
          break;
        case 'level_win':
          s.levelWin[d.level] = (s.levelWin[d.level] || 0) + 1;
          break;
        case 'level_lose':
          s.levelLose[d.level] = (s.levelLose[d.level] || 0) + 1;
          break;
        case 'ad_show':
          s.adWatch++;
          break;
        case 'ad_complete':
          s.adComplete++;
          break;
        case 'prop_use':
          s.propUse[d.prop] = (s.propUse[d.prop] || 0) + 1;
          break;
        default:
          break;
      }
    }

    s.sessions = sessions.size;
    return s;
  }

  /** 计算每一关的通过率（用本机数据估算） */
  function passRates() {
    ensureLoaded();
    const win = {};
    const lose = {};

    for (const ev of queue) {
      const d = ev.d || {};
      if (ev.e === 'level_win') win[d.level] = (win[d.level] || 0) + 1;
      if (ev.e === 'level_lose') lose[d.level] = (lose[d.level] || 0) + 1;
    }

    const out = [];
    const all = new Set(Object.keys(win).concat(Object.keys(lose)));
    for (const lv of all) {
      const w = win[lv] || 0;
      const l = lose[lv] || 0;
      const total = w + l;
      out.push({
        level: Number(lv),
        win: w,
        lose: l,
        total: total,
        rate: total ? w / total : 0
      });
    }
    out.sort((a, b) => a.level - b.level);
    return out;
  }

  /** 清空（设置里的「清空进度」会调用） */
  function clear() {
    queue = [];
    loaded = false;
    try {
      global.localStorage.removeItem(KEY);
    } catch (e) {
      /* 忽略 */
    }
  }

  const Analytics = {
    config: config,
    track: track,
    flush: flush,
    summary: summary,
    passRates: passRates,
    clear: clear,

    /** 每局开始时调用一次，给所有事件带上会话 ID */
    session: function () {
      ensureLoaded();
      return sessionId;
    }
  };

  global.Analytics = Analytics;
})(typeof window !== 'undefined' ? window : globalThis);
