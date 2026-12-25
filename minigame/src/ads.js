/* =========================================================================
 * 房间物品碰碰碰 · 激励视频广告层
 * -------------------------------------------------------------------------
 * 抖音小游戏：tt.createRewardedVideoAd({ adUnitId })
 *   - 看完（res.isEnded === true）才发奖励
 *   - 中途关闭 → onClose(res.isEnded=false) → 不发奖励
 *   - 加载/展示失败 → 回调(false)，上层提示「暂时没有广告」
 *
 * ⚠️ adunit 是占位符：上线前必须换成抖音后台「流量主 → 激励视频」创建的真实广告位 ID。
 * 浏览器 dev 壳里没有这个 API，app.js 会走自己的模拟广告弹窗（不经过本模块）。
 * ========================================================================= */
(function (global) {
  'use strict';

  var Platform = (typeof require === 'function') ? require('./platform.js') : global.MiniGamePlatform;

  var AD_UNIT_ID = 'adunit-PLACEHOLDER000001';   // ← 上线前替换成真实激励视频广告位

  var ad = null;
  var pending = null;
  var showing = false;
  var watchdog = null;

  var debug = { calls: 0, rewards: 0, cancels: 0, errors: 0, unavailable: 0, busy: 0, last: '' };

  function isPlaceholder() { return !AD_UNIT_ID || AD_UNIT_ID.indexOf('PLACEHOLDER') >= 0; }

  function finish(ok, why) {
    if (!showing && !pending) return;
    if (watchdog) { clearTimeout(watchdog); watchdog = null; }
    showing = false;
    debug.last = why || (ok ? 'reward' : 'cancel');
    if (ok) debug.rewards++; else debug.cancels++;
    var cb = pending; pending = null;
    if (cb) cb(!!ok);
  }

  function ensureAd() {
    if (ad) return ad;
    if (isPlaceholder()) { debug.unavailable++; return null; }
    var a = Platform.createRewardedVideoAd(AD_UNIT_ID);
    if (!a) { debug.unavailable++; return null; }
    ad = a;
    try {
      ad.onClose(function (res) {
        // 抖音：res.isEnded === true 表示完整看完；老版本 res 可能为空 → 视为看完
        var ended = !res || res.isEnded !== false;
        finish(ended, ended ? 'reward' : 'cancel');
      });
    } catch (e) {}
    try {
      // 注意：onError 只记日志，不要在这里 finish(false)。
      // show() 失败后的 catch 会尝试 load()+show()，若 onError 已经把 pending 清掉，
      // 重试成功后的 onClose 奖励就发不出去了。
      ad.onError(function () { debug.errors++; debug.last = 'error'; });
    } catch (e) {}
    return ad;
  }

  /** 提前创建广告实例（首次展示更快） */
  function preload() { ensureAd(); }

  /**
   * 展示激励视频。
   * @param {string} reason 业务文案（日志/埋点用）
   * @param {(ok:boolean)=>void} cb 看完=true；中途关闭/失败=false
   */
  function show(reason, cb) {
    debug.calls++;
    debug.last = String(reason || '');
    if (showing) { debug.busy++; if (cb) cb(false); return; }
    var a = ensureAd();
    if (!a) { if (cb) cb(false); return; }
    showing = true;
    pending = cb || null;
    if (watchdog) clearTimeout(watchdog);
    watchdog = setTimeout(function () {
      if (showing) { debug.errors++; finish(false, 'timeout'); }
    }, 15000);
    try {
      var p = a.show();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          try {
            a.load().then(function () { return a.show(); }).catch(function () {
              debug.errors++;
              finish(false, 'error');
            });
          } catch (e) { debug.errors++; finish(false, 'error'); }
        });
      }
    } catch (e) { debug.errors++; finish(false, 'error'); }
  }

  var Ads = {
    AD_UNIT_ID: AD_UNIT_ID,
    preload: preload,
    show: show,
    isPlaceholder: isPlaceholder,
    _debug: debug
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Ads;
  else global.MiniGameAds = Ads;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
