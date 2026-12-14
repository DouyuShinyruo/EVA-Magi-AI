# 前端代码结构说明

本文档说明 `frontend/` 中的代码分层、运行入口、数据流和扩展约定。前端使用 React、TypeScript、Vite 和 Vitest，判定完全在浏览器内执行。

## 目录总览

```text
frontend/
├── asset/                              原始图像资源
├── design_test/                        未接入当前产品流程的页面与组件
│   ├── bios-start/                     BIOS 自检动画组件与入口
│   ├── decision-console/               旧完整控制台组件与入口
│   ├── eva-waveform/                   Three.js EVA 相位示波器实验
│   ├── magi-boot/                      MAGI 几何动画独立预览入口
│   └── nerv-logo-anime/                NERV 标志动画组件与入口
├── index.html                          主应用 HTML 入口
├── decision-home-anime-original.html          原作风格直连页预览入口
├── src/
│   ├── app/                              主应用组装与全局样式
│   ├── domain/                           跨界面、跨服务领域类型与主页模式
│   ├── features/
│   │   ├── boot-intro/                  主页 CRT/POST 开机层
│   │   ├── decision-console/            主页复用的控制台原语与配置
│   │   ├── decision-home/               当前主页、节点配置、历史与明细
│   │   ├── magi-boot/                   开机流程复用的 MAGI 几何启动组件
│   │   ├── decision-home-anime-original/       原作风格直连界面与预览页
│   ├── services/                         决策服务接口、轮询与组合根
│   └── vite-env.d.ts                    Vite 生成的类型声明
├── package.json                        前端依赖与命令
├── tsconfig*.json                      TypeScript 配置
└── vite.config.ts                      Vite/Vitest 及多页构建配置
```

`frontend/dist/` 和 `frontend/node_modules/` 分别是构建产物与第三方依赖，不属于需要手工维护的源码。

## 运行入口

### 主应用

`index.html` 加载 `src/app/main.tsx`，由 React 渲染 `App.tsx`。`App` 按以下顺序组装页面：

1. `BootIntro`：显示 CRT 电源开机、POST 自检、MAGI 几何加载与终端交接动画。主流程是 `power-on → post-header → magi → post-stream → mode-select → exit → resync → reveal`。Esc 与 BYPASS AUTO-IPL 只快进到 `mode-select`，不完成启动；用户确认 `original` 或 `modern` 后才写入 `sessionStorage`、执行显示驱动交接并露出主页。桌面端保留方向键/Enter，鼠标点击某一行直接进入该模式；`(hover: none) and (pointer: coarse)` 输入设备显示两步触控确认，并且不显示 `[ENTER]` 标记。`?boot=replay` 可强制重播。排期常量集中导出为 `BOOT_SCHEDULE_MS`，阶段状态挂在 `data-boot-phase` 上，舞台按 `BOOT_STAGE_PRESETS` 等比缩放并记录在 `data-boot-layout`。
2. `App`：通过 `domain/home-mode.ts` 读写当前标签页的主页模式。`original` 渲染 `DecisionHomeAnimeOriginal`，`modern` 渲染 `DecisionHome`。开机层消失前，背景容器保持 `inert`，键盘焦点不会落入背景界面。

`BootIntro` 检测到 `prefers-reduced-motion: reduce` 时会直接进入模式选择，不会跳过选择进入主页。

### 独立预览页

Vite 配置了七个构建入口：

| 页面 | React 入口 | 用途 |
| --- | --- | --- |
| `index.html` | `src/app/main.tsx` | 完整应用 |
| `design_test/decision-console-lab.html` | `design_test/decision-console/main.tsx` | 保留旧 `DecisionConsole` 的组件实验页 |
| `design_test/magi-boot-test.html` | `design_test/magi-boot/main.tsx` | 单独调试 MAGI 几何动画 |
| `design_test/eva-waveform-test.html` | `design_test/eva-waveform/main.tsx` | Three.js 红蓝相位线束与 CRT 示波器实验 |
| `decision-home-anime-original.html` | `src/features/decision-home-anime-original/main.tsx` | 单独预览原作风格 MAGI Direct Link 界面 |
| `design_test/nerv-logo-anime-test.html` | `design_test/nerv-logo-anime/main.tsx` | 单独调试 NERV 标志动画 |
| `design_test/bios-start-test.html` | `design_test/bios-start/main.tsx` | BIOS 自检动画的实验入口 |

`design_test/` 中的预览页用于组件级视觉验证，不参与主应用的业务路由；它们各自拥有独立的 React `createRoot` 入口。`decision-home-anime-original.html` 仍留在前端根目录，因为同一实现也是当前 `original` 主页模式。

`eva-waveform/` 只由独立实验入口加载。它使用 Three.js 正交相机、GPU 实例化镂空圆柱笼（两端圆环与纵向骨架）、顶点着色器、加法混色和低强度 Bloom 构造红蓝相位线束；刻度、时间码、扫描线、噪点和暗角由 HTML/CSS 覆盖层负责。该依赖不会进入当前主页入口。

## 分层与依赖方向

