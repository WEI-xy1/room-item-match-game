/* 诊断线上部署：为什么 Analytics 有时加载不到 */
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9711;
const URL = process.env.TARGET || 'https://spry-ochre-52xnfcx.tmp.now';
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
      }, 30000);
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
  const dd = path.join(os.tmpdir(), 'rimg-diag-' + Date.now());
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + dd,
    '--no-first-run', '--disable-gpu', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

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

  const c = new CDP(page.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Network.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });

  const logs = [];
  const failed = [];
  c.ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.consoleAPICalled') {
      logs.push(m.params.type + ': ' + (m.params.args || []).map(a => a.value || a.description || '').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    }
    if (m.method === 'Network.loadingFailed') {
      failed.push(m.params.errorText + ' / ' + (m.params.blockedReason || ''));
    }
  });

  console.log('打开: ' + URL);
  await c.send('Page.navigate', { url: URL });
  await sleep(4000);

  const state = await c.ev(`
    (() => {
      const scripts = [...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
      return {
        readyState: document.readyState,
        scriptsInDom: scripts,
        hasAnalytics: typeof window.Analytics,
        hasRIMG: typeof window.__RIMG,
        hasEngine: typeof window.Engine,
        hasStore: typeof window.Store,
        hasLevels: typeof window.Levels
      };
    })()
  `);

  console.log('\n页面状态:');
  console.log(JSON.stringify(state, null, 2));
  console.log('\n控制台日志:');
  logs.slice(0, 20).forEach(l => console.log('  ' + l));
  if (!logs.length) console.log('  (无)');
  console.log('\n加载失败:');
  failed.slice(0, 10).forEach(l => console.log('  ' + l));
  if (!failed.length) console.log('  (无)');

  c.ws.close();
  proc.kill();
  await sleep(500);
  try { require('fs').rmSync(dd, { recursive: true, force: true }); } catch (e) {}
})().catch(e => { console.error(e); process.exit(1); });
