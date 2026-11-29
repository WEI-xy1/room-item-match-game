/* 3D 房间 / AI 标识 / 用户协议 验收
 *   node tools/verify-room3d.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9922;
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
  const dd = path.join(os.tmpdir(), 'rimg-r3d-' + Date.now());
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

  log(errors.length === 0, '页面加载无 JS 异常', errors.slice(0, 2).join(' | '));
  log(await c.ev('!!window.Room3D && !!window.Room3D.ROOMS && Object.keys(window.Room3D.ROOMS).length === 10'),
    'Room3D 模块就绪（10 个房间）');

  // ---------- 1. 未通关状态：家具全灰 ----------
  const fresh = await c.ev(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      Store.reset();
      Store.state.unlocked = 3; Store.state.tutorialDone = true;
      Store.state.stars = {};
      Store.save();
      document.querySelectorAll('.screen').forEach(e=>e.classList.remove('active'));
      document.getElementById('screen-map').classList.add('active');
      // 重新渲染地图
      document.querySelector('[data-action="play"]').click();
      await sleep(300);
      const entries = [...document.querySelectorAll('.room-entry')];
      const first = entries[0];
      return {
        entryCount: entries.length,
        firstTitle: first ? first.querySelector('.re-title').textContent.trim() : null,
        pipsOn: first ? first.querySelectorAll('.re-pip.on').length : -1,
        lockedEntries: document.querySelectorAll('.room-entry.locked').length
      };
    })()
  `, true);
  log(fresh.entryCount === 10, '地图上有 10 个房间入口', JSON.stringify(fresh));
  log(fresh.pipsOn === 0, '未通关时房间进度为 0', JSON.stringify(fresh));

  // 打开第一个房间（0/3 状态）
  await c.ev("document.querySelectorAll('.room-entry')[0].click()");
  await sleep(700);
  const r3state0 = await c.ev(`
    (() => {
      const stage = document.querySelector('.r3-stage');
      const furn = [...document.querySelectorAll('.r3-node.furn')];
      return {
        hasStage: !!stage,
        hasCanvas: !!document.querySelector('.r3-canvas'),
        nodes: document.querySelectorAll('.r3-node').length,
        groups: furn.length,
        on: furn.filter(g=>g.classList.contains('on')).length,
        off: furn.filter(g=>g.classList.contains('off')).length,
        pieces: document.querySelectorAll('.puzzle-piece').length,
        piecesOn: document.querySelectorAll('.puzzle-piece.on').length
      };
    })()
  `);
  log(r3state0.hasStage && r3state0.hasCanvas, '3D 场景已渲染', JSON.stringify(r3state0));
  log(r3state0.nodes >= 6, '房间含装饰与家具', '节点数 ' + r3state0.nodes);
  log(r3state0.on === 0 && r3state0.off === 3, '0/3：家具全灰', JSON.stringify({ on: r3state0.on, off: r3state0.off }));
  log(r3state0.pieces === 3 && r3state0.piecesOn === 0, '拼图 3 块均未点亮', JSON.stringify(r3state0));

  await c.send('Page.captureScreenshot', { format: 'png' }).then((s) => {
    fs.writeFileSync(path.join(ROOT, 'preview', 'room3d-0.png'), Buffer.from(s.data, 'base64'));
  });

  // ---------- 2. 通关一关 → 点亮 1 块 ----------
  await c.ev('document.getElementById("overlay").classList.remove("show")');
  await sleep(200);
  await c.ev(`
    (() => {
      Store.state.stars[1] = 3; Store.state.unlocked = 4; Store.save();
      document.getElementById('overlay').innerHTML='';
      document.getElementById('overlay').classList.remove('show');
      document.querySelector('[data-action="play"]').click();
    })()
  `);
  await sleep(400);
  await c.ev("document.querySelectorAll('.room-entry')[0].click()");
  await sleep(700);
  const r3state1 = await c.ev(`
    (() => {
      const furn = [...document.querySelectorAll('.r3-node.furn')];
      return {
        on: furn.filter(g=>g.classList.contains('on')).length,
        off: furn.filter(g=>g.classList.contains('off')).length,
        piecesOn: document.querySelectorAll('.puzzle-piece.on').length,
        furnTypes: furn.map(g => g.getAttribute('data-t')).join(',')
      };
    })()
  `);
  log(r3state1.on === 1 && r3state1.off === 2, '通过 1 关：点亮 1 件家具', JSON.stringify(r3state1));
  log(r3state1.piecesOn === 1, '拼图点亮 1 块', JSON.stringify(r3state1));
  await c.send('Page.captureScreenshot', { format: 'png' }).then((s) => {
    fs.writeFileSync(path.join(ROOT, 'preview', 'room3d-1.png'), Buffer.from(s.data, 'base64'));
  });

  // ---------- 3. 三关全通 → 全部点亮 ----------
  await c.ev('document.getElementById("overlay").classList.remove("show")');
  await sleep(200);
  await c.ev(`
    (() => {
      Store.state.stars[1] = 3; Store.state.stars[2] = 2; Store.state.stars[3] = 3;
      Store.state.unlocked = 5; Store.save();
      document.getElementById('overlay').innerHTML='';
      document.getElementById('overlay').classList.remove('show');
      document.querySelector('[data-action="play"]').click();
    })()
  `);
  await sleep(400);
  await c.ev("document.querySelectorAll('.room-entry')[0].click()");
  await sleep(700);
  const r3state3 = await c.ev(`
    (() => {
      const furn = [...document.querySelectorAll('.r3-node.furn')];
      const first = document.querySelector('.room-entry');
      return {
        on: furn.filter(g=>g.classList.contains('on')).length,
        piecesOn: document.querySelectorAll('.puzzle-piece.on').length,
        sub: document.querySelector('.rs-sub') ? document.querySelector('.rs-sub').textContent.trim() : null,
        entryTitle: first.querySelector('.re-title').textContent.trim()
      };
    })()
  `);
  log(r3state3.on === 3 && r3state3.piecesOn === 3, '三关全通：房间完整点亮', JSON.stringify(r3state3));
  log(/完整归位/.test(r3state3.sub || ''), '文案提示完整归位', r3state3.sub);
  await c.send('Page.captureScreenshot', { format: 'png' }).then((s) => {
    fs.writeFileSync(path.join(ROOT, 'preview', 'room3d-3.png'), Buffer.from(s.data, 'base64'));
  });

  // ---------- 4. 拖拽旋转 ----------
  const beforeRot = await c.ev("(function(){var s=document.querySelector('.r3-canvas');return s?s.innerHTML.length:'';})()");
  const rect = await c.ev(`
    (() => { const r = document.querySelector('.r3-stage').getBoundingClientRect();
      return { x: r.left + r.width/2, y: r.top + r.height/2 }; })()
  `);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1, pointerType: 'mouse' });
  for (let i = 1; i <= 8; i++) {
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x + i * 12, y: rect.y, button: 'left', pointerType: 'mouse' });
    await sleep(20);
  }
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x + 96, y: rect.y, button: 'left', clickCount: 1, pointerType: 'mouse' });
  await sleep(300);
  const afterRot = await c.ev("(function(){var s=document.querySelector('.r3-canvas');return s?s.innerHTML.length:'';})()");
  log(String(beforeRot) !== String(afterRot), '拖拽可旋转房间', 'SVG 长度 ' + beforeRot + ' → ' + afterRot);

  // ---------- 5. 设置里的 AI 说明 ----------
  await c.ev('document.getElementById("overlay").classList.remove("show")');
  await sleep(200);
  await c.ev("document.querySelector('[data-action=settings]').click()");
  await sleep(500);
  const settingsInfo = await c.ev(`
    (() => {
      const t = document.querySelector('.pop') ? document.querySelector('.pop').textContent : '';
      return {
        hasAiNotice: /AI 辅助生成/.test(t),
        hasAbout: /关于本游戏/.test(t),
        hasTerms: /用户协议/.test(t),
        text: t.replace(/\\s+/g,' ').trim().slice(0, 120)
      };
    })()
  `);
  log(settingsInfo.hasAiNotice, '设置页含 AI 素材标识说明', settingsInfo.text);
  await c.send('Page.captureScreenshot', { format: 'png' }).then((s) => {
    fs.writeFileSync(path.join(ROOT, 'preview', 'settings-ai.png'), Buffer.from(s.data, 'base64'));
  });

  // ---------- 6. 用户协议含 AI 条款 ----------
  await c.ev("document.querySelector('[data-action=about]').click()");
  await sleep(400);
  await c.send('Page.captureScreenshot', { format: 'png' }).then((s) => {
    fs.writeFileSync(path.join(ROOT, 'preview', 'about.png'), Buffer.from(s.data, 'base64'));
  });
  await c.ev("document.querySelector('[data-action=terms]').click()");
  await sleep(500);
  const termsInfo = await c.ev(`
    (() => {
      const t = document.querySelector('.terms-body') ? document.querySelector('.terms-body').textContent : '';
      return {
        hasAiClause: /AI 辅助生成内容说明/.test(t),
        hasRegulation: /深度合成管理规定/.test(t),
        hasIdentity: /肖像|身份信息/.test(t),
        length: t.length,
        sections: document.querySelectorAll('.terms-body h4').length
      };
    })()
  `);
  log(termsInfo.hasAiClause, '用户协议含「AI 辅助生成内容说明」条款', JSON.stringify(termsInfo));
  log(termsInfo.hasRegulation, '条款引用了深度合成管理规定', String(termsInfo.hasRegulation));
  log(termsInfo.sections >= 9, '协议条款完整', '共 ' + termsInfo.sections + ' 条');
  await c.send('Page.captureScreenshot', { format: 'png' }).then((s) => {
    fs.writeFileSync(path.join(ROOT, 'preview', 'terms.png'), Buffer.from(s.data, 'base64'));
  });

  log(errors.length === 0, '全流程无 JS 异常', errors.slice(0, 2).join(' | '));

  c.ws.close();
  proc.kill();
  await sleep(600);
  try { fs.rmSync(dd, { recursive: true, force: true }); } catch (e) {}

  const failed = results.filter((r) => !r.ok);
  console.log('\n============================');
  console.log(`通过 ${results.length - failed.length} / ${results.length}`);
  if (failed.length) failed.forEach((f) => console.log('  - ' + f.name + (f.detail ? ': ' + f.detail : '')));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
