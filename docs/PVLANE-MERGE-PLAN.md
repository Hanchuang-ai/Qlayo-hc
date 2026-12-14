# Qlayo Core × PVLANE 合并分析

- 当前项目：`qinzeiwang/Qlayo-core` @ `133a63b`（0.1.3，`src` 202 个模块 / 34 个测试文件）
- 参考方案：`qinzeiwang/pvlane-os` @ 0.3.0（`src` 129 个模块 / 45 个测试文件），本地副本 `E:/_qlayo_ref/pvlane-os`
- 判定口径：每个功能点按 **入口 → 参数 → 状态流转 → 操作路径 → 异常处理** 五维比对，差异分为四类：**缺失（L）／弱化（W）／等价（E）／超越（S）**
- 本文只做分析与方案，**未修改任何代码**；合并动作需按第 6 节分批执行

## 0. 结论摘要

| 编号 | 合并项 | 类型 | 价值 | 风险 | 建议 |
|---|---|---|---|---|---|
| M1 | 报告「零布置」语义（已计算=0 块可出报告） | 语义修正 | 高 | 低 | **第一批做** |
| M2 | 桌面端原生 PDF 导出（`desktop:pdf`） | 能力补齐 | 中 | 中 | 第二批 |
| M3 | 3D 建筑立面细节（门窗/层数/主入口） | 表现力 | 中 | 中高 | 第三批 |
| M4 | 流程级回归测试资产（往返/场景/桌面语义） | 质量基建 | 高 | 低 | **与 M1 同批先行** |
| M5 | 离线桌面许可与用户激活闸门 | 发行合规 | 取决于发行方式 | 高 | 需产品决策 |
| N1–N4 | 双引擎、UI 结构、参数上限、入口层级 | — | — | — | **不建议合并** |

一句话结论：Qlayo Core 在产品面上已是 PVLANE 的超集（车棚、实景匹配、i18n、最近项目、邻栋遮挡、测距、多选）；真正值得从 PVLANE 合并回来的只有 **4 项**——其中 3 项是"Qlayo 改写过但丢了语义/能力"，1 项是测试资产。其余同名模块多为重命名后的等价实现，回退合并反而倒退。

## 1. 功能点差异矩阵

图例：L=缺失 W=弱化 E=等价 S=Qlayo 更强

| # | 功能点 | PVLANE 入口 / 参数 / 状态 / 路径 / 异常 | Qlayo 现状 | 差异 |
|---|---|---|---|---|
| 1 | 装机量报告生成 | 报告页 → 生成前跑 `reportReadiness`；参数 `schemeReport(name,regions,total,picture,sunSettings,address)`；状态以 **layoutSignature 判定"已计算"**，0 块也可出；路径 预览 iframe → `showSaveFilePicker` 或桌面 `desktop:pdf`；异常：不支持选择位置时抛"请在 Chrome 或 Edge 中下载报告" | 报告页 → `reportReadiness` 四类拦截（无阵列/区域越界/待更新/占地冲突）+ 屋面重叠 + 阴影遮挡；`schemeReport` 内含车棚、轻质分项；路径 `downloadScheme`（File System Access）；桌面端**只有 `project:save`，无 PDF 通道** | W（零布置语义丢失）＋L（桌面 PDF） |
| 2 | 项目文件导入校验 | `parseProject` 逐域 throw（版本/屋面/阵列/障碍/顶部/规则/颜色/底图/PDF 长度），错误文案逐条 | `parseWorkspace` 校验更广（车棚、轻质、多段线限制、120 MB、data URL 白名单），文案走 i18n，并复用 `parseProject` 兼容 v1/v2 | S |
| 3 | 组件库 | 独立 `module-editor` 弹窗；至少保留 1 种；使用中不可删；公用库；新项目默认组件 | 内联 `module-library-panel` + `saved-module-library`（key v2，兼容 v1）；同样有"≤1 不可删""使用中不可删"、公用库、上限 50 | E（形态不同，能力等价） |
| 4 | 地点与阴影校核 | 城市预设 / 手动经纬度 / 时区 / 冬至真太阳时 9–15 采样；极夜拒绝；坐标距参考点超阈提醒 | 同源且更细：每分钟取样、邻栋与车棚遮挡、可自定义校核窗口；极夜在 `auto-layout.ts:251` throw、地点缺失在 `main.tsx:263` 拦截 | S |
| 5 | 桌面端能力 | preload 暴露 `status/activate/enter/saveFile/exportPdf`；每次启动显示许可；首次用户名校验值 | preload 只暴露 `project:save`（`electron/preload.cjs:3`）；账号走 `/api/auth/me`，core 版为 null | L |
| 6 | 3D 场景建筑 | `flat-facade` 生成层数、窗、门、南向主入口；`delivery-pbr` / `delivery-materials` 交付级材质 | `three.tsx` + `realistic.tsx` + 厂房/车棚/实景材质，**无立面门窗构造**（模块清单无 facade） | L（细节层） |
| 7 | 画布交互 | 中键/空格平移、双击编辑、对象角点缩放（`resize-object`） | `bindPointer`（Shift/Ctrl 多选、框选、测距、方向标记）+ `image-editor` 角点拖拽 + 标定/校平 | S/E |
| 8 | 撤销重做 | `undo-history` + `use-project-history` | 同名同职责，另加 epoch 与文本输入豁免 | E |
| 9 | 手动排布调整 | 布置页 `arrays/angle/spacing` 三子页，`spacing` 可改当前阵列 `rowGap` | `auto-panel` 有"前后净距手动模式"与"手动净距"，`element-list` 可按方向改净距 | E |
| 10 | 最近项目 | 无（只有文件保存） | IndexedDB 最近项目 + 桌面独立存储 | S |
| 11 | 测试覆盖 | 45 个文件，含流程级（`feature-sync`、`qa-workflow`、`user-scenarios`、`project-workflow`）、往返（`workspace-save`）、桌面语义（`desktop-save`）、许可范围（`open-source-scope`） | 34 个文件，以算法/几何/阴影单测为主；缺流程与往返断言 | W |

