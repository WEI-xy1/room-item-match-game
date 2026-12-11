/* =========================================================================
 * 房间物品消消乐 · 关卡定义与难度曲线
 * -------------------------------------------------------------------------
 * 难度用一个连续参数 h ∈ [0,1] 表示，h 越大越难。
 *
 * h 映射到 4 个连续量：牌数 / 图案种类 / 占用格数 / 堆叠层数。
 * 这 4 个量在真正生成棋盘时才“量化”成整数（见 realizeConfig），
 * 于是同一关每次重玩，棋盘大小和图案数量会有细微差别：
 *   - 通过率可以连续调节（标定精度高）
 *   - 玩家重玩时局面不完全一样（体验更好）
 *
 * 目标通过率（按需求设定）：
 *   第 1 关  简单（约 9 成新玩家能过）
 *   第 2 关  50%
 *   第 3 关  40%
 *   第 4 关  39%
 *   第 5 关起每关 −1%，第 30 关 13%
 *
 * 注意：通过率按「9 格卡槽中默认开放的 7 格」为基准测量。
 * 玩家看广告解锁全部 9 格后，实际通过率会明显提高。
 * ========================================================================= */
(function (global) {
  'use strict';

  const TOTAL_LEVELS = 30;

  /** 卡槽：9 格，其中 2 格需要看广告解锁 */
  const SLOT_TOTAL = 9;
  const SLOT_FREE = 7;

  /** 目标通过率表 */
  function targetPass(level) {
    if (level === 1) return 0.92;
    if (level === 2) return 0.5;
    if (level === 3) return 0.4;
    const v = 0.39 - (level - 4) * 0.01;
    return Math.max(0.08, v);
  }

  /** 难度标签 */
  function difficultyTag(level) {
    if (level === 1) return { text: '入门', cls: 'easy' };
    if (level === 2) return { text: '有点难', cls: 'hard' };
    if (level === 3) return { text: '超级难', cls: 'super' };
    if (level <= 6) return { text: '地狱', cls: 'hell' };
    if (level <= 14) return { text: '炼狱', cls: 'hell' };
    if (level <= 24) return { text: '深渊', cls: 'abyss' };
    return { text: '传说', cls: 'abyss' };
  }

  /**
   * 连续难度参数族。
   * 三个维度都随 h 单调上升，保证“越往后越难”不会出现反例：
   *   areaF   占用格数（棋盘摊开有多大）
   *   typesF  图案种类（种类越多越难凑）
   *   depthF  平均堆叠层数（越厚越容易点错）
   *
   * 注意这里是**连续值**，真正生成棋盘时才量化成整数（见 realizeConfig）。
   * 量化粒度细，通过率才能贴着目标走；同时每局棋盘略有不同，重玩不腻。
   */
  function levelConfig(level, h) {
    const x = Math.max(0, Math.min(1, h));

    // 关卡本身带来的轻微扩容：后期棋盘面积更大，视觉压力更大
    const bias = Math.min(0.08, (level - 1) * 0.0028);
    const y = Math.min(1, x * (1 - bias) + bias);

    return {
      areaF: 21 + y * 27, // 21 → 48 格（第 1 关也不会小得可怜）
      typesF: 3 + y * 6, // 3 → 9 种
      depthF: 1.4 + y * 0.7, // 平均 1.4 → 2.1 层
      jitter: 0.24,
      bias: 0
    };
  }

  /**
   * 在 cols×rows 的网格里，挑一个尽量贴合屏幕长宽比、面积接近 target 的矩形。
   * 返回 { cols, rows } —— 直接当成棋盘尺寸用。
   */
  function fitGrid(target, aspect) {
    let best = null;
    for (let c = 3; c <= 8; c++) {
      for (let r = 3; r <= 11; r++) {
        const area = c * r;
        if (area < target * 0.9 || area > target * 1.18) continue;
        // 形状贴合度（对数比，纵横都能兼顾）
        const shape = Math.abs(Math.log(c / r / aspect));
        // 面积贴合度
        const fill = Math.abs(area - target) / target;
        const score = shape + fill * 1.2;
        if (!best || score < best.score) best = { cols: c, rows: r, score: score, area: area };
      }
    }
    if (!best) {
      const c = Math.max(3, Math.min(8, Math.round(Math.sqrt(target * aspect))));
      const r = Math.max(3, Math.round(target / c));
      return { cols: c, rows: r };
    }
    return { cols: best.cols, rows: best.rows };
  }

  /** 把连续参数量化成一次真实的棋盘参数（每局略有不同） */
  function realizeConfig(cfg, rnd, aspect) {
    const r = rnd || Math.random;
    const a = aspect && aspect > 0.2 ? aspect : 0.62; // 默认竖屏

    // 目标格数：量化到整数，用概率插值保持连续
    const areaLo = Math.floor(cfg.areaF);
    const targetArea = areaLo + (r() < cfg.areaF - areaLo ? 1 : 0);

    // 网格按屏幕长宽比选，占用格数控制在网格容量之内（允许留少量空位）
    const grid = fitGrid(Math.max(16, targetArea), a);
    const capacity = grid.cols * grid.rows;
    const occupied = Math.max(12, Math.min(capacity, targetArea));

    // 图案种类
    const tLo = Math.floor(cfg.typesF);
    const types = Math.max(3, Math.min(9, tLo + (r() < cfg.typesF - tLo ? 1 : 0)));

    // 牌数 = 占用格数 × 平均层数。
    // 这里把“平均层数”当连续值直接乘进去，再按概率取整到 3 的倍数，
    // 避免“层数从 1 跳到 2”导致牌数翻倍、难度出现断层。
    const ideal = occupied * cfg.depthF;
    const q = Math.floor(ideal / 3);
    const frac = ideal / 3 - q;
    let tiles = 3 * (q + (r() < frac ? 1 : 0));

    // 每格至少要有一张牌，且牌数必须是 3 的倍数
    const minTiles = occupied + ((3 - (occupied % 3)) % 3);
    if (tiles < minTiles) tiles = minTiles;
    tiles = Math.max(21, Math.min(96, tiles));

    const maxDepth = Math.max(2, Math.ceil(tiles / occupied));

    return {
      cols: grid.cols,
      rows: grid.rows,
      tiles: tiles,
      types: types,
      occupied: occupied,
      maxDepth: maxDepth,
      jitter: cfg.jitter,
      bias: cfg.bias
    };
  }

  /** 关卡 → 房间：30 关分 10 个房间，每个房间 3 关 */
  function roomOf(level) {
    return Math.floor((level - 1) / 3) % 10;
  }

  /** 关卡的“推荐关键参数”，用于界面展示 */
  function describe(level, h) {
    const cfg = levelConfig(level, h);
    const g = fitGrid(Math.round(cfg.areaF), 0.66);
    return {
      area: g.cols * g.rows,
      cols: g.cols,
      rows: g.rows,
      types: Math.round(cfg.typesF),
      depth: cfg.depthF
    };
  }

  const Levels = {
    TOTAL_LEVELS,
    SLOT_TOTAL,
    SLOT_FREE,
    targetPass,
    difficultyTag,
    levelConfig,
    realizeConfig,
    fitGrid,
    roomOf,
    describe
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Levels;
  } else {
    global.Levels = Levels;
  }
})(typeof window !== 'undefined' ? window : globalThis);
