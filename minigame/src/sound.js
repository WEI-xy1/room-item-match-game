/* =========================================================================
 * 房间物品碰碰碰 · 抖音小游戏音效层
 * -------------------------------------------------------------------------
 * H5 的 js/sound.js 用 WebAudio 振荡器实时合成（浏览器专属，抖音小游戏没有）。
 * 小游戏版把同样的合成配方离线渲染成 WAV（tools/gen-minigame-audio.py），
 * 再用 Platform.createAudio()（tt.createInnerAudioContext）播放。
 *
 * 对外 API 与 H5 的 Sound 保持一致：unlock / setEnabled / isEnabled /
 * tap / drop / match / warn / unlockSlot / win / lose / coin / timeUp / click。
 * 每个音效一个 2~3 个实例的小池子：快速连点时互不打断（InnerAudioContext 的
 * stop+play 复用同一个实例会掐掉上一个音）。
 * ========================================================================= */
(function (global) {
  'use strict';

  var Platform = (typeof require === 'function') ? require('./platform.js') : global.MiniGamePlatform;

  var enabled = true;
  var pools = {};          // name -> [audio...]
  var cursor = {};         // name -> 下一个用第几个
  var debug = { plays: 0, last: '', errors: 0, created: 0 };

  function asset(name) {
    return (Platform.isShim ? '/minigame/' : '') + 'assets/audio/' + name + '.wav';
  }

  function makePool(name) {
    if (pools[name]) return pools[name];
    var arr = [];
    var n = (name === 'tap' || name === 'click' || name === 'match' || name === 'match2') ? 3 : 2;
    for (var i = 0; i < n; i++) {
      try {
        var a = Platform.createAudio(asset(name));
        if (!a) continue;
        try { a.loop = false; } catch (e) {}
        try { a.volume = 0.9; } catch (e) {}
        // 播放失败（文件缺失 / 解码失败）就安静掉，不影响玩法
        try { if (typeof a.onError === 'function') a.onError(function () { debug.errors++; }); } catch (e) {}
        arr.push(a);
        debug.created++;
      } catch (e) { debug.errors++; }
    }
    pools[name] = arr;
    return arr;
  }

  function play(name) {
    if (!enabled) return false;
    var arr = makePool(name);
    if (!arr.length) return false;
    var i = cursor[name] || 0;
    cursor[name] = (i + 1) % arr.length;
    var a = arr[i];
    try { a.stop(); } catch (e) {}
    try { a.play(); } catch (e) { debug.errors++; }
    debug.plays++;
    debug.last = name;
    return true;
  }

  function stopAll() {
    for (var name in pools) {
      var arr = pools[name];
      for (var i = 0; i < arr.length; i++) { try { arr[i].stop(); } catch (e) {} }
    }
  }

  var Sound = {
    unlock: function () { /* InnerAudioContext 无需浏览器那种手势解锁 */ },
    setEnabled: function (v) {
      enabled = !!v;
      if (!enabled) stopAll();
    },
    isEnabled: function () { return enabled; },

    tap: function () { play('tap'); },
    drop: function () { play('drop'); },
    match: function (combo) { play((combo || 0) >= 2 ? 'match2' : 'match'); },
    warn: function () { play('warn'); },
    unlockSlot: function () { play('unlockSlot'); },
    win: function () { play('win'); },
    lose: function () { play('lose'); },
    coin: function () { play('coin'); },
    timeUp: function () { play('timeUp'); },
    click: function () { play('click'); },

    _debug: debug,
    _stopAll: stopAll
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Sound;
  else global.MiniGameSound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
