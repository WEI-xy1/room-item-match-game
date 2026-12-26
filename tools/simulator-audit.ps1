param([int]$WindowId = 6)
# ============================================================================
# 抖音开发者工具 · 真实模拟器验收（iPhone 15 Pro, 393×852, safeTop 59 / safeBottom 34）
#   powershell -File tools/simulator-audit.ps1 -WindowId <项目窗口ID>
# 前置：
#   - 已安装官方开发者工具并用 douyinide 打开了 minigame/（windowId 来自 get-project-windows-info）
#   - 已在模拟器里 tt.setStorageSync('__mg_dev_hook__', 1) 后重载，暴露 tt.__MINIGAME__ 探针
#   - appid 临时用 testAppId（占位 appid 会报 "appid 不存在"）
# ============================================================================
$ErrorActionPreference = 'Stop'
$env:PATH = 'C:\Windows\System32;C:\Windows;' + $env:PATH
$repo = Split-Path -Parent $PSScriptRoot
$preview = Join-Path $repo 'preview'
$script:passed = 0; $script:failed = 0

function Check([bool]$cond, [string]$name, [string]$detail = '') {
  if ($cond) { $script:passed++; Write-Output "[PASS] $name  - $detail" }
  else { $script:failed++; Write-Output "[FAIL] $name  - $detail" }
}
function CliText([string[]]$cliArgs) {
  $out = & douyinide @cliArgs 2>&1
  return ($out -join "`n")
}
function Ev([string]$js) {
  $t = CliText @('miniapp-execute-js', '-c', 'Codex', '--window-id', "$WindowId", '--js', $js)
  try { $j = $t | ConvertFrom-Json } catch { throw "ev output not json: $t" }
  if (-not $j.ok -or -not $j.result.success) { throw "ev failed: $t" }
  return $j.result.returnValue
}
function Tap([double]$x, [double]$y) {
  $t = CliText @('miniapp-tap', '-c', 'Codex', '--window-id', "$WindowId", '--x', "$([Math]::Round($x))", '--y', "$([Math]::Round($y))")
  $j = $t | ConvertFrom-Json
  if (-not $j.ok) { throw "tap fail: $t" }
}
function Swipe([double]$x1, [double]$y1, [double]$x2, [double]$y2) {
  $t = CliText @('miniapp-swipe', '-c', 'Codex', '--window-id', "$WindowId",
    '--start-x', "$([Math]::Round($x1))", '--start-y', "$([Math]::Round($y1))",
    '--end-x', "$([Math]::Round($x2))", '--end-y', "$([Math]::Round($y2))")
  $j = $t | ConvertFrom-Json
  if (-not $j.ok) { throw "swipe fail: $t" }
}
function Shot([string]$name) {
  $t = CliText @('miniapp-image-screenshot', '-c', 'Codex', '--window-id', "$WindowId")
  $j = $t | ConvertFrom-Json
  if (-not $j.ok) { throw "shot fail: $t" }
  $dst = Join-Path $preview $name
  Copy-Item -LiteralPath $j.filePath -Destination $dst -Force
  return $j.filePath
}

$envj = (Ev 'JSON.stringify(tt.__MINIGAME__.env)') | ConvertFrom-Json
$W = [double]$envj.w; $H = [double]$envj.h
$st = [double]$envj.safeTop; $sb = [double]$envj.safeBottom
Write-Output ("env: " + ($envj | ConvertTo-Json -Compress))
Check ($W -eq 393 -and $H -eq 852 -and $st -eq 59 -and $sb -eq 34) '真实模拟器环境 (iPhone 15 Pro)' "W=$W H=$H safeTop=$st safeBottom=$sb dpr=$($envj.dpr)"

Check ((Ev 'tt.__MINIGAME__.getScreen()') -eq 'home') '启动停在首页'
Shot 'minigame-phase6-sim-home.png' | Out-Null

# ---- 首页 → 地图 ----
Tap ($W / 2) (268 + $st + 26)
Start-Sleep -Milliseconds 550
Check ((Ev 'tt.__MINIGAME__.getScreen()') -eq 'map') '点首页「开始收拾」→ 地图'
Shot 'minigame-phase6-sim-map.png' | Out-Null

