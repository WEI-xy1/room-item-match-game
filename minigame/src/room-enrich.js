/* =========================================================================
 * 房间物品碰碰碰 · 小游戏版房间「加料」数据（飞书反馈 #5：把房间填满、更精致）
 * -------------------------------------------------------------------------
 * 只作用于抖音小游戏版的 3D 房间渲染（room3d-canvas.js），不改 H5 核心数据。
 * 每个房间在原有 decor/extras/furn 之外再补一批家具/墙饰，参考动漫式满屋格局：
 * 墙面有窗+帘+挂画+挂钟，地面有地毯+绿植+边桌+落地灯，功能家具有书柜/桌椅等。
 * 坐标沿用房间坐标系：x∈[-180,180]，z∈[-150,150]，y 为离地高度，onWall 贴后墙。
 * ========================================================================= */
(function (global) {
  'use strict';

  /* 每房间额外摆放（t 必须是 furniture.js 里有的类型） */
  var EXTRA = {
    bedroom: [
      { t: 'desk', x: -150, y: 0, z: -40, s: 0.9 },
      { t: 'chair', x: -150, y: 0, z: 10, s: 0.9 },
      { t: 'bookshelf', x: 150, y: 0, z: -100, s: 0.9 },
      { t: 'grandClock', x: -160, y: 0, z: 80, s: 0.9 },
      { t: 'plantStand', x: 60, y: 0, z: -120, s: 0.8 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true }
    ],
    kitchen: [
      { t: 'chair', x: 60, y: 0, z: 60, s: 0.9 },
      { t: 'bookshelf', x: -160, y: 0, z: -60, s: 0.85 },
      { t: 'plantStand', x: 150, y: 0, z: -60, s: 0.8 },
      { t: 'grandClock', x: -160, y: 0, z: 60, s: 0.85 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true },
      { t: 'boxes', x: -150, y: 0, z: 100, s: 0.7 }
    ],
    bathroom: [
      { t: 'laundryBasket', x: 150, y: 0, z: 80, s: 0.9 },
      { t: 'dryingRack', x: -150, y: 0, z: -80, s: 0.85 },
      { t: 'plantStand', x: 150, y: 0, z: -60, s: 0.8 },
      { t: 'boxes', x: -150, y: 0, z: 100, s: 0.7 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true },
      { t: 'bottleShelf', x: -160, y: 0, z: 20, s: 0.85 }
    ],
    study: [
      { t: 'sofa', x: -110, y: 0, z: 80, s: 0.85 },
      { t: 'coffeeTable', x: -20, y: 0, z: 80, s: 0.85 },
      { t: 'plantStand', x: 150, y: 0, z: -60, s: 0.8 },
      { t: 'grandClock', x: -160, y: 0, z: 20, s: 0.85 },
      { t: 'boxes', x: 150, y: 0, z: 100, s: 0.7 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true }
    ],
    living: [
      { t: 'bookshelf', x: -160, y: 0, z: -60, s: 0.9 },
      { t: 'plantStand', x: 160, y: 0, z: -60, s: 0.85 },
      { t: 'grandClock', x: -160, y: 0, z: 60, s: 0.9 },
      { t: 'boxes', x: 150, y: 0, z: 100, s: 0.7 },
      { t: 'desk', x: 140, y: 0, z: -110, s: 0.85 },
      { t: 'wallPicture', x: -150, y: 140, z: -148, s: 0.8, onWall: true }
    ],
    balcony: [
      { t: 'table', x: 0, y: 0, z: 60, s: 0.85 },
      { t: 'chair', x: -60, y: 0, z: 60, s: 0.85 },
      { t: 'chair', x: 60, y: 0, z: 60, s: 0.85 },
      { t: 'boxes', x: -150, y: 0, z: 80, s: 0.7 },
      { t: 'plantStand', x: 150, y: 0, z: -60, s: 0.8 },
      { t: 'wallPicture', x: -150, y: 140, z: -148, s: 0.8, onWall: true }
    ],
    entry: [
      { t: 'boxes', x: 150, y: 0, z: 80, s: 0.75 },
      { t: 'plantStand', x: -150, y: 0, z: -60, s: 0.8 },
      { t: 'chair', x: 0, y: 0, z: 60, s: 0.85 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true }
    ],
    kids: [
      { t: 'desk', x: -140, y: 0, z: -80, s: 0.85 },
      { t: 'chair', x: -140, y: 0, z: -30, s: 0.8 },
      { t: 'hangingChair', x: 140, y: 0, z: -80, s: 0.8 },
      { t: 'bookshelf', x: 150, y: 0, z: -110, s: 0.8 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true },
      { t: 'plantStand', x: -150, y: 0, z: 60, s: 0.75 }
    ],
    laundry: [
      { t: 'chair', x: 0, y: 0, z: 60, s: 0.85 },
      { t: 'table', x: -100, y: 0, z: 80, s: 0.85 },
      { t: 'plantStand', x: 150, y: 0, z: -60, s: 0.8 },
      { t: 'bookshelf', x: -160, y: 0, z: -60, s: 0.85 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true },
      { t: 'boxes', x: -150, y: 0, z: 100, s: 0.7 }
    ],
    attic: [
      { t: 'chair', x: -60, y: 0, z: 60, s: 0.85 },
      { t: 'table', x: 0, y: 0, z: 90, s: 0.85 },
      { t: 'toyShelf', x: 150, y: 0, z: -60, s: 0.85 },
      { t: 'grandClock', x: -160, y: 0, z: 20, s: 0.85 },
      { t: 'wallPicture', x: 150, y: 140, z: -148, s: 0.8, onWall: true },
      { t: 'plantStand', x: -150, y: 0, z: 80, s: 0.75 }
    ]
  };

  /* 通用补齐：房间里完全没有某类时才补（保证每间都有窗/帘/画/钟/毯/绿/边桌/灯） */
  var GENERIC = [
    { t: 'window', x: 0, y: 96, z: -146, s: 1, onWall: true },
    { t: 'curtains', x: 0, y: 96, z: -143, s: 0.95, onWall: true },
    { t: 'wallClock', x: 150, y: 186, z: -148, s: 0.9, onWall: true },
    { t: 'wallPicture', x: -152, y: 120, z: -148, s: 0.8, onWall: true },
    { t: 'rug', x: 0, y: 0, z: 70, s: 1 },
    { t: 'plant', x: -150, y: 0, z: 104, s: 0.8 },
    { t: 'sideTable', x: 150, y: 0, z: 64, s: 0.8 },
    { t: 'lamp', x: -150, y: 0, z: -40, s: 0.85 }
  ];

  /** 返回某房间要追加的摆放列表（EXTRA + 缺啥补啥的 GENERIC） */
  function additionsFor(key, existingTypes) {
    var out = (EXTRA[key] || []).slice();
    for (var i = 0; i < GENERIC.length; i++) {
      var g = GENERIC[i];
      // window/curtains 成对补
      if (g.t === 'curtains' && existingTypes.indexOf('window') < 0 && existingTypes.indexOf('curtains') < 0) { out.push(g); continue; }
      if (g.t === 'curtains') continue;
      if (existingTypes.indexOf(g.t) < 0) out.push(g);
    }
    return out;
  }

  var Mod = { EXTRA: EXTRA, GENERIC: GENERIC, additionsFor: additionsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = Mod;
  else global.MiniRoomEnrich = Mod;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
