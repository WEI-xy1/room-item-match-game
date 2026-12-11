/* =========================================================================
 * 难度标定工具
 * -------------------------------------------------------------------------
 * 对每一关，用「粗扫 + 细化」搜索难度参数 h，
 * 让模拟玩家通过率逼近目标通过率，结果写入 js/levels.data.js。
 *
 *   配对测量：同一关用固定随机种子，所有候选 h 跑同一批“玩家”，
 *   抵消抽样噪声，曲线才平滑。
 *
 *   ★ 同目标分组：
 *     新版 levelConfig 只依赖 h、不再叠加关卡号偏置，所以「目标相同的关」
 *     难度分布完全一致（L13~L30 目标都是 1%）。标定时按目标值分组，
 *     把组内各关的样本汇总成一个池子来估计通过率：
 *       - 1% 这种极低目标，单关 480 局只有约 5 次胜利，噪声比信号还大；
 *         14 关合起来 6720 局 ≈ 67 次胜利，才反解得出 h。
 *       - 组内各关的 measured 就是同一个池估计值（它们本就同分布）。
 *
 *   node tools/calibrate.js            # 全量标定（30 关）
 *   node tools/calibrate.js 1 2 3      # 只标定指定关卡
 *   node tools/calibrate.js --verify   # 只复测现有数据（不搜索）
 *   node tools/calibrate.js --refit    # 按现有 h 重算 measured
 *
 *   并行标定：
 *     GROUP=0 OUT=tmp/g0.js node tools/calibrate.js     # 只算第 0 组
 *     node tools/calibrate.js --merge tmp/g0.js tmp/g1.js ...
 *
 *   GAMES 控制每组每关的基准局数（默认 480）。
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');
const L = require('../js/levels.js');

const CAPACITY = L.SLOT_FREE; // 基准：9 格卡槽里默认开放的 7 格
const ASPECT = 0.6635; // 与前端 estimateBoardAspect() 在 430x900 下一致
const GAMES = Number(process.env.GAMES || 480);
const SEED = 20261127;
/**
 * 上报 measured 用的“留出”种子批次。
 * 搜索 h 时用 OFF=0，上报与 --verify 都用这个偏移，
 * 这样 measured 不是在拟合它的那一批数据上算出来的，避免乐观偏差。
 */
const REPORT_OFF = 733301;

/* ------------------------------------------------------------------
 * 分组：把“目标通过率相同”的关卡归为一组
 * ------------------------------------------------------------------ */
function targetGroups() {
  const map = new Map();
  for (let lv = 1; lv <= L.TOTAL_LEVELS; lv++) {
    const t = L.targetPass(lv);
    const key = t.toFixed(4);
    if (!map.has(key)) map.set(key, { target: t, levels: [] });
    map.get(key).levels.push(lv);
  }
  return Array.from(map.values());
}

/** 生成一批固定“玩家”，保证不同 h 之间比较的是同批人 */
function makePlayers(level, games) {
  const list = [];
  for (let g = 0; g < games; g++) {
    const rnd = E.mulberry32(E.hash2(SEED + level * 31 + 5, g * 17 + 3));
    list.push({ g: g, skill: E.pickSkill(rnd) });
  }
  return list;
}

/**
 * 每组要跑多少局，由「想要的精度」倒推。
 *
 * 通过率的二项标准差是 sqrt(p(1-p)/n)，要让实测贴近目标，就按容差反算：
 *   eps = max(0.6% × target, 0.15 个百分点)
 *   组内总样本 n ≈ p(1-p)/eps²，再按组内关卡数摊到每关
 *
 * 0.15pp 是「噪声地板」：再往下加样本也分不清 0.1pp 和 0.2pp 的差别。
 * 复杂度低的关（目标高、棋盘小）单位模拟便宜，所以样本给得很足也不慢。
 */
const PER_LEVEL_CAP = 25000;
/**
 * 极低目标组的“整组最少局数”。
 * 1% 目标下 8640 局的二项标准误是 0.11pp（相对误差 11%），
 * 想再准就必须加样本——1% 的组里关卡多，摊到每关仍然便宜。
 */
const LOW_TARGET_MIN_TOTAL = 24000;

