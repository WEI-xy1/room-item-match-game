/* =========================================================================
 * 房间物品消消乐 · 房间场景插画
 * -------------------------------------------------------------------------
 * 每个房间一张完整的手绘感 SVG 场景：透视墙面、木地板、立体家具、装饰物。
 * 纯内联 SVG，无外部素材、无 404、任意分辨率清晰。
 *
 * 视觉原则（很重要）：
 *   1. 卡片是绝对主角 —— 场景整体低饱和、中间区域留白更亮
 *   2. 有纵深 —— 墙 + 地板的透视分割 + 家具投影，不是平贴纸
 *   3. 每个房间有辨识度 —— 一眼能看出是卧室/厨房/浴室…
 * ========================================================================= */
(function (global) {
  'use strict';

  /* ---------------- 配色（低饱和，衬托彩色卡片） ---------------- */
  const PALETTE = {
    bedroom: { wall: '#f3ecff', wallB: '#e6daf9', floor: '#dccbf0', floorB: '#c9b2e4', wood: '#b694d8', woodD: '#8f6cba', hi: '#ffffff', acc: '#d6b4ff', soft: '#f6efff', ink: '#6b4b94' },
    kitchen: { wall: '#fff6e6', wallB: '#ffe7c2', floor: '#f7d9ae', floorB: '#e6bd86', wood: '#d3a067', woodD: '#a97a42', hi: '#ffffff', acc: '#ffc97a', soft: '#fff6e6', ink: '#8a5a24' },
    bathroom: { wall: '#eef8ff', wallB: '#d6ebfd', floor: '#cde4f7', floorB: '#aecfe8', wood: '#8fb8d6', woodD: '#6a93b3', hi: '#ffffff', acc: '#a8dbff', soft: '#eaf7ff', ink: '#456b85' },
    study: { wall: '#fff8ea', wallB: '#ffebcd', floor: '#eed3ab', floorB: '#d9b787', wood: '#bd9564', woodD: '#8f6a3c', hi: '#ffffff', acc: '#ffcb7d', soft: '#fdf1dd', ink: '#6b4a22' },
    living: { wall: '#fff4ea', wallB: '#ffdcc4', floor: '#f4ceb2', floorB: '#e0ab8b', wood: '#c9956c', woodD: '#9e724a', hi: '#ffffff', acc: '#ffb98c', soft: '#ffefe2', ink: '#7a4f2d' },
    balcony: { wall: '#edfff2', wallB: '#c9eed7', floor: '#c9e6d1', floorB: '#a5cfb1', wood: '#8fbf9d', woodD: '#6a9c78', hi: '#ffffff', acc: '#a2e4b8', soft: '#e4fbeb', ink: '#3a6747' },
    entry: { wall: '#fff7ee', wallB: '#fcdcc2', floor: '#ead0b2', floorB: '#d3b189', wood: '#b58a5e', woodD: '#8d6438', hi: '#ffffff', acc: '#ffc196', soft: '#fce8d4', ink: '#5a3d1c' },
    kids: { wall: '#fff5fa', wallB: '#ffd6ea', floor: '#ffd2e6', floorB: '#f3b3d0', wood: '#d997b7', woodD: '#b06f94', hi: '#ffffff', acc: '#ffb0d4', soft: '#ffe8f3', ink: '#874464' },
    laundry: { wall: '#f1f7ff', wallB: '#d4e4ff', floor: '#d5e1f5', floorB: '#b8c9e6', wood: '#97accd', woodD: '#7085a6', acc: '#b0c8ff', soft: '#e8f0ff', hi: '#ffffff', ink: '#465878' },
    attic: { wall: '#fdf5e6', wallB: '#eed7b6', floor: '#dec49e', floorB: '#c6a578', wood: '#a9855a', woodD: '#83603a', hi: '#ffffff', acc: '#ddb37b', soft: '#f8ebd5', ink: '#584020' }
  };

  /* ---------------- 通用零件 ---------------- */

  /** 家具通用阴影 */
  function shadow(cx, cy, rx, ry, ink, op) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry +
      '" fill="' + ink + '" opacity="' + (op == null ? 0.13 : op) + '"/>';
  }

  function defs(k, p) {
    return (
      '<defs>' +
      // 墙面：上浅下深
      '<linearGradient id="W' + k + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + p.wall + '"/><stop offset="1" stop-color="' + p.wallB + '"/></linearGradient>' +
      // 地板：上深下浅（近处更亮，制造纵深）
      '<linearGradient id="F' + k + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + p.floorB + '"/><stop offset="1" stop-color="' + p.floor + '"/></linearGradient>' +
      // 中央提亮
      '<radialGradient id="G' + k + '" cx="0.5" cy="0.44" r="0.6">' +
      '<stop offset="0" stop-color="#fff" stop-opacity="0.42"/>' +
      '<stop offset="0.55" stop-color="#fff" stop-opacity="0.16"/>' +
      '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      // 顶部渐隐
      '<linearGradient id="T' + k + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + p.wall + '" stop-opacity="0.95"/>' +
      '<stop offset="1" stop-color="' + p.wall + '" stop-opacity="0"/></linearGradient>' +
      // 家具投影
      '<filter id="S' + k + '" x="-30%" y="-30%" width="160%" height="160%">' +
      '<feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="' + p.ink + '" flood-opacity="0.18"/>' +
      '</filter>' +
      '<filter id="S2' + k + '" x="-30%" y="-30%" width="160%" height="160%">' +
      '<feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="' + p.ink + '" flood-opacity="0.14"/>' +
      '</filter>' +
      // 柔光斑用的大羽化
      '<filter id="B' + k + '" x="-40%" y="-40%" width="180%" height="180%">' +
      '<feGaussianBlur stdDeviation="16"/>' +
      '</filter>' +
      // 阳台天空（上浅下过渡到远景灰蓝，不留硬边）
      '<linearGradient id="SKY' + k + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#eaf8ff"/>' +
      '<stop offset="0.55" stop-color="#dff2ff"/>' +
      '<stop offset="1" stop-color="#d3eaf7"/></linearGradient>' +
      '</defs>'
    );
  }

  /** 地面透视木地板 */
  function floorPersp(k, p, horizon) {
    let s = '<rect x="0" y="' + horizon + '" width="430" height="' + (900 - horizon) + '" fill="url(#F' + k + ')"/>';
    // 横向板缝：越近间距越大（透视收缩）
    s += '<g stroke="' + p.woodD + '" stroke-width="1.3" opacity="0.2" fill="none">';
    let y = horizon;
    let gap = 11;
    while (y < 900) {
      y += gap;
      gap *= 1.3;
      if (y < 900) s += '<path d="M0 ' + Math.round(y) + ' H430"/>';
    }
    s += '</g>';
    // 纵向板缝：只做很淡的几条，避免“太阳放射”错觉
    s += '<g stroke="' + p.woodD + '" stroke-width="1.2" opacity="0.1" fill="none">';
    const vp = 215;
    for (let i = -2; i <= 2; i++) {
      const xBottom = vp + i * 190;
      s += '<path d="M' + vp + ' ' + horizon + ' L' + xBottom + ' 900"/>';
    }
    s += '</g>';
    // 地板与墙交界的地脚线
    s += '<rect x="0" y="' + (horizon - 11) + '" width="430" height="13" fill="' + p.woodD + '" opacity="0.38"/>';
    s += '<rect x="0" y="' + (horizon - 11) + '" width="430" height="4" fill="#ffffff" opacity="0.6"/>';
    // 贴地的一道柔和暗边，让家具“坐”在地上
    s += '<rect x="0" y="' + (horizon + 2) + '" width="430" height="26" fill="' + p.ink + '" opacity="0.06"/>';
    return s;
  }

  /** 窗（带天光、窗棂、窗台、光斑） */
  function windowUnit(p, x, y, w, h, o) {
    const opt = o || {};
    let s = '<g filter="url(#S2' + opt.k + ')">';
    s += '<rect x="' + (x - 7) + '" y="' + (y - 7) + '" width="' + (w + 14) + '" height="' + (h + 14) +
      '" rx="5" fill="' + p.woodD + '" opacity="0.45"/>';
    // 玻璃
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="2" fill="#eaf7ff"/>';
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + Math.round(h * 0.6) + '" fill="#d2ebff"/>';
    // 远景：云与太阳
    s += '<circle cx="' + (x + w * 0.74) + '" cy="' + (y + h * 0.26) + '" r="' + Math.round(w * 0.1) + '" fill="#ffffff" opacity="0.95"/>';
    s += '<ellipse cx="' + (x + w * 0.34) + '" cy="' + (y + h * 0.66) + '" rx="' + Math.round(w * 0.24) +
      '" ry="' + Math.round(h * 0.07) + '" fill="#ffffff" opacity="0.8"/>';
    // 窗棂
    s += '<g stroke="' + p.woodD + '" stroke-width="2.8" opacity="0.6" fill="none">';
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>';
    const cols = opt.cols || 2;
    const rows = opt.rows || 2;
    for (let c = 1; c < cols; c++) s += '<path d="M' + (x + (w / cols) * c) + ' ' + y + ' V' + (y + h) + '"/>';
    for (let r = 1; r < rows; r++) s += '<path d="M' + x + ' ' + (y + (h / rows) * r) + ' H' + (x + w) + '"/>';
    s += '</g>';
    s += '</g>';
    // 窗台
    s += '<rect x="' + (x - 14) + '" y="' + (y + h) + '" width="' + (w + 28) + '" height="8" rx="4" fill="' + p.woodD + '" opacity="0.45"/>';
    return s;
  }

  /** 窗帘（双侧，带褶皱） */
  function curtain(p, x, y, w, h) {
    let s = '<g opacity="0.8">';
    s += '<rect x="' + (x - 30) + '" y="' + (y - 16) + '" width="' + (w + 60) + '" height="7" rx="3.5" fill="' + p.woodD + '" opacity="0.55"/>';
    // 左帘
    s += '<path d="M' + (x - 26) + ' ' + (y - 12) + ' q14 30 6 ' + h + ' h20 q-6 -' + (h * 0.72) + ' 4 -' + h + ' z" fill="' + p.acc + '"/>';
    s += '<path d="M' + (x - 18) + ' ' + (y - 8) + ' q8 26 4 ' + (h - 8) + '" stroke="' + p.woodD + '" stroke-width="1.5" fill="none" opacity="0.3"/>';
    // 右帘
    s += '<path d="M' + (x + w + 26) + ' ' + (y - 12) + ' q-14 30 -6 ' + h + ' h-20 q6 -' + (h * 0.72) + ' -4 -' + h + ' z" fill="' + p.acc + '"/>';
    s += '<path d="M' + (x + w + 18) + ' ' + (y - 8) + ' q-8 26 -4 ' + (h - 8) + '" stroke="' + p.woodD + '" stroke-width="1.5" fill="none" opacity="0.3"/>';
    s += '</g>';
    return s;
  }

  /** 墙面挂画 */
  function picture(p, x, y, w, h, inner, k) {
    return (
      '<g filter="url(#S2' + k + ')">' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="' + p.wood + '"/>' +
      '<rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="' + (w - 10) + '" height="' + (h - 10) + '" rx="2" fill="' + inner + '"/>' +
      '<path d="M' + (x + 10) + ' ' + (y + h - 12) + ' l' + (w * 0.28) + ' -' + (h * 0.34) + ' l' + (w * 0.22) + ' ' + (h * 0.2) +
      ' l' + (w * 0.2) + ' -' + (h * 0.28) + '" stroke="' + p.woodD + '" stroke-width="2" fill="none" opacity="0.45"/>' +
      '</g>'
    );
  }

  /** 窗光落在地上的柔光斑（极淡，只做一点点氛围） */
  function lightPatch(x, y, w, h, rot, k) {
    let s = '<g transform="rotate(' + (rot || 0) + ' ' + (x + w / 2) + ' ' + (y + h / 2) + ')" opacity="0.07">';
    s += '<ellipse cx="' + (x + w / 2) + '" cy="' + (y + h / 2) + '" rx="' + (w / 2) + '" ry="' + (h / 2) +
      '" fill="#fffdf5" filter="url(#B' + k + ')"/>';
    s += '</g>';
    return s;
  }

  /* ---------------- 房间场景 ---------------- */

  const SCENES = {
    /* ========== 卧室 ========== */
    bedroom: function (p, k) {
      let s = '';
      s += windowUnit(p, 268, 132, 118, 150, { k: k, cols: 2, rows: 2 });
      s += curtain(p, 268, 132, 118, 150);
      s += picture(p, 74, 150, 84, 66, p.soft, k);
      s += picture(p, 172, 186, 52, 42, '#ffffff', k);
      s += lightPatch(250, 690, 130, 90, -8, k);

      // 床（立体：床头板 + 床垫 + 被子 + 枕头）
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(150, 700, 150, 26, p.ink, 0.12);
      // 床头板
      s += '<path d="M28 470 q0 -18 18 -18 h12 q18 0 18 18 v190 h-48 z" fill="' + p.woodD + '" opacity="0.85"/>';
      // 床架
      s += '<rect x="40" y="600" width="228" height="42" rx="8" fill="' + p.wood + '"/>';
      s += '<rect x="40" y="600" width="228" height="10" rx="5" fill="' + p.woodD + '" opacity="0.4"/>';
      // 床垫
      s += '<rect x="44" y="556" width="220" height="50" rx="12" fill="' + p.soft + '"/>';
      s += '<rect x="44" y="556" width="220" height="14" rx="7" fill="#ffffff" opacity="0.75"/>';
      // 被子
      s += '<path d="M120 566 h140 q10 0 10 10 v30 q0 10 -10 10 H120 z" fill="' + p.acc + '" opacity="0.9"/>';
      s += '<path d="M120 566 h140 q10 0 10 10 v4 H120 z" fill="#ffffff" opacity="0.5"/>';
      // 枕头
      s += '<rect x="54" y="540" width="58" height="30" rx="13" fill="#ffffff"/>';
      s += '<rect x="54" y="540" width="58" height="9" rx="4" fill="' + p.soft + '"/>';
      // 床腿
      s += '<rect x="52" y="640" width="12" height="22" rx="4" fill="' + p.woodD + '" opacity="0.7"/>';
      s += '<rect x="244" y="640" width="12" height="22" rx="4" fill="' + p.woodD + '" opacity="0.7"/>';
      s += '</g>';

      // 床头柜 + 台灯
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(316, 672, 56, 14, p.ink, 0.12);
      s += '<rect x="284" y="572" width="66" height="98" rx="6" fill="' + p.wood + '"/>';
      s += '<rect x="284" y="572" width="66" height="8" rx="4" fill="#ffffff" opacity="0.5"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.45" fill="none"><path d="M284 610 h66"/></g>';
      s += '<rect x="306" y="592" width="22" height="5" rx="2.5" fill="' + p.woodD + '" opacity="0.65"/>';
      s += '</g>';
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="313" y="540" width="7" height="34" fill="' + p.woodD + '" opacity="0.75"/>';
      s += '<path d="M296 542 h41 l-7 -30 h-27 z" fill="' + p.acc + '"/>';
      s += '<ellipse cx="316" cy="542" rx="20" ry="5" fill="#ffffff" opacity="0.6"/>';
      s += '</g>';

      // 地毯
      s += '<ellipse cx="180" cy="742" rx="168" ry="34" fill="' + p.soft + '" opacity="0.85"/>';
      s += '<ellipse cx="180" cy="742" rx="140" ry="25" fill="none" stroke="' + p.wood + '" stroke-width="3" opacity="0.5"/>';
      s += '<ellipse cx="180" cy="742" rx="96" ry="15" fill="none" stroke="' + p.wood + '" stroke-width="2" opacity="0.4"/>';
      return s;
    },

    /* ========== 厨房 ========== */
    kitchen: function (p, k) {
      let s = '';
      s += windowUnit(p, 34, 176, 116, 104, { k: k, cols: 2, rows: 1 });
      // 吊柜
      s += '<g filter="url(#S' + k + ')">';
      s += '<rect x="178" y="128" width="108" height="96" rx="5" fill="' + p.wood + '"/>';
      s += '<rect x="294" y="128" width="112" height="96" rx="5" fill="' + p.wood + '"/>';
      s += '<rect x="178" y="128" width="108" height="7" rx="3" fill="#ffffff" opacity="0.5"/>';
      s += '<rect x="294" y="128" width="112" height="7" rx="3" fill="#ffffff" opacity="0.5"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.4"><path d="M232 128 V224"/><path d="M350 128 V224"/></g>';
      s += '<g fill="' + p.woodD + '" opacity="0.6">';
      s += '<rect x="218" y="204" width="7" height="14" rx="3.5"/><rect x="239" y="204" width="7" height="14" rx="3.5"/>';
      s += '<rect x="336" y="204" width="7" height="14" rx="3.5"/><rect x="357" y="204" width="7" height="14" rx="3.5"/>';
      s += '</g></g>';
      // 墙砖
      s += '<g stroke="' + p.wood + '" stroke-width="1.2" opacity="0.32" fill="none">';
      for (let r = 0; r < 4; r++) s += '<path d="M0 ' + (232 + r * 24) + ' H430"/>';
      for (let c = 0; c < 8; c++) s += '<path d="M' + c * 54 + ' 232 V328"/>';
      s += '</g>';
      // 挂杆 + 厨具（挂杆穿过吊钩顶端，厨具挨着挂杆垂下）
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="160" y="250" width="150" height="5" rx="2.5" fill="' + p.woodD + '" opacity="0.65"/>';
      // 平底锅
      s += '<path d="M182 255 v14" stroke="' + p.woodD + '" stroke-width="2.5" opacity="0.8"/>';
      s += '<ellipse cx="182" cy="282" rx="19" ry="11" fill="' + p.acc + '"/>';
      s += '<ellipse cx="182" cy="279" rx="12" ry="6" fill="' + p.soft + '"/>';
      // 小锅
      s += '<path d="M232 255 v10" stroke="' + p.woodD + '" stroke-width="2.5" opacity="0.8"/>';
      s += '<path d="M219 265 h26 l-4 16 h-18 z" fill="' + p.acc + '"/>';
      s += '<path d="M219 265 h26" stroke="#ffffff" stroke-width="2" opacity="0.5"/>';
      // 汤勺
      s += '<path d="M282 255 v18" stroke="' + p.woodD + '" stroke-width="2.5" opacity="0.8"/>';
      s += '<ellipse cx="282" cy="279" rx="9" ry="12" fill="' + p.acc + '"/>';
      s += '</g>';
      // 台面 + 柜门
      s += '<g filter="url(#S' + k + ')">';
      s += '<rect x="0" y="462" width="430" height="24" rx="3" fill="#ffffff"/>';
      s += '<rect x="0" y="462" width="430" height="8" rx="3" fill="' + p.soft + '"/>';
      s += '<rect x="0" y="486" width="430" height="174" fill="' + p.wood + '"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.42" fill="none">';
      s += '<rect x="16" y="502" width="118" height="142" rx="4"/>';
      s += '<rect x="148" y="502" width="118" height="142" rx="4"/>';
      s += '<rect x="280" y="502" width="134" height="142" rx="4"/>';
      s += '</g>';
      s += '<g fill="' + p.woodD + '" opacity="0.6">';
      s += '<rect x="62" y="562" width="26" height="6" rx="3"/>';
      s += '<rect x="194" y="562" width="26" height="6" rx="3"/>';
      s += '<rect x="334" y="562" width="26" height="6" rx="3"/>';
      s += '</g></g>';
      // 灶台
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="150" y="440" width="128" height="24" rx="5" fill="' + p.woodD + '" opacity="0.85"/>';
      s += '<circle cx="182" cy="452" r="11" fill="none" stroke="' + p.soft + '" stroke-width="3"/>';
      s += '<circle cx="246" cy="452" r="11" fill="none" stroke="' + p.soft + '" stroke-width="3"/>';
      s += '</g>';
      s += lightPatch(30, 660, 120, 60, 0, k);
      // 地垫
      s += '<ellipse cx="330" cy="700" rx="82" ry="24" fill="' + p.soft + '" opacity="0.8"/>';
      return s;
    },

    /* ========== 浴室 ========== */
    bathroom: function (p, k) {
      let s = '';
      // 墙砖
      s += '<g stroke="' + p.wood + '" stroke-width="1.2" opacity="0.34" fill="none">';
      for (let r = 0; r < 16; r++) s += '<path d="M0 ' + (96 + r * 40) + ' H430"/>';
      for (let c = 0; c < 7; c++) s += '<path d="M' + c * 72 + ' 96 V700"/>';
      s += '</g>';
      // 圆镜
      s += '<g filter="url(#S' + k + ')">';
      s += '<circle cx="212" cy="196" r="62" fill="' + p.woodD + '" opacity="0.4"/>';
      s += '<circle cx="212" cy="196" r="54" fill="#e8f9ff"/>';
      s += '<path d="M180 226 q30 -54 70 -30" stroke="#ffffff" stroke-width="8" fill="none" opacity="0.85" stroke-linecap="round"/>';
      s += '</g>';
      // 花洒
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M318 118 h44 q12 0 12 12 v18" stroke="' + p.woodD + '" stroke-width="5.5" fill="none" stroke-linecap="round" opacity="0.75"/>';
      s += '<path d="M342 148 h52 l-9 17 h-34 z" fill="' + p.woodD + '" opacity="0.8"/>';
      s += '</g>';
      s += '<g fill="' + p.acc + '" opacity="0.75">';
      s += '<circle cx="354" cy="192" r="3.2"/><circle cx="366" cy="214" r="2.6"/><circle cx="376" cy="186" r="2.8"/>';
      s += '<circle cx="384" cy="226" r="3.4"/><circle cx="346" cy="232" r="2.2"/>';
      s += '</g>';
      // 毛巾
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="22" y="272" width="106" height="6" rx="3" fill="' + p.woodD + '" opacity="0.55"/>';
      s += '<rect x="28" y="278" width="34" height="70" rx="7" fill="' + p.acc + '"/>';
      s += '<rect x="70" y="278" width="34" height="60" rx="7" fill="#ffffff" opacity="0.9"/>';
      s += '<path d="M28 340 h34" stroke="' + p.woodD + '" stroke-width="2" opacity="0.3"/>';
      s += '</g>';
      // 浴缸
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(112, 664, 118, 20, p.ink, 0.12);
      s += '<path d="M16 552 h196 q16 0 16 18 v58 q0 18 -18 18 H20 q-18 0 -18 -18 v-58 q0 -18 14 -18 z" fill="#ffffff"/>';
      s += '<path d="M16 552 h196 q16 0 16 18 v8 H4 v-8 q0 -18 12 -18 z" fill="' + p.soft + '"/>';
      s += '<ellipse cx="112" cy="592" rx="66" ry="13" fill="' + p.acc + '" opacity="0.5"/>';
      s += '<ellipse cx="92" cy="590" rx="14" ry="5" fill="#ffffff" opacity="0.8"/>';
      s += '<path d="M96 534 v-32 q0 -11 13 -11 t13 11 v12" stroke="' + p.woodD + '" stroke-width="6" fill="none" stroke-linecap="round" opacity="0.7"/>';
      s += '<rect x="20" y="644" width="16" height="20" rx="4" fill="' + p.woodD + '" opacity="0.5"/>';
      s += '<rect x="192" y="644" width="16" height="20" rx="4" fill="' + p.woodD + '" opacity="0.5"/>';
      s += '</g>';
      // 洗手台（柜体落地，不是空中悬浮的梯形）
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(330, 668, 72, 15, p.ink, 0.12);
      s += '<rect x="266" y="482" width="130" height="20" rx="7" fill="#ffffff"/>';
      s += '<rect x="266" y="482" width="130" height="6" rx="3" fill="' + p.soft + '"/>';
      s += '<path d="M276 502 h110 l-4 148 h-102 z" fill="' + p.wood + '"/>';
      s += '<path d="M276 502 h110 l0 8 h-110 z" fill="' + p.woodD + '" opacity="0.25"/>';
      s += '<rect x="296" y="556" width="70" height="4" rx="2" fill="' + p.woodD + '" opacity="0.35"/>';
      s += '<ellipse cx="331" cy="482" rx="32" ry="10" fill="' + p.soft + '"/>';
      s += '<ellipse cx="331" cy="482" rx="22" ry="6" fill="' + p.wood + '" opacity="0.3"/>';
      s += '<path d="M331 472 v-22 q0 -9 11 -9" stroke="' + p.woodD + '" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.75"/>';
      s += '</g>';
      // 地垫
      s += '<ellipse cx="120" cy="726" rx="104" ry="26" fill="' + p.soft + '" opacity="0.75"/>';
      s += lightPatch(300, 600, 90, 70, 6, k);
      return s;
    },

    /* ========== 书房 ========== */
    study: function (p, k) {
      let s = '';
      // 书架
      s += '<g filter="url(#S' + k + ')">';
      s += '<rect x="14" y="140" width="152" height="310" rx="5" fill="' + p.wood + '"/>';
      s += '<rect x="14" y="140" width="152" height="8" rx="4" fill="#ffffff" opacity="0.45"/>';
      s += '<g fill="' + p.soft + '" opacity="0.95">';
      for (let i = 0; i < 5; i++) s += '<rect x="20" y="' + (150 + i * 60) + '" width="140" height="52" rx="2"/>';
      s += '</g>';
      const spines = ['#e5a9ae', '#a5c6e5', '#b3dcc0', '#eed49a', '#c5aee5', '#eda87f', '#9ccfd4'];
      for (let shelf = 0; shelf < 5; shelf++) {
        let bx = 26;
        for (let b = 0; b < 8; b++) {
          const w = 9 + ((shelf * 3 + b * 5) % 9);
          const hh = 30 + ((shelf + b * 3) % 16);
          s += '<rect x="' + bx + '" y="' + (198 + shelf * 60 - hh) + '" width="' + w + '" height="' + hh +
            '" rx="1.5" fill="' + spines[(shelf + b) % spines.length] + '"/>';
          bx += w + 4;
          if (bx > 152) break;
        }
      }
      s += '</g>';
      // 窗 + 挂钟
      s += windowUnit(p, 254, 148, 138, 116, { k: k, cols: 2, rows: 2 });
      s += '<g filter="url(#S2' + k + ')">';
      s += '<circle cx="212" cy="300" r="24" fill="#ffffff"/>';
      s += '<circle cx="212" cy="300" r="24" fill="none" stroke="' + p.woodD + '" stroke-width="4" opacity="0.6"/>';
      s += '<path d="M212 300 V284 M212 300 h12" stroke="' + p.woodD + '" stroke-width="3" stroke-linecap="round" opacity="0.8"/>';
      s += '</g>';
      // 书桌
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(200, 700, 190, 22, p.ink, 0.12);
      s += '<rect x="0" y="462" width="430" height="22" rx="4" fill="' + p.woodD + '" opacity="0.75"/>';
      s += '<rect x="0" y="462" width="430" height="7" rx="3" fill="#ffffff" opacity="0.4"/>';
      s += '<rect x="10" y="484" width="22" height="176" fill="' + p.wood + '"/>';
      s += '<rect x="250" y="484" width="22" height="176" fill="' + p.wood + '"/>';
      s += '<rect x="300" y="484" width="120" height="146" rx="5" fill="' + p.wood + '"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.45" fill="none">';
      s += '<path d="M300 532 h120"/><path d="M300 582 h120"/>';
      s += '</g>';
      s += '</g>';
      // 桌上物件
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M124 462 v-38" stroke="' + p.woodD + '" stroke-width="5" stroke-linecap="round" opacity="0.75"/>';
      s += '<path d="M102 424 h44 l-9 -28 h-26 z" fill="' + p.acc + '"/>';
      s += '<rect x="108" y="462" width="32" height="7" rx="3.5" fill="' + p.woodD + '" opacity="0.75"/>';
      s += '<rect x="172" y="436" width="58" height="26" rx="3" fill="#ffffff"/>';
      s += '<g stroke="' + p.wood + '" stroke-width="2" opacity="0.7"><path d="M178 444 h42"/><path d="M178 452 h32"/></g>';
      s += '<rect x="244" y="428" width="26" height="34" rx="4" fill="' + p.acc + '"/>';
      s += '<path d="M250 428 v-16 M260 428 v-20" stroke="' + p.woodD + '" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>';
      s += '</g>';
      // 椅子
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="152" y="552" width="92" height="15" rx="7" fill="' + p.wood + '"/>';
      s += '<rect x="152" y="470" width="15" height="86" rx="7" fill="' + p.wood + '"/>';
      s += '<rect x="229" y="470" width="15" height="86" rx="7" fill="' + p.wood + '"/>';
      s += '<rect x="160" y="567" width="11" height="80" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '<rect x="225" y="567" width="11" height="80" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '</g>';
      // 地毯
      s += '<rect x="56" y="696" width="310" height="56" rx="12" fill="' + p.soft + '" opacity="0.8"/>';
      s += lightPatch(250, 620, 130, 80, -4, k);
      return s;
    },

    /* ========== 客厅 ========== */
    living: function (p, k) {
      let s = '';
      s += picture(p, 40, 152, 84, 62, p.soft, k);
      s += picture(p, 138, 170, 58, 44, '#ffffff', k);
      // 电视 + 电视柜
      s += '<g filter="url(#S' + k + ')">';
      s += '<rect x="250" y="150" width="160" height="102" rx="8" fill="' + p.woodD + '" opacity="0.7"/>';
      s += '<rect x="258" y="158" width="144" height="86" rx="4" fill="#3a4150" opacity="0.75"/>';
      s += '<path d="M272 226 q30 -38 60 -16 q24 18 48 -8" stroke="#9dc0e0" stroke-width="4" fill="none" opacity="0.7"/>';
      s += '<rect x="288" y="252" width="84" height="10" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '</g>';
      // 落地灯（放在右侧靠墙，灯罩不越界）
      s += '<g filter="url(#S2' + k + ')">';
      s += shadow(396, 646, 30, 9, p.ink, 0.12);
      s += '<rect x="392" y="330" width="8" height="316" rx="4" fill="' + p.woodD + '" opacity="0.7"/>';
      s += '<path d="M362 330 h68 l-14 -64 h-40 z" fill="' + p.acc + '"/>';
      s += '<path d="M362 330 h68" stroke="#ffffff" stroke-width="2.5" opacity="0.5"/>';
      s += '<ellipse cx="396" cy="646" rx="30" ry="9" fill="' + p.woodD + '" opacity="0.45"/>';
      s += '</g>';
      // 沙发
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(150, 664, 142, 26, p.ink, 0.12);
      s += '<rect x="24" y="446" width="252" height="104" rx="18" fill="' + p.wood + '"/>';
      s += '<rect x="24" y="446" width="252" height="16" rx="8" fill="#ffffff" opacity="0.28"/>';
      s += '<rect x="34" y="498" width="232" height="62" rx="15" fill="' + p.soft + '"/>';
      s += '<rect x="44" y="466" width="96" height="50" rx="13" fill="' + p.acc + '" opacity="0.9"/>';
      s += '<rect x="158" y="466" width="96" height="50" rx="13" fill="' + p.acc + '" opacity="0.9"/>';
      s += '<rect x="44" y="466" width="96" height="12" rx="6" fill="#ffffff" opacity="0.35"/>';
      s += '<rect x="158" y="466" width="96" height="12" rx="6" fill="#ffffff" opacity="0.35"/>';
      s += '<rect x="10" y="466" width="28" height="100" rx="13" fill="' + p.woodD + '" opacity="0.8"/>';
      s += '<rect x="262" y="466" width="28" height="100" rx="13" fill="' + p.woodD + '" opacity="0.8"/>';
      s += '<rect x="36" y="550" width="14" height="26" rx="5" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '<rect x="250" y="550" width="14" height="26" rx="5" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '</g>';
      // 茶几（桌面 + 桌腿 + 地面投影，腿要落到地上）
      s += '<g filter="url(#S2' + k + ')">';
      s += shadow(196, 726, 96, 18, p.ink, 0.12);
      s += '<rect x="190" y="636" width="14" height="88" rx="5" fill="' + p.woodD + '" opacity="0.55"/>';
      s += '<ellipse cx="196" cy="722" rx="62" ry="14" fill="' + p.woodD + '" opacity="0.3"/>';
      s += '<ellipse cx="196" cy="636" rx="106" ry="24" fill="' + p.wood + '"/>';
      s += '<ellipse cx="196" cy="632" rx="106" ry="24" fill="#ffffff" opacity="0.3"/>';
      s += '<ellipse cx="176" cy="630" rx="21" ry="7" fill="#ffffff" opacity="0.95"/>';
      s += '<ellipse cx="176" cy="630" rx="21" ry="7" fill="none" stroke="' + p.woodD + '" stroke-width="1" opacity="0.3"/>';
      s += '</g>';
      // 地毯
      s += '<ellipse cx="190" cy="782" rx="180" ry="44" fill="' + p.soft + '" opacity="0.85"/>';
      s += '<ellipse cx="190" cy="782" rx="144" ry="32" fill="none" stroke="' + p.wood + '" stroke-width="3" opacity="0.45"/>';
      // 盆栽
      s += '<g filter="url(#S2' + k + ')">';
      s += shadow(300, 672, 30, 9, p.ink, 0.12);
      s += '<path d="M278 614 h46 l-8 56 h-30 z" fill="' + p.woodD + '" opacity="0.7"/>';
      s += '<path d="M301 614 q-26 -20 -19 -48 q23 8 19 48" fill="#a3cfae"/>';
      s += '<path d="M301 614 q26 -24 21 -54 q-25 12 -21 54" fill="#84b894"/>';
      s += '</g>';
      return s;
    },

    /* ========== 阳台 ========== */
    balcony: function (p, k) {
      let s = '';
      // 天空铺满到地平线（用渐变过渡，不留硬边）
      s += '<rect x="0" y="0" width="430" height="530" fill="url(#SKY' + k + ')"/>';
      s += '<circle cx="352" cy="120" r="46" fill="#fff4bd"/>';
      s += '<circle cx="352" cy="120" r="70" fill="#fff4bd" opacity="0.22"/>';
      s += '<g fill="#ffffff" opacity="0.92">';
      s += '<ellipse cx="86" cy="150" rx="46" ry="20"/><ellipse cx="120" cy="142" rx="32" ry="16"/>';
      s += '<ellipse cx="286" cy="212" rx="38" ry="15"/><ellipse cx="314" cy="206" rx="24" ry="11"/>';
      s += '</g>';
      // 远景楼群（在地平线之上）
      s += '<g fill="' + p.wood + '" opacity="0.38">';
      s += '<rect x="14" y="322" width="58" height="196" rx="3"/>';
      s += '<rect x="88" y="272" width="46" height="246" rx="3"/>';
      s += '<rect x="148" y="344" width="66" height="174" rx="3"/>';
      s += '<rect x="236" y="296" width="52" height="222" rx="3"/>';
      s += '<rect x="306" y="336" width="76" height="182" rx="3"/>';
      s += '<rect x="394" y="356" width="44" height="162" rx="3"/>';
      s += '</g>';
      // 阳台栏杆（在地平线之上，靠墙）
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="0" y="432" width="430" height="15" rx="4" fill="' + p.woodD + '" opacity="0.85"/>';
      s += '<rect x="0" y="432" width="430" height="4" fill="#ffffff" opacity="0.45"/>';
      s += '<g fill="' + p.woodD + '" opacity="0.62">';
      for (let i = 0; i < 11; i++) s += '<rect x="' + (14 + i * 39) + '" y="447" width="7" height="66" rx="3"/>';
      s += '</g>';
      s += '<rect x="0" y="508" width="430" height="9" rx="3" fill="' + p.woodD + '" opacity="0.7"/>';
      s += '</g>';
      // 花盆（坐在地面上，前景）
      s += '<g filter="url(#S2' + k + ')">';
      const pots = [[22, '#e6a0b0'], [96, '#efc084'], [170, '#9fcbd6'], [244, '#bda1dc'], [318, '#9fd2a8']];
      for (const [x, c] of pots) {
        s += shadow(x + 26, 616, 30, 8, p.ink, 0.12);
        // 叶
        s += '<path d="M' + (x + 26) + ' 578 q-26 -30 -12 -58 q23 11 12 58" fill="#8ec69c"/>';
        s += '<path d="M' + (x + 26) + ' 578 q26 -34 14 -64 q-25 15 -14 64" fill="#70b080"/>';
        s += '<path d="M' + (x + 26) + ' 578 v-14" stroke="#5f9a6f" stroke-width="2" opacity="0.5"/>';
        // 盆
        s += '<path d="M' + x + ' 572 h52 l-9 44 h-34 z" fill="' + c + '"/>';
        s += '<path d="M' + x + ' 572 h52 l-2 9 h-48 z" fill="#ffffff" opacity="0.4"/>';
        s += '<path d="M' + x + ' 572 h52" stroke="#ffffff" stroke-width="2" opacity="0.5"/>';
      }
      s += '</g>';
      // 吊篮
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M62 0 v74" stroke="' + p.woodD + '" stroke-width="3" opacity="0.55"/>';
      s += '<path d="M36 98 h52 l-9 28 h-34 z" fill="' + p.woodD + '" opacity="0.72"/>';
      s += '<path d="M62 80 q-32 8 -26 28 M62 80 q32 10 24 28" stroke="#8ec69c" stroke-width="4" fill="none"/>';
      s += '</g>';
      return s;
    },

    /* ========== 玄关 ========== */
    entry: function (p, k) {
      let s = '';
      // 门
      s += '<g filter="url(#S' + k + ')">';
      s += '<rect x="138" y="140" width="156" height="392" rx="6" fill="' + p.wood + '"/>';
      s += '<rect x="146" y="148" width="140" height="376" rx="4" fill="' + p.soft + '"/>';
      s += '<g stroke="' + p.wood + '" stroke-width="2.5" fill="none" opacity="0.55">';
      s += '<rect x="160" y="170" width="112" height="136" rx="4"/>';
      s += '<rect x="160" y="322" width="112" height="186" rx="4"/>';
      s += '</g>';
      s += '<circle cx="272" cy="342" r="8" fill="' + p.woodD + '" opacity="0.8"/>';
      s += '</g>';
      // 门垫
      s += '<rect x="120" y="616" width="192" height="32" rx="9" fill="' + p.acc + '" opacity="0.8"/>';
      s += '<rect x="132" y="624" width="168" height="16" rx="6" fill="#ffffff" opacity="0.35"/>';
      // 衣帽架
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="34" y="322" width="9" height="300" rx="4.5" fill="' + p.woodD + '" opacity="0.75"/>';
      s += '<path d="M12 328 h54" stroke="' + p.woodD + '" stroke-width="6" stroke-linecap="round" opacity="0.8"/>';
      s += '<path d="M40 328 q-5 42 -20 56" stroke="' + p.woodD + '" stroke-width="4" fill="none" opacity="0.7"/>';
      s += '<path d="M40 328 q11 36 28 48" stroke="' + p.woodD + '" stroke-width="4" fill="none" opacity="0.7"/>';
      // 外套
      s += '<path d="M20 350 q20 -16 32 0 l7 90 q-24 11 -46 0 z" fill="' + p.acc + '"/>';
      s += '<path d="M36 350 v90" stroke="#ffffff" stroke-width="2" opacity="0.4"/>';
      s += '</g>';
      // 鞋柜
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(350, 664, 64, 14, p.ink, 0.12);
      s += '<rect x="284" y="462" width="132" height="152" rx="6" fill="' + p.wood + '"/>';
      s += '<rect x="284" y="462" width="132" height="8" rx="4" fill="#ffffff" opacity="0.45"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.42" fill="none">';
      s += '<path d="M284 518 h132"/><path d="M284 570 h132"/>';
      s += '</g>';
      s += '<g fill="' + p.woodD + '" opacity="0.7">';
      s += '<path d="M296 508 q0 -17 15 -17 q17 0 19 13 l17 4 v6 h-51 z"/>';
      s += '<path d="M354 508 q0 -17 15 -17 q17 0 19 13 l17 4 v6 h-51 z"/>';
      s += '<path d="M302 562 q0 -15 13 -15 q15 0 17 11 l15 4 v6 h-45 z"/>';
      s += '</g></g>';
      // 玄关镜
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="318" y="168" width="80" height="140" rx="40" fill="' + p.woodD + '" opacity="0.4"/>';
      s += '<rect x="326" y="176" width="64" height="124" rx="32" fill="#eaf6ff"/>';
      s += '<path d="M342 274 q20 -50 50 -36" stroke="#ffffff" stroke-width="7" fill="none" opacity="0.9" stroke-linecap="round"/>';
      s += '</g>';
      // 雨伞
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M108 556 v78" stroke="' + p.woodD + '" stroke-width="4.5" stroke-linecap="round" opacity="0.75"/>';
      s += '<path d="M80 558 q28 -42 56 0 q-14 -9 -28 0 q-14 -9 -28 0 z" fill="' + p.acc + '"/>';
      s += '</g>';
      return s;
    },

    /* ========== 儿童房 ========== */
    kids: function (p, k) {
      let s = '';
      // 彩旗
      s += '<g opacity="0.92">';
      s += '<path d="M0 120 q108 36 216 0 q108 -36 214 0" stroke="' + p.woodD + '" stroke-width="3" fill="none" opacity="0.5"/>';
      const cols = ['#ffb1c8', '#ffd88a', '#a6d6f0', '#b6deb0', '#d0b6ee', '#ffb1c8', '#ffd88a', '#a6d6f0'];
      for (let i = 0; i < 8; i++) {
        const x = 16 + i * 54;
        const yy = 128 - Math.abs(i - 3.5) * 3;
        s += '<path d="M' + x + ' ' + yy + ' l17 0 l-8.5 27 z" fill="' + cols[i] + '" opacity="0.9"/>';
      }
      s += '</g>';
      // 星星月亮
      s += '<g opacity="0.75">';
      s += '<path d="M66 238 l6 15 l16 2 l-12 12 l3 16 l-13 -8 l-13 8 l3 -16 l-12 -12 l16 -2 z" fill="#ffd88a"/>';
      s += '<path d="M330 206 l5 12 l13 2 l-10 10 l2 13 l-10 -7 l-10 7 l2 -13 l-10 -10 l13 -2 z" fill="#ffd88a"/>';
      s += '</g>';
      s += '<path d="M196 210 a26 26 0 1 0 20 44 a22 22 0 1 1 -20 -44 z" fill="#f0e2ff" opacity="0.9"/>';
      // 小床
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(120, 700, 130, 22, p.ink, 0.12);
      s += '<path d="M28 476 q0 -18 18 -18 h12 q18 0 18 18 v178 h-48 z" fill="' + p.woodD + '" opacity="0.8"/>';
      s += '<rect x="40" y="600" width="196" height="38" rx="8" fill="' + p.wood + '"/>';
      s += '<rect x="44" y="558" width="188" height="46" rx="11" fill="' + p.soft + '"/>';
      s += '<rect x="44" y="558" width="188" height="12" rx="6" fill="#ffffff" opacity="0.7"/>';
      s += '<path d="M108 568 h124 q9 0 9 9 v26 q0 9 -9 9 H108 z" fill="' + p.acc + '" opacity="0.9"/>';
      s += '<rect x="52" y="542" width="52" height="28" rx="12" fill="#ffffff"/>';
      s += '<rect x="52" y="638" width="11" height="20" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '<rect x="212" y="638" width="11" height="20" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '</g>';
      // 玩具架
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(326, 664, 60, 14, p.ink, 0.12);
      s += '<rect x="252" y="492" width="148" height="126" rx="6" fill="' + p.wood + '"/>';
      s += '<rect x="252" y="492" width="148" height="7" rx="3" fill="#ffffff" opacity="0.45"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.4" fill="none">';
      s += '<path d="M252 534 h148"/><path d="M252 576 h148"/>';
      s += '</g>';
      s += '<circle cx="278" cy="518" r="13" fill="#ffb1c8"/>';
      s += '<rect x="300" y="506" width="24" height="24" rx="4" fill="#a6d6f0"/>';
      s += '<path d="M340 530 l13 -24 l13 24 z" fill="#b6deb0"/>';
      s += '<rect x="368" y="508" width="26" height="22" rx="4" fill="#ffd88a"/>';
      s += '<circle cx="286" cy="560" r="11" fill="#d0b6ee"/>';
      s += '<rect x="312" y="550" width="28" height="22" rx="4" fill="#ffd88a"/>';
      s += '<path d="M356 572 l11 -22 l11 22 z" fill="#ffb1c8"/>';
      s += '</g>';
      // 积木
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="120" y="646" width="24" height="24" rx="3" fill="#a6d6f0"/>';
      s += '<rect x="150" y="654" width="19" height="19" rx="3" fill="#ffd88a"/>';
      s += '<rect x="184" y="648" width="21" height="21" rx="3" fill="#b6deb0"/>';
      s += '</g>';
      // 地毯
      s += '<ellipse cx="200" cy="730" rx="176" ry="42" fill="' + p.soft + '" opacity="0.85"/>';
      s += '<ellipse cx="200" cy="730" rx="140" ry="30" fill="none" stroke="' + p.wood + '" stroke-width="3" opacity="0.4"/>';
      return s;
    },

    /* ========== 洗衣房 ========== */
    laundry: function (p, k) {
      let s = '';
      // 管道
      s += '<g stroke="' + p.wood + '" stroke-width="8" fill="none" opacity="0.42" stroke-linecap="round">';
      s += '<path d="M0 150 H92 q13 0 13 13 V236"/>';
      s += '<path d="M330 196 H430"/>';
      s += '</g>';
      s += '<circle cx="105" cy="236" r="10" fill="' + p.woodD + '" opacity="0.45"/>';
      // 置物架
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="126" y="152" width="200" height="9" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      s += '<rect x="126" y="232" width="200" height="9" rx="4" fill="' + p.woodD + '" opacity="0.6"/>';
      const bottles = [[142, '#ffd88a', 36], [174, '#a6d6f0', 28], [204, '#b6deb0', 32], [236, '#ffb1c8', 26], [266, '#d0b6ee', 34], [296, '#ffd88a', 30]];
      for (const [x, c, h] of bottles) {
        s += '<rect x="' + x + '" y="' + (200 - h) + '" width="19" height="' + h + '" rx="4" fill="' + c + '"/>';
        s += '<rect x="' + (x + 5) + '" y="' + (192 - h) + '" width="9" height="9" rx="2" fill="' + p.woodD + '" opacity="0.55"/>';
      }
      const b2 = [[148, '#a6d6f0'], [182, '#ffd88a'], [216, '#d0b6ee'], [250, '#b6deb0']];
      for (const [x, c] of b2) {
        s += '<rect x="' + x + '" y="' + (232 - 26) + '" width="21" height="26" rx="4" fill="' + c + '"/>';
      }
      s += '</g>';
      // 洗衣机
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(266, 672, 78, 16, p.ink, 0.12);
      s += '<rect x="196" y="494" width="142" height="156" rx="10" fill="#ffffff"/>';
      s += '<rect x="196" y="494" width="142" height="30" rx="10" fill="' + p.soft + '"/>';
      s += '<rect x="196" y="494" width="142" height="9" rx="4" fill="#ffffff" opacity="0.7"/>';
      s += '<circle cx="267" cy="586" r="42" fill="' + p.wood + '"/>';
      s += '<circle cx="267" cy="586" r="32" fill="#e2f2ff"/>';
      s += '<path d="M246 596 q22 -28 42 -6" stroke="#ffffff" stroke-width="6" fill="none" opacity="0.9"/>';
      s += '<circle cx="318" cy="510" r="6.5" fill="' + p.acc + '"/>';
      s += '<circle cx="337" cy="510" r="4.5" fill="' + p.woodD + '" opacity="0.45"/>';
      s += '</g>';
      // 烘干机
      s += '<g filter="url(#S2' + k + ')">';
      s += '<rect x="352" y="530" width="72" height="120" rx="8" fill="#ffffff"/>';
      s += '<circle cx="388" cy="600" r="27" fill="' + p.wood + '"/>';
      s += '<circle cx="388" cy="600" r="19" fill="#e2f2ff"/>';
      s += '</g>';
      // 衣篮
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M30 568 h100 l-11 82 h-78 z" fill="' + p.wood + '"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="2" opacity="0.42" fill="none">';
      s += '<path d="M36 592 h88"/><path d="M38 614 h84"/><path d="M40 636 h80"/>';
      s += '</g>';
      s += '<path d="M42 568 q40 -24 78 0" stroke="' + p.woodD + '" stroke-width="4" fill="none" opacity="0.5"/>';
      s += '<path d="M54 568 q10 -20 28 -15 q13 4 9 15" fill="#ffe0e8"/>';
      s += '</g>';
      // 晾衣绳
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M0 372 q110 36 220 6 q110 -30 210 10" stroke="' + p.woodD + '" stroke-width="2.5" fill="none" opacity="0.55"/>';
      const cl = [[64, '#ffe0e8', 46], [144, '#dff0ff', 40], [228, '#fff2c4', 48], [312, '#e2f7d9', 38]];
      for (const [x, c, h] of cl) {
        s += '<path d="M' + x + ' 386 l0 ' + h + ' l36 0 l0 -' + h + '" fill="' + c + '"/>';
        s += '<path d="M' + x + ' 386 l18 -13 l18 13" stroke="' + p.woodD + '" stroke-width="2.4" fill="none" opacity="0.45"/>';
      }
      s += '</g>';
      return s;
    },

    /* ========== 阁楼 ========== */
    attic: function (p, k) {
      let s = '';
      // 斜屋顶：先铺一层屋面板，再押上木梁（避免和墙纸竖纹混在一起）
      s += '<path d="M0 0 H430 L230 6 H200 Z" fill="' + p.woodD + '" opacity="0.12"/>';
      s += '<path d="M-20 138 L206 8 L232 8 L16 138 Z" fill="' + p.woodD + '" opacity="0.3"/>';
      s += '<path d="M450 138 L224 8 L198 8 L414 138 Z" fill="' + p.woodD + '" opacity="0.3"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="11" opacity="0.42" stroke-linecap="round">';
      s += '<path d="M-16 140 L206 10"/><path d="M446 140 L224 10"/>';
      s += '</g>';
      s += '<g stroke="' + p.woodD + '" stroke-width="7" opacity="0.26" stroke-linecap="round">';
      s += '<path d="M-10 262 L204 158"/><path d="M440 262 L226 158"/>';
      s += '</g>';
      // 圆窗
      s += '<g filter="url(#S' + k + ')">';
      s += '<circle cx="215" cy="196" r="58" fill="' + p.woodD + '" opacity="0.45"/>';
      s += '<circle cx="215" cy="196" r="48" fill="#dff0ff"/>';
      s += '<circle cx="232" cy="180" r="12" fill="#ffffff" opacity="0.9"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="4" opacity="0.55">';
      s += '<path d="M215 148 V244"/><path d="M167 196 H263"/>';
      s += '</g></g>';
      // 吊灯
      s += '<g filter="url(#S2' + k + ')">';
      s += '<path d="M104 0 v92" stroke="' + p.woodD + '" stroke-width="2.5" opacity="0.6"/>';
      s += '<path d="M89 92 h30 l-7 18 h-16 z" fill="' + p.woodD + '" opacity="0.65"/>';
      s += '<circle cx="104" cy="122" r="9" fill="#fff4bd"/>';
      s += '<circle cx="104" cy="122" r="24" fill="#fff4bd" opacity="0.22"/>';
      s += '</g>';
      // 箱子
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(80, 668, 60, 14, p.ink, 0.12);
      s += '<rect x="20" y="536" width="100" height="118" rx="4" fill="' + p.wood + '"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="3" opacity="0.45" fill="none">';
      s += '<path d="M20 594 h100"/><path d="M70 536 V654"/>';
      s += '</g>';
      s += '<rect x="36" y="450" width="84" height="92" rx="4" fill="' + p.soft + '"/>';
      s += '<path d="M78 450 V542" stroke="' + p.woodD + '" stroke-width="2.4" opacity="0.4"/>';
      s += '<rect x="136" y="588" width="76" height="66" rx="4" fill="' + p.acc + '" opacity="0.9"/>';
      s += '</g>';
      // 旅行箱
      s += '<g filter="url(#S' + k + ')">';
      s += shadow(282, 668, 56, 14, p.ink, 0.12);
      s += '<rect x="230" y="510" width="108" height="142" rx="9" fill="' + p.wood + '"/>';
      s += '<g stroke="' + p.woodD + '" stroke-width="3" opacity="0.42" fill="none">';
      s += '<path d="M284 510 V652"/><path d="M230 566 h108"/>';
      s += '</g>';
      s += '<rect x="268" y="492" width="30" height="20" rx="7" fill="none" stroke="' + p.woodD + '" stroke-width="4" opacity="0.55"/>';
      s += '</g>';
      // 梯子
      s += '<g stroke="' + p.woodD + '" stroke-width="8" opacity="0.45" stroke-linecap="round">';
      s += '<path d="M364 654 L396 296"/><path d="M408 654 L424 296"/>';
      s += '<path d="M368 592 L412 592"/><path d="M374 530 L416 530"/><path d="M380 468 L420 468"/><path d="M386 406 L424 406"/>';
      s += '</g>';
      // 歪斜相框
      s += '<g transform="rotate(-6 186 330)" filter="url(#S2' + k + ')">';
      s += picture(p, 152, 300, 70, 58, '#f2e8d4', k);
      s += '</g>';
      // 蛛网
      s += '<g stroke="' + p.woodD + '" stroke-width="1.6" opacity="0.3" fill="none">';
      s += '<path d="M0 0 q42 6 58 46"/><path d="M0 28 q28 4 38 30"/><path d="M28 0 q6 28 0 58"/>';
      s += '</g>';
      return s;
    }
  };

  /**
   * 渲染某个房间的完整场景 SVG
   * @param {string} key 房间 key
   */
  function render(key) {
    const p = PALETTE[key] || PALETTE.bedroom;
    const draw = SCENES[key] || SCENES.bedroom;
    const k = key;
    const horizon = 660;

    return (
      '<svg class="scene-svg" viewBox="0 0 430 900" preserveAspectRatio="xMidYMid slice" ' +
      'xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      defs(k, p) +
      '<rect x="0" y="0" width="430" height="' + horizon + '" fill="url(#W' + k + ')"/>' +
      // 墙纸竖纹
      '<g stroke="' + p.wood + '" stroke-width="1" opacity="0.11">' +
      (function () {
        let t = '';
        for (let i = 0; i < 22; i++) t += '<path d="M' + i * 20 + ' 0 V' + horizon + '"/>';
        return t;
      })() +
      '</g>' +
      floorPersp(k, p, horizon) +
      // 场景内容
      draw(p, k) +
      // 中央提亮（保持卡片区明亮）
      '<ellipse cx="215" cy="430" rx="230" ry="290" fill="url(#G' + k + ')"/>' +
      // 顶部渐隐，让标题区干净
      '<rect x="0" y="0" width="430" height="130" fill="url(#T' + k + ')"/>' +
      '</svg>'
    );
  }

  const Scenery = { PALETTE, render, keys: Object.keys(SCENES) };
  if (typeof module !== 'undefined' && module.exports) module.exports = Scenery;
  else global.Scenery = Scenery;
})(typeof window !== 'undefined' ? window : globalThis);
