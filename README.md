# 黄河馆藏图谱

沿黄九省（区）18 家博物馆馆藏与客流可视化平台。纯展示型：只呈现数据事实，不做因果推断、好坏评价或结论性排名文案。

- 技术栈：Vite 7 + React 19 + TypeScript；图表为本地手写 SVG，无在线地图、无外部字体、无密钥 API。
- 数据源：项目根目录三份 JSON，只读导入，按 `博物馆ID` 关联。
- 参考设计：`docs/李肇敏 张佳音 海报.pdf`（已完成海报，未重做）；任务书位于 `docs/任务书_黄河馆藏图谱(1).docx`。

## 快速开始

环境：Node.js 20+（已在 Node 26 / Windows 11 验证）。

```bash
npm install
npm run dev
```

打开终端提示的本地地址（默认 `http://127.0.0.1:5173/`）。

生产预览：

```bash
npm run build
npm run preview
```

## 页面

| 模块 | 内容 | 主图 |
|---|---|---|
| 00 总览 | 暖纸色山水背景、书法主标题、九省流域示意标记、2025 年四项总览数字；通过左侧导航进入 M1—M5 | 全幅水墨山水黄河素材 |
| M1 全景地图 | 全国 34 个省级行政区底图、沿黄九省高亮与 18 馆点位、独立黄河干流图层、滚轮缩放/拖动平移与重置视图、指标条、18 馆名录、客流/馆藏切换 | 本地离线矢量地图（Albers 等积圆锥投影） |
| M2 省域对照 | 九省省博馆藏份额 vs 客流份额；横轴「省博占本省两馆的份额（%）」、纵轴省份；完整图例与点标签、差值标题及说明、计算方式；悬停同步高亮分省明细 | 哑铃图 |
| M3 馆藏质量 | 2021—2025 珍贵文物构成、相对 2021 变化率、前五清单；点击方块就近弹出五年轨迹卡片；顶部搜索/年份/图例；底部满宽九省柱图 | 平方根面积矩形树图 + 就近浮动轨迹卡 |
| M4 单馆档案 | 视觉重点身份卡、四项指标、五年客流/藏品分轴折线（拖动/悬停/点击或滑块切换年份）、主馆与对比馆选择、双馆同面板双折线与悬停气泡、身份卡下「两馆对比」卡、18 馆位置刻度、五年表、3 张 3:2 藏品卡 | 共享年份轴的双面板双馆折线 + 年份滑块 |
| M5 数据说明 | 指标字典、静态/按年字段、派生公式、来源与核验、清洗、覆盖、基线差异 | 说明表 |

默认落地页为「总览」。首页不显示顶部面包屑、口径说明与筛选栏，使用 2025 年九省 18 馆的全量口径。M1—M3 顶栏保留省份筛选；M4 移除省份筛选，改由身份卡内博物馆切换控件操作；M5 作为静态说明页不显示筛选控件。年份选择器位于 M1—M4 的主图标题/工具栏旁，每页一个；首页与 M5 不显示年份选择器。

视觉采用「黄河矿物色」：全站页面底色统一为首页的浅暖纸色，内容绘制区域为白色；省博河石蓝、特色馆陶土橙。全站新增 ID 绑定的 `museumColorMap`（`src/data/museumColors.ts`），18 家馆各持固定馆色，首页、M1–M5 统一调用，不随排序、年份或筛选改变。界面与数据文字统一使用 "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif；仅首页主标题与普通页面大标题使用宋体/衬线字体。字号、表格行高、内部滚动、卡片间距与 125% 缩放适配统一定义在 `src/typography.css`。首页使用深绿书法标题与赭橙重点数字，并复用项目内 `public/assets/ink-river-map.jpg` 作为柔化边缘的全幅山水背景，叠加九省流域示意标记。全局颜色维护在 `src/styles.css` 与 `src/home-landing.css` 的 CSS 变量中。

M2 对照数据采用 **馆藏份额 = 陶土橙圆点，客流份额 = 青绿色方块**；M4 单馆趋势保持客流 / 馆藏既有配色，双馆对比时 **主馆 = 深青绿，对比馆 = 陶土橙**。

## 数据接入与校验

数据文件保持在项目根目录：

```text
博物馆基础信息.json
年度指标明细.json
特色藏品明细.json
```

数据层在 [src/data/raw.ts](src/data/raw.ts) / [src/data/model.ts](src/data/model.ts) 中只读导入并校验：

- 18 馆、9 省、省博/特色馆各 9；每馆 5 条年度记录、3 件代表性藏品。
- ID 关联、馆名一致性、年度重复与缺失检查。
- 角色映射由任务书取样规则按 ID 显式维护，不从 `题材类型` 推断。
- 失败时显示带文件路径与诊断信息的数据错误页，不使用示例数据充数。

运行数据校验并生成报告：

```bash
npm run validate
```

