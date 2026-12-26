# 房间物品碰碰碰 · 抖音小游戏版（minigame/）

这是《房间物品碰碰碰》的**抖音小游戏**版本，用 Canvas 2D 自绘界面（抖音小游戏没有 DOM/CSS）。
H5 版仍在仓库根目录的 `index.html` + `js/` + `css/`，两边并存，互不影响。

## 目录结构

```
minigame/                     ← 上传给抖音开发者工具的就是这个目录
├── game.js                   入口（官方三个必要文件之一）
├── game.json                 小游戏配置：竖屏
├── project.config.json       工程配置；appid 已填真实 AppID tt42f7344adcbc70b002（用户提供）
└── src/
    ├── platform.js           tt 平台适配层（canvas / 触摸 / 存储 / 图片 / 音频 / 生命周期）
    ├── ui.js                 Canvas UI 工具层（圆角/文字/热区/按钮/补间）
    ├── store.js              本地存档（tt.setStorageSync）
    ├── room3d-canvas.js      3D 房间 Canvas 自绘（投影同 H5；家具用 per-room PNG）
    ├── room-enrich.js        小游戏版房间「加料」摆放数据（把房间填满，仅小游戏生效）
    ├── sound.js              音效层（Platform.createAudio 实例池，API 同 H5 Sound）
    ├── ads.js                激励视频广告层（tt.createRewardedVideoAd；adUnitId 是占位符）
    ├── app.js                主程序：首页 / 地图 / 游戏 + 弹窗 + 道具 + 计时 + 3D 房间
    ├── assets/furniture/<room>/  10 个房间 × 各自调色板的透明家具贴图（95 张，961KB）
    ├── assets/scenes/*.jpg   10 个房间场景背景（540×1125，共 310KB）
    ├── assets/items/*.png    90 张透明物品图标（棋盘/卡槽用，897KB）
    ├── assets/audio/*.wav    11 个合成音效（148KB）
    └── core/                 ← 从 js/ 原样同步的纯逻辑（勿手改，跑同步脚本）
        ├── engine.js
        ├── levels.js
        ├── levels.data.js
        └── room3d.js         只取 ROOMS/ROOM/palette 数据与投影常量
```

开发用的浏览器预览壳（**不在**上传目录里）：

```
tools/minigame-dev/dev.html    Chrome 预览页（tt-shim 假装有 tt）
tools/minigame-dev/tt-shim.js  浏览器用的 tt shim
tools/serve.js 等               静态服务器（项目根目录）
tools/sync-minigame-core.js    把 js/engine.js 等（含 room3d.js 数据）同步到 minigame/src/core/
tools/export-minigame-furniture.js  重新导出 per-room 透明家具 PNG（95 张）
tools/export-minigame-items.js      重新导出透明物品图标 PNG（90 张）
tools/gen-minigame-audio.py         生成 11 个合成 WAV 音效
tools/audit-minigame.js        自动验收（无头 Chrome 跑 dev.html，覆盖 首页→地图→3D房间→游戏→通关）
tools/audit-minigame-prod.js   上线前静态检查（必备文件/JSON/DOM 残留/require/包体）
tools/simulator-audit.ps1      官方抖音开发者工具模拟器端到端验收（需 douyinide CLI + windowId）
```

## 怎么看效果 / 怎么验证

```bash
# 1) 起本地服务器
node tools/serve.js 8000
# 2) 浏览器打开：http://127.0.0.1:8000/tools/minigame-dev/dev.html
# 3) 自动验收（截图在 preview/minigame-phase3-*.png）
node tools/audit-minigame.js
```

## 抖音开发者工具里跑

1. 打开「抖音小游戏开发者工具」→ 导入项目 → 选 **`minigame/`** 目录（不是仓库根目录）
2. `project.config.json` 里的 `appid` 已填真实 AppID `tt42f7344adcbc70b002`（换账号/换小游戏时改这里）
3. 预览：`douyinide create-preview-qrcode -c Codex --path <minigame> --output preview/minigame-preview-qr.png`
   或 IDE 右上「预览」→ 用抖音 App 扫码；上传时也只传 `minigame/` 目录

## 进度（按计划分 6 阶段）

- [x] **第 1 阶段**：`minigame/` 骨架（game.json / game.js / project.config.json）+ 平台适配层
      `platform.js` + 核心三件套原样接入 + 浏览器 tt-shim 预览壳 + 自动验收
