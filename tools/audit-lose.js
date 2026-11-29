/* =========================================================================
 * 失败弹窗的卡槽状态自查
 *   覆盖三种情形：
 *     7 格（未扩容）→ 提示"看广告 +1 格（7 → 8）"
 *     8 格（扩了一次）→ 提示"看广告 +1 格（8 → 9）"
 *     9 格（已满配）→ 不再提示扩容，改为禁用态 / 道具补充
 *   node tools/audit-lose.js
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9999;
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8000';

const results = [];
const log = (ok, name, detail) => {
  results.push({ ok, name, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? '  — ' + detail : ''}`);
};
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

(async () => {
  const dd = path.join(os.tmpdir(), 'rimg-lose-' + Date.now());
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

  const errors = [];
  c.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });

  await c.send('Page.navigate', { url: BASE + '/' });
  await sleep(1800);

  /** 制造一次失败，并读出弹窗内容 */
  const triggerLose = async (unlockedCount) => {
    return c.ev(`
      (async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        Store.reset();
        Store.state.tutorialDone = true;
        Store.state.unlocked = 30;
        Store.save();
        await sleep(120);
        const S = window.__RIMG, st = S.state;
        S.startLevel(12);
        await sleep(900);

        // 设定卡槽已解锁格数，再填满
        st.slotUnlockedCount = ${unlockedCount};
        S.renderSlot();
        S.updateHud();
        const cap = S.slotCapacity();

        // 塞满全部可用格（选不重复图案，避免自动消除）
        let n = 0;
        const used = new Set(st.slot.map(s => s.type));
        for (let pass = 0; pass < 4 && n < cap; pass++) {
          for (let i = 0; i < st.items.length && n < cap; i++) {
            const it = st.items[i];
            if (!it.alive || !S.isItemFree(i) || used.has(it.type)) continue;
            used.add(it.type);
            S.onTileClick(i);
            n++;
            await sleep(45);
            let g = 0; while (st.busy && g++ < 120) await sleep(10);
          }
        }
        let g2 = 0;
        while (st.busy && g2++ < 300) await sleep(10);
        await sleep(200);

        // 确保进入失败态（塞满过程中可能被自动消除打断）
        if (!st.over) {
          st.slot.length = cap;   // 强制占满
          st.over = false;
          S.loseLevel('卡槽满了');
          await sleep(400);
        }

        const ov = document.getElementById('overlay');
        const sheet = ov.querySelector('.sheet');
        const btns = sheet ? [...sheet.querySelectorAll('[data-action]')] : [];
        return {
          cap: cap,
          slotLen: st.slot.length,
          over: st.over,
          shown: ov.classList.contains('show'),
          text: sheet ? sheet.textContent.replace(/\\s+/g, ' ').trim() : '',
          actions: btns.map(b => ({
            act: b.getAttribute('data-action'),
            text: b.textContent.replace(/\\s+/g, ' ').trim(),
            disabled: b.hasAttribute('disabled')
          })),
          propsLeft: st.props.undo + st.props.remove + st.props.shuffle + st.props.hint
        };
      })()
    `, true);
  };

  /* ---------- 7 格：应提示 7 → 8 ---------- */
  const r7 = await triggerLose(0);
  log(r7.over && r7.shown, '7 格：能触发失败弹窗', JSON.stringify({ cap: r7.cap, over: r7.over }));
  const btn7 = (r7.actions || []).find((a) => a.act === 'lose-slot-ad');
  log(!!btn7 && /7.*→.*8/.test(btn7.text), '7 格：提示「看广告 +1 格卡槽（7 → 8）」',
    btn7 ? btn7.text : '未找到按钮');

  /* ---------- 8 格：应提示 8 → 9 ---------- */
  const r8 = await triggerLose(1);
  const btn8 = (r8.actions || []).find((a) => a.act === 'lose-slot-ad');
  log(r8.cap === 8, '8 格：容量正确', 'cap=' + r8.cap);
  log(!!btn8 && /8.*→.*9/.test(btn8.text), '8 格：提示「看广告 +1 格卡槽（8 → 9）」',
    btn8 ? btn8.text : '未找到按钮');

  /* ---------- 9 格：不应再提示扩容 ---------- */
  const r9 = await triggerLose(2);
  log(r9.cap === 9, '9 格：容量正确', 'cap=' + r9.cap);
  const btn9 = (r9.actions || []).find((a) => a.act === 'lose-slot-ad');
  const hasExtendText = /看广告.*格卡槽|看广告.*\+1 格/.test(r9.text);

  log(!hasExtendText, '9 格：不再出现「看广告扩容」字样', r9.text.slice(0, 90));
  log(!!btn9 && btn9.disabled, '9 格：扩容按钮为禁用态',
    btn9 ? JSON.stringify(btn9) : '未找到');

  /* ---------- 9 格 + 道具用完：应给道具补充 ---------- */
  const r9b = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const S = window.__RIMG, st = S.state;
      // 接上一轮的失败状态，把道具清零后重新弹出失败弹窗
      st.props.undo = 0; st.props.remove = 0; st.props.shuffle = 0; st.props.hint = 0;
      S.renderProps();
      st.over = false;
      S.loseLevel('卡槽满了');
      await sleep(400);
      const sheet = document.querySelector('#overlay .sheet');
      const btns = sheet ? [...sheet.querySelectorAll('[data-action]')] : [];
      return {
        text: sheet ? sheet.textContent.replace(/\\s+/g, ' ').trim() : '',
        actions: btns.map(b => ({ act: b.getAttribute('data-action'), text: b.textContent.trim() }))
      };
    })()
  `, true);
  const propBtn = (r9b.actions || []).find((a) => a.act === 'lose-prop-ad');
  log(!!propBtn, '9 格且道具耗尽：提供「看广告补充道具」', propBtn ? propBtn.text : JSON.stringify(r9b.actions));

  /* ---------- 提示文案随状态变化 ---------- */
  log(/最大 9 格/.test(r9.text), '9 格：小提示说明已是最大格数', (r9.text.match(/小提示：[^。]*/) || [''])[0]);

  await c.ev('document.getElementById("overlay").classList.remove("show")');
  await sleep(200);

  const shotDir = path.join(ROOT, 'preview');
  const snap = async (n) => {
    const s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(shotDir, n + '.png'), Buffer.from(s.data, 'base64'));
  };

  // 补两张对比图
  await triggerLose(0);
  await sleep(300);
  await snap('lose-slot7');
  await triggerLose(2);
  await sleep(300);
  await snap('lose-slot9');

  log(errors.length === 0, '全流程无 JS 异常', errors.slice(0, 2).join(' | '));

  c.ws.close();
  proc.kill();
  await sleep(600);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) failed.forEach((f) => console.log('  ✗ ' + f.name + (f.detail ? ': ' + f.detail : '')));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
