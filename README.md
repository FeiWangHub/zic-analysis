# ZIC Analysis

珠海国际赛车场（Zhuhai International Circuit, ZIC）逐弯指南 —— 4.319 km · 14 弯（右 10 / 左 4）· 顺时针 · 落差 11–12 m · 主直道 ≈900 m · T10→T11 ≈500 m。

纯静态、无构建：`index.html` + `styles.css` + `app.js` + `assets/data.js`，`file://` 直接打开就能看。

## 页面

- **`index.html`** — 可点 SVG 赛道图 + 14 张弯道卡
  - 新手 / 进阶 两套口径切换（进阶多出 拖刹 / 路肩 / 超车 / 分段）
  - S1 / S2 / S3 分段筛选
  - 点弯号 → 跳到对应卡片并高亮（URL 带 `#T7`，可分享/刷新定位）
  - 「我的练习」：每弯记 日期 / 圈速 / 备注（localStorage，键 `zic_notes`）
  - 「打印速查卡」：A4 每弯一卡
- **`guide.html`** — 赛道日指南 L0：赛道概况、赛前准备、进出维修区、旗语表、旗手与安全车、赛车线基础、术语表

## 目录

```
index.html      首页（地图 + 弯道卡）
guide.html      赛道日指南
styles.css      样式（含 @media print）
app.js          渲染 / 交互 / localStorage
assets/data.js  window.ZIC（14 弯数据）+ window.ZIC_MAP（赛道折线 d + 弯号锚点）
SPEC-v1.md      v1 需求
```

## 数据口径

- 赛道事实：ZIC 官网 / 官方 14 弯编号
- 逐弯描述：CTCC 车手逐弯讲解（腾讯体育）与公开赛道资料
- 刹车点 / 弯心 / 油门点：**参考基准线**，按家用性能车标定；一切以你的车况、天气、现场教练与旗语为准
- 只在封闭赛道内练习；发现刹不住：直线冲进缓冲区，别硬转

## 本地预览

```bash
# 直接打开，或起个静态服务
python3 -m http.server 8080
```

## 路线图

- [x] v0 14 弯卡片 + 可点地图 + 新手/进阶
- [x] v1 指南页 / 我的练习 / 打印 / 移动端 / 方向箭头与图例
- [ ] v2 D3 速度–距离曲线、赛线动画
- [ ] v2 three.js 3D 赛道 / 第一人称自动跑圈
- [ ] v3 AI 教练（边缘函数调用模型）
