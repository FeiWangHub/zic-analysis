# ZIC Analysis

珠海国际赛车场（Zhuhai International Circuit, ZIC）逐弯指南 —— 4.319 km · 14 弯（右 10 / 左 4）· 顺时针 · 落差 11–12 m · 主直道 ≈900 m · T10→T11 ≈500 m。

纯静态、无构建：`index.html` / `guide.html` / `data.html` / `onboard.html` + `styles.css` + 页面脚本 + `assets/*.js`，`file://` 直接打开就能看。依赖已本地化（`assets/vendor/d3.min.js`、`assets/vendor/three.min.js`），不需要 npm。

## 页面

- **`index.html`** — 可点 SVG 赛道图 + 14 张弯道卡
  - 新手 / 进阶 两套口径切换（进阶多出 拖刹 / 路肩 / 超车 / 分段）
  - S1 / S2 / S3 分段筛选
  - 点弯号 → 跳到对应卡片并高亮（URL 带 `#T7`，可分享/刷新定位）
  - 「我的练习」：每弯记 日期 / 圈速 / 备注（localStorage，键 `zic_notes`）
  - 「打印速查卡」：A4 每弯一卡
- **`guide.html`** — 赛道日指南 L0：赛道概况、赛前准备、进出维修区、旗语表、旗手与安全车、赛车线基础、术语表
- **`data.html`**（导航「数据」）— 速度–距离曲线（D3）
  - 1D 参考速度模型（`assets/sim.js`）：5 m 采样、弯心速度上限、直道极速上限，前向加速 0.32 g + 反向刹车 0.85 g 两遍取最小
  - KPI：估算单圈 / 最高速 / 最低速 / 平均速度；S1/S2/S3 分段底色、弯位竖线、弯号、弯心速度点
  - hover / 触摸：竖直光标 + tooltip（距离 / 速度 / 当前弯）；点弯号 → `index.html#T4`
  - 新手 / 进阶（进阶加刹车区、弯心速度、出弯加速段短注）；弯号 显示/隐藏
  - 「▶ 跑一圈」动画：圆点按 `sim.v` 沿赛道跑，图上光标同步，x1/x2/x4 倍速、重播、实时读数
  - **参考模型，非实测**
- **`onboard.html`**（导航「第一人称」）— three.js 3D 赛道自动跑圈
  - 由 `assets/geo.js` 中心线生成 CatmullRom 闭合曲线 → 12 m 宽赛道带 + 两侧白线 + 起终点格纹 + 弯号 Sprite + 路边标杆 + 地面网格与淡雾
  - 视角：第三人称（高位跟随，默认）/ 追尾 / 第一人称（贴地 1.2 m）；开始 / 暂停 / 重置；倍速 0.25x / 0.5x / x1 / x2；🔊 音效开关
  - HUD：弯号 / 速度 / 距离 / 圈时与估算单圈；WebGL 不可用时给降级提示
  - **3D 由中心线示意生成，非真实地形/坡度；速度来自参考模型**

## 目录

```
index.html      首页（地图 + 弯道卡 + v2 入口卡）
guide.html      赛道日指南
data.html       数据页（D3 速度–距离曲线 + 跑一圈动画）
onboard.html    第一人称（three.js 3D 赛道跑圈）
styles.css      样式（含 @media print）
app.js          首页渲染 / 交互 / localStorage
speed.js        data.html：图表 / hover / 动画
onboard.js      onboard.html：three.js 场景 / 相机 / HUD
assets/data.js  window.ZIC（14 弯数据）+ window.ZIC_MAP（赛道折线 d + 弯号锚点）
assets/geo.js   window.ZIC_GEO（中心线 pts 200 点、cum、totalPx、cornerFrac、meters=4319）
assets/sim.js   window.ZIC_SIM.build() 参考速度模型（dist / v / t / lap / cornerAt / atTime）
assets/vendor/  d3.min.js（v7）+ three.min.js（UMD，全局 THREE）
SPEC-v1.md      v1 需求
SPEC-v2.md      v2 需求
```

## 数据口径

- 赛道事实：ZIC 官网 / 官方 14 弯编号
- 逐弯描述：CTCC 车手逐弯讲解（腾讯体育）与公开赛道资料
- 刹车点 / 弯心 / 油门点：**参考基准线**，按家用性能车标定；一切以你的车况、天气、现场教练与旗语为准
- 速度模型（`assets/sim.js`）：**参考模型，非实测**；弯心速度上限与直道极速上限均为估计值，按约 200 hp 家用性能车标定；3D 赛道由中心线示意生成，非真实地形/坡度
- 只在封闭赛道内练习；发现刹不住：直线冲进缓冲区，别硬转

## 本地预览

```bash
# 直接打开，或起个静态服务
python3 -m http.server 8080
```

## 路线图

- [x] v0 14 弯卡片 + 可点地图 + 新手/进阶
- [x] v1 指南页 / 我的练习 / 打印 / 移动端 / 方向箭头与图例
- [x] v2 D3 速度–距离曲线、赛线动画
- [x] v2 three.js 3D 赛道 / 第一人称自动跑圈
- [ ] v3 AI 教练（边缘函数调用模型）

## 更新

- v2.1：onboard 增加「第三人称（高位跟随）」视角（默认）+ 0.25x / 0.5x 倍速
- v2.2：车按**推荐走线（外—内—外）**跑（`assets/racingline.js`，路面黄线）；新增 🔇 音效开关（Web Audio 合成引擎声 + 胎噪，无音频文件）
- v2.3：onboard 音效完善（Web Audio 引擎声随速度、胎噪随横向 G，🔊 开关可静音）
