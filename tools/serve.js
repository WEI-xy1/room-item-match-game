/* =========================================================================
 * 静态服务器（零依赖）
 *   node tools/serve.js            # 默认 8000 端口
 *   node tools/serve.js 8080       # 指定端口
 *   PORT=8080 node tools/serve.js
 *
 * 启动后在浏览器打开 http://localhost:8000
 * 手机同一 Wi-Fi 下打开 http://<电脑局域网IP>:8000
 * ========================================================================= */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = process.env.SERVE_ROOT
  ? path.resolve(process.env.SERVE_ROOT)
  : path.join(__dirname, '..');
const PORT = Number(process.argv[2] || process.env.PORT || 8000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function safeJoin(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const clean = path.normalize(decoded).replace(/^(\.\.[\\/])+/, '');
  const full = path.join(root, clean);
  // 防目录穿越
  if (!full.startsWith(root)) return null;
  return full;
}

const server = http.createServer((req, res) => {
  // 先取出纯路径（去掉 ?query 和 #hash），再判断是不是根路径
  const pathname = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
  const urlPath = pathname === '/' || pathname === '' ? '/index.html' : pathname;

  let target = safeJoin(ROOT, urlPath);
  if (!target) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(target, (err, stat) => {
    if (!err && stat.isDirectory()) target = path.join(target, 'index.html');

    fs.readFile(target, (e, data) => {
      if (e) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found: ' + req.url);
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    });
  });
});

server.listen(PORT, () => {
  console.log('房间物品消消乐 · 本地服务器已启动');
  console.log('  本机:   http://localhost:' + PORT);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log('  局域网: http://' + net.address + ':' + PORT + '   (手机同 Wi-Fi 可访问)');
      }
    }
  }
  console.log('\n按 Ctrl+C 停止');
});