function gamesPerLevel(target, groupSize) {
  const g = Math.max(1, groupSize);
  const eps = Math.max(0.006 * target, 0.0015);
  const nGroup = Math.ceil((target * (1 - target)) / (eps * eps));
  let per = Math.ceil(nGroup / g);
  // 极低目标：给整组一个更硬的样本下限
  if (target <= 0.02) per = Math.max(per, Math.ceil(LOW_TARGET_MIN_TOTAL / g));
  return Math.min(PER_LEVEL_CAP, Math.max(GAMES, per));
}

/**
 * 上报 measured 用的样本量：比搜索再大一半。
 * 搜索用的是另一批种子，这里样本越大，留出估计的抖动越小，
 * 报出来的数字才配得上“实测”二字。
 */
function reportGamesPerLevel(target, groupSize) {
  return Math.min(35000, Math.ceil(gamesPerLevel(target, groupSize) * 1.5));
}

/** 单关单 h 的通过率 */
function measureH(level, h, players, seedOffset) {
  const off = seedOffset || 0;
  let wins = 0;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const seed = E.hash2(SEED + level * 1009 + off, i);
    // 配置与模拟各用独立随机源，避免不同 h 共用同一条随机序列。
    // 注意这里必须把 level 混进哈希：levelConfig 只依赖 h，
    // 若 cfgRnd 不含 level，同一玩家序号在各关会抽到完全相同的棋盘参数，
    // 组内各关就不再是独立样本，池化估计的方差会被严重低估。
    const cfgRnd = E.mulberry32(E.hash2(SEED + 8123 + off, level * 104729 + p.g * 7919 + 13));
    const rnd = E.mulberry32(E.hash2(SEED + 424242 + off, level * 65537 + p.g * 2654435761 + 7));
    const cfg = L.realizeConfig(L.levelConfig(level, h), cfgRnd, ASPECT);
    const board = E.buildBoardStable(cfg, seed);
    if (E.simulate(board, CAPACITY, p.skill, rnd).win) wins++;
  }
  return wins / players.length;
}

/** 分组池化通过率：组内各关各跑同样局数，汇总胜率 */
function measureGroup(levels, h, perLevel, seedOffset) {
  let wins = 0;
  let total = 0;
  for (const lv of levels) {
    const players = makePlayers(lv, perLevel);
    wins += Math.round(measureH(lv, h, players, seedOffset) * perLevel);
    total += perLevel;
  }
  return total ? wins / total : 0;
}

/** 缓存 players，避免同一关卡重复构造 */
const playerCache = new Map();
function playersFor(level, games) {
  const key = level + ':' + games;
  if (!playerCache.has(key)) playerCache.set(key, makePlayers(level, games));
  return playerCache.get(key);
}

function measureGroupCached(levels, h, perLevel, seedOffset) {
  let wins = 0;
  let total = 0;
  for (const lv of levels) {
    const players = playersFor(lv, perLevel);
    wins += Math.round(measureH(lv, h, players, seedOffset) * perLevel);
    total += perLevel;
  }
  return total ? wins / total : 0;
}

/* ------------------------------------------------------------------
 * 单调化
 * ------------------------------------------------------------------ */

/**
 * 把「按目标分组」的 h 序列压成逐关不回退（单调不减）。
 * 用保序回归（PAVA）而不是简单取最大值：同档位上 h 的抖动只是噪声，
 * 取块均值比取最大值更贴近真实难度。
 *
 * 必须在测 measured 之前调用，否则 measured 会和写出去的 h 对不上。
 */