- 控制台报告，并写入 `reports/data-validation.txt` 与 `reports/data-validation.json`。
- **已知差异：2025 年藏品源值合计 2,418,266 件/套，任务书基线为 2,448,186 件，差 −29,920 件。** 平台展示源值，不修改 JSON，不在 M5 掩盖差异。
- 2021 年 B11 陕历博藏品 1,725,754 → 2022 年 108,697 的显著波动原样保留，需人工核对。
- 完整审计结论见 [DATA_AUDIT.md](DATA_AUDIT.md)。

## 藏品图片素材

M4 的代表性藏品图片来自 `18家博物馆特色藏品表.xlsx` 的**原始嵌入图片**，不是工作表截图，也没有二次压缩。工作簿以只读方式复制到 `docs/18家博物馆特色藏品表.xlsx`，原文件未修改。

重新执行提取：

```bash
python scripts/extract_collection_images.py
```

依赖离线 Python 包 `openpyxl` 与 `Pillow`。脚本会：

- 仅读取 `特色藏品` 工作表；
- 按每馆 5 行区块和 C/D/E 三列图片锚点，将 54 张图片归到馆与藏品槽位；
- 再按博物馆名称 + 藏品名称与项目 JSON 精确匹配；对 5 个 Excel 馆名简称使用明确的一对一别名；
- 将原图写到 `public/assets/collections/<博物馆ID>/`；
- 生成 `src/data/collection-images.json`、`reports/collection-image-map.csv` 和人工复核清单 `reports/collection-image-review.md`。

当前结果：54 张原图全部唯一匹配。此前 B08 第 2 件在 JSON 中误记为“鎏金铜牛 / 青铜”，已依据工作簿同区块修正为“迦陵频伽 / 陶器”，来源 URL 未改；修正后图片与 M4/M5 同步更新。

用户补充的两张图片作为精确覆盖使用，见 `src/data/collection-image-overrides.json`：

- B09 内蒙古博物院第 3 件“北魏牛头鹿角形金步摇”（Excel E42，类别 E44=金银器、年代 E45=北魏）→ `public/assets/collections/provided/B09-step-shake.png`
- B08 西夏陵博物馆第 2 件“迦陵频伽”（Excel D37，类别 D39=陶器、年代 D40=西夏）→ `public/assets/collections/provided/B08-kaling.png`

裁图脚本 `scripts/prepare_provided_collection_images.py` 会去掉表格文字/边框，保留完整藏品主体，并补成 3:2 画布；两张图都已唯一匹配，没有待确认项。

## 地理底图数据

M1 的全国省级行政区底图与黄河干流均来自公共地理数据，并已本地离线保存：

- 省界：`china-provinces-aliyun.json`（阿里云 DataV.GeoAtlas `100000_full.json`）。包含全国 34 个省级行政区（23 省、5 自治区、4 直辖市、2 特别行政区，另含台湾省）；原始坐标系为 GCJ-02，`scripts/prepare_map_data.py` 按公开算法转换为 WGS84，仅保留 `level=province` 的 34 个行政区。
- 河流：`ne_50m_rivers_lake_centerlines.geojson`（Natural Earth 1:50m Rivers + Lake Centerlines，公有领域；取 Huang / Yellow 的 River 要素）。
- 本地源文件与校验值：`docs/map-sources/`、`reports/map-sources.sha256`
- 离线输出：`src/data/map/provinces.json`（34 个行政区，其中 9 个 `isYellowRiver`）、`src/data/map/yellow-river.json`
- 复现脚本：`python scripts/prepare_map_data.py`
- 投影：Albers 等积圆锥投影（中心经线 105°E，标准纬线 25°N / 47°N）；省界、黄河与 18 馆经纬度点全部经同一 `projectLonLat` 投影。
- 视觉层级：沿黄九省（青海、四川、甘肃、宁夏、内蒙古、陕西、山西、河南、山东）使用暖色底与深轮廓；其他 25 个省级行政区使用浅色底与清晰细轮廓；当前筛选省份在九省中进一步金色高亮。
- 黄河干流为独立 `<g class="river-layer">` 图层；省界、黄河和点位均由本地数据计算，不在运行时请求外部服务。
- M1 地图支持鼠标滚轮以指针为中心缩放（100%—400%）和按住拖动平移；缩放/平移仅作用于同一 `map-viewport` 组，省界、黄河、点位与标注共用变换。鼠标离开地图区域后滚轮交还页面滚动；右上角显示缩放比例并提供“重置视图”。

## 自动检查

```bash
npm run build       # tsc --noEmit + vite build
npm run smoke       # 196 项浏览器交互 / 响应式 / 图表对齐 / 高度再分配 / M3 铺满页面 / M2 图例工具栏 / M4 身份卡 / 前五位留空行 / 说明文字删减 / 气泡层 / 馆色一致性 / 同比去重 / 字体 / 无异常检查
npm run screenshots # 首页 + 五页 1600×900、3200×1800 与窄屏截图
```

`screenshots/`：