# ---- 地图 → 房间入口 → 3D ----
$gy = 66 + $st
# 新地图：房间卡片名字行（卧室卡片左上）
Tap (16 + 60) ($gy + 15)
Start-Sleep -Milliseconds 700
Check ((Ev "(function(){var o=tt.__MINIGAME__.getOverlay();return o?o.kind:''})()") -eq 'room3d') '地图房间入口 → 3D 房间弹窗'
Shot 'minigame-phase6-sim-room3d.png' | Out-Null

# 3D 弹窗尺寸（与 drawRoom3DOverlay 一致）
$dw = [Math]::Min($W - 24, 360); $dx = ($W - $dw) / 2
$dhRoom = 560; $dyRoom = ($H - $dhRoom) / 2 - 10
$yaw0 = [double](Ev 'tt.__MINIGAME__.getOverlay().yaw')
Swipe ($W / 2) ($dyRoom + 66 + 165) ($W / 2 + 100) ($dyRoom + 66 + 165)
Start-Sleep -Milliseconds 300
$yaw1 = [double](Ev 'tt.__MINIGAME__.getOverlay().yaw')
Check ($yaw1 -gt $yaw0) '3D 房间拖动旋转' "yaw $yaw0 -> $yaw1"

# 缩放按钮（飞书反馈 #5；模拟器 CLI 单指，捏合在 Chrome 审计里验）
$zoom0 = [double](Ev 'tt.__MINIGAME__.getOverlay().zoom || 1')
$sx = $dx + 14; $sw = $dw - 28
Tap ($sx + $sw - 34 - 6 + 17) ($dyRoom + 66 + 330 - 34 - 8 + 17)   # 「+」
Start-Sleep -Milliseconds 250
$zoom1 = [double](Ev 'tt.__MINIGAME__.getOverlay().zoom || 1')
Check ($zoom1 -gt $zoom0) '3D 房间「+」放大' "zoom $zoom0 -> $zoom1"
Tap ($sx + $sw - 68 - 12 + 17) ($dyRoom + 66 + 330 - 34 - 8 + 17)  # 「−」
Start-Sleep -Milliseconds 250
$zoom2 = [double](Ev 'tt.__MINIGAME__.getOverlay().zoom || 1')
Check ($zoom2 -lt $zoom1) '3D 房间「−」缩小' "zoom $zoom1 -> $zoom2"
Shot 'minigame-phase7-sim-room-zoom.png' | Out-Null

# 关闭：accessible 时是右半宽按钮
$halfW = ($dw - 56) / 2
Tap ($dx + 32 + $halfW + $halfW / 2) ($dyRoom + $dhRoom - 66 + 23)
Start-Sleep -Milliseconds 400
Check ((Ev "tt.__MINIGAME__.getOverlay()===null && tt.__MINIGAME__.getScreen()==='map'") -eq $true) '关闭 3D 房间 → 回地图'

# ---- 地图 → 第 1 关 → 游戏（自动教程）----
# 新地图：卧室卡片内第 1 关按钮
$cwCard = ($W - 32 - 10) / 2
$chipW = ($cwCard - 20 - 12) / 3
$chCard = [Math]::Min(118, ($H - $gy - $sb - 40 - 4 * 8) / 5)
$chipY = $gy + $chCard - [Math]::Min(44, $chCard - 56) - 10
Tap (16 + 10 + $chipW / 2) ($chipY + [Math]::Min(44, $chCard - 56) / 2)
Start-Sleep -Milliseconds 1200
Check ((Ev "(function(){var o=tt.__MINIGAME__.getOverlay();return o?o.kind:''})()") -eq 'tutorial') '第 1 关开局自动弹「怎么玩」教程'
Shot 'minigame-phase6-sim-tutorial.png' | Out-Null

# 教程「开始吧」按钮
$dwTut = [Math]::Min($W - 48, 330); $dxTut = ($W - $dwTut) / 2
$dhTut = 340; $dyTut = ($H - $dhTut) / 2 - 20
Tap ($W / 2) ($dyTut + 262 + 23)
Start-Sleep -Milliseconds 400
Check ((Ev 'tt.__MINIGAME__.getOverlay()===null && tt.__MINIGAME__.getState().level===1') -eq $true) '点「开始吧」→ 教程关闭、进入第 1 关'