function enforceMonotoneGroups(hByTarget) {
  const groups = targetGroups();
  const ys = groups.map((g) => hByTarget.get(g.target.toFixed(4)));
  const stack = [];
  for (let i = 0; i < ys.length; i++) {
    stack.push({ from: i, to: i, sum: ys[i], wt: 1 });
    while (stack.length > 1) {
      const a = stack[stack.length - 2];
      const b = stack[stack.length - 1];
      if (a.sum / a.wt > b.sum / b.wt) {
        // 违反“不减” → 合并成一块
        a.to = b.to;
        a.sum += b.sum;
        a.wt += b.wt;
        stack.pop();
      } else break;
    }
  }
  const out = new Array(ys.length);
  for (const blk of stack) {
    const mean = blk.sum / blk.wt;
    for (let i = blk.from; i <= blk.to; i++) out[i] = mean;
  }
  const fixed = new Map();
  let changed = 0;
  for (let i = 0; i < groups.length; i++) {
    const key = groups[i].target.toFixed(4);
    const v = Number(out[i].toFixed(4));
    if (Math.abs(v - ys[i]) > 1e-9) changed++;
    fixed.set(key, v);
  }
  return { map: fixed, changed: changed };
}

/* ------------------------------------------------------------------
 * 单组搜索
 *
 * 通过率 p(h) 随 h 单调不增，所以直接对 h 做二分：
 *   下界 lo 取 p > target 的一侧，上界 hi 取 p < target 的一侧，
 *   每次测中点并按结果收缩区间，直到 |p - target| 落在容差内。
 *
 * 相比“21 点粗扫 + 细扫 + 局部微调”（约 50 次全量评估），
 * 二分只要 ~12 次就能把 h 夹到 1e-3 以内，低目标关省下大量模拟时间。
 * ------------------------------------------------------------------ */
function searchGroup(group) {
  const levels = group.levels;
  const target = group.target;
  const perLevel = gamesPerLevel(target, levels.length);
  const OFF = 0; // 搜索用第 0 批种子

  const trace = [];
  const cache = new Map();
  function evalAt(h) {
    const key = h.toFixed(6);
    if (!cache.has(key)) {
      const p = measureGroupCached(levels, h, perLevel, OFF);
      cache.set(key, p);
      trace.push([Number(h.toFixed(4)), Number(p.toFixed(4))]);
    }
    return cache.get(key);
  }

  // 容差：目标的 2%，但不小于 0.15 个百分点（再小就是测量噪声了）
  // 取相对值而不是固定值：90% 目标差 1.8pp 与 1% 目标差 0.15pp
  // 在“体感难度”上是同一量级，不该用同一个绝对阈值。
  const tol = Math.max(0.02 * target, 0.0015);

  // 先确认区间两端确实把 target 夹住（h=0 必然最容易，h=1 最难）
  let lo = 0;
  let hi = 1;
  const pLo = evalAt(lo);
  const pHi = evalAt(hi);
  if (pLo < target) {
    // 连最简单都达不到目标 → 只能取 h=0，如实报告
    return result(0, pLo);
  }
  if (pHi > target) {
    // 最难的一端仍高于目标 → 取 h=1，如实报告
    return result(1, pHi);
  }

  let best = { h: pHi <= target ? hi : lo, p: pHi <= target ? pHi : pLo };
  let bestErr = Math.abs(best.p - target);

  function consider(h, p) {
    const err = Math.abs(p - target);
    if (err < bestErr) {
      best = { h: h, p: p };
      bestErr = err;
    }
    return err;
  }
  consider(lo, pLo);
  consider(hi, pHi);

  for (let iter = 0; iter < 14; iter++) {
    if (bestErr <= tol) break;
    const mid = (lo + hi) / 2;
    if (hi - lo < 5e-4) break;
    const p = evalAt(mid);
    consider(mid, p);
    // p 偏大 → 还不够难 → 往右收缩；p 偏小 → 太难 → 往左收缩
    if (p > target) lo = mid;
    else hi = mid;
  }

  return result(best.h, best.p);

  function result(h, p) {
    return {
      target: target,
      levels: levels,
      h: Number(h.toFixed(4)),
      searchP: p,
      perLevel: perLevel,
      curve: trace.slice().sort((a, b) => a[0] - b[0])
    };
  }
}

/** 用留出种子批次，按组实测（复现 measured / --verify 都走这里） */
function measureRowSet(hByTarget) {
  const rows = [];
  for (const g of targetGroups()) {
    const key = g.target.toFixed(4);
    const h = hByTarget.get(key);
    if (h == null) continue;
    const perLevel = reportGamesPerLevel(g.target, g.levels.length);
    const p = measureGroupCached(g.levels, h, perLevel, REPORT_OFF);
    for (const lv of g.levels) {
      rows.push({
        level: lv,
        h: h,
        target: g.target,
        measured: Number(p.toFixed(4)),
        games: perLevel * g.levels.length,
        group: g.levels.length
      });
    }
  }
  rows.sort((a, b) => a.level - b.level);
  return rows;
}

