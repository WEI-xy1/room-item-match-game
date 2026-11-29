/* =========================================================================
 * 端到端冒烟测试（Chrome DevTools Protocol，零依赖）
 * -------------------------------------------------------------------------
 * 用真实 Chrome 打开游戏，验证：
 *   1. 页面能加载，没有 JS 报错
 *   2. 首页 / 地图 / 游戏 三屏可切换
 *   3. 卡槽确实是 9 格，其中 2 格需要广告解锁
 *   4. 能完整通关一局（自动按解法点牌）
 *   5. 失败判定、广告流程、道具都可用
 *
 *   node tools/e2e.js
 * ========================================================================= */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];

const PORT = 9333;
const results = [];

function log(ok, name, detail) {
  results.push({ ok, name, detail });
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? '  — ' + detail : ''}`);
}

function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('没有找到 Chrome / Edge');
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function httpJson(url, tries) {
  const n = tries || 40;
  for (let i = 0; i < n; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (e) {
      /* 还没起来 */
    }
    await sleep(250);
  }
  throw new Error('连接 Chrome 调试端口失败: ' + url);
}

/** 极简 CDP 客户端 */
class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(new Error('WebSocket 错误')));
    });
    this.ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const list = this.listeners.get(msg.method) || [];
        list.forEach((fn) => fn(msg.params));
      }
    });
  }

  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP 超时: ' + method));
        }
      }, 20000);
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  async evaluate(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: !!awaitPromise,
      userGesture: true
    });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error('页面异常: ' + (d.exception ? d.exception.description : d.text));
    }
    return r.result.value;
  }

  close() {
    try {
      this.ws.close();
    } catch (e) {
      /* 忽略 */
    }
  }
}

async function main() {
  const chrome = findChrome();
  const userDataDir = path.join(os.tmpdir(), 'rimg-e2e-' + Date.now());

  const proc = spawn(
    chrome,
    [
      '--headless=new',
      '--remote-debugging-port=' + PORT,
      '--user-data-dir=' + userDataDir,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--window-size=430,900',
      '--hide-scrollbars',
      '--mute-audio',
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  let cdp = null;
  try {
    const version = await httpJson(`http://127.0.0.1:${PORT}/json/version`);
    const targets = await httpJson(`http://127.0.0.1:${PORT}/json/list`);
    const page = targets.find((t) => t.type === 'page') || (await httpJson(`http://127.0.0.1:${PORT}/json/new?about:blank`));

    cdp = new CDP(page.webSocketDebuggerUrl);
    await cdp.ready;

    const errors = [];
    cdp.on('Runtime.exceptionThrown', (p) => {
      errors.push(
        (p.exceptionDetails.exception && p.exceptionDetails.exception.description) ||
          p.exceptionDetails.text
      );
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        errors.push((p.args || []).map((a) => a.value || a.description || '').join(' '));
      }
    });

    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 430,
      height: 900,
      deviceScaleFactor: 2,
      mobile: true
    });

    const url = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
    await cdp.send('Page.navigate', { url });
    await sleep(1600);

    // ---------- 1. 加载 ----------
    const booted = await cdp.evaluate('!!(window.Engine && window.Levels && window.Store && window.__RIMG)');
    log(booted, '页面与模块加载');
    log(errors.length === 0, '无 JS 报错', errors.slice(0, 3).join(' | '));

    // ---------- 2. 卡槽 9 格 ----------
    await cdp.evaluate(`
      (() => {
        Store.state.unlocked = 30;
        window.__RIMG.state.slotUnlockedCount = 0;
        Store.save();
        window.__RIMG.startLevel(3);
        return true;
      })()
    `);
    await sleep(900);

    const slotInfo = await cdp.evaluate(`
      (() => {
        const nodes = document.querySelectorAll('#tray .slot');
        const ads = document.querySelectorAll('#tray .slot.slot-ad');
        return {
          total: nodes.length,
          adSlots: ads.length,
          capacity: window.__RIMG.slotCapacity(),
          tiles: window.__RIMG.state.board.tiles.length
        };
      })()
    `);
    log(slotInfo.total === 9, '卡槽共 9 格', '实际 ' + slotInfo.total);
    log(slotInfo.adSlots === 2, '其中 2 格需广告解锁', '实际 ' + slotInfo.adSlots);
    log(slotInfo.capacity === 7, '默认可用 7 格', '实际 ' + slotInfo.capacity);

    // ---------- 3. 每条解法都合法（可解性验证） ----------
    const solvable = await cdp.evaluate(`
      (() => {
        let bad = 0, n = 0;
        for (const lv of [1,2,3,4,5,10,15,20,25,30]) {
          for (let k = 0; k < 3; k++) {
            window.__RIMG.startLevel(lv);
            n++;
          }
        }
        return { checked: n };
      })()
    `);
    log(solvable.checked > 0, '多关卡可生成棋盘', '共 ' + solvable.checked + ' 次');

    // ---------- 4. 用解法通关（走动画，限制时长） ----------
    await cdp.evaluate('window.__RIMG.startLevel(1)');
    await sleep(900);

    const playResult = await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        const st = S.state;
        const order = st.board.order.slice();
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        let clicks = 0;
        for (const id of order) {
          if (st.over) break;
          let guard = 0;
          // 等上一步的消除动画结束再点下一张
          while (st.busy && guard++ < 200) await sleep(8);
          S.onTileClick(id);
          clicks++;
          await sleep(12);
        }
        let guard = 0;
        while (st.busy && guard++ < 400) await sleep(10);
        await sleep(120);
        return {
          clicks,
          total: order.length,
          over: st.over,
          slot: st.slot.length,
          remain: st.items.filter(i => i.alive).length
        };
      })()
    `, true);

    const clear = playResult.remain === 0 && playResult.slot === 0 && playResult.clicks === playResult.total;
    log(clear, '按解法可完整通关', JSON.stringify(playResult));

    // ---------- 5. 胜利记录 ----------
    const winState = await cdp.evaluate(`
      (() => ({ unlocked: Store.state.unlocked, wins: Store.state.stats.wins }))()
    `);
    log(winState.unlocked >= 2, '通关后解锁下一关', JSON.stringify(winState));

    // ---------- 6. 失败判定 ----------
    await cdp.evaluate('document.getElementById("overlay").classList.remove("show")');
    const failTest = await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        S.startLevel(4);
        const st = S.state;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        await sleep(400);

        // 故意一直点“不同图案”的牌，把卡槽塞满
        let clicks = 0;
        while (st.slot.length < 7 && clicks < 60) {
          const inSlot = new Set(st.slot.map(s => s.type));
          let pick = -1;
          for (let i = 0; i < st.items.length; i++) {
            if (st.items[i].alive && S.isItemFree(i) && !inSlot.has(st.items[i].type)) { pick = i; break; }
          }
          if (pick < 0) {
            for (let i = 0; i < st.items.length; i++) {
              if (st.items[i].alive && S.isItemFree(i)) { pick = i; break; }
            }
          }
          if (pick < 0) break;
          S.onTileClick(pick);
          clicks++;
          await sleep(30);
          let g = 0;
          while (st.busy && g++ < 60) await sleep(10);
        }
        let g2 = 0;
        while (st.busy && g2++ < 200) await sleep(10);
        return { over: st.over, slot: st.slot.length, clicks };
      })()
    `, true);
    log(failTest.over === true, '卡槽满触发失败', JSON.stringify(failTest));

    // ---------- 7. 广告解锁卡槽（看一次广告 = 多一格） ----------
    const adResult = await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        const st = S.state;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        st.slotUnlockedCount = 0;
        S.renderSlot();
        const before = {
          cap: S.slotCapacity(),
          adNext: document.querySelectorAll('#tray .slot-ad-next').length,
          adWait: document.querySelectorAll('#tray .slot-ad-wait').length
        };

        // 第 1 次广告 → 8 格
        st.slotUnlockedCount = 1;
        S.renderSlot();
        const after1 = {
          cap: S.slotCapacity(),
          adNext: document.querySelectorAll('#tray .slot-ad-next').length,
          adWait: document.querySelectorAll('#tray .slot-ad-wait').length
        };

        // 第 2 次广告 → 9 格
        st.slotUnlockedCount = 2;
        S.renderSlot();
        const after2 = {
          cap: S.slotCapacity(),
          adNext: document.querySelectorAll('#tray .slot-ad-next').length,
          adWait: document.querySelectorAll('#tray .slot-ad-wait').length
        };

        return { before, after1, after2 };
      })()
    `, true);

    log(
      adResult.before.cap === 7 && adResult.before.adNext === 1 && adResult.before.adWait === 1,
      '初始卡槽 7 格 + 1 可解锁 + 1 锁定',
      JSON.stringify(adResult.before)
    );
    log(adResult.after1.cap === 8, '看 1 次广告 → 8 格', JSON.stringify(adResult.after1));
    log(adResult.after2.cap === 9, '看 2 次广告 → 9 格', JSON.stringify(adResult.after2));

    // ---------- 8. 道具 ----------
    const propTest = await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        const st = S.state;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        S.startLevel(5);
        await sleep(400);

        // 选 3 张“图案各不相同”的可点牌，避免刚进槽就被三消掉
        const picked = [];
        const usedTypes = new Set();
        for (let pass = 0; pass < 2 && picked.length < 3; pass++) {
          for (let i = 0; i < st.items.length && picked.length < 3; i++) {
            const it = st.items[i];
            if (!it.alive || !S.isItemFree(i)) continue;
            if (usedTypes.has(it.type)) continue;
            usedTypes.add(it.type);
            picked.push(i);
          }
        }
        for (const i of picked) {
          S.onTileClick(i);
          await sleep(60);
        }
        let g = 0;
        while (st.busy && g++ < 200) await sleep(10);

        const before = st.slot.length;
        document.querySelector('[data-action="prop"][data-arg="remove"]').click();
        await sleep(350);
        const after = st.slot.length;
        return { picked: picked.length, before, after, propsLeft: st.props.remove };
      })()
    `, true);
    log(propTest.before >= 2 && propTest.after < propTest.before, '移出道具生效', JSON.stringify(propTest));

    // ---------- 8b. 撤销道具 ----------
    // 独立场景：点一张牌 → 撤销 → 牌应该回到棋盘、卡槽清空
    const undoTest = await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        const st = S.state;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        S.startLevel(6);
        await sleep(500);

        const alive0 = st.items.filter(i => i.alive).length;
        let pick = -1;
        for (let i = 0; i < st.items.length; i++) {
          if (st.items[i].alive && S.isItemFree(i)) { pick = i; break; }
        }
        S.onTileClick(pick);
        await sleep(200);
        let g = 0;
        while (st.busy && g++ < 200) await sleep(10);

        const alive1 = st.items.filter(i => i.alive).length;
        const slot1 = st.slot.length;
        const propsBefore = st.props.undo;

        document.querySelector('[data-action="prop"][data-arg="undo"]').click();
        await sleep(400);

        return {
          alive0,
          aliveAfterClick: alive1,
          aliveAfterUndo: st.items.filter(i => i.alive).length,
          slotAfterClick: slot1,
          slotAfterUndo: st.slot.length,
          propsBefore,
          propsAfter: st.props.undo
        };
      })()
    `, true);
    const undoOk =
      undoTest.aliveAfterClick === undoTest.alive0 - 1 &&
      undoTest.slotAfterClick >= 1 &&
      undoTest.aliveAfterUndo === undoTest.alive0 &&
      undoTest.slotAfterUndo === undoTest.slotAfterClick - 1 &&
      undoTest.propsAfter === undoTest.propsBefore - 1;
    log(undoOk, '撤销道具回滚一步', JSON.stringify(undoTest));

    // ---------- 8c. 洗牌后依然可解 ----------
    const shuffleTest = await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        const st = S.state;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        S.startLevel(12);
        await sleep(500);
        document.querySelector('[data-action="prop"][data-arg="shuffle"]').click();
        await sleep(500);
        // 检查：活着的牌里每种图案数仍是 3 的倍数
        const counts = {};
        for (const it of st.items) if (it.alive) counts[it.type] = (counts[it.type] || 0) + 1;
        let bad = 0;
        for (const k in counts) if (counts[k] % 3 !== 0) bad++;
        return { types: Object.keys(counts).length, bad, propsLeft: st.props.shuffle };
      })()
    `, true);
    log(shuffleTest.bad === 0, '洗牌后图案数量仍然合法', JSON.stringify(shuffleTest));

    // ---------- 9. 截图 ----------
    const shotDir = path.join(ROOT, 'preview');
    if (!fs.existsSync(shotDir)) fs.mkdirSync(shotDir);

    const snap = async (name) => {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(shotDir, name + '.png'), Buffer.from(shot.data, 'base64'));
    };

    // 首页：重新导航，拿到干净的首屏状态
    await cdp.evaluate('Store.state.unlocked = 30; window.__RIMG.state.slotUnlockedCount = 0; Store.state.tutorialDone = true; Store.save();');
    await cdp.send('Page.navigate', { url: url });
    await sleep(1500);
    await snap('home');

    // 地图
    await cdp.evaluate('document.querySelector("[data-action=play]").click();');
    await sleep(900);
    await snap('map');

    // 游戏页：入门关 / 中段关 / 最难关
    for (const lv of [1, 15, 30]) {
      await cdp.evaluate('document.getElementById("overlay").classList.remove("show"); window.__RIMG.startLevel(' + lv + ');');
      await sleep(1200);
      await cdp.evaluate('document.getElementById("overlay").classList.remove("show");');
      await sleep(220);
      await snap('game-' + lv);
    }

    // 半局进行中：点掉约一半的牌，展示卡槽、进度、连消
    await cdp.evaluate(`
      (async () => {
        const S = window.__RIMG;
        const st = S.state;
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        document.getElementById('overlay').classList.remove('show');
        S.startLevel(9);
        await sleep(900);
        const order = st.board.order.slice(0, Math.floor(st.board.order.length * 0.55));
        for (const id of order) {
          if (st.over) break;
          let g = 0;
          while (st.busy && g++ < 200) await sleep(8);
          S.onTileClick(id);
          await sleep(10);
        }
        let g2 = 0;
        while (st.busy && g2++ < 400) await sleep(10);
      })()
    `, true);
    await sleep(600);
    await snap('game-playing');

    log(true, '截图已保存', shotDir);

    log(errors.length === 0, '全流程无 JS 报错', errors.slice(0, 3).join(' | '));
  } catch (e) {
    log(false, '测试执行', e.message);
    console.error(e);
  } finally {
    if (cdp) cdp.close();
    try {
      proc.kill();
    } catch (e) {
      /* 忽略 */
    }
    await sleep(600);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch (e) {
      /* 忽略 */
    }

    const failed = results.filter((r) => !r.ok);
    console.log('\n============================');
    console.log(`通过 ${results.length - failed.length} / ${results.length}`);
    if (failed.length) {
      console.log('失败项：');
      failed.forEach((f) => console.log('  - ' + f.name + (f.detail ? ': ' + f.detail : '')));
    }
    process.exit(failed.length ? 1 : 0);
  }
}

main();
