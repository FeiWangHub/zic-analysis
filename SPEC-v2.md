# ZIC Analysis · v2 需求（D3 数据图 + 动画 + three.js 第一人称）

前置：v1 已上线 GitHub Pages（`https://feiwanghub.github.io/zic-analysis/`），目录 `/root/zic-analysis/`。
约束不变：**纯静态、无构建、无 npm**；依赖已本地化：
- `assets/vendor/d3.min.js`（d3 v7.9.2）
- `assets/vendor/three.min.js`（THREE r159 UMD，全局 `THREE`）
- `assets/geo.js` → `window.ZIC_GEO = {pts:[[x,y]…200], cum:[…], totalPx, cornerFrac:{"1":0.1001,…,"14":0.8997}, meters:4319}`
  - `pts` 是赛道中心线（SVG viewBox 0 0 1402 959 坐标，起点 = 起终点线，顺时针）；`cornerFrac` 是每弯在整圈里程的占比（0–1）；整圈 4319 m。

## 1. 速度模型（JS 里实时算，参考值不是实测）

`assets/sim.js`（新）→ `window.ZIC_SIM.build(params)`：
- 弯心参考速度（km/h，参考车型：约 200 hp 家用性能车）：T1 110 / T2 125 / T3 160 / T4 92 / T5 140 / T6 150 / T7 64 / T8 110 / T9 78 / T10 80 / T11 64 / T12 95 / T13 130 / T14 132
- 直道极速参考：主直道 250、T10→T11 直道 200（不超过）
- 1D 剖面：按 5–10 m 采样整圈；加速度 0.32 g、刹车减速度 0.85 g；在弯心位置施加速度上限；做前向 + 反向两遍取最小值（v[i+1] ≤ sqrt(v[i]²+2aΔs)，v[i] ≤ sqrt(v[i+1]²+2dΔs)）
- 输出：`{dist[], v[], t[]（累计时间）, lap: 估算单圈（秒）, cornerAt(dist)}`
- 页面需显眼标注：**“参考模型，非实测；速度上限为估计值，按家用性能车标定”**

## 2. 新页面 `data.html`（导航名：`数据`）

- 与 index 同一套导航（index / guide / data / onboard），深色样式一致，复用 styles.css 变量。
- **D3 速度–距离图**（SVG，响应式，`viewBox` 或 `ResizeObserver`）：
  - x = 圈距 0–4319 m（或按占比）+ 底部标注 S1/S2/S3 分段底色、14 个弯号（用 cornerFrac×meters）
  - y = 速度 km/h；曲线下方填色（渐变），每个弯位置画竖线 + 弯号 + apex 速度点
  - 顶部 KPI：估算单圈时间、最高速、最低速、平均
  - hover：竖直光标 + tooltip（距离/速度/当前弯）；点击弯号 → 跳到 index 对应卡片（`index.html#T4`）
  - 选项：新手/进阶切换（进阶多显示刹车区起点、apex、出弯加速段的短注）；可切换 显示/隐藏 弯号
- **动画**：一个按钮「▶ 跑一圈」，在 SVG 地图（复用 index 的 track path，`assets/data.js` 的 d + geo.pts）上按 `sim.v` 移动圆点（rAF，时间按 sim.t 推进），图上的光标竖线同步；显示 当前 弯号 / 当前速度 / 当前圈时；速度 x1/x2/x4；重播。
- 页面下方卡片：简短的「怎么读这张图」（刹车段=曲线陡降，apex=谷底，出弯=上升斜率）+ 免责声明。

## 3. 新页面 `onboard.html`（导航名：`第一人称`）

- three.js 由 `assets/vendor/three.min.js` 加载（注意 r159 UMD，`new THREE.WebGLRenderer` 等老 API 可用；`outputEncoding` 老写法没问题）。
- 用中心线 `geo.pts` 在 3D 里生成一条**封闭赛道带**：
  - 将 x,y 映射到 3D 平面（y_up），沿曲线用 `THREE.CatmullRomCurve3`（closed）→ 取切线/法线，生成一条宽约 12 m 的带状 Mesh（深色柏油）+ 两侧白线 + 起终点格纹段（可选）
  - 地面：大平面 + 网格（grid helper）或淡雾
  - 各弯放一个面向相机的 3D 标签（canvas texture sprite）：弯号 + 名称简写
- 相机：第一人称，贴地 1.2 m，朝前看 ~25 m（look ahead 用 curve point）；按 sim 的 v 推进（sim 时间 → 距离 → curve t）；HUD 显示 弯号 / 速度 / 距离 / 估算圈时；按钮：开始/暂停/重置、视角（切 第一人称 / 追尾 chase）、速度 x1/x2
- 用 `requestAnimationFrame`，窗口 resize 自适应；手机上不要崩（可以提醒桌面体验最佳）
- 页面写清楚：**3D 由中心线示意生成，非真实地形/坡度；速度来自参考模型**

## 4. 导航与首页

- 三个页面 + index 顶部导航统一为：`首页 · 赛道日指南 · 数据 · 第一人称 · 打印`（打印 = window.print()）。
- 首页加一张浅卡片引导：`数据 →`、`第一人称 →` 两个入口按钮。
- 保持 v1 已有功能不坏（点弯号跳转/hash、新手进阶、我的练习、S1/S2/S3）。

## 5. 验收（必须实际做）

- 用 `browser_exec` 打开 `file:///root/zic-analysis/data.html`（1440 与 390）：曲线画出、KPI 有数值、hover tooltip 出现、点弯号跳转 index 卡片、点「跑一圈」能看到圆点在动（页面 innerText/JS 可读到 当前速度 变化）。
- `onboard.html`：canvas 有像素（`canvas.width>0`，截图非全黑）、HUD 出现且速度数字在跑；console 无报错。
- 三个页面 1440 与 390 截图自检，无横向溢出、无重叠。
- `git add -A && git commit -m 'v2: ...'`（**不要 push**，我复核后推）。
- 回报：文件清单、各项结果、是遗留问题、截图路径。
