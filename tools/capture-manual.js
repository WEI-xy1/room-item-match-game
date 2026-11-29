/* 为软著说明书抓取全套功能截图
 *   node tools/capture-manual.js          # 全部
 *   node tools/capture-manual.js 13 14    # 只抓指定编号
 * 输出到 preview/manual/
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9933;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';
const OUT = path.join(ROOT, 'preview', 'manual');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(u) {
    this.ws = new WebSocket(u);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', () => res());
      this.ws.addEventListener('error', () => rej(new Error('ws')));
    });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); }
      }, 25000);
    });
  }
  async ev(expr, awaitPromise) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: !!awaitPromise, userGesture: true
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

const only = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const want = (n) => !only.length || only.indexOf(n) >= 0;

async function main() {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  const dd = path.join(os.tmpdir(), 'rimg-manual-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--window-size=430,900', '--hide-scrollbars', '--mute-audio', 'about:blank'],
    { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await r.json();
      page = list.find((t) => t.type === 'page');
      if (page) break;
    } catch (e) { /* 等待 */ }
    await sleep(300);
  }
  if (!page) throw new Error('Chrome 未就绪');

  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });

  const snap = async (name) => {
    const s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(s.data, 'base64'));
    console.log('  saved ' + name + '.png');
  };

  const closeOv = async () => {
    await c.ev("document.getElementById('overlay').classList.remove('show'); document.getElementById('overlay').innerHTML=''");
    await sleep(250);
  };

  /** 写入指定存档并重新加载 */
  const setup = async (stars, unlocked) => {
    await c.ev(
      'Store.reset(); Store.state.tutorialDone = true; Store.state.stars = ' +
        JSON.stringify(stars) + '; Store.state.unlocked = ' + unlocked + '; Store.save();'
    );
    await c.ev('location.reload()');
    await sleep(1800);
  };

  try {
    await c.send('Page.navigate', { url: BASE + '/' });
    await sleep(1800);

    /* ==================== 1~12：基础流程 ==================== */
    if (want(1) || want(2) || want(3) || want(4) || want(5) || want(6) ||
        want(7) || want(8) || want(9) || want(10) || want(11) || want(12)) {
      await setup({}, 1);

      if (want(1)) await snap('01-home');

      // 教程弹窗
      if (want(2)) {
        await c.ev("document.querySelector('[data-action=howto]').click()");
        await sleep(650);
        await snap('02-tutorial');
        await closeOv();
      }

      // 地图（全新）
      if (want(3)) {
        await c.ev("document.querySelector('[data-action=play]').click()");
        await sleep(800);
        await snap('03-map-fresh');
      }

      // 第 1 关
      if (want(4) || want(5) || want(6) || want(7) || want(8) || want(9)) {
        await c.ev('window.__RIMG.startLevel(1)');
        await sleep(1200);

        if (want(4)) await snap('04-game-level1');

        // 玩到一半
        await c.ev(`
          (async () => {
            const S = window.__RIMG, st = S.state;
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const order = st.board.order.slice(0, Math.floor(st.board.order.length * 0.45));
            for (const id of order) {
              if (st.over) break;
              let g = 0; while (st.busy && g++ < 200) await sleep(8);
              S.onTileClick(id); await sleep(16);
            }
            let g2 = 0; while (st.busy && g2++ < 300) await sleep(10);
          })()
        `, true);
        await sleep(450);
        if (want(5)) await snap('05-game-playing');

        // 卡槽告急
        await c.ev(`
          (async () => {
            const S = window.__RIMG, st = S.state;
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const used = new Set(st.slot.map(s => s.type));
            let n = st.slot.length;
            for (let pass = 0; pass < 3 && n < 6; pass++) {
              for (let i = 0; i < st.items.length && n < 6; i++) {
                const it = st.items[i];
                if (!it.alive || !S.isItemFree(i) || used.has(it.type)) continue;
                used.add(it.type); S.onTileClick(i); n++; await sleep(70);
              }
            }
            let g = 0; while (st.busy && g++ < 300) await sleep(10);
          })()
        `, true);
        await sleep(400);
        if (want(6)) await snap('06-slot-warning');

        // 卡槽广告解锁弹窗
        if (want(7)) {
          await c.ev("const b=document.querySelectorAll('#tray .slot-ad-next')[0]; if(b) b.click();");
          await sleep(550);
          await snap('07-slot-ad-offer');
          await closeOv();
        }

        // 道具广告
        if (want(8) || want(9)) {
          await c.ev(`
            (async () => {
              const S = window.__RIMG;
              S.state.props.hint = 0;
              const b = document.querySelector('[data-action="prop"][data-arg="hint"]');
              if (b) b.click();
              await new Promise(r => setTimeout(r, 450));
            })()
          `, true);
          await sleep(350);
          if (want(8)) await snap('08-prop-ad');

          await c.ev(`
            (async () => {
              const b = document.querySelector('[data-action="prop-ad"]');
              if (b) b.click();
              await new Promise(r => setTimeout(r, 1000));
            })()
          `, true);
          await sleep(500);
          if (want(9)) await snap('09-ad-playing');
          await sleep(5400);
          await closeOv();
        }
      }

      // 胜利结算
      if (want(10)) {
        await c.ev(`
          (() => {
            const S = window.__RIMG;
            Store.state.stars[1] = 3; Store.state.stars[2] = 3;
            Store.state.unlocked = 4; Store.save();
            S.state.maxCombo = 4;
            S.state.startedAt = Date.now() - 96000;
            S.winLevel();
          })()
        `);
        await sleep(950);
        await snap('10-win');
        await closeOv();
      }

      // 失败结算
      if (want(11)) {
        await c.ev('window.__RIMG.startLevel(4)');
        await sleep(1000);
        await c.ev(`
          (async () => {
            const S = window.__RIMG, st = S.state;
            const sleep = ms => new Promise(r => setTimeout(r, ms));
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
              S.onTileClick(pick); clicks++;
              await sleep(45);
              let g = 0; while (st.busy && g++ < 60) await sleep(10);
            }
            let g2 = 0; while (st.busy && g2++ < 200) await sleep(10);
          })()
        `, true);
        await sleep(750);
        await snap('11-lose');
        await closeOv();
      }

      // 有进度的地图
      if (want(12)) {
        await c.ev(`
          (() => {
            Store.state.unlocked = 7;
            Store.state.stars = {1:3,2:2,3:3,4:1,5:2,6:3};
            Store.save();
            window.__RIMG.renderMap();
            document.querySelectorAll('.screen').forEach(e=>e.classList.remove('active'));
            document.getElementById('screen-map').classList.add('active');
          })()
        `);
        await sleep(700);
        await snap('12-map-progress');
      }
    }

    /* ==================== 13~15：3D 房间 ==================== */
    if (want(13) || want(14) || want(15)) {
      await setup({ 1: 3, 2: 2, 3: 3, 4: 1, 5: 2, 6: 3 }, 7);
      await c.ev("document.querySelector('[data-action=play]').click()");
      await sleep(750);

      if (want(13)) {
        await c.ev("document.querySelectorAll('.room-entry')[0].click()");
        await sleep(950);
        await snap('13-room3d-full');
        await closeOv();
      }

      if (want(14)) {
        // 客厅（13–15）尚未开始，家具全灰
        await c.ev("document.querySelectorAll('.room-entry')[4].click()");
        await sleep(950);
        await snap('14-room3d-partial');
        await closeOv();
      }

      if (want(15)) {
        await c.ev("document.querySelectorAll('.room-entry')[0].click()");
        await sleep(850);
        // 新渲染器靠重算投影，直接用拖拽事件旋转
        await c.ev(`
          (async () => {
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const stage = document.querySelector('.r3-stage');
            if (!stage) return;
            const r = stage.getBoundingClientRect();
            const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
            stage.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, bubbles: true, pointerId: 1 }));
            for (let i = 1; i <= 8; i++) {
              window.dispatchEvent(new PointerEvent('pointermove', { clientX: cx + i * 18, clientY: cy, bubbles: true, pointerId: 1 }));
              await sleep(40);
            }
            window.dispatchEvent(new PointerEvent('pointerup', { clientX: cx + 144, clientY: cy, bubbles: true, pointerId: 1 }));
            await sleep(260);
          })()
        `, true);
        await sleep(500);
        await snap('15-room3d-rotated');
        await closeOv();
      }
    }

    /* ==================== 13b：三个房间的 3D 展示（说明书配图） ==================== */
    if (want(20) || want(21) || want(22)) {
      await setup({ 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3, 8: 3, 9: 3 }, 10);
      await c.ev("document.querySelector('[data-action=play]').click()");
      await sleep(750);

      if (want(20)) {
        // 卧室（已全部完成）
        await c.ev("document.querySelectorAll('.room-entry')[0].click()");
        await sleep(950);
        await snap('20-room-bedroom');
        await closeOv();
      }
      if (want(21)) {
        // 客厅（已全部完成）
        await c.ev("document.querySelectorAll('.room-entry')[4].click()");
        await sleep(950);
        await snap('21-room-living');
        await closeOv();
      }
      if (want(22)) {
        // 儿童房（已全部完成）
        await c.ev("document.querySelectorAll('.room-entry')[7].click()");
        await sleep(950);
        await snap('22-room-kids');
        await closeOv();
      }
    }

    /* ==================== 16~19：设置 / 关于 / 协议 ==================== */
    if (want(16) || want(17) || want(18) || want(19)) {
      await setup({ 1: 3, 2: 2 }, 3);
      await c.ev(`
        (() => {
          document.querySelectorAll('.screen').forEach(e=>e.classList.remove('active'));
          document.getElementById('screen-home').classList.add('active');
          document.querySelector('[data-action=settings]').click();
        })()
      `);
      await sleep(650);

      if (want(16)) await snap('16-settings');

      if (want(17)) {
        await c.ev("document.querySelector('[data-action=about]').click()");
        await sleep(650);
        await snap('17-about');
      }

      if (want(18) || want(19)) {
        await c.ev("const b=document.querySelector('[data-action=back-settings]'); if(b) b.click();");
        await sleep(450);
        await c.ev("document.querySelector('[data-action=terms]').click()");
        await sleep(700);
        if (want(18)) await snap('18-terms');

        if (want(19)) {
          await c.ev(`
            (() => {
              const body = document.querySelector('.terms-body');
              if (body) {
                const h4s = [...body.querySelectorAll('h4')];
                const ai = h4s.find(h => /AI/.test(h.textContent));
                if (ai) body.scrollTop = ai.offsetTop - 8;
              }
            })()
          `);
          await sleep(500);
          await snap('19-terms-ai');
        }
      }
    }

    console.log('\n截图完成 → ' + OUT);
  } finally {
    c.ws.close();
    proc.kill();
    await sleep(600);
    try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