## 2. 合并候选详述

### M1 报告「零布置」语义

**问题证据**
- Qlayo：`src/scheme-report.ts:18` —— `if(!r.arrays.length||…) return true;`，即"没有阵列"一律判定为待更新；`schemeReport` 在 `:32` 直接 throw。结果：一个物理上装不下组件的屋面（例如 1×1 m）永远无法进入报告。
- PVLANE：`src/layout-state.ts:2` 用 `layoutSignature` 记录"算过没有"，`src/open-source-scope.test.ts` 明确断言"确实布置为零的屋面仍可出报告，未布置不能冒充零结果"；README「报告口径」也写明"已计算但放不下组件的屋面可显示零"。

**合并后预期行为**
- 屋面有三种状态：未布置（无签名）／已计算（签名匹配，`arrays` 可为空）／待更新（签名不匹配）。
- 只有"未布置"和"待更新"拦截报告；"已计算 + 0 块"进入报告，明细显示 0，合计正常。
- 报告就绪条文案区分"待布置"与"已计算 0 块"，不再合并成"待更新"。

**影响范围**
`src/scheme-report.ts`（readiness 判定）、`src/layout-state.ts`（是否需要新增 `layoutCalculated` 标记，或直接以签名存在性代替）、`src/main.tsx:793`（就绪条）、`src/layout-report.tsx`（pending 列表与文案）、`src/workspace-file.ts`（旧文件兼容）、`src/project-document.ts`（文档模型）

**潜在冲突**
- 与 `corresponds to` Qlayo 现有的 `layoutAreaIssues`/`detect` 拦截叠加：必须保持"0 块但轮廓合法"不触发 `layoutAreaIssues`，否则仍被拦。
- 旧项目 JSON 无标记 → 需定义"无标记 = 未布置"，行为回落到现状，避免误放行。

**风险**：低。最坏情况是误放行一个有冲突的屋面，但冲突仍由 `detect` 兜底。

**验证要点**
1. 1×1 m 平屋面 → 布置 → `count=0` → 报告可出，明细 0，合计 0。
2. 新建屋面不布置 → 报告仍拦截，文案为"待自动布置"。
3. 布置后改坡度/组件/间距 → 变"待更新"，拦截。
4. 打开 0.1.3 旧项目 → 全量"待更新"，不误放行。
5. 0 块屋面 + 相邻屋面有冲突 → 仍拦截（冲突优先）。

### M2 桌面端原生 PDF 导出

**问题证据**
- PVLANE：`electron/preload.cjs:9` 暴露 `exportPdf(html,name)`；`src/scheme-report.ts:18` 在桌面环境优先走 `saveFile('report', …)`。
- Qlayo：`electron/preload.cjs:3` 只有 `saveProject`；报告只能走浏览器 `window.print()`，离线包用户会看到系统打印对话框，边距和页眉依赖用户设置。