# ---- 状态探针：卡池 / 安全区布局 / 资源 / 音效 ----
$s0 = (Ev 'JSON.stringify((function(){var M=tt.__MINIGAME__,s=M.getState();return {level:s.level,items:s.items.length,tiles:s.cfg.tiles,boardY:s.layout&&s.layout.boardY,boardH:s.layout&&s.layout.boardH,cell:s.layout&&s.layout.cell,timeLeft:s.timeLeft};})())') | ConvertFrom-Json
Check ($s0.items -eq $s0.tiles -and $s0.items -gt 0) '棋盘已生成' "$($s0.items) 张"
Check ([double]$s0.boardY -eq (52 + 52 + 4 + $st)) '安全区生效：棋盘顶部让出 safeTop' "boardY=$($s0.boardY) (期望 $(52+52+4+$st))"
Check ([double]$s0.boardH -eq ($H - $s0.boardY - 237 - $sb)) '安全区生效：棋盘底部让出 safeBottom' "boardH=$($s0.boardH)"

$a = (Ev 'JSON.stringify(tt.__MINIGAME__.debugAssets())') | ConvertFrom-Json
Check ($a.scenesLoaded -ge 1 -and $a.itemsLoaded -ge 9) '场景背景 + 物品图标 PNG 在真机模拟器加载' "scenes=$($a.scenesLoaded) items=$($a.itemsLoaded)"
Check ($a.soundPlays -gt 0 -and $a.soundErrors -eq 0) '音效层已触发、无报错' "plays=$($a.soundPlays) errors=$($a.soundErrors)"
Shot 'minigame-phase6-sim-game.png' | Out-Null

# ---- 倒计时 ----
$t1 = [int](Ev 'tt.__MINIGAME__.getState().timeLeft')
Start-Sleep -Milliseconds 1300
$t2 = [int](Ev 'tt.__MINIGAME__.getState().timeLeft')
Check ($t2 -lt $t1) '倒计时在走' "$t1 -> $t2"

# ---- 真实点击一张可点的牌 ----
$tileJs = 'JSON.stringify((function(){var M=tt.__MINIGAME__,s=M.getState(),L=s.layout;for(var i=0;i<s.items.length;i++){if(s.items[i].alive&&M.isItemFree(i)){var it=s.items[i];return {id:i,x:3+L.ox+it.x*L.cell+L.size/2,y:L.boardY+L.oy+it.y*L.cell+L.size/2};}}return null;})())'
$tile = (Ev $tileJs) | ConvertFrom-Json
Check ($null -ne $tile) '找到一张可点的牌' "id=$($tile.id) at ($([Math]::Round($tile.x)), $([Math]::Round($tile.y)))"
Tap $tile.x $tile.y
Start-Sleep -Milliseconds 400
$after = (Ev "JSON.stringify((function(){var s=tt.__MINIGAME__.getState();return {slot:s.slot.length,alive:s.items[$($tile.id)].alive};})())") | ConvertFrom-Json
Check ($after.slot -eq 1 -and $after.alive -eq $false) '真实触摸点牌 → 进卡槽、棋盘移除' "slot=$($after.slot) alive=$($after.alive)"
Shot 'minigame-phase6-sim-game-click.png' | Out-Null

# ---- 用生成解法点完 → 通关（走真实 onTileClick 逻辑）----
$winJs = 'JSON.stringify((function(){var M=tt.__MINIGAME__,s=M.getState(),order=s.board.order.slice();for(var i=0;i<order.length;i++){if(s.over)break;var it=s.items[order[i]];if(it&&it.alive)M.onTileClick(order[i]);}var o=M.getOverlay();return {over:s.over,kind:o&&o.kind,stars:o&&o.stars,reward:o&&o.reward,roomDone:o&&o.roomDone};})())'
$win = (Ev $winJs) | ConvertFrom-Json
Check ($win.over -eq $true -and $win.kind -eq 'win') '按解法点完 → 通关弹窗' "stars=$($win.stars) reward=$($win.reward) roomDone=$($win.roomDone)"
Shot 'minigame-phase6-sim-win.png' | Out-Null