/* ------------------------------------------------------------------
 * 输出
 * ------------------------------------------------------------------ */
const HEADER =
  '/* 自动生成：node tools/calibrate.js —— 请勿手工编辑。\n' +
  ' * h        难度参数 0~1（同一目标通过率的关卡共用一个 h）\n' +
  ' * target   目标通过率\n' +
  ' * measured 模拟玩家实测通过率（' + CAPACITY + ' 格基准）\n' +
  ' * games    measured 所用的总对局数（同目标关卡合并统计）\n' +
  ' * group    与该关同目标、共用 h 的关卡数量\n' +
  ' * curve    该目标下 h→通过率 的粗略曲线，方便调参时参考\n' +
  ' */\n';

function writeData(outPath, rows, curves) {
  const data = rows.map((r) => {
    const key = r.target.toFixed(4);
    return Object.assign({}, r, { curve: curves && curves[key] ? curves[key] : [] });
  });
  const body =
    HEADER +
    '(function (global) {\n' +
    "  'use strict';\n" +
    '  var LEVEL_DATA = ' + JSON.stringify(data) + ';\n' +
    "  if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL_DATA;\n" +
    '  else global.LEVEL_DATA = LEVEL_DATA;\n' +
    "})(typeof window !== 'undefined' ? window : globalThis);\n";
  fs.writeFileSync(outPath, body, 'utf8');
  return data;
}

function loadExisting(p) {
  try {
    delete require.cache[require.resolve(p)];
    return JSON.parse(JSON.stringify(require(p))).slice();
  } catch (e) {
    // 分片文件可能只含部分关卡
    try {
      const src = fs.readFileSync(p, 'utf8');
      const m = src.match(/var LEVEL_DATA = (\[[\s\S]*?\]);/);
      if (m) return JSON.parse(m[1]);
    } catch (e2) {
      /* ignore */
    }
    return [];
  }
}

function printTable(rows) {
  console.log('\n关卡   目标     实测    误差    局数     h      组内关数');
  let maxErr = 0;
  let sumErr = 0;
  let n = 0;
  for (const row of rows) {
    const err = Math.abs(row.measured - row.target);
    maxErr = Math.max(maxErr, err);
    sumErr += err;
    n++;
    const flag = err > 0.02 ? '  <-- 偏差大' : '';
    console.log(
      `L${String(row.level).padStart(2)}  ${(row.target * 100).toFixed(2).padStart(6)}%  ` +
        `${(row.measured * 100).toFixed(2).padStart(6)}%  ${(err * 100).toFixed(2).padStart(5)}%  ` +
        `${String(row.games).padStart(6)}  ${row.h.toFixed(3)}   ${row.group}${flag}`
    );
  }
  console.log(
    `\n平均误差 ${((sumErr / n) * 100).toFixed(2)}%   最大误差 ${(maxErr * 100).toFixed(2)}%   （${n} 关）`
  );
  return { avg: sumErr / n, max: maxErr };
}

/* ------------------------------------------------------------------
 * 主流程
 * ------------------------------------------------------------------ */
