/* =========================================================================
 * 引擎单元测试
 *   node tools/test-engine.js
 *
 * 覆盖：
 *   1. 棋盘结构合法：牌数是 3 的倍数、每格图案数也是 3 的倍数
 *   2. 必定有解：按 board.order 逐张点，全程合法且能清空
 *   3. 遮挡关系正确：可点性随移除变化
 *   4. 洗牌（regenerateTypes）之后依然有解
 *   5. 难度曲线单调：目标通过率逐关下降
 *   6. 标定数据与目标通过率偏差在允许范围内
 * ========================================================================= */
const E = require('../js/engine.js');
const L = require('../js/levels.js');
const DATA = require('../js/levels.data.js');

let pass = 0;
let fail = 0;

function ok(cond, name, detail) {
  if (cond) {
    pass++;
  } else {
    fail++;
    console.log('  [FAIL] ' + name + (detail ? '  — ' + detail : ''));
  }
}

function section(title) {
  console.log('\n' + title);
}

/* ---------- 1. 结构合法性 ---------- */
section('1. 棋盘结构');
{
  let checked = 0;
  let bad = 0;
  for (let lv = 1; lv <= 30; lv++) {
    for (let k = 0; k < 4; k++) {
      const row = DATA[lv - 1];
      const rnd = E.mulberry32(E.hash2(lv * 7 + k, 991));
      const cfg = L.realizeConfig(L.levelConfig(lv, row.h), rnd, 0.6635);
      const board = E.buildBoardStable(cfg, E.hash2(lv, k * 31 + 5));
      checked++;

      if (board.tiles.length % 3 !== 0) bad++;
      const counts = new Array(board.types).fill(0);
      for (const t of board.tiles) counts[t.type]++;
      for (let t = 0; t < board.types; t++) if (counts[t] % 3 !== 0) bad++;
      if (board.tiles.length !== cfg.tiles) bad++;
    }
  }
  ok(bad === 0, '30 关 × 4 次生成结构都合法', '共 ' + checked + ' 局，异常 ' + bad);
}

/* ---------- 2. 必定有解 ---------- */
section('2. 必定有解（按生成解法实际走一遍）');
{
  let bad = 0;
  let total = 0;
  const reasons = {};
  for (let lv = 1; lv <= 30; lv++) {
    for (let k = 0; k < 4; k++) {
      const row = DATA[lv - 1];
      const rnd = E.mulberry32(E.hash2(lv * 13 + k, 771));
      const cfg = L.realizeConfig(L.levelConfig(lv, row.h), rnd, 0.6635);
      const board = E.buildBoardStable(cfg, E.hash2(lv, k * 17 + 3));
      total++;
      const res = E.verifySolution(board, board.order, L.SLOT_TOTAL);
      if (!res.ok) {
        bad++;
        reasons[res.reason] = (reasons[res.reason] || 0) + 1;
      }
    }
  }
  ok(bad === 0, '全部棋盘的解法序列都合法', bad ? JSON.stringify(reasons) : total + ' 局全部通过');
}

/* ---------- 3. 遮挡关系 ---------- */
section('3. 遮挡关系');
{
  const cfg = { cols: 6, rows: 5, tiles: 45, types: 5, occupied: 18, maxDepth: 3, jitter: 0.24 };
  const board = E.buildBoardStable(cfg, 12345);
  const n = board.tiles.length;
  const alive = new Uint8Array(n).fill(1);

  // 满盘时，可点的牌 = blockedBy 为空
  let consistent = true;
  for (let i = 0; i < n; i++) {
    const free = E.isFree(alive, board.blockedBy, i);
    const expect = board.blockedBy[i].length === 0;
    if (free !== expect) consistent = false;
  }
  ok(consistent, '满盘时可点性与遮挡表一致');

  // 摘掉一张牌后，它压住的牌应该变成可点（如果没被别的压住）
  let changed = 0;
  for (let i = 0; i < n; i++) {
    if (board.blockedBy[i].length === 1) {
      const upper = board.blockedBy[i][0];
      alive[upper] = 0;
      if (E.isFree(alive, board.blockedBy, i)) changed++;
      alive[upper] = 1;
    }
  }
  ok(changed > 0, '摘掉上层牌后下层会变成可点', changed + ' 张因此解锁');
}

