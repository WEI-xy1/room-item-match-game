/* =========================================================================
 * 房间物品碰碰碰 · 关卡定义与难度曲线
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
 *   第 1 关  90%
 *   第 2 关  30%
 *   第 3 关  20%
 *   第 4 关  10%
 *   第 5 关起每关 −1%：9%、8%、7% …… 到 1% 封底（第 13 关起全部 1%）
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

  /**
   * 目标通过率表（用户指定曲线）
   *   L1 90% → L2 30% → L3 20% → L4 10%
   *   L5 起每关 −1%：9%、8%、7% ……
   *   递减到 1% 封底（L13 起一律 1%）
   */
  function targetPass(level) {
    if (level === 1) return 0.9;
    if (level === 2) return 0.3;
    if (level === 3) return 0.2;
    if (level === 4) return 0.1;
    const v = 0.1 - (level - 4) * 0.01; // L5=0.09, L6=0.08 ……
    return Math.max(0.01, v); // 1% 保底
  }

  /** =====================================================================
   * 限时机制
   * ---------------------------------------------------------------------
   * 时间规则（按目标通过率分段）：
   *   目标通过率 ≥ 30%（第 1–2 关）： 60 秒
   *   目标通过率 < 30%（第 3 关起） ： 120 秒
   *
   * 为什么从第 3 关翻倍：这一关目标通过率从 30% 直接掉到 20%，
   * 后面更是掉到 10% 以下。如果这时还压缩时间，玩家会同时被
   * "棋盘更难"和"时间更紧"两面夹击，挫败感过强。把时间放宽，
   * 让难度只体现在决策上，而不是手速。
   * ===================================================================== */

  function timeLimit(level) {
    const lv = Math.max(1, Math.min(TOTAL_LEVELS, level | 0));
    return targetPass(lv) >= 0.3 ? 60 : 120;
  }

  /** 金币换时间：100 金币 → +10 秒 */
  const COIN_TIME_COST = 100;
  const COIN_TIME_GAIN = 10;

  /** 看一次激励广告 → +30 秒 */
  const AD_TIME_GAIN = 30;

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
   *
   * 难度只由 h 决定、不再叠加“关卡号偏置”：
   * 新曲线里第 13 关起目标都是 1%，若再按关卡号加偏置，
   * 同目标下高关会天然更难，反解出的 h 反而要后退；
   * 去掉偏置后「同一 h = 同一难度」，标定可复现、可验证。
   *
   * 网格容量上限压到 30 格（窄屏 5×6，宽屏 6×5，见 fitGrid）：
   *   6 列 / 8 行时格子只有 ~58px、卡片只有 57px；
   *   压到 30 格后，390×844 能到 ~72px、390×675（带浏览器栏）到 ~62px。
   *   （玩家反馈"第 1 关的物品没有很小，第 2 关直接变小"——
   *     之前各关用各自实际跨度算格子，导致卡片大小逐关变化。）
   * 牌数不再靠"摊开更多格子"变难（网格封顶了），改由 depthF 拉开：
   *   depthF 上限 3.6 → 6.0（30 格 × 6 层 = 180 张牌），
   *   浅堆盘面最低只能压到 ~4%，够不到 1% 的目标，
   *   因此把"堆叠深度"这一维拉深，让 1% 落在 h<1 的内部而不是边界。
   * jitter 0.24 → 0.08：卡片几乎正好占满格子，卡片的"看上去在谁上面"
   *   与逻辑阻挡完全一致（jitter 大时视觉重叠但逻辑不阻挡的歧义对会变多）。
   */
  function levelConfig(level, h) {
    const y = Math.max(0, Math.min(1, h));

    return {
      areaF: 18 + y * 12, // 18 → 30 格（网格上限 5×6）
      typesF: 3 + y * 6, // 3 → 9 种
      depthF: 1.3 + y * 4.7, // 平均 1.3 → 6.0 层
      jitter: 0.08,
      bias: 0
    };
  }

  /**
   * 在 cols×rows 的网格里，挑一个尽量贴合屏幕长宽比、面积接近 target 的矩形。
   * 返回 { cols, rows } —— 直接当成棋盘尺寸用。
   *
   * 网格容量上限固定为 30 格，但方向跟着棋盘区域的真实长宽比走：
   *   竖长区域（aspect < 1）→ 最多 5 列 × 6 行；
   *   横宽区域（aspect >= 1，例如手机浏览器带地址栏时 innerHeight 只有 675）
   *   → 最多 6 列 × 5 行。
   * 两种上限都能恰好放下 30 格；方向选对了卡片才能把区域填满，
   * 方向选错会被窄的那一边压小（390×675 的实机：5×6 只能到 53px，6×5 能到 62px）。
   *
   * 之前在 390×844（不带浏览器栏）时把网格从 6×8 压到 5×6，
   * 卡片回到 ~73px；但真机上还有地址栏，innerHeight 只有 650~700，
   * 于是必须按“宽屏分支”取 6×5，否则卡片还是小。
   * 牌数没变，只是叠得更深（depthF 上限 3.6 → 6.0）。
   */
  function fitGrid(target, aspect) {
    const wide = aspect >= 1;
    const maxC = wide ? 6 : 5;
    const maxR = wide ? 5 : 6;
    let best = null;
    for (let c = 3; c <= maxC; c++) {
      for (let r = 3; r <= maxR; r++) {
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
      const c = Math.max(3, Math.min(maxC, Math.round(Math.sqrt(target * aspect))));
      const r = Math.max(3, Math.min(maxR, Math.round(target / c)));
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
    // 上限 180 与 depthF 上限 6.0 对应（30 格 × 6 层），保证极低目标不被截断
    const minTiles = occupied + ((3 - (occupied % 3)) % 3);
    if (tiles < minTiles) tiles = minTiles;
    tiles = Math.max(21, Math.min(180, tiles));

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
    timeLimit,
    COIN_TIME_COST,
    COIN_TIME_GAIN,
    AD_TIME_GAIN,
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
