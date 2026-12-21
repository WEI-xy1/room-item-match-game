/* =========================================================================
 * 打包 H5 部署版本
 * -------------------------------------------------------------------------
 * 把游戏打成可以直接丢到静态托管的目录：只含运行时必需文件，
 * 不含 tools / preview / docs / 开发脚本。
 *
 *   node tools/build-h5.js
 *
 * 产物：dist-h5/
 * ========================================================================= */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-h5');

/** 要复制的文件（相对路径） */
const FILES = [
  'index.html',
  'css/style.css',
  'css/room3d.css',
  'js/engine.js',
  'js/levels.js',
  'js/levels.data.js',
  'js/scenery.js',
  'js/furniture.js',
  'js/room3d.js',
  'js/analytics.js',
  'js/sound.js',
  'js/store.js',
  'js/app.js'
];

/** 分享卡片需要一张预览图 */
const EXTRA = ['preview/game-1.png'];

function copyFile(rel) {
  const src = path.join(ROOT, rel);
  const dst = path.join(OUT, rel);

  if (!fs.existsSync(src)) {
    console.log('  [缺少] ' + rel);
    return false;
  }

  const dir = path.dirname(dst);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  fs.copyFileSync(src, dst);
  return true;
}

function humanSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

function dirSize(dir) {
  let total = 0;
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else total += fs.statSync(p).size;
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return total;
}

function main() {
  // 清空旧产物
  if (fs.existsSync(OUT)) {
    fs.rmSync(OUT, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT, { recursive: true });

  console.log('打包 H5 部署版本...\n');

  let ok = 0;
  let missing = 0;

  for (const rel of FILES.concat(EXTRA)) {
    if (copyFile(rel)) {
      ok++;
      const size = fs.statSync(path.join(OUT, rel)).size;
      console.log('  ✓ ' + rel.padEnd(28) + humanSize(size));
    } else {
      missing++;
    }
  }

  /* 给 index.html 里的资源 URL 追加内容哈希版本号。
     GitHub Pages 的 CSS/JS 缓存是 max-age=600，手机上很容易一直用旧缓存，
     表现就是"改了但看不到变化"。加 ?v=哈希 后每次内容变化都会强制重新下载。 */
  try {
    const { execFileSync } = require('child_process');
    execFileSync(process.execPath, [path.join(__dirname, 'stamp-version.js')], { stdio: 'inherit' });
  } catch (e) {
    console.log('  [警告] 版本号标记失败：' + e.message);
  }

  const total = dirSize(OUT);

  console.log('\n' + '='.repeat(50));
  console.log('产物目录: ' + OUT);
  console.log('文件数:   ' + ok + (missing ? '（缺失 ' + missing + '）' : ''));
  console.log('总大小:   ' + humanSize(total));
  console.log('='.repeat(50));

  // 给个部署说明
  console.log('\n部署方式（任选其一）：');
  console.log('  1. GitHub Pages：把 dist-h5/ 内容推到 gh-pages 分支');
  console.log('  2. Vercel：把 dist-h5/ 拖进 vercel.com 的部署页面');
  console.log('  3. 任意静态服务器：把 dist-h5/ 传到服务器目录即可');
  console.log('\n本地预览：');
  console.log('  npx serve dist-h5    # 或任意静态服务器指向 dist-h5/');

  if (missing) {
    console.log('\n⚠️  有文件缺失，请检查上面的 [缺少] 提示');
    process.exit(1);
  }
}

main();
