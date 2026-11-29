/* =========================================================================
 * 难度标定工具
 * -------------------------------------------------------------------------
 * 对每一关，用「粗扫 + 细化」搜索难度参数 h，
 * 让模拟玩家通过率逼近目标通过率，结果写入 js/levels.data.js。
 *
 *   配对测量：同一关用固定随机种子，所有候选 h 跑同一批“玩家”，
 *   抵消抽样噪声，曲线才平滑。
 *
 *   node tools/calibrate.js            # 全量标定（30 关）
 *   node tools/calibrate.js 1 2 3      # 只标定指定关卡
 *   node tools/calibrate.js --verify   # 只复测现有数据
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');
const L = require('../js/levels.js');

const CAPACITY = L.SLOT_FREE; // 基准：9 格卡槽里默认开放的 7 格
const ASPECT = 0.6635; // 与前端 estimateBoardAspect() 在 430x900 下一致
const GAMES = Number(process.env.GAMES || 240);
const SEED = 20261127;

/** 生成一批固定“玩家”，保证不同 h 之间比较的是同批人 */
function makePlayers(level, games) {
  const list = [];
  for (let g = 0; g < games; g++) {
    const rnd = E.mulberry32(E.hash2(SEED + level * 31 + 5, g * 17 + 3));
    list.push({ g: g, skill: E.pickSkill(rnd) });
  }
  return list;
}

function measureH(level, h, players, seedOffset) {
  const off = seedOffset || 0;
  let wins = 0;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const seed = E.hash2(SEED + level * 1009 + off, i);
    // 每次配置抽样用独立随机源，避免不同 h 共用同一条随机序列
    const cfgRnd = E.mulberry32(E.hash2(SEED + 8123 + off, p.g * 7919 + 13));
    const rnd = E.mulberry32(E.hash2(SEED + 424242 + off, p.g * 2654435761 + 7));
    const cfg = L.realizeConfig(L.levelConfig(level, h), cfgRnd, ASPECT);
    const board = E.buildBoardStable(cfg, seed);
    if (E.simulate(board, CAPACITY, p.skill, rnd).win) wins++;
  }
  return wins / players.length;
}