**合并后预期行为**
- 桌面版报告按钮在 `window.qlayoDesktop` 存在时改为"导出 PDF"，主进程用隐藏窗口 `printToPDF` 生成 A4 横向 PDF 并落盘。
- 取消返回 `null`（与 `project:save` 一致，`electron/main.cjs:59` 已有同样语义）；写入失败弹错误框。

**影响范围**：`electron/main.cjs`（新增 `report:pdf` handler）、`electron/preload.cjs`、`src/scheme-report.ts`（`downloadScheme` 分支）、`src/layout-report.tsx`、`scripts/desktop-stage.mjs` 无需改

**潜在冲突**
- 现有 `reportStyle` 用 `@page{size:A4 landscape;margin:15mm}`，Chromium `printToPDF` 需显式 `landscape:true, printBackground:true` 才能一致，否则版式与浏览器打印不一致。
- CSP 禁止 data URL 字体（`vite.config.ts` 注释已说明），PDF 中文字体必须走本地字体文件，不能用内联。

**风险**：中。打印版式与截图不一致是主要返工点；IPC 新增通道需限制文件名与路径（沿用现有 `saveProject` 的 token 机制）。

**验证要点**
1. 导出 → PDF 可打开、A4 横向、中文不缺字、表格不跨页断裂。
2. 取消 → 返回 null、无残留临时文件。
3. 非法项目名（含 `/ : * ? " < > |`）→ 文件名已清洗。
4. 浏览器模式下行为不变（仍走 `downloadScheme`）。

### M3 3D 建筑立面细节

**问题证据**
- PVLANE：`src/flat-facade.ts`（25 行）按层数/面宽生成 `frame/glass/door` 盒子，南向面自动作为主入口；`delivery-pbr.tsx` + `delivery-materials.ts` 提供交付级混凝土/地面材质。
- Qlayo：模块清单无 `facade`；3D 中厂房为体块 + 屋面构件，截图里缺少门窗，交付说服力弱于 PVLANE。

**合并后预期行为**
- 3D 中每个非车棚屋面体块按 `wallHeight` 生成层数（`round(height/3.3)`）、按面宽分跨生成窗、南向生成门洞；2D 平面不受影响，截图/报告同步体现。
- 材质切换（简单/标准/精细）时立面随档位降级（精细档才生成门窗，简单档保持体块）。

**影响范围**：新增 `src/flat-facade.ts` + `src/flat-facade-mesh.tsx`；接入 `src/three.tsx`（体块生成处）与 `src/render-options.ts`（档位）；可能需要 `src/factory-spec.ts` 配合

**潜在冲突**
- 与 Qlayo 已有 `factory-material` / `realistic.tsx` 的材质体系叠加，容易出现"厂房材质 + 立面材质"两套色板。
- 门窗是独立 mesh，N 个屋面 × 数十个盒子会显著增加 draw call；Qlayo 已有压力测试（3 轮预热），需对比帧率。
- 与阴影剔除：立面凸出 3–8 cm，可能改变 `roof-contact-geometry` 的接触判定或邻栋遮挡的边界。

**风险**：中高。建议按"精细档默认开、标准/简单档关"的开关引入，并保留一键关闭。

**验证要点**
1. 单屋面/多屋面 3D 截图对比（门窗数量、层数、主入口朝南）。
2. 压力测试 3 轮帧率不低于合并前 90%。
3. 阴影/遮挡回归：`neighbor-shadows`、`shadow-regressions`、`roof-contact-geometry` 全绿。
4. 报告三维图仍能正常截图（`onCaptureReady`）。

### M4 流程级回归测试资产

**问题证据**
- PVLANE 有 45 个测试文件，其中 7 个是流程/往返/桌面语义级：`feature-sync`（保存重开保留坐标、顶部组件、完成状态、报告装机量；极夜与未确认地点不能绕过；拒绝非法附属建筑参数）、`qa-workflow`（凹多边形+多屋面+换组件后重算与保存重开）、`user-scenarios`（空项目占位、轮廓缩小不丢对象）、`project-workflow`（全输入往返、非法导入拒绝、图片矩形映射）、`desktop-save`（保存取消/失败区分）、`standard-fallback`（双坡从屋脊起排）、`open-source-scope`（许可范围与零布置报告）。
- Qlayo 34 个测试以几何/阴影/排布算法为主，缺"保存→重开→再报告"的端到端断言。

**合并后预期行为**：新增 6–8 个 `*.test.ts`，覆盖上述语义；不改产品代码，只固化行为。

**影响范围**：仅新增测试文件；可能新增 `src/test-helpers/`（构造最小工程）