function main() {
  const args = process.argv.slice(2);
  const outPath = process.env.OUT
    ? path.resolve(process.env.OUT)
    : path.join(__dirname, '..', 'js', 'levels.data.js');

  // ---- 合并分片 ----
  if (args[0] === '--merge') {
    const parts = args.slice(1);
    const hByTarget = new Map();
    const curves = {};
    for (const p of parts) {
      for (const r of loadExisting(path.resolve(p))) {
        if (!r) continue;
        const key = Number(r.target).toFixed(4);
        if (!hByTarget.has(key)) hByTarget.set(key, { h: r.h, curve: r.curve });
      }
    }
    for (const g of targetGroups()) {
      const key = g.target.toFixed(4);
      if (!hByTarget.has(key)) {
        console.error('缺少目标组：' + key);
        process.exit(1);
      }
      const item = hByTarget.get(key);
      curves[key] = item.curve || [];
      hByTarget.set(key, item.h);
    }
    const mono = enforceMonotoneGroups(hByTarget);
    if (mono.changed) console.log(`单调化修正了 ${mono.changed} 个目标组的 h`);
    const rows = measureRowSet(mono.map);
    const data = writeData(outPath, rows, curves);
    console.log(`\n已合并 ${parts.length} 个分片 → ${outPath}`);
    printTable(data);
    return;
  }

  const groups = targetGroups();

  // ---- 只复测 ----
  if (args[0] === '--verify' || args[0] === '--refit') {
    const existing = loadExisting(
      process.env.IN ? path.resolve(process.env.IN) : path.join(__dirname, '..', 'js', 'levels.data.js')
    );
    const hByTarget = new Map();
    const curves = {};
    for (const r of existing) {
      if (!r) continue;
      const key = Number(r.target).toFixed(4);
      if (!hByTarget.has(key)) {
        hByTarget.set(key, r.h);
        curves[key] = r.curve || [];
      }
    }
    const missing = groups.filter((g) => !hByTarget.has(g.target.toFixed(4)));
    if (missing.length) {
      console.error('数据缺少目标组：' + missing.map((g) => g.target).join(', '));
      process.exit(1);
    }
    let rows = measureRowSet(hByTarget);
    if (args[0] === '--refit') {
      const data = writeData(outPath, rows, curves);
      console.log(`已按现有 h 复测并写入 ${outPath}`);
      printTable(data);
    } else {
      printTable(rows);
    }
    return;
  }

  const only = args.filter((a) => /^\d+$/.test(a)).map(Number);
  let todo = groups;
  if (only.length) {
    todo = groups.filter((g) => g.levels.some((lv) => only.includes(lv)));
  }
  // GROUP=<n>：只算第 n 组（并行分片用）
  if (process.env.GROUP != null && !only.length) {
    todo = [groups[Number(process.env.GROUP)]];
  }

  const t0 = Date.now();
  const results = [];
  for (const g of todo) {
    const start = Date.now();
    const res = searchGroup(g);
    res.curveOut = res.curve;
    results.push(res);
    console.log(
      `组 L${g.levels[0]}-L${g.levels[g.levels.length - 1]}（${g.levels.length} 关，目标 ` +
        `${(g.target * 100).toFixed(0)}%）  h=${res.h.toFixed(3)}  ` +
        `搜索值=${(res.searchP * 100).toFixed(2)}%  n/关=${res.perLevel}  (${((Date.now() - start) / 1000).toFixed(1)}s)`
    );
  }

  // 单组模式只是产出分片
  if (process.env.OUT) {
    const hByTarget = new Map(results.map((r) => [r.target.toFixed(4), r.h]));
    const curves = {};
    for (const r of results) curves[r.target.toFixed(4)] = r.curveOut;
    let rows = measureRowSet(hByTarget);
    writeData(outPath, rows, curves);
    console.log(`\n已写入分片 ${outPath}（${((Date.now() - t0) / 1000).toFixed(1)}s）`);
    return;
  }

  // 全量：搜索 + 单调化 + 留出批次复核
  const hByTarget = new Map(results.map((r) => [r.target.toFixed(4), r.h]));
  const curves = {};
  for (const r of results) curves[r.target.toFixed(4)] = r.curveOut;
  const mono = enforceMonotoneGroups(hByTarget);
  if (mono.changed) console.log(`单调化修正了 ${mono.changed} 个目标组的 h`);
  const rows = measureRowSet(mono.map);
  const data = writeData(outPath, rows, curves);
  console.log(`\n已写入 ${outPath}（总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s）`);
  printTable(data);
}

module.exports = {
  makePlayers,
  measureH,
  measureGroupCached,
  gamesPerLevel,
  searchGroup,
  targetGroups,
  measureRowSet,
  enforceMonotoneGroups,
  writeData,
  loadExisting,
  printTable,
  CAPACITY,
  ASPECT,
  SEED,
  GAMES
};

if (require.main === module) main();
