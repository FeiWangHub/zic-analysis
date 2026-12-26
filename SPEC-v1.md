# ZIC Analysis · v1 需求（无构建静态站）

站点：`/root/zic-analysis/`，仓库名 `zic-analysis`，品牌名 **ZIC Analysis**（副标题：珠海国际赛车场 · 弯道指南）。
现状：v0 已跑通（`index.html` + `styles.css` + `app.js` + `assets/data.js`），14 弯卡片 + 可点 SVG 地图 + 新手/进阶切换 + S1/S2/S3 筛选。
约束：**不加构建步骤**（不用 npm、不用框架）；`file://` 直接能开；数据继续放 `assets/data.js` 的 `window.ZIC` / `window.ZIC_MAP`。

## v1 要做的事

### A. 首页（index.html）升级
1. 标题区改为 `ZIC Analysis`，保留 `4.319 km · 14 弯（右 10 / 左 4）· 顺时针 · 落差 11–12 m · 主直道 ≈900 m · T10→T11 ≈500 m`。
2. 地图：
   - 加**行驶方向箭头**（顺时针，放在主直道 + 长斜直道两处，SVG marker）
   - 加**图例**：红圈=难度 5、红/黄=当前选中、T4/T7/T11 高亮说明
   - 加起终点线 + 主直道文字
   - 支持选中态：点击弯号 → 卡片滚动 + 高亮 + `location.hash = #T7`（刷新可定位）
3. 卡片：保持 4 格 + 易错/教练/练法；进阶模式（body `hide-pro` class）展开拖刹/路肩/超车/分段；空字段自动隐藏。
4. 新增 **“我的练习”**（localStorage，key `zic_notes`）：
   - 每张卡底部有一个小的「+ 记一笔」，存 {日期, 圈速, 备注}，能列出/删除
   - 页面底部或顶部有一个「我的练习」汇总区（最近 5 条）
5. 移动端：<980px 单列；390px 宽度不能横向滚动；触控热区 ≥ 40px。

### B. 新页面 guide.html（赛道日指南 L0）
- 内容：赛道概况（数据同首页）、赛前准备（装备/检查）、进出维修区流程、**旗语**（绿旗、黄旗、红旗、蓝旗、黑白格、白旗、红黄条纹）、旗手/安全车、赛车线基础（早刹—慢进—快出、视线、一次刹到位）、常见术语表（apex、trail brake、kerb、understeer/oversteer、dirty air、lift-off、straight-line braking、racing line…）。
- 顶部有返回首页链接 + 与首页一致的导航条。
- 免责声明同首页。

### C. 打印
- `@media print`：每弯一卡（A4，黑白/低墨），隐藏导航/交互按钮；guide.html 也支持打印。
- 首页加一个「🖨 打印速查卡」按钮（`window.print()`）。

### D. 站点通用
- 顶部导航条：`ZIC Analysis` | 首页 · 赛道日指南 · 打印
- 页脚：数据来源（ZIC 官方 14 弯编号 · CTCC 车手逐弯讲解 · 公开资料）+ 免责声明（参考基准线、以教练与旗语为准、只在封闭赛道）。
- title / meta description 用 `ZIC Analysis`。
- 不改坏 v0 已有功能。

## 验收（必须做）
- 用浏览器打开 `file:///root/zic-analysis/index.html`（1440 宽）与 390 宽各截图检查：无横向滚动、无文字重叠、地图闭合 14 弯。
- 截图确认：点弯号跳转、进阶模式 4 个标签、我的练习能存能删（用 localStorage 测一次）。
- 报告：改了哪些文件、每项完成情况、遗留问题。
