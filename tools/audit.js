/* =========================================================================
 * 需求自查：逐条核对用户提出的三项要求
 *   node tools/audit.js
 * ========================================================================= */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9944;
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
  const dd = path.join(os.tmpdir(), 'rimg-audit-' + Date.now());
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
    } catch (e) {}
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

  const shot = async (name) => {
    const s = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ROOT, 'preview', name + '.png'), Buffer.from(s.data, 'base64'));
  };

  console.log('\n========== 需求一：3D 房间展示 ==========');

  // 1.1 三关全通后自动弹出 3D
  const auto3d = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      Store.reset(); Store.state.tutorialDone = true;
      Store.state.stars = {1: 3, 2: 2};   // 前两关已过
      Store.state.unlocked = 4;
      Store.save();
      // 不 reload（会断开 CDP 上下文），直接按新存档重开
      window.__RIMG.startLevel(3);        // 第 3 关（本房间最后一关）
      await sleep(700);
      const S = window.__RIMG;
      Store.state.stars[3] = 3; Store.state.unlocked = 5; Store.save();
      S.state.maxCombo = 3;
      S.state.startedAt = Date.now() - 80000;
      S.winLevel();
      await sleep(800);
      const sheet = document.querySelector('#overlay .sheet');
      return {
        shown: document.getElementById('overlay').classList.contains('show'),
        isRoomComplete: !!document.querySelector('.room-complete'),
        hasStage: !!document.querySelector('.r3-stage'),
        groupsOn: document.querySelectorAll('.r3-node.furn.on').length,
        groupsOff: document.querySelectorAll('.r3-node.furn.off').length,
        piecesOn: document.querySelectorAll('.puzzle-piece.on').length,
        badge: document.querySelector('.rc-badge') ? document.querySelector('.rc-badge').textContent.trim() : null,
        hasStars: document.querySelectorAll('.rc-stars .on').length
      };
    })()
  `, true);
  log(auto3d.isRoomComplete, '三关全通 → 自动弹出 3D 房间', JSON.stringify(auto3d));
  log(auto3d.groupsOn === 3, '房间三件家具全部点亮', 'on=' + auto3d.groupsOn);
  log(auto3d.piecesOn === 3, '拼图三块全部点亮', 'piecesOn=' + auto3d.piecesOn);
  await shot('audit-room-complete');

  // 1.2 可手动旋转
  const rotate = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const stage0 = document.querySelector('.r3-stage');
      if (!stage0) return { ok: false, why: 'no stage' };

      // 用 SVG 内容指纹判断是否真的重绘（旋转会改变投影）
      const sig = () => {
        const svg = document.querySelector('.r3-canvas');
        return svg ? svg.innerHTML.length + ':' + svg.innerHTML.slice(0, 120) : '';
      };
      const before = sig();

      const r = stage0.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;

      stage0.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, bubbles: true, pointerId: 1 }));
      for (let i = 1; i <= 8; i++) {
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: cx + i * 16, clientY: cy, bubbles: true, pointerId: 1 }));
        await sleep(40);
      }
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: cx + 128, clientY: cy, bubbles: true, pointerId: 1 }));
      await sleep(300);

      const after = sig();
      return { ok: true, changed: before !== after, blen: before.length, alen: after.length };
    })()
  `, true);
  log(rotate.ok && rotate.changed, '支持手动旋转查看', '重绘前后指纹不同=' + rotate.changed);
  await shot('audit-room-rotated');

  // 1.3 地图上有点击入口
  await c.ev("document.getElementById('overlay').classList.remove('show'); document.getElementById('overlay').innerHTML=''");
  await sleep(250);
  const entry = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelectorAll('.screen').forEach(e=>e.classList.remove('active'));
      document.getElementById('screen-map').classList.add('active');
      window.__RIMG.renderMap();
      await sleep(300);
      const rows = [...document.querySelectorAll('.room-entry')];
      const first = rows[0];
      const info = {
        count: rows.length,
        firstTitle: first ? first.querySelector('.re-title').textContent.trim() : null,
        firstGo: first ? first.querySelector('.re-go').textContent.trim() : null,
        pipsOn: first ? first.querySelectorAll('.re-pip.on').length : -1,
        lockedCount: document.querySelectorAll('.room-entry.locked').length
      };
      // 点击进入
      if (first) first.click();
      await sleep(600);
      info.openedOnClick = !!document.querySelector('.r3-stage');
      return info;
    })()
  `, true);
  log(entry.count === 10 && entry.openedOnClick, '地图有房间入口且可点击查看', JSON.stringify(entry));
  log(entry.pipsOn === 3 && /已完成/.test(entry.firstTitle || ''), '入口显示房间进度与完成态', JSON.stringify(entry));
  await shot('audit-map-room-entry');

  // 1.4 未解锁灰色
  const gray = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.getElementById('overlay').classList.remove('show');
      document.getElementById('overlay').innerHTML = '';
      // 打开第 2 个房间（4-6 关，未通关）
      const rows = [...document.querySelectorAll('.room-entry')];
      const target = rows[1];
      if (!target || target.disabled) {
        // 若未解锁，先解锁
        Store.state.unlocked = 30; Store.save();
        window.__RIMG.renderMap();
        await sleep(200);
      }
      const t2 = [...document.querySelectorAll('.room-entry')][1];
      t2.click();
      await sleep(600);
      const offs = [...document.querySelectorAll('.r3-node.furn.off')];
      const items = offs.map(g => {
        const cs = getComputedStyle(g);
        return { filter: cs.filter, opacity: cs.opacity };
      });
      const ons = document.querySelectorAll('.r3-node.furn.on');
      return {
        offCount: offs.length,
        onCount: ons.length,
        firstFilterHasGrayscale: items.length ? items[0].filter.indexOf('grayscale') >= 0 : false,
        firstOpacity: items.length ? items[0].opacity : null
      };
    })()
  `, true);
  log(gray.offCount === 3 && gray.firstFilterHasGrayscale, '未解锁家具灰色展示',
    JSON.stringify(gray));
  await shot('audit-room-gray');

  console.log('\n========== 需求二：AI 标识与协议 ==========');

  await c.ev("document.getElementById('overlay').classList.remove('show'); document.getElementById('overlay').innerHTML=''");
  await sleep(200);

  const aiText = '本游戏部分美术素材由 AI 辅助生成，已做人工审核与修改。';
  const settings = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelectorAll('.screen').forEach(e=>e.classList.remove('active'));
      document.getElementById('screen-home').classList.add('active');
      document.querySelector('[data-action=settings]').click();
      await sleep(500);
      const t = document.getElementById('overlay').textContent.replace(/\\s+/g, '');
      return { text: t, hasExact: t.indexOf('本游戏部分美术素材由AI辅助生成，已做人工审核与修改。') >= 0 };
    })()
  `, true);
  log(settings.hasExact, '设置页含指定 AI 说明原文', aiText);

  const about = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('[data-action=about]').click();
      await sleep(500);
      const t = document.getElementById('overlay').textContent.replace(/\\s+/g, '');
      return {
        hasExact: t.indexOf('本游戏部分美术素材由AI辅助生成，已做人工审核与修改。') >= 0,
        hasBlock: !!document.querySelector('.ai-block')
      };
    })()
  `, true);
  log(about.hasExact && about.hasBlock, '关于页含 AI 素材标识区块', JSON.stringify(about));

  const terms = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const b = document.querySelector('[data-action=back-settings]');
      if (b) b.click();
      await sleep(350);
      document.querySelector('[data-action=terms]').click();
      await sleep(600);
      const body = document.querySelector('.terms-body');
      const t = body ? body.textContent : '';
      const h4 = body ? [...body.querySelectorAll('h4')].map(h => h.textContent.trim()) : [];
      return {
        hasClause: t.indexOf('辅助生成内容说明') >= 0,
        clauseTitle: h4.find(x => x.indexOf('AI') >= 0) || null,
        clauses: h4.length,
        has4_1: t.indexOf('4.1') >= 0 && t.indexOf('人工') >= 0,
        has4_2: t.indexOf('4.2') >= 0 && t.indexOf('标识') >= 0,
        hasLaw: t.indexOf('深度合成管理规定') >= 0,
        has4_5: t.indexOf('4.5') >= 0 && (t.indexOf('侵权') >= 0 || t.indexOf('反馈') >= 0)
      };
    })()
  `, true);
  log(terms.hasClause && terms.clauses >= 10, '用户协议含 AI 使用说明条款',
    terms.clauseTitle + ' / 共 ' + terms.clauses + ' 条');
  log(terms.has4_1 && terms.has4_2 && terms.has4_5, 'AI 条款含审核/标识/反馈分项',
    JSON.stringify(terms));
  await shot('audit-terms-ai');

  console.log('\n========== 需求三：说明书 ==========');
  const docx = path.join(ROOT, 'docs', '房间物品碰碰碰游戏软件-软件说明书.docx');
  const pdf = path.join(ROOT, 'docs', '房间物品碰碰碰游戏软件-软件说明书.pdf');
  const hasDocx = fs.existsSync(docx);
  const hasPdf = fs.existsSync(pdf);
  log(hasDocx, '软件说明书 DOCX 已生成',
    hasDocx ? (Math.round(fs.statSync(docx).size / 1024) + ' KB') : '缺失');
  log(hasPdf, 'PDF 版本已生成',
    hasPdf ? (Math.round(fs.statSync(pdf).size / 1024) + ' KB') : '缺失');

  // 统计图片数
  const shots = fs.readdirSync(path.join(ROOT, 'preview', 'manual')).filter(f => f.endsWith('.png'));
  log(shots.length >= 15, '说明书配套截图数量充足', shots.length + ' 张');

  log(errors.length === 0, '全流程无 JS 异常', errors.slice(0, 2).join(' | '));

  c.ws.close();
  proc.kill();
  await sleep(600);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`需求自查：通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) failed.forEach((f) => console.log('  ✗ ' + f.name + (f.detail ? ': ' + f.detail : '')));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