/* ---------- 4. 洗牌后仍有解 ---------- */
section('4. 洗牌（重新分配图案）');
{
  let bad = 0;
  let attempts = 0;
  let nulls = 0;

  for (let lv of [2, 5, 9, 14, 22, 30]) {
    const row = DATA[lv - 1];
    const cfg = L.realizeConfig(L.levelConfig(lv, row.h), E.mulberry32(lv), 0.6635);
    const board = E.buildBoardStable(cfg, E.hash2(lv, 77));
    const n = board.tiles.length;

    // 模拟“打掉 1/3 的牌之后”洗牌
    const alive = new Uint8Array(n).fill(1);
    const rnd = E.mulberry32(lv * 31);
    for (let i = 0; i < Math.floor(n / 3); i++) {
      const free = [];
      for (let j = 0; j < n; j++) if (alive[j] && E.isFree(alive, board.blockedBy, j)) free.push(j);
      if (!free.length) break;
      alive[free[(rnd() * free.length) | 0]] = 0;
    }

    for (let t = 0; t < 3; t++) {
      attempts++;
      const out = E.regenerateTypesStable(board, alive, cfg.types, E.mulberry32(lv * 7 + t));
      if (!out) {
        nulls++;
        continue;
      }
      // 用新图案重构一个 board 再验证
      const nb = {
        tiles: board.tiles.map((tile, i) => ({ ...tile, type: out[i] >= 0 ? out[i] : tile.type })),
        covers: board.covers,
        blockedBy: board.blockedBy,
        types: board.types
      };
      const sub = { ...nb, tiles: nb.tiles.filter((_, i) => alive[i]) };
      const nIdx = sub.tiles.map((_, i) => i);
      // 在子图上跑一次模拟（完美玩家）
      const sim = E.simulate(
        {
          tiles: sub.tiles,
          covers: rebuildPairs(sub.tiles, nb.covers, alive, n),
          blockedBy: rebuildPairs(sub.tiles, nb.blockedBy, alive, n),
          types: nb.types
        },
        L.SLOT_TOTAL,
        1,
        E.mulberry32(lv * 5 + t)
      );
      if (!sim.win) bad++;
    }
  }
  ok(bad === 0, '洗牌后的棋盘仍然可解', `尝试 ${attempts} 次，失败 ${bad} 次，无法分配 ${nulls} 次`);

  function rebuildPairs(subTiles, rel, aliveMask, n) {
    // 建立旧索引 → 新索引映射
    const map = new Map();
    let k = 0;
    for (let i = 0; i < n; i++) if (aliveMask[i]) map.set(i, k++);
    return subTiles.map((_, idx) => {
      const oldIdx = [...map.entries()].find(([, v]) => v === idx);
      const old = oldIdx ? oldIdx[0] : 0;
      return (rel[old] || []).filter((j) => map.has(j)).map((j) => map.get(j));
    });
  }
}

/* ---------- 5. 难度曲线单调 ---------- */
section('5. 难度曲线');
{
  let monotonic = true;
  const targets = [];
  for (let lv = 1; lv <= 30; lv++) targets.push(L.targetPass(lv));
  for (let i = 1; i < targets.length; i++) {
    if (targets[i] > targets[i - 1] + 1e-9) monotonic = false;
  }
  ok(monotonic, '目标通过率逐关不上升');

  ok(Math.abs(L.targetPass(1) - 0.9) < 1e-9, '第 1 关目标 90%', String(L.targetPass(1)));
  // 目标曲线（2026-12 更新）：L1 90% → L2 30% → L3 20% → L4 10%
  // 之后每关 -1%，到 1% 封底（L13 起一律 1%）
  ok(Math.abs(L.targetPass(1) - 0.9) < 1e-9, '第 1 关目标 90%', String(L.targetPass(1)));
  ok(Math.abs(L.targetPass(2) - 0.3) < 1e-9, '第 2 关目标 30%', String(L.targetPass(2)));
  ok(Math.abs(L.targetPass(3) - 0.2) < 1e-9, '第 3 关目标 20%', String(L.targetPass(3)));
  ok(Math.abs(L.targetPass(4) - 0.1) < 1e-9, '第 4 关目标 10%', String(L.targetPass(4)));
  ok(Math.abs(L.targetPass(5) - 0.09) < 1e-9, '第 5 关目标 9%（每关 -1%）', String(L.targetPass(5)));
  ok(Math.abs(L.targetPass(12) - 0.02) < 1e-9, '第 12 关目标 2%', String(L.targetPass(12)));
  ok(Math.abs(L.targetPass(13) - 0.01) < 1e-9, '第 13 关目标 1%（触底）', String(L.targetPass(13)));
  ok(Math.abs(L.targetPass(30) - 0.01) < 1e-9, '第 30 关保底 1%', String(L.targetPass(30)));

  // 限时：前两关 60 秒，第 3 关起 120 秒
  ok(L.timeLimit(1) === 60, '第 1 关限时 60 秒', String(L.timeLimit(1)));
  ok(L.timeLimit(2) === 60, '第 2 关限时 60 秒', String(L.timeLimit(2)));
  ok(L.timeLimit(3) === 120, '第 3 关限时 120 秒', String(L.timeLimit(3)));
  ok(L.timeLimit(30) === 120, '第 30 关限时 120 秒', String(L.timeLimit(30)));
  ok(L.AD_TIME_GAIN === 30, '看广告加 30 秒', String(L.AD_TIME_GAIN));
  ok(L.COIN_TIME_COST === 100 && L.COIN_TIME_GAIN === 10, '100 金币换 10 秒',
    L.COIN_TIME_COST + ' \u2192 ' + L.COIN_TIME_GAIN);
  ok(Math.abs(L.targetPass(12) - 0.02) < 1e-9, '第 12 关目标 2%', String(L.targetPass(12)));
  ok(Math.abs(L.targetPass(13) - 0.01) < 1e-9, '第 13 关目标 1%', String(L.targetPass(13)));
  ok(Math.abs(L.targetPass(30) - 0.01) < 1e-9, '第 30 关目标 1%（保底）', String(L.targetPass(30)));

  // 难度参数随关卡不下降
  let hMono = true;
  for (let i = 1; i < DATA.length; i++) {
    if (DATA[i].h < DATA[i - 1].h - 1e-9) hMono = false;
  }
  ok(hMono, '难度参数 h 逐关不回退');
}

/* ---------- 6. 标定数据自洽 ---------- */
section('6. 标定数据');
{
  let worst = 0;
  let worstLv = 0;
  for (const row of DATA) {
    const err = Math.abs(row.measured - row.target);
    if (err > worst) {
      worst = err;
      worstLv = row.level;
    }
  }
  ok(worst < 0.02, '标定记录与目标的偏差 < 2%', `最大 ${(worst * 100).toFixed(1)}% @ L${worstLv}`);
  ok(DATA.length === 30, '标定覆盖 30 关', String(DATA.length));
}

/* ---------- 汇总 ---------- */
console.log('\n============================');
console.log(`通过 ${pass} / ${pass + fail}`);
process.exit(fail ? 1 : 0);
