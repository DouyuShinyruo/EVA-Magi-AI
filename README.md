# MAGI CRT Decision Console

本项目是一个以 《新世纪福音战士》（新世紀エヴァンゲリオン）中 MAGI 决策系统为基础设定开发的多agent 协同决策项目。

> 本仓库是 [SEELE0/EVA-Magi-AI](https://github.com/SEELE0/EVA-Magi-AI) 的分支，由 DouyuShinyruo 维护，感谢原作者。相对上游的变化主要是：去掉了未使用的后端代码，重做了裁定规则与议题类型的判断，放宽了模型回答的读取，并把现代主页的三节点图形改成剧中设定图里 Tokyo-3 那一台的排布（2 在上、3 左下、1 右下，中间是 MAGI）。

在线体验：本分支的 GitHub Pages 尚未启用，启用后的地址是 https://douyushinyruo.github.io/EVA-Magi-AI/ 。在此之前可以先看上游原项目的演示（不含本分支的改动）：https://seele0.github.io/EVA-Magi-AI/ 😊

当前已实现 React/Vite 浏览器应用，支持模拟节点与用户自填 API 的真实调用，可部署到 GitHub Pages（部署工作流已就位，本分支尚未启用）；


![1787762978228](image/README/1787762978228.png)

## 启动

仅在本机预览时，从仓库根目录执行：

```bash
npm install
npm run dev
```

根目录的 npm 脚本会转发到 `frontend/` 工作区。Vite 会输出本地访问地址，通常是 `http://localhost:5173`。如果该端口已被占用，以终端实际显示的端口为准。

### 局域网内设备预览

让同一 Wi-Fi 下的手机或其他设备访问时，Vite 必须监听所有网卡：

```bash
npm run dev -- --host 0.0.0.0 --port 5174
```
## 运行模式

不需要任何后端：页面构建为纯静态文件，可直接部署到 GitHub Pages 等静态托管。每个节点各自选择连接方式：模拟连接只给出随机投票，用来演示界面效果；OpenAI 兼容和本地兼容连接由浏览器直接请求用户填写的地址。架构说明见 [浏览器执行架构](docs/browser-architecture.md)。

节点级 API 配置不会被打包进构建产物，也不会自动上传到项目。

## 开机动画与主页模式

访问主页会先播放 CRT 电源开机、系统自检动画，最后停在 `SELECT DISPLAY MODE` 供用户选择：

- `ORIGINAL / DIRECT LINK`：进入尽量还原原作构图的 MAGI Direct Link 界面。
- `MODERN / DECISION HOME`：进入可输入议题、执行三人格判定和查看历史的现代化主页。

桌面端使用上/下方向键切换高亮，按 Enter 确认；鼠标也可点击选中行。主要输入设备为粗指针且不支持悬停时，页面会显示手机用的 `CONFIRM ...` 命令：先点击选项，再点击确认，避免误触直接跳转。

按 Esc 或点击底部 `BYPASS AUTO-IPL` 只会快进到模式选择，不会直接进入主页。确认后才会进行显示驱动交接、短促黑场和主页显示。启动完成状态与所选主页模式都保存在当前标签页的 `sessionStorage` 中；URL 加 `?boot=replay` 可强制重播。当系统启用“减少动态效果”时，会直接进入模式选择。

未接入当前产品流程的页面与组件集中在 `frontend/design_test/`。其中 MAGI 几何启动组件仍由开机流程复用，只有它的独立预览入口位于该目录：

- `http://localhost:5173/design_test/nerv-logo-anime-test.html`
- `http://localhost:5173/design_test/magi-boot-test.html`（支持点击、Enter 或空格键重播）
- `http://localhost:5173/design_test/eva-waveform-test.html`（Three.js 实例化镂空圆柱线框束与 CRT 余辉）
- `http://localhost:5173/decision-home-anime-original.html`（原作风格直连页独立预览）

旧版 `DecisionConsole` 不再作为主页，保留在 `http://localhost:5173/design_test/decision-console-lab.html`，用于组件与视觉实验。BIOS 旧启动页位于 `http://localhost:5173/design_test/bios-start-test.html`。

## 当前网页产品流

- 开机结束后先选择原作风格直连页或现代决策主页；所选模式在当前标签页中保持。
- 现代模式 `#/`：输入一个议题，按需指定议题类型，观察三个 MAGI 人格逐票形成裁定。
- 点击任一节点：打开该 Agent 的配置弹窗。模拟连接给出随机投票；OpenAI 兼容和本地兼容连接会从浏览器直接请求用户填写的地址。
- `#/history`：读取当前浏览器 `localStorage` 中最多 30 条判定历史，包含成功和失败记录。
- `#/history/:id`：显示最终裁定、三票及实际返回的用户可见答复；没有答复时会明确标记为未提供。

整体设定与设定书（MODERN 与 ORIGINAL）：

- 顶部导航中的「整体设定」只管理全局连接方式、BASE URL、MODEL 和 API Key。
- 「设定书」是独立的同级入口，管理所有节点共享的 EVA / NERV / MAGI 背景，可编辑、保存或恢复默认；它不会与整体连接配置混在同一弹窗中。
- 保存整体配置会将连接方式、BASE URL、MODEL 和 API Key 统一应用到三个节点，包括此前使用独立配置或模拟连接的节点。之后在节点页修改模型或连接参数可再次使用独立配置；独立节点未填写 API Key 且连接同一服务时，会使用整体配置的 API Key，节点自己的 Key 优先，不向其他服务传递整体 Key。再次保存整体配置会重新统一所有节点。名称、角色和 Prompt 始终属于当前节点。
- 整体配置「恢复默认」并保存后，三个节点的独立连接参数与 API Key 一并清除，重新跟随整体连接设置；节点名称、角色、Prompt 和设定书保留。取消不应用重置。
- 「测试 AI 接入」使用当前表单配置和模型发送简短请求，反馈成功、失败原因与完整响应耗时，15 秒超时；不创建判定或历史。修改连接配置、关闭弹窗会取消正在进行的测试。模擬回線不能验证真实接入，节点原有 `ms` 仍是任务执行耗时。
- 旧版节点配置自动迁移为对应的本节点来源。公开设置保存在浏览器本地，API Key 刷新后需重新输入。
- 上述功能均由浏览器内的执行引擎完成。

安全边界：API Key 只保存在当前 React 页面运行时内存，不写入 `localStorage`、历史、日志或公开配置。所谓“完整输出”是结论、理由、风险和建议，不是隐藏 chain-of-thought。

## 裁定规则

三个 MAGI 人格各自独立投票，结论只由票数决定：

- 普通议题按多数表决：三票中至少两票赞成才算通过，至少两票反对才算否决；弃权不计入任何一方，其余情况进入复核。
- 特别议案需要全票一致：不可逆的重大行动，不以破坏还是建设来区分，例如启动总部自爆、以牺牲人员为代价的行动、永久移交 MAGI 或 NERV 的最终决定权、决定组织存亡的事项。三票全赞成才通过，任何一票反对即告否决，其余情况进入复核。原作中 MAGI 对总部自爆就要求三体一致（《EoE》里 CASPER 的一票反对使自爆没有执行）。
- 有节点失败或被取消的判定不产生有效裁定。

议题类型由输入框旁的「议题类型」决定：

- 自动判断（默认）：有节点接入模型时，先由其中第一个接入的节点发一次请求，判断议题是否属于特别议案，然后才让三个节点投票。判断失败则整次判定失败，不会当作普通议题放行；没有接入任何模型时按普通议题处理。
- 手动指定：直接选「普通」或「特别议案」，不再发判断请求。

模型给出的判断理由会显示在裁定栏里。

## 模型回答的读取

节点需要返回 `{"vote":"approve|reject|abstain","reason":"结论、理由、风险和建议"}`，提示词要求理由不超过 150 字。读取时容忍常见的格式毛病：代码块、前后的说明文字、推理模型输出的 `<think>` 段、被当作字符串再包一层的 JSON、单引号与不带引号的键、尾随逗号、`True/False/None`、字符串里的真实换行，以及换名的字段（如 `decision`、`理由`）。

不会做的事：不从自由文字里猜投票；票值只认英文（及 approved / rejected / abstained 这类无歧义的写法）；没有理由的票不算数；被截断的 JSON 不补全，一票没送达就不算一票。

请求会带上 `response_format: {"type":"json_object"}`。服务若返回 400/422，或接受该参数却给出无法读取的答复，页面会自动去掉它重发一次，并在本次会话内不再向该地址发送。

## 项目结构

```text
docs/                          架构说明、设计验证记录与设定书草稿
frontend/                      React/Vite 前端应用
frontend/design_test/          未接入当前产品流程的页面、组件与独立预览入口
frontend/src/app/              前端入口、根组件与全局样式
frontend/src/domain/           前端领域模型与计票规则
frontend/src/domain/home-mode.ts       两套主页模式与会话级保存
frontend/src/features/         当前产品功能与仍被运行时复用的组件
frontend/src/application/              执行生命周期、Provider 接口和历史组装
frontend/src/providers/                随机演示、模型回答的读取与 Chat Completions 适配
frontend/src/storage/                  公开配置和历史的本地存储
frontend/src/features/decision-home/   当前主页、节点配置、hash 路由和历史展示
frontend/src/features/decision-console/  当前主页复用的三节点原语与配置
frontend/src/features/decision-home-anime-original/  原作风格直连主页与独立预览入口
frontend/src/features/magi-boot/        开机流程复用的 MAGI 几何启动组件
frontend/src/services/         服务接口、轮询与组合根
package.json                   根工作区脚本与项目级工具
```

## 验证

```bash
npm run test
npm run build
```

前端分层说明见 [docs/frontend-structure.md](docs/frontend-structure.md)。

## 许可证

本项目采用 **GNU AGPL-3.0-or-later** 单一许可：可以免费使用、修改及部署，但必须遵守 AGPL 的源码提供义务（含网络交互场景下向用户提供对应源代码）。

完整条款见仓库根目录的 [LICENSE](LICENSE) 或 [GNU AGPL-3.0 官方原文](https://www.gnu.org/licenses/agpl-3.0.html)。

## 二创声明

- 本项目是以《新世纪福音战士》（新世紀エヴァンゲリオン）中 MAGI 决策系统为主题的**非商业粉丝二次创作项目**，与 Khara 及任何相关权利方无关。
- 「新世纪福音战士」「エヴァンゲリオン」「MAGI」「NERV」等名称与相关素材的著作权、商标权归其原权利人所有；项目中由本项目作者编写的代码，其著作权归项目作者，并按上述 AGPL 许可发布。
- 本项目不用于任何商业用途。若权利人认为本项目内容不适当，请通过 [GitHub Issues](https://github.com/SEELE0/EVA-Magi-AI/issues) 联系，确认后将及时处理。