# ---- 飞书反馈 #1：卡槽满失败 → 解锁弹窗「先不用」应退回地图 ----
Ev 'tt.__MINIGAME__.startLevel(1)' | Out-Null
Start-Sleep -Milliseconds 400
Ev 'tt.__MINIGAME__.forceLose()' | Out-Null
Start-Sleep -Milliseconds 300
$dhLose = 400; $dyLose = ($H - $dhLose) / 2 - 20
Tap ($W / 2) ($dyLose + 154 + 23)
Start-Sleep -Milliseconds 300
Check ((Ev "(function(){var o=tt.__MINIGAME__.getOverlay();return o?o.kind:''})()") -eq 'slotAdOffer') '失败 → 解锁卡槽弹窗'
$dhSlot = 310; $dySlot = ($H - $dhSlot) / 2 - 10
Tap ($W / 2) ($dySlot + 214 + 21)
Start-Sleep -Milliseconds 400
Check ((Ev "tt.__MINIGAME__.getOverlay()===null && tt.__MINIGAME__.getScreen()==='map'") -eq $true) '「先不用」→ 退出关卡回地图'

# ---- 飞书反馈 #6：30 关全通 → 三层小洋楼 ----
Ev 'tt.__MINIGAME__.winAll(); tt.__MINIGAME__.go("map");' | Out-Null
Start-Sleep -Milliseconds 300
Tap ($W / 2) ($H - $sb - 32 + 14)
Start-Sleep -Milliseconds 400
Check ((Ev "(function(){var o=tt.__MINIGAME__.getOverlay();return o?o.kind:''})()") -eq 'house') '30 关全通 → 小洋楼入口'
Shot 'minigame-phase7-sim-house.png' | Out-Null
$dwH = [Math]::Min($W - 24, 360); $dxH = ($W - $dwH) / 2
$dhH = [Math]::Min(620, $H - 30); $dyH = ($H - $dhH) / 2 - 6
$hx = $dxH + 16; $hw = $dwH - 32; $hy = $dyH + 66; $hh = $dhH - 66 - 66
$roofY = $hy + 58; $bodyH = $hh - 58; $floorH = ($bodyH - 42 - 10) / 3
$fy2 = $roofY + 6 + $floorH
$ww = ($hw - 16 - 2 * 8) / 3; $wh = [Math]::Min(86, $floorH - 12)
$wy2 = $fy2 + ($floorH - $wh) / 2
Tap ($hx + 8 + $ww / 2) ($wy2 + $wh / 2)
Start-Sleep -Milliseconds 400
Check ((Ev "(function(){var o=tt.__MINIGAME__.getOverlay();return o&&o.kind==='room3d'&&o.returnTo==='house'})()") -eq $true) '点洋楼窗户 → 进对应房间'
Tap ($W / 2) ($dyRoom + $dhRoom - 66 + 23)
Start-Sleep -Milliseconds 400
Check ((Ev "(function(){var o=tt.__MINIGAME__.getOverlay();return o?o.kind:''})()") -eq 'house') '房间关闭 → 回到小洋楼'
Tap ($W / 2) ($dyH + $dhH - 52 + 21)
Start-Sleep -Milliseconds 400
Check ((Ev "tt.__MINIGAME__.getOverlay()===null && tt.__MINIGAME__.getScreen()==='map'") -eq $true) '洋楼关闭 → 回地图'

# ---- 控制台无 error ----
$c = CliText @('miniapp-get-console-messages', '-c', 'Codex', '--window-id', "$WindowId")
$cj = $c | ConvertFrom-Json
$errs = @($cj.result | Where-Object { $_.level -eq 'error' })
Check ($errs.Count -eq 0) '模拟器 console 无 error' "errors=$($errs.Count)"

Write-Output ""
Write-Output "============================"
Write-Output "通过 $($script:passed) / $($script:passed + $script:failed)"
if ($script:failed -gt 0) { exit 1 }