```mermaid
flowchart LR
    App["app / features"] --> Domain["domain types"]
    App --> Contract["DecisionService"]
    App --> Runtime["useDecisionRuntime"]
    Runtime --> Engine["DecisionEngine"]
    Engine --> Providers["AgentProvider"]
    Providers --> Mock["MockProvider"]
    Providers --> Chat["ChatCompletionsProvider"]
    Chat --> API["User API endpoint"]
    Engine --> Domain
```

依赖应从界面与功能层流向领域和服务层。服务层不应导入 React 组件，领域层不应依赖具体的 HTTP 或 Mock 实现。

## 领域层

`src/domain/decision.ts` 是前端的共享数据契约，定义：

- MAGI 节点、健康状态和投票值。
- 决策请求、决策状态和最终裁定。
- 议题类型：交给模型自动判断，或由提交者指定为普通 / 特别议案；`verdict.ts` 按类型计票。
- 人工裁决：`ruling.ts` 是纯函数——能否裁决（`canRule`）、追加一条裁决（`appendRuling`），以及「最终结果」的派生（`settledOutcome`：取最后一条裁决，没有裁决就是 MAGI 的结论）。
- 系统连接状态与 Mock/Remote 来源。
- 决策事件。

增加或修改字段时，先更新领域类型，再调整服务实现和界面。

## 服务层

### `DecisionService`

`src/services/decision-service.ts` 定义界面层唯一依赖的服务接口：

- 读取系统状态和 Agent 列表。
- 创建、读取和执行决策。
- 读取决策事件。

React 组件不直接调用 `fetch`，因此可以在不改动界面的情况下替换数据源。正式页面通过 `DecisionEngine` 组合节点 Provider；只有 Chat Completions Provider 触碰浏览器网络。

### 实现与选择策略

| 文件 | 职责 |
| --- | --- |
| `application/decision-engine.ts` | 管理创建、议题类型的判断、并发执行、取消、失败状态、只执行一次和内存缓存 |
| `providers/mock-provider.ts` | 随机演示投票，只用于展示界面效果，不伪造真实模型分析 |
| `providers/chat-completions-provider.ts` | 校验用户端点，发送投票与议题类型判断请求，在端点支持时启用 JSON 模式 |
| `providers/model-answer.ts` | 从模型回答里读取投票与议题类型判断：容忍常见的格式毛病，不猜票，不补全截断 |
| `storage/agent-config-store.ts` | 保存公开配置，不保存 API Key |
| `services/create-decision-service.ts` | 组装浏览器引擎与各节点 Provider |

运行模式：

## 当前应用

`DecisionHome.tsx` 是 `modern` 模式的主容器：

- `#/` 只显示原 title 顶栏、复用的三节点判定舞台、议题输入和紧凑裁定。
- 鼠标悬停、键盘聚焦或点击节点会显示可配置提示并打开 `AgentConfigDialog`。
- `#/history` 是历史列表；`#/history/:id` 展示一次判定中三个 Agent 的完整用户可见输出。
- 节点配置写入 localStorage，API Key 也在其中（明文，见 `storedAgentConfig`）；Key 只发送给用户填写的目标端点。
- 历史按版本写入 localStorage，最多 30 条，包含执行时公开元数据、实际答复或失败原因。
- 结论为「需要复核」时，`DecisionSimulator.tsx` 的结论说明下方出现「人工裁决」区（`RulingPanel.tsx`；选择、特别议案放行前的确认、已裁决这三步由 `use-ruling-composer.ts` 管）。裁决经 `DecisionHome.tsx` 写进历史；历史列表给人工裁决过的记录加标识，对仍是「需要复核」的已完成记录提供「去裁决」，详情里可以直接裁，并列出全部裁决记录（`RulingRecordList`）。

`DecisionSimulator.tsx` 复用 `decision-console/ConsolePrimitives.tsx` 的 `AgentNode` 和 `is-scanning` 动画。三个节点框、中央 MAGI 核心与连线的几何统一由 `decision-network-layout.ts` 给出，排布照剧中设定图里 Tokyo-3 那一台的画法：BALTHASAR（2 号）在上，CASPER（3 号）在左下，MELCHIOR（1 号）在右下，三块同形的切角框尽量贴近、夹住中间的核心；左右两侧镜像，连线落在边的中点上，节点内容居中。每个节点的铭牌以数字打头，框的颜色随投票状态变化。界面通过它导出的 CSS 变量摆放内容与点击区域，要调整只改该文件顶部的数字，不要在主页另写一套坐标。`MotionTypeSelect.tsx` 是两套主页共用的议题类型选择器。设定图各台的摆法与取舍的依据记在 `eva-tv-reference-draft.md` 第 3 节。

视口宽 761px 以上时页面高度锁定为一屏，图形按剩余高度缩放。高度不足 561px 时（手机横屏）不再锁高：页面可以上下滚动，图形区保底 320px 高，免得三个节点被压成一条。