**潜在冲突**：PVLANE 测试直接调用 `newRoof()`/`parseWorkspace()`/`autoLayout()` 的三参签名；Qlayo 的 `autoLayout`/`parseWorkspace` 已扩参（车棚、多屋面、neighbor sources），需要适配层。

**风险**：低（不触产品路径），但**改写工作量**是主要成本，且断言可能与 Qlayo 的新语义（如 100 排上限）冲突，需要逐条判断是"应当保留"还是"应当更新"。

**验证要点**：`npm test` 全绿；新增用例在故意破坏对应行为时能失败（做一次变异验证）。

### M5 离线桌面许可与激活闸门（需决策）

**问题证据**
- PVLANE：`desktop:status/activate/enter` + 每次启动许可提示 + 用户名首次校验值（README「Windows 离线版」）。
- Qlayo：`src/account.ts` 走服务端 `/api/auth/me`，`coreEdition` 下恒为 null，桌面包无任何许可/用户闸门。

**是否合并取决于发行方式**：若 Qlayo Core 仍要发 Windows 离线安装包，许可条款要求"每次启动显示使用与许可说明"，则需要合并；若只做云端/浏览器分发，则**不要**合并。

**潜在冲突**：与云端账号体系并存会产生两套身份（离线用户名 vs 服务端账号），`logout`/`goHome` 状态流转需重写。

**风险**：高（涉及合规与身份模型），建议单独立项，不与 M1–M4 同批。

## 3. 不建议合并

| 编号 | 项 | 理由 |
|---|---|---|
| N1 | `babylon.tsx` 双 3D 引擎 | PVLANE 同时带 three 与 Babylon（`@babylonjs/core` 依赖）。Qlayo 已收敛到 three + `@react-three/fiber`，引回等于双引擎维护、包体 +数 MB、材质/阴影两套实现。 |
| N2 | UI 结构回退（`site-panel`/`pitch-panel`/`roof-type-selector`/`module-editor`） | Qlayo 已重构为 `new-region`/`region-form`/`region-panel`/`module-library-panel`，并加了 `top-bar` 步骤条、i18n、折叠侧栏。回退等于丢掉这些改造。 |
| N3 | 参数上限回退（平屋面 3 排 / 双坡 6 排） | Qlayo `MAX_FLAT_TABLE_ROWS=100`，是明确的产品增强（CHANGELOG 0.1.3「平屋面最大连排数提高到 100 排」）。合并 PVLANE 的 `validLayoutOptions` 会把它卡回 3/6。 |
| N4 | 多边形/单坡入口下放次级菜单 | Qlayo 已将多边形提到主入口（双坡/连坡支持多边形轮廓），是刻意改进；PVLANE 的"其他屋面类型"层级不适用于 Qlayo 的屋面类型集合。 |

## 4. 已具备、无需重复投入（对照清单）

合并前请先确认以下能力已存在，避免重复移植：

- 极夜/无有效日照阻断：`src/auto-layout.ts:251`、`src/main.tsx:263`、`src/shadow-notice.tsx:18`
- 地点缺失阻断：同上 `checkLocation`
- 导入非法数据拒绝：`src/workspace-file.ts:27-55`（逐域 i18n 文案）
- 组件库删除保护：`src/module-library-panel.tsx:46-47`（≤1 不可删、使用中不可删）
- 对象角点拖拽缩放：`src/image-editor.tsx:58,239,445`（`reshape-object` intent）
- 撤销/重做：`src/undo-history.ts`、`src/use-project-history.ts`
- 手动排间净距：`src/auto-panel.tsx:100-104`、`src/element-list.tsx:138`
- 报告前置校验：`src/scheme-report.ts:14-32`
- 最近项目：`src/recent-projects.ts`（PVLANE 无，此为 Qlayo 独有）

## 5. 可执行合并清单

> 顺序原则：先建防线（M4）→ 再修语义（M1）→ 再补能力（M2）→ 最后做表现（M3）；M5 单独立项。

### 批次 1：M4 测试防线（不改产品行为）

1. 建 `src/test-helpers/project.ts`：封装最小工程构造（`newRoof` + `parseWorkspace` + `autoLayout` 的 Qlayo 签名）。
2. 逐条移植并改写：`feature-sync`、`project-workflow`、`workspace-save`、`user-scenarios`、`qa-workflow`、`desktop-save`、`standard-fallback`。
3. 每条用例标注"保留 / 更新"：Qlayo 语义已变化的（连排上限、车棚、轻质）标 `update` 并写清新断言。
4. 验收：`npx vitest run` 全绿，新增文件数 ≥ 6。