- [x] 第 2 阶段：Canvas UI 工具（ui.js：圆角矩形 / 文字自动换行 / 热区 / tween / Canvas 按钮）
- [x] 第 3 阶段：首页 / 地图 / 游戏 三个主界面（卡片、卡槽、HUD、计时、点击三消、胜负弹窗）
- [x] 第 4 阶段：道具效果（撤销/移出/洗牌/提示）· 飞入/消除补间动画 · 教程弹窗 · 教程自动弹
      · 设置弹窗(音效/震动开关/清空进度) · 关于本游戏(AI 标识) · 用户协议(拖动滚动)
      · 加时弹窗(金币 +10 秒；看广告 +30 秒待广告 SDK) · 时间到结算里的「加时间继续」
      · 地图 10 个房间入口 · 3D 房间 Canvas 自绘 + 拖拽旋转（10 房间各有调色板贴图）
- [x] 第 5 阶段：音效（11 个合成 WAV，Platform.createAudio 实例池；接上点击/入槽/三消/胜负等）
      · 场景背景 JPG（10 房间，540×1125，共 310KB）· 棋盘/卡槽的物品图标改为 PNG
      （房间图标等小 emoji 仍保留）· 安全区：safeTop/safeBottom 顶栏下移、卡槽上移、协议弹窗避让
- [x] 第 6 阶段（官方模拟器已过，真机待扫码）：激励视频广告（tt.createRewardedVideoAd + 道具补次/
      加时 +30s/卡槽 +1 格/失败扩容复活 + dev 模拟广告）· 静态上线检查 · 震动反馈 · 房间弹窗「开始第 N 关」
      · 结算「查看房间 · 归位 n/3」
      · 官方抖音开发者工具 4.5.7 模拟器 iPhone 15 Pro(393×852, safeTop 59/safeBottom 34) 18/18：
        首页→地图→房间3D拖动→第1关→教程→安全区→资源→音效无报错→倒计时→真实触摸点牌→通关
        （截图 preview/minigame-phase6-sim-*.png，脚本 tools/simulator-audit.ps1）
      · 右上角「胶囊」避让：env.menuRect = tt.getMenuButtonBoundingClientRect()（启动初期值未就绪，
        loop 每 300ms 复核到 top>=safeTop）；首页齿轮下移、地图金币左移、游戏页「重开」左移到胶囊左侧
      待做：真实手机扫码预览自测（二维码已生成：preview/minigame-preview-qr.png）· 流量主广告位

## 飞书反馈改动（2026-12-26，详见 docs/feedback-2026-12/README.md）

1. 卡槽满失败 → 解锁弹窗「先不用」/广告未看完 → 退出关卡回地图（不再留在失败页）
2. 去掉游戏页刷新按钮（与关卡标题重叠）
3. 地图金币移到副标题行右对齐、胶囊下方；同类重叠已自查
4. 地图按房间分组：10 卡片 × 每卡 3 关（编号+星级），点房间名看 3D
5. 房间加料至每间 16–20 件（155 张 per-room 贴图）；3D 房间单指旋转 + 双指捏合/「+ −」缩放
6. 30 关全通 → 三层小洋楼整合展示（点窗进房间）；入口在通关结算与地图底部

## 上线前必改（占位符）

- `project.config.json` 的 `appid`: 已填 `tt42f7344adcbc70b002`（用户提供，账号：房间物品碰碰碰）
- `src/ads.js` 的 `AD_UNIT_ID`: `adunit-PLACEHOLDER000001` → 流量主后台「激励视频」广告位
- 真机跑一遍：音效是否出声、激励视频 onClose(res.isEnded) 是否正常、全面屏安全区

## 模拟器里怎么验

1. 打开抖音开发者工具 → 导入 `minigame/` → 或 `douyinide open-project-window -c Codex --path <minigame绝对路径> --type microgame`
2. 想用探针（`tt.__MINIGAME__`）时，先在模拟器里
   `tt.setStorageSync('__mg_dev_hook__', 1)` 再重新打开项目窗口（不加这个 key 时抖音端不会挂任何调试句柄）
3. 清存档：`tt.removeStorageSync('room_item_match_save_v1')` 再重载
4. `powershell -ExecutionPolicy Bypass -File tools/simulator-audit.ps1 -WindowId <窗口ID>`

## 约定

- 纯逻辑（`js/engine.js` / `js/levels.js` / `js/levels.data.js`）只改 H5 版那份，然后
  `node tools/sync-minigame-core.js` 原样同步到 `minigame/src/core/`，保证两边一致。
- 所有平台相关调用都走 `src/platform.js`（不直接写 `tt.`）；这样浏览器 dev 壳也能跑。
- 正式提审前必须删掉：`window.__RIMG` 等调试句柄、`?dev=1`/`?level=` 调试参数、开发面板。
