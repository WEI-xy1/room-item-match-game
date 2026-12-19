/* =========================================================================
 * 房间物品消消乐 · 3D 房间展示
 * -------------------------------------------------------------------------
 * 不用 CSS 3D 平面（变换顺序不可控，地面极易被压扁）。
 * 这里自己算投影：把房间当成一个三维盒子，按相机参数投影成 2D 多边形，
 * 输出一张 SVG。旋转 = 改变 yaw，是真正的 3D 旋转。
 *
 * 坐标：x 左右，y 向上（0 为地面），z 前后（-D/2 后墙，+D/2 最前）
 * ========================================================================= */
(function (global) {
  'use strict';

  const ROOM = { W: 360, D: 300, H: 250 };

  /* ------------------------------------------------------------------
   * 房间定义
   * ------------------------------------------------------------------ */
  const ROOMS = {
    bedroom: {
      name: '卧室',
      wall: '#e3d2fa', wallTop: '#f0e6ff', floor: '#e7cda8', floorEdge: '#cfae80',
      skirt: '#c9aee8', ink: '#6d4f92',
      decor: [
        { t: 'window', onWall: true, x: 96, y: 96, z: -146, s: 1 },
        { t: 'wallPicture', onWall: true, x: -92, y: 152, z: -148, s: 1 },
        { t: 'wallClock', onWall: true, x: 4, y: 174, z: -148, s: 1 }
      ],
      furn: [
        { t: 'bed', x: -74, y: 0, z: 16, s: 1, label: '柔软大床' },
        { t: 'wardrobe', x: 112, y: 0, z: -58, s: 1, label: '双门衣柜' },
        { t: 'lamp', x: 46, y: 0, z: -20, s: 1, label: '落地暖灯' }
      ],
      extras: [{ t: 'rug', x: -52, y: 0, z: 64, s: 1 }]
    },

    kitchen: {
      name: '厨房',
      wall: '#ffe4be', wallTop: '#fff2dc', floor: '#edc99c', floorEdge: '#d3aa74',
      skirt: '#d4a874', ink: '#8a5a24',
      decor: [
        { t: 'window', onWall: true, x: -86, y: 96, z: -146, s: 1 },
        { t: 'bottleShelf', onWall: true, x: 118, y: 112, z: -148, s: 0.72 }
      ],
      furn: [
        { t: 'stove', x: -78, y: 0, z: -66, s: 1, label: '整排灶台' },
        { t: 'fridge', x: 118, y: 0, z: -56, s: 1, label: '双门冰箱' },
        { t: 'table', x: 18, y: 0, z: 44, s: 1, label: '圆餐桌' }
      ],
      extras: [{ t: 'chair', x: 18, y: 0, z: 96, s: 0.72 }]
    },

    bathroom: {
      name: '浴室',
      wall: '#cfe9fb', wallTop: '#e6f5ff', floor: '#dbe8f3', floorEdge: '#b9cfe0',
      skirt: '#9dc2dc', ink: '#456b85',
      decor: [
        { t: 'window', onWall: true, x: 104, y: 96, z: -146, s: 0.9 },
        { t: 'wallPicture', onWall: true, x: -104, y: 152, z: -148, s: 0.9 }
      ],
      furn: [
        { t: 'bathtub', x: -80, y: 0, z: 10, s: 1, label: '泡泡浴缸' },
        { t: 'sink', x: 116, y: 0, z: -58, s: 1, label: '洗手台' },
        { t: 'shower', x: 22, y: 0, z: -92, s: 1, label: '淋浴花洒' }
      ],
      extras: [{ t: 'rug', x: -46, y: 0, z: 72, s: 0.9 }]
    },

    study: {
      name: '书房',
      wall: '#ffe6bb', wallTop: '#fff4de', floor: '#e6c197', floorEdge: '#c69c6a',
      skirt: '#c39c6c', ink: '#6b4a22',
      decor: [
        { t: 'window', onWall: true, x: 104, y: 96, z: -146, s: 1 },
        { t: 'wallClock', onWall: true, x: -8, y: 174, z: -148, s: 1 }
      ],
      furn: [
        { t: 'bookshelf', x: -112, y: 0, z: -80, s: 1, label: '满墙书架' },
        { t: 'desk', x: 46, y: 0, z: 10, s: 1, label: '实木书桌' },
        { t: 'chair', x: 46, y: 0, z: 80, s: 0.82, label: '阅读椅' }
      ],
      extras: [{ t: 'rug', x: 30, y: 0, z: 108, s: 0.95 }]
    },

    living: {
      name: '客厅',
      wall: '#ffdcc2', wallTop: '#ffeeda', floor: '#ecc59f', floorEdge: '#cf9a76',
      skirt: '#c9956c', ink: '#7a4f2d',
      decor: [
        { t: 'wallPicture', onWall: true, x: -98, y: 152, z: -148, s: 1 },
        { t: 'wallPicture', onWall: true, x: -34, y: 152, z: -148, s: 0.8 }
      ],
      furn: [
        { t: 'sofa', x: -72, y: 0, z: 8, s: 1, label: '宽大沙发' },
        { t: 'tvUnit', x: 112, y: 0, z: -64, s: 1, label: '电视柜' },
        { t: 'coffeeTable', x: -72, y: 0, z: 78, s: 1, label: '圆茶几' }
      ],
      extras: [
        { t: 'plant', x: 30, y: 0, z: -54, s: 0.85 },
        { t: 'rug', x: -54, y: 0, z: 76, s: 1.1 }
      ]
    },

    balcony: {
      name: '阳台',
      wall: '#c9f0d8', wallTop: '#e3fbeb', floor: '#e2e6d2', floorEdge: '#c3cbaa',
      skirt: '#8fbf9d', ink: '#3a6747',
      decor: [{ t: 'window', onWall: true, x: 0, y: 96, z: -146, s: 1.6 }],
      furn: [
        { t: 'plantStand', x: -104, y: 0, z: -40, s: 1, label: '三层花架' },
        { t: 'hangingChair', x: 96, y: 0, z: -36, s: 1, label: '藤编吊椅' },
        { t: 'sideTable', x: 8, y: 0, z: 48, s: 1, label: '小圆桌' }
      ],
      extras: [{ t: 'plant', x: 48, y: 0, z: 92, s: 0.8 }]
    },

    entry: {
      name: '玄关',
      wall: '#f8d3b0', wallTop: '#ffeedd', floor: '#e2c09c', floorEdge: '#c0956c',
      skirt: '#b58a5e', ink: '#5a3d1c',
      decor: [{ t: 'wallPicture', onWall: true, x: 10, y: 152, z: -148, s: 1 }],
      furn: [
        { t: 'shoeCabinet', x: -96, y: 0, z: -56, s: 1, label: '换鞋柜' },
        { t: 'coatRack', x: 104, y: 0, z: -50, s: 1, label: '衣帽架' },
        { t: 'tallMirror', x: 14, y: 0, z: -90, s: 1, label: '全身镜' }
      ],
      extras: [{ t: 'rug', x: -18, y: 0, z: 72, s: 0.85 }]
    },

    kids: {
      name: '儿童房',
      wall: '#ffc8e2', wallTop: '#ffe4f1', floor: '#f2d6bd', floorEdge: '#d9b391',
      skirt: '#d997b7', ink: '#874464',
      decor: [
        { t: 'wallPicture', onWall: true, x: -98, y: 152, z: -148, s: 1 },
        { t: 'wallClock', onWall: true, x: 104, y: 174, z: -148, s: 0.9 }
      ],
      furn: [
        { t: 'kidBed', x: -80, y: 0, z: 10, s: 1, label: '儿童小床' },
        { t: 'toyShelf', x: 108, y: 0, z: -60, s: 1, label: '玩具架' },
        { t: 'plant', x: 22, y: 0, z: -84, s: 0.7, label: '小绿植' }
      ],
      extras: [{ t: 'rug', x: -48, y: 0, z: 70, s: 1.05 }]
    },

    laundry: {
      name: '洗衣房',
      wall: '#c8dcff', wallTop: '#e4efff', floor: '#dde2ee', floorEdge: '#bcc4d8',
      skirt: '#97accd', ink: '#465878',
      decor: [{ t: 'window', onWall: true, x: -92, y: 96, z: -146, s: 0.9 }],
      furn: [
        { t: 'washer', x: 108, y: 0, z: -58, s: 1, label: '滚筒洗衣机' },
        { t: 'bottleShelf', x: -104, y: 0, z: -74, s: 1, label: '洗涤剂架' },
        { t: 'dryingRack', x: 18, y: 0, z: -30, s: 1, label: '晾衣架' }
      ],
      extras: [{ t: 'laundryBasket', x: -30, y: 0, z: 76, s: 0.9 }]
    },

    attic: {
      name: '阁楼',
      wall: '#e8d0ac', wallTop: '#f8ecd6', floor: '#d8bb90', floorEdge: '#b8926a',
      skirt: '#a9855a', ink: '#584020',
      decor: [
        { t: 'window', onWall: true, x: 0, y: 96, z: -146, s: 1 },
        { t: 'wallPicture', onWall: true, x: -104, y: 152, z: -148, s: 0.85 }
      ],
      furn: [
        { t: 'boxes', x: -96, y: 0, z: 0, s: 1, label: '旧木箱' },
        { t: 'grandClock', x: 112, y: 0, z: -58, s: 1, label: '落地老钟' },
        { t: 'ladder', x: 18, y: 0, z: -70, s: 1, label: '木梯' }
      ],
      extras: [{ t: 'rug', x: -28, y: 0, z: 76, s: 0.95 }]
    }
  };

  /* ------------------------------------------------------------------
   * 房间"丰满度"增强（2026-12 追加）
   * -----------------------------------------------------------------
   * 用户反馈：房间元素太少，通关后没有"房间真的满了"的成就感。
   *
   * 做法：给每个房间补上生活感装饰（窗帘、绿植、挂画、边几等）。
   * 其中一部分带 full: true —— 只有三关全部通关（n>=3）才显示，
   * 这样三关全通时房间会明显"多出一堆东西"，配合完成弹窗与音效，
   * 形成"终于收拾干净了"的满足感。
   * ------------------------------------------------------------------ */
  const ENRICH = {
    bedroom: {
      decor: [
        { t: 'curtains', onWall: true, x: 96, y: 96, z: -144, s: 1.0 },
        { t: 'wallPicture', onWall: true, x: -152, y: 120, z: -148, s: 0.7 }
      ],
      extras: [
        { t: 'plant', x: -148, y: 0, z: -110, s: 0.85 },
        { t: 'sideTable', x: 150, y: 0, z: 64, s: 0.8, full: true },
        { t: 'plant', x: 152, y: 0, z: -112, s: 0.72, full: true }
      ]
    },
    kitchen: {
      decor: [
        { t: 'wallClock', onWall: true, x: -20, y: 190, z: -148, s: 0.9 },
        { t: 'curtains', onWall: true, x: -86, y: 96, z: -144, s: 0.95 }
      ],
      extras: [
        { t: 'plant', x: 150, y: 0, z: -110, s: 0.8 },
        { t: 'sideTable', x: 150, y: 0, z: 74, s: 0.8, full: true },
        { t: 'rug', x: 10, y: 0, z: 104, s: 1.0, full: true }
      ]
    },
    bathroom: {
      decor: [
        { t: 'wallClock', onWall: true, x: -24, y: 182, z: -148, s: 0.8 },
        { t: 'curtains', onWall: true, x: 104, y: 96, z: -144, s: 0.85 }
      ],
      extras: [
        { t: 'plant', x: 150, y: 0, z: -110, s: 0.8 },
        { t: 'sideTable', x: 150, y: 0, z: 70, s: 0.75, full: true },
        { t: 'plant', x: -150, y: 0, z: 104, s: 0.7, full: true }
      ]
    },
    study: {
      decor: [
        { t: 'curtains', onWall: true, x: 104, y: 96, z: -144, s: 0.95 },
        { t: 'wallPicture', onWall: true, x: -140, y: 128, z: -148, s: 0.82 }
      ],
      extras: [
        { t: 'plant', x: 150, y: 0, z: -110, s: 0.85 },
        { t: 'sideTable', x: -150, y: 0, z: 62, s: 0.8, full: true },
        { t: 'plant', x: -150, y: 0, z: 104, s: 0.74, full: true }
      ]
    },
    living: {
      decor: [
        { t: 'window', onWall: true, x: 26, y: 96, z: -146, s: 1.0 },
        { t: 'curtains', onWall: true, x: 26, y: 96, z: -143, s: 0.95 },
        { t: 'wallClock', onWall: true, x: 150, y: 186, z: -148, s: 0.9 }
      ],
      extras: [
        { t: 'plant', x: -150, y: 0, z: -112, s: 0.9 },
        { t: 'sideTable', x: 150, y: 0, z: 60, s: 0.82, full: true },
        { t: 'plant', x: 150, y: 0, z: -110, s: 0.78, full: true }
      ]
    },
    balcony: {
      decor: [
        { t: 'curtains', onWall: true, x: 0, y: 96, z: -143, s: 1.5 }
      ],
      extras: [
        { t: 'plant', x: -152, y: 0, z: -112, s: 0.82 },
        { t: 'plant', x: 150, y: 0, z: -110, s: 0.82 },
        { t: 'sideTable', x: -150, y: 0, z: 96, s: 0.74, full: true }
      ]
    },
    entry: {
      decor: [
        { t: 'wallClock', onWall: true, x: -40, y: 190, z: -148, s: 0.88 },
        { t: 'curtains', onWall: true, x: 0, y: 96, z: -144, s: 1.1 }
      ],
      extras: [
        { t: 'plant', x: 150, y: 0, z: -112, s: 0.82 },
        { t: 'plant', x: -150, y: 0, z: 100, s: 0.74, full: true }
      ]
    },
    kids: {
      decor: [
        { t: 'window', onWall: true, x: 0, y: 96, z: -146, s: 1.0 },
        { t: 'curtains', onWall: true, x: 0, y: 96, z: -143, s: 0.95 }
      ],
      extras: [
        { t: 'plant', x: 150, y: 0, z: -110, s: 0.8 },
        { t: 'sideTable', x: -150, y: 0, z: 72, s: 0.75, full: true },
        { t: 'boxes', x: 150, y: 0, z: 90, s: 0.55, full: true }
      ]
    },
    laundry: {
      decor: [
        { t: 'wallClock', onWall: true, x: 12, y: 190, z: -148, s: 0.85 },
        { t: 'curtains', onWall: true, x: -92, y: 96, z: -144, s: 0.9 }
      ],
      extras: [
        { t: 'plant', x: -150, y: 0, z: -112, s: 0.8 },
        { t: 'boxes', x: 150, y: 0, z: -104, s: 0.7, full: true },
        { t: 'sideTable', x: 150, y: 0, z: 66, s: 0.72, full: true }
      ]
    },
    attic: {
      decor: [
        { t: 'wallClock', onWall: true, x: 110, y: 190, z: -148, s: 0.85 },
        { t: 'curtains', onWall: true, x: 0, y: 96, z: -144, s: 1.0 }
      ],
      extras: [
        { t: 'plant', x: -152, y: 0, z: -112, s: 0.78 },
        { t: 'boxes', x: 150, y: 0, z: 40, s: 0.72, full: true },
        { t: 'sideTable', x: 150, y: 0, z: 104, s: 0.7, full: true }
      ]
    }
  };

  for (const ek of Object.keys(ENRICH)) {
    const er = ROOMS[ek];
    if (!er) continue;
    er.decor = (er.decor || []).concat(ENRICH[ek].decor || []);
    er.extras = (er.extras || []).concat(ENRICH[ek].extras || []);
  }

  /* ------------------------------------------------------------------
   * 投影
   * ------------------------------------------------------------------
   * 参数说明（这是房间"看着像不像一个房间"的关键）：
   *   CAM_Y  相机高度。太低（接近地面）会让地面几乎看不见、墙面变成楔形。
   *          房间高 250，相机抬到 110 大约是人站立/坐在床上时的视高。
   *   PITCH  俯角。太小则地面被压成一条窄带；0.55 弧度（约 31°）能让
   *          地面在画面上占到约 1/3 高度，同时后墙仍然完整可见。
   *   FOCAL  焦距。620 对这个尺寸的房间透视过强，四周收缩得厉害，
   *          看上去像"被压扁的盒子"。800 的透视更接近人眼观感。
   * ------------------------------------------------------------------ */
  const FOCAL = 780;      // 焦距，越大透视越平缓
  const CAM_Y = 96;       // 相机高度（略低于房间中点，视线略向下）
  const PITCH = 0.44;     // 俯角（弧度，约 25 度）：兼顾地面进深与后墙面积
  const ZOOM = 0.80;      // 缩放：小于 1 等于把相机往后拉，房间在画面里更完整

  /**
   * 世界坐标 → 画布坐标
   * @param {number} x 左右
   * @param {number} y 向上（0 地面）
   * @param {number} z 前后
   * @param {number} yaw 水平旋转（弧度）
   * @param {number} cx 画布中心 x
   * @param {number} cy 画布中心 y
   */
  function project(x, y, z, yaw, cx, cy) {
    // 绕 Y 轴旋转
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const rx = x * cos - z * sin;
    const rz = x * sin + z * cos;

    // 俯仰
    const cp = Math.cos(PITCH);
    const sp = Math.sin(PITCH);
    const ry = y - CAM_Y;
    const py = ry * cp - rz * sp;
    // 注意这里的负号：房间数据里 z 为负代表"靠后"（窗户、挂画都摆在 z=-146），
    // 所以 pz 用 -rz，让 -z 得到更大的深度值 = 更远。
    const pz = ry * sp - rz * cp + FOCAL;

    const k = (FOCAL / Math.max(60, pz)) * ZOOM;
    return { x: cx + rx * k, y: cy - py * k, k: k };
  }

  function poly(points, fill, opts) {
    const o = opts || {};
    const d = points.map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    return (
      '<polygon points="' + d + '" fill="' + fill + '"' +
      (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') +
      (o.stroke ? ' stroke="' + o.stroke + '" stroke-width="' + (o.sw || 1) + '"' : '') +
      ' stroke-linejoin="round"/>'
    );
  }

  /** 把内联 SVG 家具摆到投影后的位置 */
  function placeFurn(key, item, unlocked, cx, cy, yaw, svgW, svgH, kind) {
    const F = global.Furniture && global.Furniture.FURN;
    const pal = palette(key);
    const inner =
      F && F[item.t]
        ? F[item.t](pal)
        : '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="' + pal.w + '"/></svg>';

    // 基准尺寸（房间坐标系里的“米”）
    const BASE = {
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
    const sp = BASE[item.t] || [100, 100, 90];
    const h = sp[2] * (item.s || 1);
    const w = h * (sp[0] / sp[1]);

    // 用来定位的投影点：底边中点（贴地或贴墙）
    const anchor = project(item.x, item.y || 0, item.z || 0, yaw, cx, cy);
    // 另外投影“顶点”来算出屏幕高度
    const top = project(item.x, (item.y || 0) + h, item.z || 0, yaw, cx, cy);
    const screenH = Math.abs(anchor.y - top.y) || h * anchor.k;
    const screenW = w * anchor.k;

    const left = anchor.x - screenW / 2;
    const topY = anchor.y - screenH;

    const isWall = !!item.onWall;
    const shadow = isWall
      ? ''
      : '<ellipse cx="' + anchor.x.toFixed(1) + '" cy="' + (anchor.y + 2).toFixed(1) +
        '" rx="' + (screenW * 0.44).toFixed(1) + '" ry="' + (screenW * 0.13).toFixed(1) +
        '" fill="' + pal.ink + '" opacity="0.16"/>';

    const cls = 'r3-node ' + (kind || 'furn') + ' ' + (unlocked ? 'on' : 'off') + (isWall ? ' wall' : '');

    // 把家具 SVG 的 inner 抽出来，重新包一层正确尺寸的 <svg>
    // 注意：viewBox 必须是 "0 0 原宽 原高"，之前误写成 "原宽 原高 原宽 原高"
    let innerShapes = inner;
    const vbMatch = inner.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    if (vbMatch) {
      innerShapes = inner.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    }

    return (
      shadow +
      '<g class="' + cls + '" data-t="' + item.t + '" ' +
      'style="transform-origin:' + anchor.x.toFixed(1) + 'px ' + anchor.y.toFixed(1) + 'px">' +
      '<svg x="' + left.toFixed(1) + '" y="' + topY.toFixed(1) + '" ' +
      'width="' + screenW.toFixed(1) + '" height="' + screenH.toFixed(1) + '" ' +
      'viewBox="0 0 ' + sp[0] + ' ' + sp[1] + '" ' +
      'preserveAspectRatio="none">' +
      innerShapes +
      '</svg>' +
      '</g>'
    );
  }

  /* ---------------- 颜色工具 ---------------- */
  function hex2rgb(h) {
    const v = h.replace('#', '');
    if (v.length === 3) return v.split('').map((x) => parseInt(x + x, 16));
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function rgb2hex(a) {
    return '#' + a.map((x) => {
      const v = Math.max(0, Math.min(255, Math.round(x)));
      return (v < 16 ? '0' : '') + v.toString(16);
    }).join('');
  }
  function shade(h, amt) {
    const c = hex2rgb(h);
    if (amt >= 0) return rgb2hex(c.map((v) => v + (255 - v) * amt));
    const k = 1 + amt;
    return rgb2hex(c.map((v) => v * k));
  }
  function sat(h, amt) {
    const c = hex2rgb(h);
    const mid = (Math.max.apply(null, c) + Math.min.apply(null, c)) / 2;
    return rgb2hex(c.map((v) => mid + (v - mid) * (1 + amt)));
  }

  function palette(key) {
    const r = ROOMS[key] || ROOMS.bedroom;
    const base = sat(r.skirt, 0.24);
    return {
      w: shade(base, 0.62),
      wd: shade(base, -0.14),
      a: sat(base, 0.1),
      s: shade(base, 0.8),
      ink: r.ink
    };
  }

  /* ------------------------------------------------------------------
   * 渲染
   * ------------------------------------------------------------------ */

  /** 简易包围盒：解析生成中的 svg 片段，得出内容实际占用的范围 */
  function measureBounds(svg) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const push = (x, y) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    let m;
    const polyRe = /points="([^"]+)"/g;
    while ((m = polyRe.exec(svg))) {
      const nums = m[1].split(/[ ,]+/).map(parseFloat);
      for (let i = 0; i + 1 < nums.length; i += 2) push(nums[i], nums[i + 1]);
    }
    const lineRe = /x1="([\d.-]+)"\s+y1="([\d.-]+)"\s+x2="([\d.-]+)"\s+y2="([\d.-]+)"/g;
    while ((m = lineRe.exec(svg))) {
      push(+m[1], +m[2]);
      push(+m[3], +m[4]);
    }
    const elRe = /<ellipse[^>]*cx="([\d.-]+)"[^>]*cy="([\d.-]+)"[^>]*rx="([\d.-]+)"[^>]*ry="([\d.-]+)"/g;
    while ((m = elRe.exec(svg))) {
      const cxv = +m[1], cyv = +m[2], rxv = +m[3], ryv = +m[4];
      push(cxv - rxv, cyv - ryv);
      push(cxv + rxv, cyv + ryv);
    }
    const innerRe = /<svg x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g;
    while ((m = innerRe.exec(svg))) {
      const x = +m[1], y = +m[2], w = +m[3], h = +m[4];
      push(x, y);
      push(x + w, y + h);
    }
    if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 400, maxY: 300 };
    return { minX, minY, maxX, maxY };
  }

  /**
   * 构建场景内容（不含外层 svg 容器）。
   * 返回 { svg, r }。
   *
   * 说明：早先每次 render 都会按"当前角度的内容包围盒"来定 viewBox。
   * 这导致旋转时画框不停变形（-62° 时 406×428，0° 时 422×367），
   * 房间看起来在放大/缩小/拉伸 —— 用户反馈的"旋转后变形"正是这个。
   * 现在改为对多个角度求并集作为固定取景，旋转时画框不动。
   */
  function buildScene(key, cleared, rotDeg) {
    const r = ROOMS[key] || ROOMS.bedroom;
    const n = Math.max(0, Math.min(3, cleared | 0));
    const yawDeg = rotDeg == null ? -16 : rotDeg;
    const yaw = (yawDeg * Math.PI) / 180;

    const VW = 400;
    const VH = 300;

    // 相机中心：房间中心稍偏下，让地面露出更多
    const cx = VW / 2;
    const cy = VH * 0.60;

    const hw = ROOM.W / 2;
    const hd = ROOM.D / 2;

    const P = (x, y, z) => project(x, y, z, yaw, cx, cy);

    // 八个角（near = 靠近相机的一侧，far = 远侧）
    const bbl = P(-hw, 0, hd), bbr = P(hw, 0, hd);        // 近侧地面
    const fbl = P(-hw, 0, -hd), fbr = P(hw, 0, -hd);      // 远侧地面
    const tbl = P(-hw, ROOM.H, -hd), tbr = P(hw, ROOM.H, -hd); // 远侧屋顶
    const tfl = P(-hw, ROOM.H, hd), tfr = P(hw, ROOM.H, hd);   // 近侧屋顶

    let svg = '';

    /* ---- 1. 地板（梯形） ---- */
    svg += poly([bbl, bbr, fbr, fbl], r.floor);

    // 木纹：沿 z 方向的线（顺着进深）
    for (let i = 1; i < 8; i++) {
      const x = -hw + (ROOM.W / 8) * i;
      const a = P(x, 0, hd);
      const b = P(x, 0, -hd);
      svg += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) +
        '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) +
        '" stroke="' + r.floorEdge + '" stroke-width="1" opacity="0.35"/>';
    }
    // 木纹：横向拼缝（透视后间距自然变化）
    for (let i = 1; i < 6; i++) {
      const z = -hd + (ROOM.D / 6) * i;
      const a = P(-hw, 0, z);
      const b = P(hw, 0, z);
      svg += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) +
        '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) +
        '" stroke="' + r.floorEdge + '" stroke-width="1" opacity="0.22"/>';
    }

    /* ---- 2. 两侧墙 ----
     * 侧墙是竖直平面上的四边形：近端两个角 + 远端两个角。
     * 相机绕房间转时，某一面墙会转到"背对我们"，此时不画，
     * 否则会盖在地板/家具上变成一个奇怪的大色块。
     *
     * 判断依据：旋转后墙面的法线是否朝向相机。
     *   左墙法线朝 +x，旋转后为 (cos yaw, 0, sin yaw) → 朝相机需 sin yaw > 0
     *   右墙法线朝 -x，旋转后为 (-cos yaw, 0, -sin yaw) → 朝相机需 sin yaw < 0
     */
    const sinYaw = Math.sin(yaw);
    const showLeft = sinYaw > 0.02;    // 左墙朝相机
    const showRight = sinYaw < -0.02;  // 右墙朝相机

    const wallShadeL = shade(r.wall, -0.10);
    const wallShadeR = shade(r.wall, -0.16);

    if (showLeft) {
      // 左墙：内侧表面。四个角 = 近地、远地、远顶、近顶
      svg += poly([P(-hw, 0, hd), P(-hw, 0, -hd), P(-hw, ROOM.H, -hd), P(-hw, ROOM.H, hd)], wallShadeL);
      svg += poly(
        [P(-hw, 0, hd), P(-hw, 0, -hd), P(-hw, 26, -hd), P(-hw, 26, hd)],
        r.skirt, { opacity: 0.55 }
      );
    }
    if (showRight) {
      svg += poly([P(hw, 0, -hd), P(hw, 0, hd), P(hw, ROOM.H, hd), P(hw, ROOM.H, -hd)], wallShadeR);
      svg += poly(
        [P(hw, 0, -hd), P(hw, 0, hd), P(hw, 26, hd), P(hw, 26, -hd)],
        r.skirt, { opacity: 0.55 }
      );
    }

    /* ---- 3. 后墙 ---- */
    svg += poly([fbl, fbr, tbr, tbl], r.wall);

    // 墙纸竖纹
    for (let i = 1; i < 9; i++) {
      const x = -hw + (ROOM.W / 9) * i;
      const a = P(x, 0, -hd);
      const b = P(x, ROOM.H, -hd);
      svg += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) +
        '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) +
        '" stroke="#ffffff" stroke-width="1.4" opacity="0.3"/>';
    }

    // 墙上方的柔光
    const wa = P(-hw, ROOM.H, -hd), wb = P(hw, ROOM.H, -hd);
    const wc = P(hw, 0, -hd), wd = P(-hw, 0, -hd);
    svg += '<defs><linearGradient id="wg" x1="0" y1="' + wa.y.toFixed(1) + '" x2="0" y2="' +
      wd.y.toFixed(1) + '" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="' + r.wallTop + '" stop-opacity=".85"/>' +
      '<stop offset="1" stop-color="' + r.wall + '" stop-opacity="0"/></linearGradient></defs>';
    svg += poly([wa, wb, wc, wd], 'url(#wg)');

    // 后墙踢脚线
    svg += poly(
      [P(-hw, 0, -hd), P(hw, 0, -hd), P(hw, 14, -hd), P(-hw, 14, -hd)],
      r.skirt, { opacity: 0.75 }
    );

    // 墙脚交接处的阴影，让墙和地面分离
    const g1 = P(-hw, 0, -hd), g2 = P(hw, 0, -hd);
    svg += '<line x1="' + g1.x.toFixed(1) + '" y1="' + g1.y.toFixed(1) +
      '" x2="' + g2.x.toFixed(1) + '" y2="' + g2.y.toFixed(1) +
      '" stroke="' + r.ink + '" stroke-width="8" opacity="0.12"/>';

    // ---- 内容：装饰 → 环境 → 家具（按 z 从远到近排序） ----
    const all = [];
    (r.decor || []).forEach((d) => {
      // 带 full 标记的装饰只在"三关全通"时出现——让人感觉房间被填满了
      if (d.full && n < 3) return;
      all.push({ item: d, unlocked: true, kind: 'decor' });
    });
    (r.extras || []).forEach((e) => {
      if (e.full && n < 3) return;
      all.push({ item: e, unlocked: true, kind: 'extra' });
    });
    r.furn.forEach((f, i) => all.push({ item: f, unlocked: i < n, kind: 'furn' }));

    all.sort((a, b) => (a.item.z || 0) - (b.item.z || 0));

    for (const it of all) {
      svg += placeFurn(key, it.item, it.unlocked, cx, cy, yaw, VW, VH, it.kind);
    }

    // 用内容包围盒做 viewBox，保证房间完整落在画框里
    const bd = measureBounds(svg);
    const pad = 18;
    const vbX = bd.minX - pad;
    const vbY = bd.minY - pad;
    const vbW = Math.max(90, bd.maxX - bd.minX + pad * 2);
    const vbH = Math.max(90, bd.maxY - bd.minY + pad * 2);

    return {
      svg: svg,
      r: r,
      // 当前角度的内容包围盒（供外层固定取景时取并集）
      box: { x: vbX, y: vbY, w: vbW, h: vbH }
    };
  }

  /* 固定取景：在几个代表角度上求并集，得到一个对任何旋转角都适用的 viewBox。
     只算一次并缓存，避免拖动时反复计算。 */
  const FRAME_CACHE = Object.create(null);

  /** 采样角度：覆盖旋转允许范围 [-62, 62] */
  const FRAME_ANGLES = [-62, -45, -24, 0, 24, 45, 62];

  function frameFor(key, cleared) {
    const ck = key + '|' + cleared;
    if (FRAME_CACHE[ck]) return FRAME_CACHE[ck];

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const deg of FRAME_ANGLES) {
      const b = buildScene(key, cleared, deg).box;
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w;
      if (b.y + b.h > maxY) maxY = b.y + b.h;
    }
    // 再留一点余量，避免旋转到极角时贴边
    const margin = 10;
    const frame = {
      x: minX - margin,
      y: minY - margin,
      w: maxX - minX + margin * 2,
      h: maxY - minY + margin * 2
    };
    FRAME_CACHE[ck] = frame;
    return frame;
  }

  function render(key, cleared, rotDeg) {
    const sc = buildScene(key, cleared, rotDeg);
    const fr = frameFor(key, cleared);

    return (
      '<div class="r3-stage" data-room="' + key + '">' +
      '<svg class="r3-canvas" viewBox="' + fr.x.toFixed(1) + ' ' + fr.y.toFixed(1) + ' ' +
      fr.w.toFixed(1) + ' ' + fr.h.toFixed(1) + '" ' +
      'preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<radialGradient id="vig" cx="0.5" cy="0.45" r="0.72">' +
      '<stop offset="0.55" stop-color="#000" stop-opacity="0"/>' +
      '<stop offset="1" stop-color="' + sc.r.ink + '" stop-opacity="0.07"/>' +
      '</radialGradient>' +
      '</defs>' +
      sc.svg +
      '<rect x="' + fr.x.toFixed(1) + '" y="' + fr.y.toFixed(1) + '" width="' + fr.w.toFixed(1) +
      '" height="' + fr.h.toFixed(1) + '" fill="url(#vig)"/>' +
      '</svg>' +
      '</div>'
    );
  }

  function puzzleBar(cleared) {
    const n = Math.max(0, Math.min(3, cleared | 0));
    let s = '<div class="puzzle-bar">';
    for (let i = 0; i < 3; i++) {
      const on = i < n;
      s +=
        '<div class="puzzle-piece' + (on ? ' on' : '') + '">' +
        '<span class="pp-num">' + (i + 1) + '</span>' +
        '<span class="pp-txt">' + (on ? '已归位' : '第 ' + (i + 1) + ' 关') + '</span>' +
        '</div>';
    }
    s += '</div>';
    return s;
  }

  const Room3D = { ROOMS, ROOM, render, puzzleBar, palette };
  if (typeof module !== 'undefined' && module.exports) module.exports = Room3D;
  else global.Room3D = Room3D;
})(typeof window !== 'undefined' ? window : globalThis);