/** 保序回归（PAVA）：把带噪声的曲线压成单调不增的曲线 */
function isotonic(points) {
  // points: [[h, p], ...] 按 h 升序；通过率应随 h 单调不增
  const ys = points.map((x) => x[1]);
  const stack = [];
  for (let i = 0; i < ys.length; i++) {
    stack.push({ from: i, to: i, sum: ys[i], wt: 1 });
    // 违反“不增”的意思是后一个比前一个大 → 需要合并
    while (stack.length > 1) {
      const a = stack[stack.length - 2];
      const b = stack[stack.length - 1];
      if (a.sum / a.wt < b.sum / b.wt) {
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
  return points.map((x, i) => [x[0], out[i]]);
}

/** 在单调曲线上反解 h：找到通过率最接近 target 的位置（相邻点线性插值） */
function invert(curve, target) {
  let best = { h: curve[0][0], err: Infinity };

  // 先看点本身
  for (let i = 0; i < curve.length; i++) {
    const err = Math.abs(curve[i][1] - target);
    if (err < best.err) best = { h: curve[i][0], err: err };
  }

  // 再找跨越 target 的相邻区间做插值（仅当两点确实夹住 target）
  for (let i = 1; i < curve.length; i++) {
    const p0 = curve[i - 1][1];
    const p1 = curve[i][1];
    const lo = Math.min(p0, p1);
    const hi = Math.max(p0, p1);
    if (target > lo && target < hi && hi - lo > 1e-6) {
      const t = (target - p0) / (p1 - p0);
      const h = curve[i - 1][0] + (curve[i][0] - curve[i - 1][0]) * t;
      return { h: h, err: 0 };
    }
  }

  return best;
}

function searchLevel(level) {
  const target = L.targetPass(level);
  const games = level <= 3 ? Math.round(GAMES * 1.4) : GAMES;
  const players = makePlayers(level, games);

  // ---- 阶段 1：粗扫，得到整条曲线 ----
  const probes = [];
  for (let i = 0; i <= 20; i++) {
    const h = i / 20;
    probes.push([h, measureH(level, h, players)]);
  }

  // ---- 阶段 2：保序回归去噪，反解出候选 h ----
  const smooth = isotonic(probes);
  const guess = invert(smooth, target);

  // ---- 阶段 3：独立大样本复核 + 局部微调 ----
  const verifyGames = Math.round(games * 2);
  const vp = makePlayers(level, verifyGames);

  let best = { h: guess.h, p: measureH(level, guess.h, vp, 900001) };
  best.err = Math.abs(best.p - target);

  for (const step of [0.04, 0.02]) {
    let improved = false;
    for (const d of [-step, step]) {
      const h = Math.max(0, Math.min(1, best.h + d));
      if (Math.abs(h - best.h) < 1e-9) continue;
      const p = measureH(level, h, vp, 900001);
      const err = Math.abs(p - target);
      if (err < best.err - 1e-9) {
        best = { h: h, p: p, err: err };
        improved = true;
      }
    }
    if (!improved) break;
  }

  return {
    level: level,
    h: Number(best.h.toFixed(4)),
    target: target,
    measured: Number(best.p.toFixed(4)),
    curve: probes.map((x) => [Number(x[0].toFixed(4)), Number(x[1].toFixed(3))])
  };
}

function main() {
  const args = process.argv.slice(2);
  const outPath = path.join(__dirname, '..', 'js', 'levels.data.js');
  const existing = loadExisting(outPath);

  if (args[0] === '--verify') {
    verify(existing, GAMES);
    return;
  }

  const only = args.filter((a) => /^\d+$/.test(a)).map(Number);
  const list = only.length ? only : Array.from({ length: L.TOTAL_LEVELS }, (_, i) => i + 1);

  const data = existing.slice();
  while (data.length < L.TOTAL_LEVELS) data.push(null);

  const t0 = Date.now();
  for (const lv of list) {
    const start = Date.now();
    const row = searchLevel(lv);
    data[lv - 1] = row;
    console.log(
      `L${String(lv).padStart(2)}  h=${row.h.toFixed(3)}  ` +
        `目标=${(row.target * 100).toFixed(0).padStart(3)}%  实测=${(row.measured * 100).toFixed(1).padStart(5)}%  ` +
        `(${Date.now() - start}ms)`
    );
  }

  // 单调化：难度参数不允许回退（目标通过率逐关下降）
  if (!only.length && data.every(Boolean)) {
    for (let i = 1; i < data.length; i++) {
      if (data[i].h < data[i - 1].h) {
        data[i].h = data[i - 1].h;
        data[i].measured = measureH(i + 1, data[i].h, makePlayers(i + 1, GAMES));
      }
    }
  }

  save(outPath, data);
  console.log(`\n已写入 ${outPath}（总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s）`);
  if (data.every(Boolean)) verify(data, GAMES);
}

function loadExisting(p) {
  try {
    delete require.cache[require.resolve(p)];
    return JSON.parse(JSON.stringify(require(p))).slice();
  } catch (e) {
    return [];
  }
}

function save(p, data) {
  const body =
    '/* 自动生成：node tools/calibrate.js —— 请勿手工编辑。\n' +
    ' * h       难度参数 0~1\n' +
    ' * target  目标通过率\n' +
    ' * measured 模拟玩家实测通过率（' + CAPACITY + ' 格基准）\n' +
    ' * curve   该关 h→通过率 的粗略曲线，方便调参时参考\n' +
    ' */\n' +
    '(function (global) {\n' +
    "  'use strict';\n" +
    '  var LEVEL_DATA = ' +
    JSON.stringify(data) +
    ';\n' +
    "  if (typeof module !== 'undefined' && module.exports) module.exports = LEVEL_DATA;\n" +
    '  else global.LEVEL_DATA = LEVEL_DATA;\n' +
    "})(typeof window !== 'undefined' ? window : globalThis);\n";
  fs.writeFileSync(p, body, 'utf8');
}

function verify(data, games) {
  console.log('\n关卡  目标   实测   误差   h');
  let maxErr = 0;
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!row) continue;
    const players = makePlayers(row.level, games);
    const p = measureH(row.level, row.h, players);
    const err = Math.abs(p - row.target);
    maxErr = Math.max(maxErr, err);
    const flag = err > 0.06 ? '  <-- 偏差大' : '';
    console.log(
      `L${String(row.level).padStart(2)}  ${(row.target * 100).toFixed(0).padStart(3)}%  ` +
        `${(p * 100).toFixed(1).padStart(5)}%  ${(err * 100).toFixed(1).padStart(4)}%  ${row.h.toFixed(3)}${flag}`
    );
  }
  console.log(`\n最大误差 ${(maxErr * 100).toFixed(1)}%`);
}

main();
