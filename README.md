# QUSAIMLAB

网页版枪法训练场：Aim Lab / Kovaak 风格的九个热门模式，Pointer Lock 真 3D 视角，
按各游戏真实系数换算的灵敏度，以及可细调的准星。零构建、零 CDN，离线可用。

## 跑起来

```bash
npm install     # 只有一个依赖：three
npm run vendor  # 把 three 的 ESM 构建复制进 vendor/（install 后只需跑一次）
npm start       # http://127.0.0.1:5173
```

用了 ES module，`file://` 直接双击打不开，必须通过 `npm start` 或任意静态服务器访问。
`vendor/` 里已经带上 three，部署时把整个目录扔到任何静态托管即可，不需要 node_modules。

## 部署到 Cloudflare Workers（静态资源方式）

项目自带 `wrangler.toml`（托管整个项目目录，`node_modules` 等已在 `exclude` 里排除）。

- **一键部署**：`npm run deploy`（等价于 `npx wrangler deploy`，需要本机已 `wrangler login` 或配好 `CLOUDFLARE_API_TOKEN`）
- **Cloudflare 面板 / Workers Builds**：
  - 启动命令（Build command）：**留空**（纯静态站没有构建步骤）
  - 部署命令（Deploy command）：`npx wrangler deploy`
  - 根目录：`aimtrainer`
- 首次部署后会得到一个 `*.workers.dev` 域名，可再到 控制面板绑定自己的域名。

注意：项目里的 `npm start` 只是本地预览服务器（Node 监听 5173），绝对不要写成部署启动命令。

## 模式

| 模式 | 原型 | 练什么 |
|---|---|---|
| 四目标 | 1 Wall 4 Targets | 基础定位与目标转移 |
| 网格速射 | Gridshot | 固定点位下的转移速度与节奏 |
| 六边形 | Sixshot | 大幅度环形转移 |
| 连点 | Tile Frenzy | 30 秒爆发手速（KPS） |
| 微调 | Microshot | 极小靶的像素级微调 |
| 瞬狙 | Flick | 单次大幅甩枪，记录甩枪耗时 |
| 直线跟枪 | Strafe Track | 左右变向平移的压枪 |
| 平滑跟枪 | Smooth Track | 无规律平滑轨迹的连续跟枪 |
| 反应速射 | Reflex | 20 次纯反应时间，抢跳单独计数 |

靶径与生成范围全部以**视角度数**定义，再投影到距离 30 单位的球面上，
所以难度不随窗口大小、分辨率或 FOV 变化，成绩可跨设备比较。

## 灵敏度

内部只认一个量：**度/计数**（每个鼠标计数转多少度）。各游戏预设按真实系数折算：

| 预设 | 度/计数 | 依据 |
|---|---|---|
| CS2 / CS:GO | `sens × 0.022` | Source 引擎 `m_yaw` |
| Apex 英雄 | `sens × 0.022` | 同为 Source 系 |
| Valorant | `sens × 0.07` | 0.314 ≈ CS2 1.0 |
| 守望先锋 2 | `sens × 0.0066` | 3.33 ≈ CS2 1.0 |
| 自定义 | 由 cm/360 反解 | 直接指定手感 |

派生显示：`cm/360 = (360 / 度每计数) / DPI × 2.54`，`eDPI = DPI × 灵敏度`。
设置面板里还会把当前手感换算成其他每个游戏该填的数值。

切换游戏预设时会**保持 cm/360 不变**并自动折算灵敏度数值——换游戏的人要的是同一个手感，
不是同一个数字。例如 800 DPI 下 CS2 的 1.10 会变成 Valorant 的 0.346、守望先锋的 3.67。

**原始输入**：默认用 `requestPointerLock({ unadjustedMovement: true })` 拿未经系统加速的原始
计数（Chrome / Edge 支持）。不支持的浏览器会自动退回普通 Pointer Lock，此时系统的
"提高指针精确度"会影响手感，建议在系统里关掉。FOV 只改视野、不改灵敏度，与 CS2 /
Valorant 的腰射行为一致。

## 操作

| 键 | 作用 |
|---|---|
| 点击模式卡片 | 开始训练（自动锁定鼠标，3-2-1 倒计时） |
| 左键 | 射击；跟枪模式按住即持续开火 |
| `Esc` | 暂停（浏览器会同时解除指针锁） |
| `R` | 重开当前模式 |
| `Space` | 首页开始上次模式 / 暂停时继续 / 结算页再来一局 |

切到别的标签页会自动暂停，计时不会偷跑。

## 结算指标

点击类看命中数、命中率、KPS、击杀间隔；跟枪类看压枪时长占比与最长连压；
瞬狙看平均/最快甩枪耗时；反应看平均/最佳/波动与抢跳次数。

**命中落点散点图**把每一发相对靶心的偏移按角度画出来，圆圈是靶的真实大小，
黄色十字是平均落点——如果它明显偏离中心，说明存在系统性偏手，而不只是抖动。

个人最佳与最近 20 局记录存在 localStorage（`aimtrainer.v1.scores`），设置存在
`aimtrainer.v1.settings`，都只留在本机。

## 代码结构

```
index.html            骨架 + import map
styles.css            深色主题
server.js             零依赖静态服务器
scripts/vendor-three.js  把 three 复制进 vendor/
src/
  main.js             状态机（首页/倒计时/游戏中/暂停/结算）+ 主循环 + 快捷键
  scene.js            three 场景、房间、相机、水平 FOV → 垂直 FOV、角度→世界坐标
  input.js            Pointer Lock、原始位移 → yaw/pitch
  targets.js          球形靶池、准星射线命中判定、命中动画、失误弹孔
  crosshair.js        覆盖层准星绘制（设置变更时才重绘）
  sensitivity.js      游戏预设与 cm/360 / eDPI 换算
  settings.js         默认值 + localStorage + 变更订阅
  stats.js            单局统计、结算指标、个人最佳
  hud.js              实时 HUD
  audio.js            WebAudio 合成音效（无音频文件）
  modes/index.js      模式注册表
  modes/click.js      点击类五个模式（参数化共用）
  modes/track.js      跟枪类两个模式
  modes/flick.js      瞬狙
  modes/reflex.js     反应速射
  ui/home.js          模式卡片首页
  ui/settings-panel.js 设置面板
  ui/results.js       结算页与散点图
```

## 自动化测试钩子

带上 `?e2e=1` 访问时会挂载 `window.__aim`，正常访问时这段代码完全不生效。
存在的原因是指针锁下的合成鼠标事件不可靠，只能程序化验证命中判定与计分：

| 方法 | 作用 |
|---|---|
| `start(id)` / `home()` / `finishNow()` | 切换状态机 |
| `skipCountdown()` | 跳过开局倒计时 |
| `step(dtMs)` | 按固定时间步推进一帧（含逻辑、HUD、渲染），不依赖 `requestAnimationFrame` |
| `aimAt(h, v)` / `aimAtTarget(i)` | 把视角转到指定角度 / 第 i 个靶 |
| `shoot()` / `hold(on)` | 单发射击 / 持续开火（跟枪用） |
| `targets()` / `session()` | 读当前靶位与本局统计 |
| `sample()` | 回读当前帧的 WebGL 像素统计，用来确认画面真的渲染了 |

`step()` 存在的另一个原因是嵌入式 webview 里 `document.hidden` 可能恒为真、
`requestAnimationFrame` 完全不触发，此时只能手动推进时间步来测。