原作风格直连页（`decision-home-anime-original/main.tsx`）的裁决区是终端层 SVG 里的 `RulingBlock`，做法和 `VerdictLine` 相同：位置由 `layout.ts` 的 `TERMINAL_MODULE_LAYOUT.ruling` 与各布局的 `ruling` 摆放给出（横屏在右侧结果栏的结论行下方，竖屏在三个模块下方），文字用 `FittedText`。裁决只写进历史，画面从历史里读当前记录再派生结果；按钮的可点区域按 `RULING_TOUCH_UNITS` 放大，保证手机上不小于 44 像素。

`src/features/decision-console/` 只保留当前主页仍在复用的 `ConsolePrimitives.tsx` 和 `console-config.ts`。旧完整控制台移至 `design_test/decision-console/`，由 `/design_test/decision-console-lab.html` 单独打开。

## 动画组件

### `BiosStart`

显示橙色 CRT BIOS 硬件自检、三个 MAGI 节点上线与终端交接动画。主应用并未挂载它，当前启动层使用 `BootIntro`，因此组件与入口统一保存在 `design_test/bios-start/`。

### `NervLogoAnime`

通过 `size`、`fadeOut`、`className` 和 `style` 调整展示，默认在进场与停留后淡出。当前没有产品入口引用它，组件与预览页统一保存在 `design_test/nerv-logo-anime/`。

### `MagiBootTest` / `MagiBoot`

通过 SVG 绘制核心三角形、同心圆和三个人格分支。支持 `size`、`background`、`interactive`、`showCrtEffects`、`animationTimeScale`（整体缩放动画时长而不改变几何）、`className`、`style` 和 `onReplay`，点击或使用 Enter/空格键可重播。`MagiBoot` 是 `MagiBootTest` 的导出别名。

## 典型数据流

1. 用户可先点击节点配置连接方式、Base URL、Model、API Key 和角色卡；保存后（含 API Key）写入 localStorage。
2. 用户输入议题并选择议题类型（自动 / 普通 / 特别议案），`DecisionSimulator` 调用 `DecisionService.createDecision`。
3. 界面获得 `decisionId` 后调用 `executeDecision`：需要时先由模型判断议题类型，再并发请求三个节点。
4. 执行期间每 220ms 调用 `getDecision`，旧 `is-scanning` 动画和逐票状态由领域对象驱动。
5. 完成后把三个 Agent 的实际用户可见输出或失败原因写入本地历史。
6. 历史路由读取列表或单条明细。浏览器 Provider 的网络、超时、非法输出和取消都会保留为失败状态；不会把失败请求替换成模拟成功。

## 测试与构建

本机启动与同局域网手机联调分别使用：

```bash
npm run dev
npm run dev -- --host 0.0.0.0 --port 5174
```

第二条命令会让 Vite 监听所有网卡；手机需访问终端输出的 `Network` 地址。如果只监听 `127.0.0.1`，局域网设备无法连接。

```bash
npm run test
npm run build
```

当前单元测试覆盖：

- BootIntro 的阶段推进、跳过交互、会话标记与 reduced-motion 降级（jsdom + 假定时器），以及 BootScene 静态结构与其 CSS 约束。
- 新主页边界、节点配置、历史存储、议题类型选择与窄屏 CSS 约束。
- 浏览器执行引擎：并发投票、取消与超时、失败不降级、议题类型的判断与两种计票规则。
- 模型回答的读取与 Chat Completions 适配：格式容错、拒绝的边界、JSON 模式的回退、流式预览。
- 现代主页的几何：三个节点同形且左右对称，按 Tokyo-3 的排布贴着核心，连线落在核心与节点边的中点上，节点铭牌带数字。
- 原作风格直连页：议题输入、折叠、投票与状态播报、议题类型选择（宽屏在工具栏旁，窄屏移到输入框下方；特别议案时系统数据列出 `RULE : UNANIMOUS`）。判定完成后把结论写在画面上（`VerdictLine`）：横屏在 RESULT 面板下方，竖屏在三个模块下方，位置由 `layout.ts` 各布局的 `verdict` 给出。
- 人工裁决：可裁决的条件（无裁决不可写、非复核不可写、执行失败不可写）、改裁追加留痕、旧记录兼容、最终结果的派生；裁决面板的三步与确认；两套界面从判定页和历史里裁决的接线；经典页裁决区的几何（竖屏与横屏各一块，不压住结论行）。
- NERV 标志和 MAGI 几何动画的静态结构渲染。
- BIOS 自检动画的关键文案与终端结构渲染。

新增服务实现时，应继续实现 `DecisionService` 接口，并在需要时传递 `AbortSignal` 以支持卸载和超时取消；新增独立视觉页时，需同时在 `vite.config.ts` 的 `build.rollupOptions.input` 中注册 HTML 入口。

## 源码许可标识

项目自行维护的 TypeScript/TSX 源码文件使用 `SPDX-License-Identifier: AGPL-3.0-or-later` 文件头。第三方依赖、构建产物和自动生成文件不应添加项目版权声明。


执行层拆分至 `domain/`、`application/`、`providers/`、`storage/` 与 `services/`。详见 [浏览器执行架构](browser-architecture.md)。