回滚点：仅新增文件，直接删除即可。

### 批次 2：M1 报告零布置语义

1. 在 `RoofDesign` 增加 `layoutCalculated?: boolean`（或复用签名存在性，二选一，**优先复用签名**，减少迁移面）。
2. 改 `reportReadiness`：`!r.arrays.length` 不再单独判待更新，改为 `!r.layoutSignature` 判"未布置"、签名不匹配判"待更新"。
3. 改就绪条文案：区分"待自动布置 / 已计算 0 块 / 待更新"。
4. 兼容：`parseWorkspace` 读旧文件时无签名 → 视为未布置（行为与现状一致）。
5. 验收：第 2 节 M1 的 5 条验证要点。

回滚点：`scheme-report.ts` 单文件可回退，签名逻辑不改动。

### 批次 3：M2 桌面 PDF

1. `electron/main.cjs` 增 `ipcMain.handle('report:pdf', …)`：`BrowserWindow({show:false})` 载入 HTML → `webContents.printToPDF({landscape:true,printBackground:true,pageSize:'A4'})` → 保存对话框 → 写盘。
2. `electron/preload.cjs` 增 `exportPdf`。
3. `src/scheme-report.ts` 的 `downloadScheme` 增加桌面分支（优先 `qlayoDesktop.exportPdf`）。
4. 验收：第 2 节 M2 的 4 条验证要点；桌面 `npm run desktop:pack` 后手工验一遍。

回滚点：新增 IPC 独立，删除 handler 与 branch 即恢复。

### 批次 4：M3 立面细节

1. 移植 `flat-facade.ts`（纯函数，无依赖），先写单测。
2. 新增 `flat-facade-mesh.tsx`，接 `three.tsx` 的体块生成处，**仅在精细档**启用。
3. 统一材质来源：复用 `factory-material`，不引入 `delivery-pbr` 的第二套色板。
4. 验收：截图对比 + 压力测试 + 阴影回归。

回滚点：开关关闭即回到纯体块。

## 6. 验证要点汇总

| 层级 | 命令 / 手段 | 通过标准 |
|---|---|---|
| 类型 | `npx tsc --noEmit` | 0 error |
| 单测 | `npx vitest run` | 全绿，且新增用例数、覆盖语义符合批次目标 |
| 构建 | `npx vite build` | 成功，`dist` 体积增幅可解释 |
| 冒烟 | `npx vite --host 127.0.0.1` + 无头 Edge 截图 | 首页/新建/布置/报告四步可达 |
| 桌面 | `npm run desktop:pack` + 手工 | PDF 导出、取消、失败三种路径 |
| 回归重点 | `neighbor-shadows`、`shadow-regressions`、`roof-contact-geometry`、`gable-*` | 全绿（M3 必跑） |
| 数据兼容 | 打开 0.1.3 保存的 JSON | 不报错、状态判定符合 M1 规则 |

## 7. 风险登记

| 风险 | 触发项 | 后果 | 缓解 |
|---|---|---|---|
| 误放行冲突屋面 | M1 | 报告中出现重叠布置 | `detect` 冲突仍优先拦截；用例覆盖 |
| 打印版式与浏览器不一致 | M2 | 交付物返工 | 固定 `printToPDF` 参数，截图与 PDF 双对比 |
| 立面色板分裂 | M3 | 3D 观感不统一 | 复用 `factory-material`，禁止 `delivery-pbr` |
| 帧率下降 | M3 | 压力测试不达标 | 精细档开关 + instanced mesh |
| 测试断言与新语义冲突 | M4 | 需逐条裁决 | 标注 `keep/update`，先绿后严 |
| 身份模型双轨 | M5 | 登录/许可状态混乱 | 单独立项，不与 M1–M4 同批 |

## 8. 附：如何复核本文结论

```sh
# 参考仓库（已在本地）
ls E:/_qlayo_ref/pvlane-os/src

# 模块差异（去掉测试文件后）
ls E:/_qlayo_ref/pvlane-os/src | grep -v '\.test\.' | sed 's/\.[a-z]*$//' | sort -u > /tmp/pv.txt
ls E:/Qlayo-core/src | grep -v '\.test\.' | sed 's/\.[a-z]*$//' | sort -u > /tmp/qc.txt
comm -23 /tmp/pv.txt /tmp/qc.txt   # 参考独有
comm -13 /tmp/pv.txt /tmp/qc.txt   # 当前独有
```