- `home.png`、`m1.png`—`m5.png`：1600×900。
- `2x/home.png`、`2x/m1.png`—`2x/m5.png`：3200×1800（2 倍图）。
- `m1-province-focus.png`、`m1-zoomed.png`、`m2-focus.png`、`m3-selected.png`、`m3-trend-switched.png`、`m4-b09-step-shake.png`、`m4-b08-images.png`、`m5-focus.png`：省域高亮、滚轮缩放、轨迹切换、用户补充图、联动与深链状态证据。
- `mobile-home.png`、`mobile-m1.png`、`mobile-m3.png`、`mobile-m4.png`、`mobile-m5.png`：390×844 窄屏。

截图由 `scripts/screenshots.mjs` 使用本机 Chrome / Edge 的 DevTools Protocol 生成，读取构建后的真实 HTML，不是另画的静态图。设置 `CHROME_PATH` 可指定浏览器路径。截图和交互检查报告分别写入 `reports/screenshot-report.json`、`reports/ui-smoke.json`。

## 验证结果（2026-12-16）

- `npm run build`：通过。
- `npm run validate`：结构校验通过；1 项基线差异、1 项年度异常提示、2 个共用来源 URL 提示。
- `npm run smoke`：196 / 196 项通过，覆盖 M1 真实省界/独立黄河图层/省域高亮、初始完整居中、滚轮以指针为中心缩放、拖动平移与同组对齐、缩放按钮与重置、地图外滚轮不拦截，M2 横纵轴/完整图例/点标签/差值公式/悬停联动，M3 就近五年轨迹卡（悬停/点击/Esc/搜索/底部柱图）、Treemap 与阅读提示底边对齐、右栏等距与卡片内边距一致、Treemap 底排全色块底边对齐基准线（含西夏陵/柳湾）、间隙 6–8px、图注间距 20–24px 与小屏滚动对齐、阅读提示卡片自动高度与 16–18px 内边距、筛选不足5馆时前五位卡片固定5行留空占位且再次点击/重置恢复九省全量，M4 滑块、折线图拖动、主馆/对比馆选择、双面板双馆折线、折线图与五年数据表约 3:1 高度再分配（图表面板约 75%、五年表约 25%、行高 20px、提示/脚注间距 8–10px、模块间距 12px、小屏表格横向滚动）、悬停单行提示、年份点/坐标轴标签/滑块刻度点选同步、点击气泡层（四列指标对比表、正负差值配色、金色描边、点击同点/空白/Esc/关闭按钮、悬停不弹窗、真实鼠标点击与拖动）、图表与滑块共用 yearPositions 的逐像素对齐、响应式宽度重算、恢复单馆及 Excel 原图，M5 来源核验状态，以及 1366/1024/390 响应式检查。

## 已知限制

1. M1 底图省界采用阿里云 DataV.GeoAtlas 全国 34 个省级行政区边界（原始 GCJ-02，构建时转换为 WGS84），黄河干流采用 Natural Earth 1:50m（WGS84，公有领域），均本地离线保存；省界、河流与点位统一用 Albers 等积圆锥投影。地图数据不用于测绘或行政边界判读，运行时不请求外部地图服务。
2. 年度指标 JSON 未附逐馆来源 URL/采集日期。M5 的来源与核验状态按项目复核记录统一显示为“已审核”；本次运行环境未重新联网抓取 URL。
3. 54 条藏品来源链接访问日期均为 2026-12-07；M5 状态按项目复核记录显示“已审核”，本次运行环境未重新联网复核。M4 图片来自工作簿原始嵌入图（54/54 匹配），其中“北魏牛头鹿角形金步摇”和“迦陵频伽”使用用户补充裁图；平台不下载或盗链图片。
4. 任务书正文称藏品/珍贵文物为 2025 年口径，附录与 JSON 实际提供 2021—2025 年度值；平台按 JSON 实际年度覆盖展示，并在 M5 说明。
5. M5 主说明区在 1600×900 内完整呈现；54 条逐项来源清单和文件指纹是需要向下滚动展开的附录区。
6. M4 图片已从 Excel 原始嵌入图提取 54/54 张；B08 第 2 件已按工作簿更正为“迦陵频伽 / 陶器”。
7. M4 为避免双轴误读，以共享年份轴的两个独立纵轴面板展示客流和藏品，不把两条线的高度直接比较。

## 目录

```text
src/
  data/        类型、只读导入、校验、派生计算
  charts/      地图布局、矩形树图算法
  components/  页面壳、图例、错误页、图标
  pages/       总览首页与 M1—M5
  redesign.css 分析页矿物色与开放式版式
  home-landing.css 首页暖纸、书法标题与山水背景
  lib/         数字格式
scripts/
  validate-data.mjs   数据校验
  smoke-ui.mjs        CDP 交互烟测
  screenshots.mjs     截图 + 布局报告
docs/          任务书、海报及提取资料
screenshots/   页面截图与状态证据
reports/       自动检查报告
DATA_AUDIT.md
REVIEW_CHECKLIST.md
PROMPT_CHANGELOG.md
```
