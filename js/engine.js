/* =========================================================================
 * 房间物品消消乐 · 核心引擎
 * -------------------------------------------------------------------------
 * 纯逻辑，无 DOM 依赖，可在浏览器与 Node 中运行。
 *
 *  - 棋盘生成：反向生成（先摆满，再按“可拆顺序”倒推成三连），保证 100% 有解
 *  - 玩家模拟：用“专注度”模型模拟不同水平玩家，用于难度标定
 *  - 难度测量：蒙特卡洛跑 N 局，得到实测通过率
 * ========================================================================= */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
   * 房间 / 物品
   * ------------------------------------------------------------------ */
  const ROOMS = [
    {
      key: 'bedroom',
      name: '卧室',
      icon: '🛏️',
      bg: ['#f6f1ff', '#e7dcff'],
      items: [
        { icon: '🛏️', name: '床', color: '#d8e4ff' },
        { icon: '🧸', name: '玩偶', color: '#ffe2c4' },
        { icon: '🕰️', name: '闹钟', color: '#ffe9a3' },
        { icon: '🪞', name: '镜子', color: '#e5d8ff' },
        { icon: '🧦', name: '袜子', color: '#ffd7e0' },
        { icon: '💡', name: '台灯', color: '#fff3b0' },
        { icon: '🧴', name: '乳液', color: '#d6f1ff' },
        { icon: '📚', name: '书', color: '#ffd8d2' },
        { icon: '🪟', name: '窗帘', color: '#d4efff' }
      ]
    },
    {
      key: 'kitchen',
      name: '厨房',
      icon: '🍳',
      bg: ['#fff8ec', '#ffe8c8'],
      items: [
        { icon: '🍳', name: '平底锅', color: '#ffe9a8' },
        { icon: '🔪', name: '菜刀', color: '#d6e9ff' },
        { icon: '🥄', name: '汤勺', color: '#ddf6e0' },
        { icon: '🍽️', name: '盘子', color: '#e2f0ff' },
        { icon: '🧂', name: '盐罐', color: '#ffdcdc' },
        { icon: '🫖', name: '茶壶', color: '#ffe0ea' },
        { icon: '🥣', name: '碗', color: '#e7f7d4' },
        { icon: '🧊', name: '冰格', color: '#d2f2ff' },
        { icon: '🧽', name: '抹布', color: '#ffe6c2' }
      ]
    },
    {
      key: 'bathroom',
      name: '浴室',
      icon: '🛁',
      bg: ['#f0fbff', '#d7f0ff'],
      items: [
        { icon: '🧼', name: '香皂', color: '#fff2c2' },
        { icon: '🪥', name: '牙刷', color: '#ffd9e6' },
        { icon: '🧴', name: '洗发水', color: '#d9f6e2' },
        { icon: '🪒', name: '剃刀', color: '#dee8ff' },
        { icon: '🚿', name: '花洒', color: '#d2f2ff' },
        { icon: '🪣', name: '水桶', color: '#cfe8ff' },
        { icon: '🧻', name: '卷纸', color: '#f0f0f0' },
        { icon: '🛁', name: '浴缸', color: '#d6f2ff' },
        { icon: '🧺', name: '脏衣篮', color: '#ffe2cf' }
      ]
    },
    {
      key: 'study',
      name: '书房',
      icon: '📚',
      bg: ['#fffaf0', '#ffeed2'],
      items: [
        { icon: '📚', name: '书', color: '#ffe0c4' },
        { icon: '✏️', name: '铅笔', color: '#fff3b4' },
        { icon: '📎', name: '回形针', color: '#d8ecff' },
        { icon: '📐', name: '三角尺', color: '#ddf6d9' },
        { icon: '🖊️', name: '钢笔', color: '#e6dcff' },
        { icon: '📔', name: '笔记本', color: '#ffd9d9' },
        { icon: '🗂️', name: '文件夹', color: '#ffeec0' },
        { icon: '🔖', name: '书签', color: '#ffd9e6' },
        { icon: '🖥️', name: '电脑', color: '#d6e6ff' }
      ]
    },
    {
      key: 'living',
      name: '客厅',
      icon: '🛋️',
      bg: ['#fff6f0', '#ffe2d3'],
      items: [
        { icon: '🛋️', name: '沙发', color: '#ffd8d8' },
        { icon: '📺', name: '电视', color: '#d6e6ff' },
        { icon: '🕯️', name: '蜡烛', color: '#fff0c0' },
        { icon: '🖼️', name: '相框', color: '#e6dcff' },
        { icon: '🪑', name: '椅子', color: '#ffe4c4' },
        { icon: '📻', name: '收音机', color: '#ddf2dd' },
        { icon: '🧶', name: '毛线', color: '#ffd9e6' },
        { icon: '🎲', name: '骰子', color: '#e8f4ff' },
        { icon: '☕', name: '咖啡杯', color: '#ffdcc4' }
      ]
    },
    {
      key: 'balcony',
      name: '阳台',
      icon: '🪴',
      bg: ['#f2fff4', '#d9f6e2'],
      items: [
        { icon: '🪴', name: '盆栽', color: '#d8f5d9' },
        { icon: '🌱', name: '幼苗', color: '#e2f7d2' },
        { icon: '🌵', name: '仙人掌', color: '#d6efd0' },
        { icon: '🌸', name: '樱花', color: '#ffd9e6' },
        { icon: '🌻', name: '向日葵', color: '#fff2b0' },
        { icon: '🍃', name: '叶子', color: '#dcf4d8' },
        { icon: '🧺', name: '藤篮', color: '#ffe6c2' },
        { icon: '🪣', name: '水壶', color: '#d2ecff' },
        { icon: '🔦', name: '手电', color: '#e2e8f0' }
      ]
    },
    {
      key: 'entry',
      name: '玄关',
      icon: '🗝️',
      bg: ['#fff9f2', '#ffe8d8'],
      items: [
        { icon: '🗝️', name: '钥匙', color: '#ffe6a8' },
        { icon: '👟', name: '球鞋', color: '#d8e8ff' },
        { icon: '🧥', name: '外套', color: '#ffe0c8' },
        { icon: '👜', name: '手提包', color: '#e8d8ff' },
        { icon: '☂️', name: '雨伞', color: '#d6e4ff' },
        { icon: '🧣', name: '围巾', color: '#ffd6d6' },
        { icon: '👒', name: '草帽', color: '#fff2b8' },
        { icon: '🪞', name: '全身镜', color: '#e2dcff' },
        { icon: '📬', name: '信件', color: '#ffeec4' }
      ]
    },
    {
      key: 'kids',
      name: '儿童房',
      icon: '🧸',
      bg: ['#fff6fb', '#ffe0ef'],
      items: [
        { icon: '🧸', name: '玩偶', color: '#ffe2c4' },
        { icon: '🪀', name: '悠悠球', color: '#ffd6d6' },
        { icon: '🎨', name: '颜料', color: '#dbe6ff' },
        { icon: '🧩', name: '拼图', color: '#ddf6d9' },
        { icon: '🚗', name: '玩具车', color: '#ffd0d0' },
        { icon: '🪁', name: '风筝', color: '#d6f2ff' },
        { icon: '🎈', name: '气球', color: '#ffd9e6' },
        { icon: '🎹', name: '玩具琴', color: '#e6dcff' },
        { icon: '🏀', name: '皮球', color: '#ffe0b8' }
      ]
    },
    {
      key: 'laundry',
      name: '洗衣房',
      icon: '🧺',
      bg: ['#f4f8ff', '#dfe9ff'],
      items: [
        { icon: '🧺', name: '衣篮', color: '#ffe6c2' },
        { icon: '🧴', name: '洗衣液', color: '#d6f1ff' },
        { icon: '👕', name: '衬衫', color: '#d8e8ff' },
        { icon: '🧦', name: '袜子', color: '#ffd9e0' },
        { icon: '🪣', name: '水盆', color: '#cfe8ff' },
        { icon: '🧽', name: '海绵', color: '#fff2b4' },
        { icon: '🧹', name: '扫帚', color: '#ffe2c4' },
        { icon: '🧷', name: '别针', color: '#e6e9f0' },
        { icon: '🪥', name: '刷子', color: '#ffd9e6' }
      ]
    },
    {
      key: 'attic',
      name: '阁楼',
      icon: '📦',
      bg: ['#fbf6ee', '#eee0cc'],
      items: [
        { icon: '🪜', name: '梯子', color: '#ffe4c4' },
        { icon: '🕰️', name: '老钟', color: '#ffe6b8' },
        { icon: '🧳', name: '行李箱', color: '#ffdcc0' },
        { icon: '🖼️', name: '旧画', color: '#e6dcff' },
        { icon: '📦', name: '纸箱', color: '#f0dcbe' },
        { icon: '🕯️', name: '烛台', color: '#fff0c4' },
        { icon: '🪕', name: '旧琴', color: '#ffd9c0' },
        { icon: '🧭', name: '罗盘', color: '#d8e8ff' },
        { icon: '🔮', name: '水晶球', color: '#e0d8ff' }
      ]
    }
  ];

  /* ------------------------------------------------------------------
   * 随机工具
   * ------------------------------------------------------------------ */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(a, b) {
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function shuffle(arr, rnd) {
    const r = rnd || Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  /* ------------------------------------------------------------------
   * 棋盘生成
   *   cfg: { cols, rows, tiles, types, occupied, jitter, maxDepth }
   * ------------------------------------------------------------------ */

  function overlaps(a, b) {
    return Math.abs(a.x - b.x) < 0.999 && Math.abs(a.y - b.y) < 0.999;
  }

  /** 某张牌此刻是否可点击（没有压住它的牌） */
  function isFree(alive, blockedBy, i) {
    const up = blockedBy[i];
    for (let k = 0; k < up.length; k++) if (alive[up[k]]) return false;
    return true;
  }

  function buildRelations(tiles) {
    const n = tiles.length;
    const covers = [];
    const blockedBy = [];
    for (let i = 0; i < n; i++) {
      covers.push([]);
      blockedBy.push([]);
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (overlaps(tiles[i], tiles[j])) {
          // j 在 i 之后放入（z 更大），压住 i
          covers[j].push(i);
          blockedBy[i].push(j);
        }
      }
    }
    return { covers, blockedBy };
  }

  /**
   * 反向生成：先把所有格子摆满，再反复挑 3 个“当前可点击”的位置
   * 赋予同一个图案并把它们移除。
   *
   * 设生成时的移除顺序为 S1, S2, ... , Sm，那么玩家只要按
   * S1, S2, ... , Sm 的顺序点，每一步都必然可点：
   *   S1 在满盘时就已可点；摘掉 S1 之后 S2 才可点；以此类推。
   * 而且每组三张同图案，凑满即消，槽位里最多同时存在 2 个物品。
   * 这就是一条**必定成立的解法**。
   *
   * cfg.bias ∈ [0,1] 控制“图案复用距离”：
   *   数值越大，同一种图案在堆叠序列里出现得越分散、越晚成组，
   *   玩家越难靠“眼前三个一样的”走捷径，难度越高。
   *
   * 返回 { order } —— order 是玩家视角的三连序列（扁平化的 tile 下标）。
   */
  function assignTypes(tiles, blockedBy, covers, types, rnd, bias) {
    const n = tiles.length;
    const alive = new Uint8Array(n).fill(1);
    const blocked = new Int32Array(n);
    for (let i = 0; i < n; i++) blocked[i] = blockedBy[i].length;

    const b = Math.max(0, Math.min(1, bias == null ? 0 : bias));
    const freeBuf = [];
    const triples = [];
    let left = n;

    // 每种图案已经用掉的份数 & 最近一次使用的位置，用于拉开复用距离
    const used = new Int32Array(types);
    const lastStep = new Int32Array(types).fill(-999);
    let step = 0;

    while (left > 0) {
      freeBuf.length = 0;
      for (let i = 0; i < n; i++) if (alive[i] && blocked[i] === 0) freeBuf.push(i);
      if (freeBuf.length < 3) return null;

      // 从可点击位置里挑 3 个：优先分散在不同塔上，视觉更自然
      const picks = [];
      const pool = freeBuf.slice();
      for (let k = 0; k < 3; k++) {
        let idx = (rnd() * pool.length) | 0;
        if (k > 0) {
          const a = tiles[pool[idx]];
          let guard = 0;
          while (guard++ < 4 && picks.some((p) => tiles[p].cell === a.cell)) {
            idx = (rnd() * pool.length) | 0;
          }
        }
        picks.push(pool[idx]);
        pool.splice(idx, 1);
      }

      // 选图案：bias 越高，越偏向“很久没用过”的图案（复用距离更远）
      let type = -1;
      if (b === 0) {
        type = step % types;
      } else {
        let bestScore = -Infinity;
        const candList = [];
        for (let t = 0; t < types; t++) {
          const gap = step - lastStep[t]; // 距离上次使用有多远
          const score = b * gap - (1 - b) * used[t] * 0.6 + rnd() * 0.9;
          if (score > bestScore) {
            bestScore = score;
            candList.length = 0;
            candList.push(t);
          } else if (score === bestScore) {
            candList.push(t);
          }
        }
        type = candList[(rnd() * candList.length) | 0];
      }

      step++;
      used[type]++;
      lastStep[type] = step;

      for (let k = 0; k < 3; k++) {
        const id = picks[k];
        tiles[id].type = type;
        alive[id] = 0;
        left--;
        const down = covers[id];
        for (let d = 0; d < down.length; d++) blocked[down[d]]--;
      }
      triples.push(picks);
    }

    // 保证每种图案数量都是 3 的倍数
    const counts = new Int32Array(types);
    for (let i = 0; i < n; i++) counts[tiles[i].type]++;
    for (let t = 0; t < types; t++) if (counts[t] % 3 !== 0) return null;

    // 生成时的移除顺序，本身就是一条合法的通关顺序：
    // triples[0] 在“满盘”状态下就可点，摘掉它之后 triples[1] 才可点……
    const order = [];
    for (let k = 0; k < triples.length; k++) {
      const tr = triples[k];
      order.push(tr[0], tr[1], tr[2]);
    }
    return { order: order };
  }

  function buildBoard(cfg, rnd) {
    const r = rnd || Math.random;
    const cols = cfg.cols;
    const rows = cfg.rows;
    const total = cfg.tiles;
    const types = cfg.types;
    const occ = Math.min(cfg.occupied || cols * rows, cols * rows);

    if (occ < 3 || total % 3 !== 0 || total < occ) return null;

    const cells = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        cells.push({
          x: x,
          y: y,
          key: Math.hypot(x - (cols - 1) / 2, y - (rows - 1) / 2) + r() * 2.1
        });
      }
    }
    cells.sort((a, b) => a.key - b.key);
    const use = cells.slice(0, occ);

    const maxDepth = Math.max(cfg.maxDepth || 2, Math.ceil(total / occ));

    // 均摊高度：base 层 + 余数随机分配。
    // 之前用“随机往空格加一层”的贪心法，在 total/occ 正好等于 maxDepth 时
    // 很容易堆歪导致无空格可加而失败，这里改成一次性算好。
    const base = Math.floor(total / occ);
    const extra = total - base * occ;
    if (base < 1 || base > maxDepth) return null;

    const heights = new Array(occ).fill(base);
    const idxs = [];
    for (let i = 0; i < occ; i++) idxs.push(i);
    shuffle(idxs, r);
    for (let i = 0; i < extra; i++) {
      heights[idxs[i]]++;
      if (heights[idxs[i]] > maxDepth) return null;
    }

    const jitter = cfg.jitter == null ? 0.26 : cfg.jitter;
    const tiles = [];
    for (let layer = 0; layer < maxDepth; layer++) {
      for (let i = 0; i < occ; i++) {
        if (layer >= heights[i]) continue;
        const cell = use[i];
        tiles.push({
          x: cell.x + (r() * 2 - 1) * jitter,
          y: cell.y + (r() * 2 - 1) * jitter,
          z: tiles.length,
          type: -1,
          cell: i
        });
      }
    }

    if (tiles.length !== total) return null;

    const rel = buildRelations(tiles);
    const res = assignTypes(tiles, rel.blockedBy, rel.covers, types, r, cfg.bias);
    if (!res) return null;

    return {
      tiles: tiles,
      covers: rel.covers,
      blockedBy: rel.blockedBy,
      order: res.order,
      cols: cols,
      rows: rows,
      occ: occ,
      maxDepth: maxDepth,
      types: types
    };
  }

  /**
   * 洗牌专用：在“当前还活着的牌”这个子图上重新做反向生成。
   *
   * 直接随机交换图案会破坏“必定有解”的保证（可能洗出死局），
   * 所以这里改用同一套反向生成算法：只在存活牌之间重新分配图案，
   * 洗完之后依然存在一条必定成立的解法。
   *
   * @param board    原始棋盘
   * @param aliveMask Uint8Array，1 表示该牌还在棋盘上
   * @param types    图案种类数
   * @param rnd      随机数函数
   * @returns 新的 type 数组（与 board.tiles 同长，失活位置为 -1）或 null
   */
  function regenerateTypes(board, aliveMask, types, rnd) {
    const r = rnd || Math.random;
    const n = board.tiles.length;

    // 收集存活牌，并建立索引映射
    const map = new Int32Array(n).fill(-1);
    const sub = [];
    for (let i = 0; i < n; i++) {
      if (aliveMask[i]) {
        map[i] = sub.length;
        sub.push(i);
      }
    }
    const m = sub.length;
    if (m === 0) return new Int32Array(n).fill(-1);
    if (m % 3 !== 0) return null;

    const tiles = sub.map((id) => ({
      x: board.tiles[id].x,
      y: board.tiles[id].y,
      cell: board.tiles[id].cell,
      z: board.tiles[id].z,
      type: -1
    }));

    const rel = buildRelations(tiles);
    const res = assignTypes(tiles, rel.blockedBy, rel.covers, types, r, 0);
    if (!res) return null;

    const out = new Int32Array(n).fill(-1);
    for (let k = 0; k < m; k++) out[sub[k]] = tiles[k].type;
    return out;
  }

  /** 多次尝试重新分配图案，尽量成功 */
  function regenerateTypesStable(board, aliveMask, types, rnd, tries) {
    const r = rnd || Math.random;
    const n = tries || 24;
    for (let i = 0; i < n; i++) {
      const res = regenerateTypes(board, aliveMask, types, r);
      if (res) return res;
    }
    return null;
  }

  /**
   * 多次尝试生成，失败则退回最朴素的“同格三连”棋盘（一定能玩）。
   *
   * 注意：`assignTypes` 有一定概率在残局走不通（剩余牌只落在 1~2 摞上，
   * 凑不出 3 个同时可点的位置），单次成功率约 15~20%。旧的 30 次重试
   * 仍有约 0.3~0.6% 的棋盘会落到兜底盘，而兜底盘是“每摞恰好三张”，
   * 比正常棋盘**容易得多**（实测 27% vs 1%），会悄悄稀释极低目标的难度。
   * 因此提高默认重试次数；实测 64 次后兜底率降到 0，耗时增加约 25%。
   */
  function buildBoardStable(cfg, seed, tries) {
    const attempts = tries || 64;
    for (let i = 0; i < attempts; i++) {
      const board = buildBoard(cfg, mulberry32(hash2(seed, i * 7919 + 13)));
      if (board) return board;
    }
    // 兜底：做成“一摞一摞的三连”，从最外面开始点一定可以
    const total = cfg.tiles - (cfg.tiles % 3);
    const triplesCount = total / 3;
    const tiles = [];
    const order = [];
    for (let t = 0; t < triplesCount; t++) {
      const cell = t % cfg.cols;
      const rowIdx = Math.floor(t / cfg.cols);
      const type = t % cfg.types;
      const group = [];
      for (let k = 0; k < 3; k++) {
        group.push(tiles.length);
        tiles.push({
          x: cell,
          y: rowIdx,
          z: tiles.length,
          type: type,
          cell: t
        });
      }
      // 同一摞里从上往下点：后加的在上层
      order.push(group[2], group[1], group[0]);
    }
    const rel = buildRelations(tiles);
    return {
      tiles: tiles,
      covers: rel.covers,
      blockedBy: rel.blockedBy,
      order: order,
      cols: cfg.cols,
      rows: cfg.rows,
      occ: triplesCount,
      maxDepth: 3,
      types: cfg.types
    };
  }

  /**
   * 校验一条解法序列是否合法：
   * 每一步的牌都必须“当前可点”，且按三张一组进槽、凑满即消。
   */
  function verifySolution(board, order, capacity) {
    const cap = capacity || 7;
    const n = board.tiles.length;
    if (!order || order.length !== n) return { ok: false, reason: 'length' };

    const alive = new Uint8Array(n).fill(1);
    const seen = new Uint8Array(n);
    const cnt = new Int32Array(board.types);
    let slot = 0;

    for (let s = 0; s < order.length; s++) {
      const id = order[s];
      if (id < 0 || id >= n) return { ok: false, reason: 'range', at: s };
      if (seen[id]) return { ok: false, reason: 'duplicate', at: s };
      seen[id] = 1;
      if (!isFree(alive, board.blockedBy, id)) return { ok: false, reason: 'blocked', at: s };

      alive[id] = 0;
      const t = board.tiles[id].type;
      if (cnt[t] === 2) {
        cnt[t] = 0;
        slot -= 2;
      } else {
        cnt[t]++;
        slot++;
      }
      if (slot >= cap) return { ok: false, reason: 'slot-full', at: s };
    }
    return { ok: true, slot: slot };
  }

  /* ------------------------------------------------------------------
   * 玩家模拟
   *   skill ∈ [0,1]：每一步“认真思考”的概率，越低越容易乱点
   * ------------------------------------------------------------------ */

  function simulate(board, capacity, skill, rnd) {
    const tiles = board.tiles;
    const covers = board.covers;
    const blockedBy = board.blockedBy;
    const K = board.types;
    const n = tiles.length;

    const alive = new Uint8Array(n).fill(1);
    const blocked = new Int32Array(n);
    for (let i = 0; i < n; i++) blocked[i] = blockedBy[i].length;

    const cnt = new Int32Array(K);
    let slotLen = 0;
    let remaining = n;
    let moves = 0;
    let peak = 0;

    const free = [];
    const cand = [];

    while (remaining > 0) {
      free.length = 0;
      for (let i = 0; i < n; i++) if (alive[i] && blocked[i] === 0) free.push(i);
      if (!free.length) return { win: false, moves: moves, peak: peak, reason: 'deadlock' };

      let chosen = -1;

      if (rnd() < skill) {
        // 认真思考：挑当前最优解
        let best = -Infinity;
        cand.length = 0;
        for (let f = 0; f < free.length; f++) {
          const i = free[f];
          const t = tiles[i].type;
          const c = cnt[t];
          let score;
          if (c === 2) score = 100;
          else if (c === 1) score = 58;
          else score = 14;

          if (c === 0) {
            if (slotLen >= capacity - 1) score -= 400; // 这一步必输
            else if (slotLen >= capacity - 2) score -= 22;
          }

          // 一点前瞻：拿走后能露出槽里已有的图案，加分
          let reveal = false;
          const down = covers[i];
          for (let d = 0; d < down.length; d++) {
            const j = down[d];
            if (alive[j] && blocked[j] === 1 && cnt[tiles[j].type] > 0) reveal = true;
          }
          if (reveal) score += 8;

          if (score > best) {
            best = score;
            cand.length = 0;
            cand.push(i);
          } else if (score === best) {
            cand.push(i);
          }
        }
        chosen = cand[(rnd() * cand.length) | 0];
      } else {
        // 手滑：随机点一个
        chosen = free[(rnd() * free.length) | 0];
      }

      const type = tiles[chosen].type;
      alive[chosen] = 0;
      remaining--;
      moves++;
      const downList = covers[chosen];
      for (let d = 0; d < downList.length; d++) blocked[downList[d]]--;

      if (cnt[type] === 2) {
        cnt[type] = 0;
        slotLen -= 2;
      } else {
        cnt[type]++;
        slotLen++;
        if (slotLen > peak) peak = slotLen;
      }

      if (slotLen >= capacity) {
        return { win: false, moves: moves, peak: peak, reason: 'slot-full' };
      }
    }

    return { win: slotLen === 0, moves: moves, peak: peak, reason: 'clear' };
  }

  const SKILL_TIERS = [
    { skill: 0.32, weight: 0.3 }, // 新手：经常乱点
    { skill: 0.58, weight: 0.45 }, // 普通
    { skill: 0.86, weight: 0.25 } // 熟练
  ];

  function pickSkill(rnd, tiers) {
    const list = tiers || SKILL_TIERS;
    let total = 0;
    for (let i = 0; i < list.length; i++) total += list[i].weight;
    let r = rnd() * total;
    for (let i = 0; i < list.length; i++) {
      r -= list[i].weight;
      if (r <= 0) return list[i].skill;
    }
    return list[list.length - 1].skill;
  }

  /** 蒙特卡洛测量通过率 */
  function measure(cfg, opts) {
    const o = opts || {};
    const games = o.games || 200;
    const capacity = o.capacity || 7;
    const seed = o.seed || 20261127;
    const tiers = o.tiers;
    let wins = 0;
    let runs = 0;
    let freeSum = 0;

    for (let g = 0; g < games; g++) {
      const board = buildBoardStable(cfg, hash2(seed, g));
      const rnd = mulberry32(hash2(seed + 977, g * 31 + 7));
      const skill = pickSkill(rnd, tiers);
      const res = simulate(board, capacity, skill, rnd);
      if (res.win) wins++;
      runs++;
      let f = 0;
      for (let i = 0; i < board.tiles.length; i++) if (board.blockedBy[i].length === 0) f++;
      freeSum += f;
    }

    return {
      pass: runs ? wins / runs : 0,
      games: runs,
      free: runs ? freeSum / runs : 0
    };
  }

  /* ------------------------------------------------------------------
   * 关卡
   * ------------------------------------------------------------------ */

  const Engine = {
    ROOMS,
    mulberry32,
    hash2,
    shuffle,
    overlaps,
    isFree,
    buildBoard,
    buildBoardStable,
    regenerateTypes,
    regenerateTypesStable,
    verifySolution,
    simulate,
    measure,
    pickSkill,
    SKILL_TIERS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Engine;
  } else {
    global.Engine = Engine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
