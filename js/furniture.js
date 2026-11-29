/* =========================================================================
 * 房间物品消消乐 · 家具插画库
 * -------------------------------------------------------------------------
 * 全部为内联 SVG 手绘风格家具，统一：
 *   - 圆角造型、柔和描边（深暖棕色、低透明度）
 *   - 平涂 + 一层柔和高光 + 一层落地阴影
 *   - 每件家具以「底边贴地」为基准，viewBox 底部即地面
 *
 * 颜色统一从房间调色板取，保证同一房间内色调协调。
 * ========================================================================= */
(function (global) {
  'use strict';

  /** 统一描边 */
  const STROKE = 2.0;

  function wrap(w, h, inner) {
    return (
      '<svg class="furn-svg" viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="100%" ' +
      'preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>'
    );
  }

  /** 家具通用外描边属性
   *  注意：这里必须用 stroke-opacity，不能写 opacity --
   *  写在元素上的 opacity 会让整个图元（含填充）一起变半透明，
   *  家具看起来就像一层玻璃膜。
   */
  function o(c) {
    return 'stroke="' + c.ink + '" stroke-width="' + STROKE +
      '" stroke-linejoin="round" stroke-linecap="round" stroke-opacity="0.85"';
  }

  /* ==================================================================
   * 卧室
   * ================================================================== */

  /** 双人床 */
  function bed(c) {
    return wrap(150, 100,
      // 床头板
      '<rect x="6" y="14" width="20" height="78" rx="8" fill="' + c.wd + '" ' + o(c) + ' opacity="0.9"/>' +
      '<rect x="9" y="18" width="8" height="70" rx="4" fill="#ffffff" opacity="0.22"/>' +
      // 床架
      '<rect x="18" y="66" width="126" height="24" rx="6" fill="' + c.w + '" ' + o(c) + '/>' +
      // 床垫
      '<rect x="24" y="46" width="116" height="24" rx="10" fill="#fffdf8" ' + o(c) + '/>' +
      '<rect x="28" y="49" width="108" height="7" rx="3.5" fill="#ffffff" opacity="0.85"/>' +
      // 被子
      '<path d="M74 50 h62 q8 0 8 8 v10 q0 8 -8 8 H74 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M74 50 h62 q8 0 8 8 v2 H74 z" fill="#ffffff" opacity="0.5"/>' +
      // 枕头
      '<rect x="30" y="37" width="42" height="20" rx="9" fill="#ffffff" ' + o(c) + '/>' +
      '<rect x="34" y="40" width="34" height="6" rx="3" fill="#f4ece2" opacity="0.9"/>' +
      // 床脚
      '<rect x="22" y="88" width="10" height="8" rx="3" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="130" y="88" width="10" height="8" rx="3" fill="' + c.wd + '" ' + o(c) + '/>'
    );
  }

  /** 衣柜 */
  function wardrobe(c) {
    return wrap(90, 110,
      '<rect x="6" y="6" width="78" height="100" rx="6" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="9" y="9" width="72" height="12" rx="4" fill="#ffffff" opacity="0.3"/>' +
      // 两扇门
      '<rect x="12" y="24" width="32" height="74" rx="4" fill="' + c.s + '" ' + o(c) + ' opacity="0.95"/>' +
      '<rect x="46" y="24" width="32" height="74" rx="4" fill="' + c.s + '" ' + o(c) + ' opacity="0.95"/>' +
      // 门板压线
      '<rect x="17" y="30" width="22" height="62" rx="3" fill="none" stroke="' + c.wd + '" stroke-width="1.2" opacity="0.45"/>' +
      '<rect x="51" y="30" width="22" height="62" rx="3" fill="none" stroke="' + c.wd + '" stroke-width="1.2" opacity="0.45"/>' +
      // 把手
      '<rect x="38" y="56" width="4" height="14" rx="2" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="48" y="56" width="4" height="14" rx="2" fill="' + c.wd + '" ' + o(c) + '/>' +
      // 柜脚
      '<rect x="12" y="106" width="8" height="4" rx="2" fill="' + c.wd + '"/>' +
      '<rect x="70" y="106" width="8" height="4" rx="2" fill="' + c.wd + '"/>'
    );
  }

  /** 圆地毯 */
  function rug(c) {
    return wrap(150, 46,
      '<ellipse cx="75" cy="24" rx="72" ry="19" fill="' + c.a + '" opacity="0.75"/>' +
      '<ellipse cx="75" cy="24" rx="72" ry="19" fill="none" stroke="' + c.wd + '" stroke-width="2" opacity="0.45"/>' +
      '<ellipse cx="75" cy="24" rx="52" ry="13" fill="none" stroke="#ffffff" stroke-width="2.5" opacity="0.55"/>' +
      '<ellipse cx="75" cy="24" rx="28" ry="7" fill="#ffffff" opacity="0.35"/>'
    );
  }

  /** 落地灯 */
  function lamp(c) {
    return wrap(60, 130,
      '<ellipse cx="30" cy="126" rx="18" ry="5" fill="' + c.wd + '" opacity="0.5"/>' +
      '<rect x="27" y="34" width="6" height="92" rx="3" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<path d="M12 34 h36 l-7 -26 h-22 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M12 34 h36 v3 h-36 z" fill="#ffffff" opacity="0.45"/>' +
      '<ellipse cx="30" cy="40" rx="9" ry="3" fill="#fff6c8" opacity="0.9"/>'
    );
  }

  /* ==================================================================
   * 厨房
   * ================================================================== */

  /** 灶台矮柜 */
  function stove(c) {
    return wrap(150, 100,
      '<rect x="4" y="34" width="142" height="62" rx="6" fill="' + c.w + '" ' + o(c) + '/>' +
      // 台面
      '<rect x="0" y="28" width="150" height="12" rx="5" fill="#fffdf8" ' + o(c) + '/>' +
      '<rect x="0" y="28" width="150" height="4" rx="2" fill="#ffffff" opacity="0.9"/>' +
      // 柜门
      '<rect x="10" y="48" width="40" height="40" rx="4" fill="' + c.s + '" ' + o(c) + ' opacity="0.95"/>' +
      '<rect x="56" y="48" width="40" height="40" rx="4" fill="' + c.s + '" ' + o(c) + ' opacity="0.95"/>' +
      '<rect x="102" y="48" width="40" height="40" rx="4" fill="' + c.s + '" ' + o(c) + ' opacity="0.95"/>' +
      // 拉手
      '<rect x="24" y="58" width="12" height="4" rx="2" fill="' + c.wd + '"/>' +
      '<rect x="70" y="58" width="12" height="4" rx="2" fill="' + c.wd + '"/>' +
      '<rect x="116" y="58" width="12" height="4" rx="2" fill="' + c.wd + '"/>' +
      // 灶眼
      '<ellipse cx="44" cy="24" rx="17" ry="6" fill="' + c.wd + '" opacity="0.55"/>' +
      '<ellipse cx="44" cy="23" rx="11" ry="3.5" fill="#ffffff" opacity="0.7"/>' +
      '<ellipse cx="106" cy="24" rx="17" ry="6" fill="' + c.wd + '" opacity="0.55"/>' +
      '<ellipse cx="106" cy="23" rx="11" ry="3.5" fill="#ffffff" opacity="0.7"/>'
    );
  }

  /** 冰箱 */
  function fridge(c) {
    return wrap(80, 120,
      '<rect x="6" y="4" width="68" height="114" rx="9" fill="#f2f7fb" ' + o(c) + '/>' +
      '<rect x="9" y="7" width="62" height="16" rx="6" fill="#ffffff" opacity="0.8"/>' +
      // 分体线
      '<path d="M6 40 H74" stroke="' + c.ink + '" stroke-width="1.6" opacity="0.6"/>' +
      // 把手
      '<rect x="60" y="22" width="5" height="14" rx="2.5" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="60" y="48" width="5" height="24" rx="2.5" fill="' + c.wd + '" ' + o(c) + '/>' +
      // 冰箱贴
      '<circle cx="24" cy="58" r="6" fill="' + c.a + '" opacity="0.9"/>' +
      '<rect x="34" y="70" width="10" height="9" rx="2" fill="' + c.a + '" opacity="0.75"/>' +
      // 底脚
      '<rect x="12" y="116" width="10" height="4" rx="2" fill="' + c.wd + '"/>' +
      '<rect x="58" y="116" width="10" height="4" rx="2" fill="' + c.wd + '"/>'
    );
  }

  /** 小餐桌 */
  function table(c) {
    return wrap(110, 80,
      '<ellipse cx="55" cy="26" rx="52" ry="14" fill="' + c.w + '" ' + o(c) + '/>' +
      '<ellipse cx="55" cy="23" rx="52" ry="14" fill="#ffffff" opacity="0.35"/>' +
      '<ellipse cx="55" cy="23" rx="34" ry="8" fill="' + c.s + '" opacity="0.5"/>' +
      '<rect x="50" y="36" width="10" height="40" rx="4" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<ellipse cx="55" cy="74" rx="24" ry="6" fill="' + c.wd + '" opacity="0.45"/>'
    );
  }

  /* ==================================================================
   * 浴室
   * ================================================================== */

  /** 浴缸 */
  function bathtub(c) {
    return wrap(150, 80,
      '<path d="M8 18 h120 q14 0 14 16 v26 q0 14 -14 14 H22 q-14 0 -14 -14 v-26 q0 -16 8 -16 z" ' +
      'fill="#ffffff" ' + o(c) + '/>' +
      '<path d="M8 18 h120 q14 0 14 12 v4 H4 v-4 q0 -12 4 -12 z" fill="' + c.s + '" opacity="0.9"/>' +
      // 水面
      '<ellipse cx="72" cy="42" rx="52" ry="9" fill="' + c.a + '" opacity="0.55"/>' +
      '<ellipse cx="54" cy="40" rx="12" ry="4" fill="#ffffff" opacity="0.8"/>' +
      // 龙头
      '<path d="M62 16 v-10 q0 -6 8 -6 t8 6 v4" fill="none" stroke="' + c.wd + '" stroke-width="4.5" ' +
      'stroke-linecap="round"/>' +
      // 浴脚
      '<rect x="20" y="72" width="12" height="8" rx="3" fill="' + c.wd + '" opacity="0.7"/>' +
      '<rect x="118" y="72" width="12" height="8" rx="3" fill="' + c.wd + '" opacity="0.7"/>'
    );
  }

  /** 洗手台 */
  function sink(c) {
    return wrap(90, 110,
      '<rect x="4" y="26" width="82" height="12" rx="5" fill="#ffffff" ' + o(c) + '/>' +
      '<path d="M12 38 h66 l-5 66 h-56 z" fill="' + c.w + '" ' + o(c) + '/>' +
      '<path d="M12 38 h66 v5 h-66 z" fill="' + c.wd + '" opacity="0.25"/>' +
      // 台盆
      '<ellipse cx="45" cy="26" rx="26" ry="8" fill="' + c.s + '" ' + o(c) + '/>' +
      '<ellipse cx="45" cy="26" rx="17" ry="4.5" fill="' + c.wd + '" opacity="0.3"/>' +
      // 龙头
      '<path d="M45 18 v-9 q0 -6 8 -6" fill="none" stroke="' + c.wd + '" stroke-width="4" stroke-linecap="round"/>' +
      // 柜门缝
      '<path d="M45 42 v60" stroke="' + c.wd + '" stroke-width="1.4" opacity="0.4"/>' +
      '<rect x="30" y="66" width="10" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.6"/>' +
      '<rect x="50" y="66" width="10" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.6"/>'
    );
  }

  /** 淋浴 */
  function shower(c) {
    return wrap(70, 130,
      '<rect x="30" y="10" width="6" height="108" rx="3" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<path d="M33 12 h20 q6 0 6 6 v6" fill="none" stroke="' + c.wd + '" stroke-width="5" ' +
      'stroke-linecap="round"/>' +
      '<path d="M44 24 h25 l-5 10 h-15 z" fill="' + c.wd + '" ' + o(c) + '/>' +
      // 水珠
      '<g fill="' + c.a + '" opacity="0.85">' +
      '<circle cx="46" cy="44" r="2.6"/><circle cx="54" cy="56" r="2.2"/>' +
      '<circle cx="60" cy="42" r="2.4"/><circle cx="62" cy="66" r="2.8"/>' +
      '<circle cx="44" cy="70" r="2"/><circle cx="52" cy="80" r="2.2"/>' +
      '</g>' +
      '<ellipse cx="33" cy="126" rx="16" ry="4" fill="' + c.wd + '" opacity="0.4"/>'
    );
  }

  /* ==================================================================
   * 书房
   * ================================================================== */

  /** 书架 */
  function bookshelf(c) {
    return wrap(100, 130,
      '<rect x="4" y="4" width="92" height="124" rx="5" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="8" y="8" width="84" height="8" rx="3" fill="#ffffff" opacity="0.3"/>' +
      // 三层隔板
      '<rect x="10" y="40" width="80" height="44" rx="2" fill="' + c.s + '" opacity="0.55"/>' +
      '<rect x="10" y="86" width="80" height="38" rx="2" fill="' + c.s + '" opacity="0.55"/>' +
      '<rect x="10" y="14" width="80" height="24" rx="2" fill="' + c.s + '" opacity="0.55"/>' +
      // 书
      '<g>' +
      '<rect x="14" y="18" width="9" height="20" rx="1.5" fill="#e5a9ae"/>' +
      '<rect x="25" y="16" width="7" height="22" rx="1.5" fill="#a5c6e5"/>' +
      '<rect x="34" y="19" width="8" height="19" rx="1.5" fill="#b3dcc0"/>' +
      '<rect x="44" y="15" width="7" height="23" rx="1.5" fill="#eed49a"/>' +
      '<rect x="53" y="18" width="9" height="20" rx="1.5" fill="#c5aee5"/>' +
      '<rect x="64" y="16" width="7" height="22" rx="1.5" fill="#eda87f"/>' +
      '<rect x="73" y="19" width="8" height="19" rx="1.5" fill="#9ccfd4"/>' +
      '</g>' +
      '<g>' +
      '<rect x="14" y="46" width="8" height="34" rx="1.5" fill="#a5c6e5"/>' +
      '<rect x="24" y="44" width="9" height="36" rx="1.5" fill="#eed49a"/>' +
      '<rect x="35" y="48" width="7" height="32" rx="1.5" fill="#e5a9ae"/>' +
      '<rect x="44" y="43" width="8" height="37" rx="1.5" fill="#b3dcc0"/>' +
      '<rect x="54" y="47" width="9" height="33" rx="1.5" fill="#c5aee5"/>' +
      '<rect x="65" y="45" width="7" height="35" rx="1.5" fill="#9ccfd4"/>' +
      '<rect x="74" y="49" width="8" height="31" rx="1.5" fill="#eda87f"/>' +
      '</g>' +
      '<g>' +
      '<rect x="14" y="92" width="9" height="28" rx="1.5" fill="#eed49a"/>' +
      '<rect x="25" y="90" width="7" height="30" rx="1.5" fill="#c5aee5"/>' +
      '<rect x="34" y="94" width="8" height="26" rx="1.5" fill="#e5a9ae"/>' +
      '<rect x="44" y="91" width="8" height="29" rx="1.5" fill="#a5c6e5"/>' +
      '<rect x="54" y="95" width="7" height="25" rx="1.5" fill="#b3dcc0"/>' +
      '<rect x="63" y="92" width="9" height="28" rx="1.5" fill="#eda87f"/>' +
      '</g>'
    );
  }

  /** 书桌 */
  function desk(c) {
    return wrap(140, 90,
      '<rect x="2" y="26" width="136" height="12" rx="4" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="2" y="26" width="136" height="4" rx="2" fill="#ffffff" opacity="0.4"/>' +
      // 桌腿
      '<rect x="10" y="38" width="10" height="48" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="120" y="38" width="10" height="48" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      // 抽屉柜
      '<rect x="88" y="38" width="46" height="46" rx="4" fill="' + c.w + '" ' + o(c) + '/>' +
      '<path d="M88 62 h46" stroke="' + c.wd + '" stroke-width="1.4" opacity="0.5"/>' +
      '<rect x="104" y="48" width="14" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.7"/>' +
      '<rect x="104" y="70" width="14" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.7"/>' +
      // 桌上物件：书堆
      '<rect x="18" y="12" width="34" height="7" rx="2" fill="#ffffff" ' + o(c) + '/>' +
      '<rect x="21" y="5" width="28" height="7" rx="2" fill="' + c.a + '" ' + o(c) + '/>' +
      // 台灯
      '<path d="M70 26 v-14" stroke="' + c.wd + '" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M58 12 h24 l-5 -11 h-14 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<ellipse cx="70" cy="26" rx="11" ry="3.5" fill="' + c.wd + '" opacity="0.6"/>'
    );
  }

  /** 椅子 */
  function chair(c) {
    return wrap(70, 110,
      '<rect x="8" y="8" width="54" height="10" rx="5" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="12" y="50" width="46" height="10" rx="5" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="14" y="16" width="7" height="42" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="49" y="16" width="7" height="42" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="16" y="60" width="7" height="44" rx="3" fill="' + c.wd + '" ' + o(c) + ' opacity="0.85"/>' +
      '<rect x="47" y="60" width="7" height="44" rx="3" fill="' + c.wd + '" ' + o(c) + ' opacity="0.85"/>' +
      '<rect x="14" y="24" width="42" height="24" rx="4" fill="' + c.a + '" opacity="0.5"/>'
    );
  }

  /* ==================================================================
   * 客厅
   * ================================================================== */

  /** 沙发 */
  function sofa(c) {
    return wrap(160, 100,
      // 靠背
      '<rect x="10" y="18" width="140" height="46" rx="14" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="14" y="22" width="132" height="12" rx="6" fill="#ffffff" opacity="0.28"/>' +
      // 坐垫
      '<rect x="20" y="54" width="120" height="26" rx="10" fill="' + c.s + '" ' + o(c) + '/>' +
      '<rect x="26" y="36" width="52" height="24" rx="9" fill="' + c.a + '" ' + o(c) + ' opacity="0.85"/>' +
      '<rect x="82" y="36" width="52" height="24" rx="9" fill="' + c.a + '" ' + o(c) + ' opacity="0.85"/>' +
      // 扶手
      '<rect x="2" y="34" width="22" height="48" rx="10" fill="' + c.wd + '" ' + o(c) + ' opacity="0.9"/>' +
      '<rect x="136" y="34" width="22" height="48" rx="10" fill="' + c.wd + '" ' + o(c) + ' opacity="0.9"/>' +
      // 脚
      '<rect x="24" y="80" width="10" height="14" rx="4" fill="' + c.wd + '" opacity="0.8"/>' +
      '<rect x="126" y="80" width="10" height="14" rx="4" fill="' + c.wd + '" opacity="0.8"/>'
    );
  }

  /** 电视柜 + 电视 */
  function tvUnit(c) {
    return wrap(150, 120,
      // 电视
      '<rect x="14" y="6" width="122" height="70" rx="6" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="19" y="11" width="112" height="60" rx="3" fill="#3d4552" opacity="0.88"/>' +
      '<path d="M30 62 q26 -34 54 -12 q22 16 40 -6" fill="none" stroke="#9dc0e0" ' +
      'stroke-width="3.5" opacity="0.75"/>' +
      // 支架
      '<rect x="68" y="76" width="14" height="8" fill="' + c.wd + '" opacity="0.8"/>' +
      '<rect x="52" y="84" width="46" height="6" rx="3" fill="' + c.wd + '" opacity="0.7"/>' +
      // 柜体
      '<rect x="6" y="94" width="138" height="24" rx="5" fill="' + c.w + '" ' + o(c) + '/>' +
      '<path d="M52 94 v24 M98 94 v24" stroke="' + c.wd + '" stroke-width="1.4" opacity="0.45"/>' +
      '<rect x="26" y="103" width="12" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.6"/>' +
      '<rect x="112" y="103" width="12" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.6"/>'
    );
  }

  /** 茶几 */
  function coffeeTable(c) {
    return wrap(120, 70,
      '<ellipse cx="60" cy="22" rx="56" ry="15" fill="' + c.w + '" ' + o(c) + '/>' +
      '<ellipse cx="60" cy="19" rx="56" ry="15" fill="#ffffff" opacity="0.32"/>' +
      '<ellipse cx="60" cy="19" rx="34" ry="8" fill="' + c.s + '" opacity="0.55"/>' +
      '<ellipse cx="60" cy="19" rx="9" ry="3" fill="#ffffff" opacity="0.85"/>' +
      '<rect x="55" y="34" width="10" height="28" rx="4" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<ellipse cx="60" cy="64" rx="26" ry="6" fill="' + c.wd + '" opacity="0.4"/>'
    );
  }

  /** 盆栽 */
  function plant(c) {
    return wrap(80, 110,
      '<ellipse cx="40" cy="106" rx="24" ry="5" fill="' + c.wd + '" opacity="0.4"/>' +
      // 盆
      '<path d="M14 70 h52 l-8 34 h-36 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M14 70 h52 v5 h-52 z" fill="#ffffff" opacity="0.4"/>' +
      // 叶
      '<path d="M40 70 q-26 -22 -19 -52 q23 9 19 52" fill="#9ed3a8" ' + o(c) + '/>' +
      '<path d="M40 70 q26 -26 20 -58 q-25 13 -20 58" fill="#7fc08f" ' + o(c) + '/>' +
      '<path d="M40 70 q-4 -30 2 -44" fill="none" stroke="#5f9a6f" stroke-width="2" opacity="0.55"/>'
    );
  }

  /* ==================================================================
   * 阳台
   * ================================================================== */

  /** 花架（三层） */
  function plantStand(c) {
    return wrap(110, 130,
      '<rect x="10" y="10" width="6" height="118" rx="3" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="94" y="10" width="6" height="118" rx="3" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<rect x="8" y="44" width="94" height="7" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="8" y="82" width="94" height="7" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      // 三层盆栽
      '<g>' +
      '<path d="M22 44 h18 l-3 10 h-12 z" fill="#e8a7b8" ' + o(c) + '/>' +
      '<path d="M31 44 q-9 -12 -4 -20 q9 4 4 20" fill="#8cc79a"/>' +
      '<path d="M42 44 h18 l-3 10 h-12 z" fill="#f2c48a" ' + o(c) + '/>' +
      '<path d="M51 44 q-9 -12 -4 -20 q9 4 4 20" fill="#8cc79a"/>' +
      '<path d="M64 44 h18 l-3 10 h-12 z" fill="#a9cfd8" ' + o(c) + '/>' +
      '<path d="M73 44 q-9 -12 -4 -20 q9 4 4 20" fill="#8cc79a"/>' +
      '</g>' +
      '<g>' +
      '<path d="M22 82 h18 l-3 10 h-12 z" fill="#c3a8e0" ' + o(c) + '/>' +
      '<path d="M31 82 q-9 -12 -4 -20 q9 4 4 20" fill="#8cc79a"/>' +
      '<path d="M42 82 h18 l-3 10 h-12 z" fill="#a8d8b0" ' + o(c) + '/>' +
      '<path d="M51 82 q-9 -12 -4 -20 q9 4 4 20" fill="#8cc79a"/>' +
      '<path d="M64 82 h18 l-3 10 h-12 z" fill="#f0b0a0" ' + o(c) + '/>' +
      '<path d="M73 82 q-9 -12 -4 -20 q9 4 4 20" fill="#8cc79a"/>' +
      '</g>' +
      // 顶层大盆栽
      '<path d="M36 54 h38 l-6 24 h-26 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M55 54 q-20 -20 -14 -40 q18 8 14 40" fill="#8cc79a" ' + o(c) + '/>' +
      '<path d="M55 54 q20 -24 15 -46 q-19 11 -15 46" fill="#6fb27f" ' + o(c) + '/>'
    );
  }

  /** 藤编吊椅：吊绳 + 椅座靠背 + 坐垫 + 支架 */
  function hangingChair(c) {
    return wrap(120, 135,
      // 顶部挂环与吊绳
      '<circle cx="60" cy="6" r="4" fill="none" stroke="' + c.wd + '" stroke-width="2.6"/>' +
      '<path d="M60 10 L38 38" stroke="' + c.wd + '" stroke-width="2.6" opacity="0.85"/>' +
      '<path d="M60 10 L82 38" stroke="' + c.wd + '" stroke-width="2.6" opacity="0.85"/>' +
      '<path d="M60 10 L60 34" stroke="' + c.wd + '" stroke-width="2" opacity="0.5"/>' +
      // 靠背（椅背弧线）
      '<path d="M34 40 q26 -12 52 0 l-4 34 q-22 12 -44 0 z" fill="' + c.a + '" ' + o(c) + '/>' +
      // 编织纹
      '<g stroke="' + c.wd + '" stroke-width="1.4" opacity="0.28" fill="none">' +
      '<path d="M37 50 q23 8 46 0"/><path d="M38 60 q22 7 44 0"/>' +
      '<path d="M44 42 q-2 20 2 30"/><path d="M60 40 v36"/><path d="M76 42 q2 20 -2 30"/>' +
      '</g>' +
      // 坐垫
      '<ellipse cx="60" cy="78" rx="30" ry="10" fill="' + c.s + '" ' + o(c) + '/>' +
      '<ellipse cx="60" cy="76" rx="21" ry="6" fill="#ffffff" opacity="0.55"/>' +
      // 椅腿支架
      '<path d="M42 86 v34" stroke="' + c.wd + '" stroke-width="4" opacity="0.65"/>' +
      '<path d="M78 86 v34" stroke="' + c.wd + '" stroke-width="4" opacity="0.65"/>' +
      '<path d="M42 112 h36" stroke="' + c.wd + '" stroke-width="3" opacity="0.45"/>' +
      // 地面阴影
      '<ellipse cx="60" cy="126" rx="34" ry="7" fill="' + c.wd + '" opacity="0.3"/>'
    );
  }

  /** 小圆桌 */
  function sideTable(c) {
    return wrap(80, 70,
      '<ellipse cx="40" cy="20" rx="36" ry="11" fill="' + c.w + '" ' + o(c) + '/>' +
      '<ellipse cx="40" cy="17" rx="36" ry="11" fill="#ffffff" opacity="0.35"/>' +
      '<rect x="36" y="30" width="8" height="28" rx="3" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<ellipse cx="40" cy="62" rx="20" ry="5" fill="' + c.wd + '" opacity="0.4"/>'
    );
  }

  /* ==================================================================
   * 玄关
   * ================================================================== */

  /** 鞋柜 */
  function shoeCabinet(c) {
    return wrap(120, 90,
      '<rect x="4" y="10" width="112" height="76" rx="5" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="4" y="10" width="112" height="8" rx="4" fill="#ffffff" opacity="0.3"/>' +
      '<path d="M4 46 h112" stroke="' + c.wd + '" stroke-width="1.6" opacity="0.5"/>' +
      // 鞋
      '<g ' + o(c) + '>' +
      '<path d="M16 40 q0 -12 11 -12 q12 0 13 8 l12 3 v1 h-36 z" fill="' + c.wd + '" opacity="0.75" stroke="none"/>' +
      '<path d="M64 40 q0 -12 11 -12 q12 0 13 8 l12 3 v1 h-36 z" fill="' + c.a + '" opacity="0.8" stroke="none"/>' +
      '<path d="M20 76 q0 -11 10 -11 q11 0 12 7 l11 3 v1 h-33 z" fill="' + c.a + '" opacity="0.7" stroke="none"/>' +
      '</g>' +
      // 拉手
      '<rect x="52" y="26" width="16" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.6"/>' +
      '<rect x="52" y="62" width="16" height="3.5" rx="1.75" fill="' + c.wd + '" opacity="0.6"/>'
    );
  }

  /** 全身镜 */
  function tallMirror(c) {
    return wrap(64, 130,
      '<rect x="6" y="6" width="52" height="112" rx="26" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="12" y="12" width="40" height="100" rx="20" fill="#eaf6ff"/>' +
      '<path d="M22 96 q14 -52 34 -40" fill="none" stroke="#ffffff" stroke-width="6" ' +
      'stroke-linecap="round" opacity="0.9"/>' +
      '<path d="M20 30 q6 -10 16 -12" fill="none" stroke="#ffffff" stroke-width="4" ' +
      'stroke-linecap="round" opacity="0.7"/>' +
      '<rect x="18" y="118" width="28" height="8" rx="4" fill="' + c.wd + '" opacity="0.7"/>'
    );
  }

  /** 衣帽架 */
  function coatRack(c) {
    return wrap(80, 130,
      '<rect x="37" y="18" width="7" height="106" rx="3.5" fill="' + c.wd + '" ' + o(c) + '/>' +
      '<path d="M16 22 H64" stroke="' + c.wd + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M40 22 q-6 34 -22 46" fill="none" stroke="' + c.wd + '" stroke-width="4" ' +
      'stroke-linecap="round"/>' +
      '<path d="M40 22 q8 32 24 44" fill="none" stroke="' + c.wd + '" stroke-width="4" ' +
      'stroke-linecap="round"/>' +
      // 外套
      '<path d="M18 46 q16 -12 26 0 l6 62 q-20 9 -38 0 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M31 46 v62" stroke="#ffffff" stroke-width="2" opacity="0.4"/>' +
      // 围巾
      '<path d="M58 62 q10 -6 16 4 l2 30 q-8 4 -14 -2 z" fill="' + c.s + '" ' + o(c) + ' opacity="0.9"/>' +
      '<ellipse cx="40" cy="126" rx="22" ry="5" fill="' + c.wd + '" opacity="0.4"/>'
    );
  }

  /* ==================================================================
   * 儿童房
   * ================================================================== */

  /** 儿童床 */
  function kidBed(c) {
    return wrap(130, 90,
      '<rect x="4" y="16" width="18" height="70" rx="7" fill="' + c.wd + '" ' + o(c) + ' opacity="0.9"/>' +
      '<rect x="16" y="58" width="110" height="22" rx="6" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="22" y="40" width="100" height="22" rx="9" fill="#fffdf8" ' + o(c) + '/>' +
      '<path d="M64 44 h54 q8 0 8 7 v7 q0 7 -8 7 H64 z" fill="' + c.a + '" ' + o(c) + '/>' +
      '<rect x="26" y="31" width="36" height="18" rx="8" fill="#ffffff" ' + o(c) + '/>' +
      '<rect x="20" y="78" width="10" height="8" rx="3" fill="' + c.wd + '" opacity="0.75"/>' +
      '<rect x="112" y="78" width="10" height="8" rx="3" fill="' + c.wd + '" opacity="0.75"/>'
    );
  }

  /** 玩具架 */
  function toyShelf(c) {
    return wrap(120, 110,
      '<rect x="4" y="8" width="112" height="96" rx="5" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="8" y="12" width="104" height="8" rx="3" fill="#ffffff" opacity="0.3"/>' +
      '<rect x="10" y="24" width="100" height="34" rx="2" fill="' + c.s + '" opacity="0.6"/>' +
      '<rect x="10" y="64" width="100" height="34" rx="2" fill="' + c.s + '" opacity="0.6"/>' +
      // 玩具
      '<circle cx="28" cy="42" r="10" fill="#ffb3c9" ' + o(c) + '/>' +
      '<rect x="46" y="32" width="20" height="20" rx="3" fill="#a6d6f0" ' + o(c) + '/>' +
      '<path d="M78 52 l11 -20 l11 20 z" fill="#b6deb0" ' + o(c) + '/>' +
      '<rect x="104" y="34" width="22" height="18" rx="3" fill="#ffd98a" ' + o(c) + '/>' +
      '<circle cx="30" cy="82" r="9" fill="#d4b8ef" ' + o(c) + '/>' +
      '<rect x="50" y="72" width="24" height="18" rx="3" fill="#ffd98a" ' + o(c) + '/>' +
      '<path d="M86 90 l10 -18 l10 18 z" fill="#ffb3c9" ' + o(c) + '/>'
    );
  }

  /* ==================================================================
   * 洗衣房 & 阁楼
   * ================================================================== */

  /** 洗衣机 */
  function washer(c) {
    return wrap(90, 110,
      '<rect x="6" y="10" width="78" height="96" rx="8" fill="#ffffff" ' + o(c) + '/>' +
      '<rect x="6" y="10" width="78" height="18" rx="8" fill="' + c.s + '" ' + o(c) + '/>' +
      '<circle cx="22" cy="19" r="5" fill="' + c.a + '" ' + o(c) + '/>' +
      '<circle cx="38" cy="19" r="3.5" fill="' + c.wd + '" opacity="0.5"/>' +
      // 舱门
      '<circle cx="45" cy="66" r="28" fill="' + c.w + '" ' + o(c) + '/>' +
      '<circle cx="45" cy="66" r="21" fill="#e2f2ff"/>' +
      '<path d="M31 76 q16 -20 30 -4" fill="none" stroke="#ffffff" stroke-width="5" ' +
      'stroke-linecap="round" opacity="0.9"/>' +
      '<rect x="12" y="106" width="10" height="4" rx="2" fill="' + c.wd + '" opacity="0.6"/>' +
      '<rect x="68" y="106" width="10" height="4" rx="2" fill="' + c.wd + '" opacity="0.6"/>'
    );
  }

  /** 晾衣架 */
  function dryingRack(c) {
    return wrap(120, 120,
      '<path d="M14 116 L24 26" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round" opacity="0.85"/>' +
      '<path d="M106 116 L96 26" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round" opacity="0.85"/>' +
      '<path d="M22 34 H98" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round"/>' +
      // 挂着的衣物
      '<path d="M30 34 l0 34 l22 0 l0 -34" fill="#ffe0e8" ' + o(c) + '/>' +
      '<path d="M30 34 l11 -9 l11 9" fill="none" stroke="' + c.wd + '" stroke-width="2.4" opacity="0.5"/>' +
      '<path d="M60 34 l0 30 l20 0 l0 -30" fill="#dff0ff" ' + o(c) + '/>' +
      '<path d="M60 34 l10 -8 l10 8" fill="none" stroke="' + c.wd + '" stroke-width="2.4" opacity="0.5"/>' +
      '<path d="M86 34 l0 36 l18 0 l0 -36" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M86 34 l9 -8 l9 8" fill="none" stroke="' + c.wd + '" stroke-width="2.4" opacity="0.5"/>'
    );
  }

  /** 置物架 + 瓶罐 */
  function bottleShelf(c) {
    return wrap(120, 120,
      '<rect x="4" y="26" width="112" height="7" rx="3" fill="' + c.wd + '" ' + o(c) + ' opacity="0.9"/>' +
      '<rect x="4" y="76" width="112" height="7" rx="3" fill="' + c.wd + '" ' + o(c) + ' opacity="0.9"/>' +
      '<rect x="10" y="33" width="6" height="43" fill="' + c.wd + '" opacity="0.4"/>' +
      '<rect x="104" y="33" width="6" height="43" fill="' + c.wd + '" opacity="0.4"/>' +
      '<rect x="10" y="83" width="6" height="33" fill="' + c.wd + '" opacity="0.4"/>' +
      '<rect x="104" y="83" width="6" height="33" fill="' + c.wd + '" opacity="0.4"/>' +
      // 上排瓶
      '<rect x="16" y="4" width="16" height="22" rx="3" fill="#ffd98a" ' + o(c) + '/>' +
      '<rect x="37" y="8" width="14" height="18" rx="3" fill="#a6d6f0" ' + o(c) + '/>' +
      '<rect x="56" y="2" width="16" height="24" rx="3" fill="#b6deb0" ' + o(c) + '/>' +
      '<rect x="77" y="7" width="14" height="19" rx="3" fill="#ffb1c8" ' + o(c) + '/>' +
      '<rect x="96" y="5" width="14" height="21" rx="3" fill="#d0b6ee" ' + o(c) + '/>' +
      // 下排
      '<rect x="18" y="60" width="18" height="16" rx="3" fill="#a6d6f0" ' + o(c) + '/>' +
      '<rect x="44" y="58" width="16" height="18" rx="3" fill="#ffd98a" ' + o(c) + '/>' +
      '<rect x="68" y="62" width="16" height="14" rx="3" fill="#d0b6ee" ' + o(c) + '/>' +
      '<rect x="90" y="59" width="16" height="17" rx="3" fill="#b6deb0" ' + o(c) + '/>'
    );
  }

  /** 衣篮 */
  function laundryBasket(c) {
    return wrap(90, 80,
      '<path d="M10 20 h70 l-9 56 h-52 z" fill="' + c.w + '" ' + o(c) + '/>' +
      '<g stroke="' + c.wd + '" stroke-width="2" opacity="0.45" fill="none">' +
      '<path d="M14 36 h62"/><path d="M16 52 h58"/><path d="M18 66 h54"/>' +
      '</g>' +
      '<path d="M18 20 q27 -16 54 0" fill="none" stroke="' + c.wd + '" stroke-width="3.5" opacity="0.6"/>' +
      '<path d="M26 20 q7 -14 18 -10 q8 3 6 10" fill="#ffe0e8" ' + o(c) + '/>'
    );
  }

  /** 旧木箱堆 */
  function boxes(c) {
    return wrap(130, 110,
      '<rect x="6" y="50" width="72" height="56" rx="4" fill="' + c.w + '" ' + o(c) + '/>' +
      '<path d="M6 78 h72 M42 50 v56" stroke="' + c.wd + '" stroke-width="2.4" opacity="0.5"/>' +
      '<rect x="18" y="16" width="58" height="34" rx="4" fill="' + c.s + '" ' + o(c) + '/>' +
      '<path d="M47 16 v34" stroke="' + c.wd + '" stroke-width="2" opacity="0.45"/>' +
      '<rect x="86" y="74" width="40" height="32" rx="4" fill="' + c.a + '" ' + o(c) + '/>' +
      '<path d="M86 90 h40" stroke="' + c.wd + '" stroke-width="2" opacity="0.45"/>'
    );
  }

  /** 落地老钟 */
  function grandClock(c) {
    return wrap(64, 130,
      '<rect x="8" y="10" width="48" height="112" rx="6" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="8" y="10" width="48" height="8" rx="4" fill="#ffffff" opacity="0.28"/>' +
      // 钟面
      '<circle cx="32" cy="38" r="17" fill="#fffdf8" ' + o(c) + '/>' +
      '<circle cx="32" cy="38" r="17" fill="none" stroke="' + c.wd + '" stroke-width="2.5" opacity="0.6"/>' +
      '<path d="M32 38 V28 M32 38 h8" stroke="' + c.wd + '" stroke-width="2.4" stroke-linecap="round"/>' +
      // 钟摆
      '<rect x="10" y="60" width="44" height="40" rx="3" fill="' + c.s + '" opacity="0.55"/>' +
      '<circle cx="32" cy="82" r="9" fill="' + c.a + '" ' + o(c) + ' opacity="0.9"/>' +
      '<path d="M32 60 v14" stroke="' + c.wd + '" stroke-width="2" opacity="0.6"/>'
    );
  }

  /** 木梯 */
  function ladder(c) {
    return wrap(80, 140,
      '<path d="M14 136 L26 8" stroke="' + c.wd + '" stroke-width="6" stroke-linecap="round" opacity="0.9"/>' +
      '<path d="M66 136 L54 8" stroke="' + c.wd + '" stroke-width="6" stroke-linecap="round" opacity="0.9"/>' +
      '<path d="M17 114 h44" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round" opacity="0.85"/>' +
      '<path d="M20 88 h44" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round" opacity="0.85"/>' +
      '<path d="M23 62 h42" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round" opacity="0.85"/>' +
      '<path d="M26 36 h40" stroke="' + c.wd + '" stroke-width="5" stroke-linecap="round" opacity="0.85"/>'
    );
  }

  /** 挂钟（墙面装饰用） */
  function wallClock(c) {
    return wrap(46, 46,
      '<circle cx="23" cy="23" r="20" fill="#fffdf8" ' + o(c) + '/>' +
      '<circle cx="23" cy="23" r="20" fill="none" stroke="' + c.wd + '" stroke-width="3" opacity="0.55"/>' +
      '<path d="M23 23 V13 M23 23 h7" stroke="' + c.wd + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="23" cy="23" r="2" fill="' + c.wd + '"/>'
    );
  }

  /** 挂画（墙面装饰用） */
  function wallPicture(c) {
    return wrap(60, 48,
      '<rect x="2" y="2" width="56" height="44" rx="3" fill="' + c.w + '" ' + o(c) + '/>' +
      '<rect x="6" y="6" width="48" height="36" rx="2" fill="' + c.s + '"/>' +
      '<path d="M10 38 l14 -16 l10 11 l8 -9 l12 14 z" fill="' + c.a + '" opacity="0.85"/>' +
      '<circle cx="42" cy="15" r="4" fill="#fff2b8"/>'
    );
  }

  /** 窗户（墙面装饰） */
  function windowUnit(c) {
    return wrap(150, 150,
      // 外框
      '<rect x="4" y="4" width="142" height="142" rx="6" fill="' + c.w + '" ' + o(c) + '/>' +
      // 玻璃
      '<rect x="12" y="12" width="126" height="126" rx="3" fill="#dff1ff"/>' +
      '<rect x="12" y="12" width="126" height="76" rx="3" fill="#cbe6fa"/>' +
      // 远山 / 云
      '<path d="M12 108 q30 -26 56 -8 q26 16 70 -10 v46 H12 z" fill="#ffffff" opacity="0.75"/>' +
      '<circle cx="106" cy="42" r="13" fill="#ffffff" opacity="0.9"/>' +
      '<ellipse cx="48" cy="56" rx="26" ry="9" fill="#ffffff" opacity="0.8"/>' +
      // 窗棂
      '<g stroke="' + c.wd + '" stroke-width="5" opacity="0.72">' +
      '<path d="M75 12 V138"/><path d="M12 75 H138"/>' +
      '</g>' +
      // 高光
      '<path d="M20 130 L52 20" stroke="#ffffff" stroke-width="7" opacity="0.22" stroke-linecap="round"/>' +
      // 窗台
      '<rect x="0" y="142" width="150" height="8" rx="4" fill="' + c.wd + '" ' + o(c) + ' opacity="0.85"/>'
    );
  }

  /** 窗帘（墙面装饰，左右两片） */
  function curtains(c) {
    return wrap(190, 160,
      '<rect x="0" y="6" width="190" height="7" rx="3.5" fill="' + c.wd + '" opacity="0.7"/>' +
      '<path d="M8 12 q16 54 6 148 h34 q-12 -96 2 -148 z" fill="' + c.a + '" ' + o(c) + ' opacity="0.92"/>' +
      '<path d="M182 12 q-16 54 -6 148 h-34 q12 -96 -2 -148 z" fill="' + c.a + '" ' + o(c) + ' opacity="0.92"/>' +
      '<path d="M22 24 q8 50 4 120" fill="none" stroke="' + c.wd + '" stroke-width="1.6" opacity="0.3"/>' +
      '<path d="M168 24 q-8 50 -4 120" fill="none" stroke="' + c.wd + '" stroke-width="1.6" opacity="0.3"/>'
    );
  }

  const FURN = {
    bed, wardrobe, rug, lamp,
    stove, fridge, table,
    bathtub, sink, shower,
    bookshelf, desk, chair,
    sofa, tvUnit, coffeeTable, plant,
    plantStand, hangingChair, sideTable,
    shoeCabinet, tallMirror, coatRack,
    kidBed, toyShelf,
    washer, dryingRack, bottleShelf, laundryBasket,
    boxes, grandClock, ladder,
    wallClock, wallPicture, window: windowUnit, curtains
  };

  const Furniture = { FURN, STROKE };
  if (typeof module !== 'undefined' && module.exports) module.exports = Furniture;
  else global.Furniture = Furniture;
})(typeof window !== 'undefined' ? window : globalThis);
