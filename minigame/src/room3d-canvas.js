/* =========================================================================
 * 房间物品碰碰碰 · 3D 房间（Canvas 2D 自绘版）
 * -------------------------------------------------------------------------
 * H5 的 room3d.js 是生成 SVG 字符串；抖音小游戏没有 DOM/SVG，这里用同一套：
 *   ROOMS 数据（js/room3d.js 原样同步到 src/core/room3d.js）
 *   投影公式 project()、调色 palette()、家具底座尺寸表 BASE
 * 把房间重新画到 Canvas 上：地板/侧墙/后墙/家具贴图（assets-export 的 PNG）。
 * 旋转 = 改 yaw，每次重画整个 scene（约 20 个家具，开销可接受）。
 * ========================================================================= */
(function (global) {
  'use strict';

  var R3 = (typeof require === 'function') ? require('./core/room3d.js') : global.Room3D;
  var Platform = (typeof require === 'function') ? require('./platform.js') : global.MiniGamePlatform;
  var Enrich = (typeof require === 'function') ? require('./room-enrich.js') : global.MiniRoomEnrich;
  var ROOMS = R3.ROOMS;
  var ROOM = R3.ROOM;

  /* ---- 相机参数（与 H5 room3d.js 完全一致） ---- */
  var FOCAL = 780, CAM_Y = 96, PITCH = 0.44, ZOOM = 0.80;
  var VW = 400, VH = 300, CX = 200, CY = 180;

  /* ---- 家具底座尺寸（房间坐标单位，与 H5 placeFurn 的 BASE 一致） ---- */
  var BASE = {
    bed: [150, 100, 96], wardrobe: [90, 110, 108], rug: [150, 46, 40], lamp: [60, 130, 100],
    stove: [150, 100, 72], fridge: [80, 120, 100], table: [110, 80, 54],
    bathtub: [150, 80, 62], sink: [90, 110, 86], shower: [70, 130, 104],
    bookshelf: [100, 130, 112], desk: [140, 90, 66], chair: [70, 110, 78],
    sofa: [160, 100, 82], tvUnit: [150, 120, 96], coffeeTable: [120, 70, 48], plant: [80, 110, 78],
    plantStand: [110, 130, 108], hangingChair: [120, 135, 108], sideTable: [80, 70, 48],
    shoeCabinet: [120, 90, 64], tallMirror: [64, 130, 104], coatRack: [80, 130, 104],
    kidBed: [130, 90, 76], toyShelf: [120, 110, 90],
    washer: [90, 110, 88], dryingRack: [120, 120, 94], bottleShelf: [120, 120, 92],
    laundryBasket: [90, 80, 56],
    boxes: [130, 110, 86], grandClock: [64, 130, 106], ladder: [80, 140, 112],
    wallClock: [46, 46, 32], wallPicture: [60, 48, 36], window: [150, 150, 100],
    curtains: [190, 160, 112]
  };

  /* ---------------- 颜色工具（与 room3d.js 同） ---------------- */
  function hex2rgb(h) {
    var v = h.replace('#', '');
    if (v.length === 3) return v.split('').map(function (x) { return parseInt(x + x, 16); });
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function rgb2hex(a) {
    return '#' + a.map(function (x) {
      var v = Math.max(0, Math.min(255, Math.round(x)));
      return (v < 16 ? '0' : '') + v.toString(16);
    }).join('');
  }
  function shade(h, amt) {
    var c = hex2rgb(h);
    if (amt >= 0) return rgb2hex(c.map(function (v) { return v + (255 - v) * amt; }));
    var k = 1 + amt;
    return rgb2hex(c.map(function (v) { return v * k; }));
  }
  function sat(h, amt) {
    var c = hex2rgb(h);
    var mid = (Math.max.apply(null, c) + Math.min.apply(null, c)) / 2;
    return rgb2hex(c.map(function (v) { return mid + (v - mid) * (1 + amt); }));
  }
  function palette(key) {
    var r = ROOMS[key] || ROOMS.bedroom;
    var base = sat(r.skirt, 0.24);
    return { w: shade(base, 0.62), wd: shade(base, -0.14), a: sat(base, 0.1), s: shade(base, 0.8), ink: r.ink };
  }

  /* ---------------- 投影（同 H5） ---------------- */
  function project(x, y, z, yaw, cx, cy) {
    var cos = Math.cos(yaw), sin = Math.sin(yaw);
    var rx = x * cos - z * sin;
    var rz = x * sin + z * cos;
    var cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    var ry = y - CAM_Y;
    var py = ry * cp - rz * sp;
    var pz = ry * sp - rz * cp + FOCAL;
    var k = (FOCAL / Math.max(60, pz)) * ZOOM;
    return { x: cx + rx * k, y: cy - py * k, k: k };
  }

  /* ---------------- 家具图片（room/type → PNG，按房间调色，透明底） ---------------- */
  var imgCache = {};     // room|type -> { img, loaded, failed }
  function getImage(key, t) {
    var ck = key + '|' + t;
    var e = imgCache[ck];
    if (e) return e;
    e = imgCache[ck] = { img: null, loaded: false, failed: false };
    var src = (Platform.isShim ? '/minigame/' : '') + 'assets/furniture/' + key + '/' + t + '.png';
    Platform.loadImage(src).then(function (img) {
      e.img = img; e.loaded = true;
    }).catch(function () { e.failed = true; });
    return e;
  }

  /* ---------------- 场景清单（decor + extras + furn，按 z 排） ---------------- */
  function allItems(r, n, key) {
    var all = [];
    (r.decor || []).forEach(function (d) {
      if (d.full && n < 3) return;
      all.push({ item: d, unlocked: true, kind: 'decor' });
    });
    (r.extras || []).forEach(function (e) {
      if (e.full && n < 3) return;
      all.push({ item: e, unlocked: true, kind: 'extra' });
    });
    r.furn.forEach(function (f, i) { all.push({ item: f, unlocked: i < n, kind: 'furn' }); });
    // 小游戏版「加料」：把房间填满（飞书反馈 #5），只影响本渲染器，不改 H5 数据
    if (Enrich) {
      var existing = [];
      (r.decor || []).concat(r.extras || [], r.furn || []).forEach(function (it) { existing.push(it.t); });
      Enrich.additionsFor(key, existing).forEach(function (a) {
        all.push({ item: a, unlocked: true, kind: 'extra' });
      });
    }
    all.sort(function (a, b) { return (a.item.z || 0) - (b.item.z || 0); });
    return all;
  }

  /**
   * 给定 room key / cleared / yaw，算出一帧的绘制数据。
   * 返回 { r, pal, yaw, cx, cy, corners, items }
   */
  function layoutAt(key, cleared, deg, computeBoxOnly) {
    var r = ROOMS[key] || ROOMS.bedroom;
    var n = Math.max(0, Math.min(3, cleared | 0));
    var yaw = (deg * Math.PI) / 180;
    var P = function (x, y, z) { return project(x, y, z, yaw, CX, CY); };
    var hw = ROOM.W / 2, hd = ROOM.D / 2;

    var corners = [
      P(-hw, 0, hd), P(hw, 0, hd), P(hw, 0, -hd), P(-hw, 0, -hd),        // floor
      P(-hw, ROOM.H, -hd), P(hw, ROOM.H, -hd), P(-hw, ROOM.H, hd), P(hw, ROOM.H, hd)
    ];

    var list = allItems(r, n, key);
    var items = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i].item;
      var sp = BASE[it.t] || [100, 100, 90];
      var h = sp[2] * (it.s || 1);
      var w = h * (sp[0] / sp[1]);
      var anchor = P(it.x, it.y || 0, it.z || 0);
      var top = P(it.x, (it.y || 0) + h, it.z || 0);
      var screenH = Math.abs(anchor.y - top.y) || h * anchor.k;
      var screenW = w * anchor.k;
      items.push({
        item: it, unlocked: list[i].unlocked, kind: list[i].kind,
        anchor: anchor, left: anchor.x - screenW / 2, top: anchor.y - screenH,
        w: screenW, h: screenH, onWall: !!it.onWall
      });
    }
    if (computeBoxOnly) return { corners: corners, items: items };
    return { r: r, pal: palette(key), n: n, yaw: yaw, cx: CX, cy: CY, corners: corners, items: items };
  }

  /* ---------------- 固定取景（多角度并集，旋转不变形） ---------------- */
  var FRAME_ANGLES = [-62, -45, -24, 0, 24, 45, 62];
  var frameCache = {};

  function frameFor(key, cleared) {
    var ck = key + '|' + cleared;
    if (frameCache[ck]) return frameCache[ck];
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    function push(x, y) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    for (var ai = 0; ai < FRAME_ANGLES.length; ai++) {
      var L = layoutAt(key, cleared, FRAME_ANGLES[ai], true);
      for (var ci = 0; ci < L.corners.length; ci++) push(L.corners[ci].x, L.corners[ci].y);
      for (var i = 0; i < L.items.length; i++) {
        var it = L.items[i];
        push(it.left, it.top);
        push(it.left + it.w, it.top + it.h);
        if (!it.onWall) {
          push(it.anchor.x - it.w * 0.44, it.anchor.y + 2 - it.w * 0.13);
          push(it.anchor.x + it.w * 0.44, it.anchor.y + 2 + it.w * 0.13);
        }
      }
    }
    var pad = 18, margin = 10;
    var fr = {
      x: minX - pad - margin, y: minY - pad - margin,
      w: Math.max(90, maxX - minX + pad * 2 + margin * 2),
      h: Math.max(90, maxY - minY + pad * 2 + margin * 2)
    };
    frameCache[ck] = fr;
    return fr;
  }

  /* ---------------- 绘制一帧 ---------------- */
  function poly(ctx, pts, fill, alpha) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.fill();
    if (alpha != null) ctx.globalAlpha = 1;
  }
  function line(ctx, a, b, stroke, width, alpha) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.lineWidth = width; ctx.strokeStyle = stroke;
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.stroke();
    if (alpha != null) ctx.globalAlpha = 1;
  }

  /**
   * 把 key 房间画到 ctx 的 rect（rx,ry,rw,rh）里（CSS 像素）。
   * yawDeg 为旋转角（度，范围约 -62..62）。
   */
  function draw(ctx, key, cleared, yawDeg, rx, ry, rw, rh, zoom) {
    var fr = frameFor(key, cleared);
    var scale = Math.min(rw / fr.w, rh / fr.h) * (zoom || 1);
    ctx.save();
    ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
    ctx.translate(rx + (rw - fr.w * scale) / 2 - fr.x * scale, ry + (rh - fr.h * scale) / 2 - fr.y * scale);
    ctx.scale(scale, scale);

    var L = layoutAt(key, cleared, yawDeg);
    var r = L.r, pal = L.pal, yaw = L.yaw;
    var P = function (x, y, z) { return project(x, y, z, yaw, CX, CY); };
    var hw = ROOM.W / 2, hd = ROOM.D / 2;
    var bbl = P(-hw, 0, hd), bbr = P(hw, 0, hd), fbl = P(-hw, 0, -hd), fbr = P(hw, 0, -hd);
    var tbl = P(-hw, ROOM.H, -hd), tbr = P(hw, ROOM.H, -hd), tfl = P(-hw, ROOM.H, hd), tfr = P(hw, ROOM.H, hd);

    /* 1. 地板 */
    poly(ctx, [bbl, bbr, fbr, fbl], r.floor);
    var i;
    for (i = 1; i < 8; i++) {
      var xx = -hw + (ROOM.W / 8) * i;
      line(ctx, P(xx, 0, hd), P(xx, 0, -hd), r.floorEdge, 1, 0.35);
    }
    for (i = 1; i < 6; i++) {
      var zz = -hd + (ROOM.D / 6) * i;
      line(ctx, P(-hw, 0, zz), P(hw, 0, zz), r.floorEdge, 1, 0.22);
    }

    /* 2. 两侧墙（朝相机才画） */
    var sinYaw = Math.sin(yaw);
    if (sinYaw > 0.02) {
      poly(ctx, [P(-hw, 0, hd), P(-hw, 0, -hd), P(-hw, ROOM.H, -hd), P(-hw, ROOM.H, hd)], shade(r.wall, -0.10));
      poly(ctx, [P(-hw, 0, hd), P(-hw, 0, -hd), P(-hw, 26, -hd), P(-hw, 26, hd)], r.skirt, 0.55);
    }
    if (sinYaw < -0.02) {
      poly(ctx, [P(hw, 0, -hd), P(hw, 0, hd), P(hw, ROOM.H, hd), P(hw, ROOM.H, -hd)], shade(r.wall, -0.16));
      poly(ctx, [P(hw, 0, -hd), P(hw, 0, hd), P(hw, 26, hd), P(hw, 26, -hd)], r.skirt, 0.55);
    }

    /* 3. 后墙 + 竖纹 + 墙上柔光 */
    poly(ctx, [fbl, fbr, tbr, tbl], r.wall);
    for (i = 1; i < 9; i++) {
      var wx = -hw + (ROOM.W / 9) * i;
      line(ctx, P(wx, 0, -hd), P(wx, ROOM.H, -hd), '#ffffff', 1.4, 0.30);
    }
    var wa = P(-hw, ROOM.H, -hd), wd2 = P(-hw, 0, -hd);
    var gr = ctx.createLinearGradient(0, wa.y, 0, wd2.y);
    gr.addColorStop(0, r.wallTop); gr.addColorStop(1, r.wall);
    ctx.save(); ctx.globalAlpha = 0.85;
    poly(ctx, [wa, P(hw, ROOM.H, -hd), P(hw, 0, -hd), wd2], gr);
    ctx.restore();
    poly(ctx, [P(-hw, 0, -hd), P(hw, 0, -hd), P(hw, 14, -hd), P(-hw, 14, -hd)], r.skirt, 0.75);
    line(ctx, P(-hw, 0, -hd), P(hw, 0, -hd), r.ink, 8, 0.12);

    /* 4. 家具 / 装饰：按 z 排序的画面上依次画 */
    for (i = 0; i < L.items.length; i++) {
      var it = L.items[i];
      if (!it.onWall) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(it.anchor.x, it.anchor.y + 2, it.w * 0.44, it.w * 0.13, 0, 0, Math.PI * 2);
        ctx.fillStyle = r.ink; ctx.globalAlpha = 0.16; ctx.fill();
        ctx.restore();
      }
      var e = getImage(key, it.item.t);
      if (e.loaded && e.img) {
        ctx.save();
        if (!it.unlocked) ctx.globalAlpha = 0.28;
        try { ctx.drawImage(e.img, it.left, it.top, it.w, it.h); } catch (err) { /* ignore */ }
        ctx.restore();
      } else if (!e.failed) {
        // 图片还没加载完：画个淡色占位（下一帧会补齐）
        ctx.save();
        ctx.globalAlpha = 0.10;
        ctx.fillStyle = r.ink;
        ctx.fillRect(it.left, it.top, it.w, it.h);
        ctx.restore();
      }
    }

    ctx.restore();

    // 画框外框（可选）：不做 —— 由调用方决定圆角裁剪
    return { frame: fr, loadedAll: true };
  }

  var Room3DCanvas = {
    ROOMS: ROOMS,
    ROOM: ROOM,
    BASE: BASE,
    project: project,
    palette: palette,
    frameFor: frameFor,
    draw: draw,
    layoutAt: layoutAt
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Room3DCanvas;
  else global.Room3DCanvas = Room3DCanvas;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof GameGlobal !== 'undefined' ? GameGlobal : this));
