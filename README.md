# MAGI CRT Decision Console

以《新世纪福音战士》（新世紀エヴァンゲリオン）中的 MAGI 决策系统为设定的多 agent 协同决策项目：把一个议题交给 MELCHIOR-1、BALTHASAR-2、CASPER-3 三个人格，各自独立投票，再按规则形成裁定。

项目是纯前端应用（React + Vite），不需要后端。不填 API Key 时，三个节点随机投票，用来演示界面；填入自己的模型服务后，三个人格会真的讨论你的议题。

> 本仓库是 [SEELE0/EVA-Magi-AI](https://github.com/SEELE0/EVA-Magi-AI) 的分支，由 [DouyuShinyruo](https://github.com/DouyuShinyruo) 维护，感谢原作者。界面和基础架构来自上游，本仓库的改动见[下文](#相对上游的改动)，许可证与原作者的版权声明保持不变。上游原项目的演示（不含本仓库的改动）：<https://seele0.github.io/EVA-Magi-AI/>。

**在线体验：<https://douyushinyruo.github.io/EVA-Magi-AI/>** — 打开即可使用，不需要 API Key。

## 界面

开机动画结束后先选择界面。两个界面之间可以随时切换，切换按钮在右上角（现代判定主页）或右下角（原作风格直连界面）的图标栏里，紧挨着 GitHub 图标。

**开机后选择界面**

![开机画面，停在 SELECT DISPLAY MODE](image/README/boot-mode-select.webp)

**MODERN / DECISION HOME：现代判定主页**（一次普通议题的判定，2 票赞成通过）

![现代判定主页](image/README/modern-decision-home.webp)

**ORIGINAL / ANIME STYLE：原作风格直连界面**（自毁议案被 CASPER-3 否决）

![原作风格直连界面](image/README/original-direct-link.webp)

<details>
<summary>原作中的直连画面（上面这个界面的构图参考）</summary>

![](image/README/1787762978228.png)

</details>

## 功能

- **两套界面**：现代判定主页，和尽量还原原作构图的原作风格直连界面。
- **不填 Key 也能用**：三个节点随机投票（赞成、反对、弃权各占三分之一），完整走一遍判定流程。
- **自带 Key 接入模型**：任何 OpenAI 兼容的服务都可以，三个节点可以各用各的服务、模型和 Prompt。
- **按原作设定的裁定规则**：普通议题多数表决，特别议案要求三票一致。议题类型可以交给模型判断，也可以手动指定。
- **判定历史**：最近 30 次判定保存在本机浏览器里，成功和失败都有记录。
- **可以改的设定**：三个人格共享的「设定书」（EVA / NERV / MAGI 背景），以及每个节点的名称、角色和 Prompt。
- **四种界面语言**：简体中文、繁體中文、English、日本語。
- **纯静态，手机可用**：构建出来就是静态文件；竖屏和横屏都做了适配。

## 相对上游的改动

- **代码清理**：删除了前端从未调用的后端（`backend/`、`docs/API.md`、`docs/openapi.yaml` 等），以及只在测试里用到的旧模拟器（它靠议题里有没有「否決」「保留」这类词来决定投票）和配套的服务代码。
- **裁定规则**：重做。普通议题多数表决，特别议案全票一致，弃权不计票，缺票不产生裁定。
- **议题类型**：新增「议题类型」。默认由模型先判断一次，也可以手动指定普通议题或特别议案。
- **模型回答**：读取更宽容（见[下文](#模型回答的读取)）；请求带上 JSON 模式，服务不支持时自动去掉重发。
- **现代页图形**：三个节点按剧中 Tokyo-3 那一台 MAGI 的排布重画：2 在上、3 左下、1 右下，中间是 MAGI。
- **经典页的结论**：判定完成后在画面上写出「通过 / 否决 / 需要复核」和说明，颜色跟随结果（原先这段文字只有读屏软件读得到）。
- **窄屏与横屏**：原作风格直连界面在窄屏下把「议题类型」选择器移到输入框下方；现代判定主页在手机横屏时可以滚动，图形区保底 320px 高。
- **开机选界面**：电脑上用鼠标点击一行就直接进入；手机上不再显示「[ENTER]」标记，提示改成「点击选项，再点进入」。
- **字体**：修正思源宋体的加载（原先指向一个不存在的文件）；界面标签改用子集字体，完整的两个字重留作后备。
- **开发环境**：测试在 Windows 和新版 Node.js 上可以直接跑通；声明了 Node.js 版本；统一了行尾。
- **其他**：新增网站图标；应用内的 GitHub 链接指向本仓库；README 与 `docs/` 同步更新。

## 快速开始

需要 Node.js `^20.19.0` 或 `>=22.12.0`（推荐 22，见 `.nvmrc`）和 npm。

仅在本机预览时，从仓库根目录执行：

```bash
npm install
npm run dev
```

根目录的 npm 脚本会转发到 `frontend/` 工作区。Vite 会输出本地访问地址，通常是 `http://localhost:5173`；端口被占用时，以终端实际显示的为准。

让同一 Wi-Fi 下的手机或其他设备访问时，Vite 必须监听所有网卡：

```bash
npm run dev -- --host 0.0.0.0 --port 5174
```

其他脚本：

```bash
npm run test      # 单元测试（Vitest）
npm run build     # 构建静态文件到 frontend/dist
npm run preview   # 在本地预览构建结果
```

## 接入真实模型

不需要任何后端：请求由浏览器直接发给你填写的模型服务（OpenAI 兼容的 `/chat/completions` 接口）。架构说明见 [docs/browser-architecture.md](docs/browser-architecture.md)。

1. 打开「设置」（现代判定主页在顶部导航，原作风格直连界面在右下角的图标栏），弹窗标题是「整体设定」。
2. 连接方式选「OpenAI 兼容」，填写服务地址、模型和 API Key。
3. 建议先点「测试 AI 接入」：它用当前填写的配置发一条简短请求，告诉你成功与否、失败原因和耗时（15 秒超时）。
4. 保存，然后输入议题，开始判定。

关于「整体设定」与「设定书」：

- 「整体设定」管理全局的连接方式、服务地址、模型和 API Key。保存后会统一应用到三个节点，包括此前单独配置或使用模拟连接的节点。
- 想让某个节点用别的服务、模型或 Prompt，点击这个节点打开它自己的配置进行修改，之后它就使用独立配置。
- 单独配置的节点没有填 API Key、并且和整体设置连的是同一个服务时，会沿用整体设置的 Key。节点自己的 Key 优先，整体的 Key 不会发给其他服务。
- 「整体设定」里「恢复默认」并保存后，三个节点的独立连接参数和 API Key 一并清除，重新跟随整体设置；节点名称、角色、Prompt 和设定书保留。
- 「设定书」是独立的入口，管理三个节点共享的 EVA / NERV / MAGI 背景，可编辑、保存或恢复默认。
- 公开设置保存在浏览器本地，刷新后仍然有效；API Key 例外，见下。

接入前需要知道的几件事：

- **服务要允许浏览器跨域请求（CORS）**。请求直接从浏览器发出，不经过任何中转服务器；不支持跨域的服务，需要自己加一层允许跨域的代理。
- **服务地址必须是 HTTPS**，只有本机地址（`localhost`、`127.0.0.1`）可以用 HTTP。地址里不带 `/chat/completions` 时会自动补上，所以填到 `/v1` 就可以。
- **API Key 只保存在页面内存里**。它不写入 `localStorage`、历史记录、日志或构建产物，刷新页面后需要重新输入。
- **一次判定的请求数**：议题类型为「自动判断」时最多 4 个（1 次判断类型，3 次投票）；手动指定类型时是 3 个。单个请求超过 90 秒会超时。
- 模拟连接无法验证真实接入；「测试 AI 接入」不产生判定，也不写入历史。

所谓模型的“完整输出”是结论、理由、风险和建议，不是隐藏的 chain-of-thought。

## 裁定规则

三个 MAGI 人格各自独立投票，结论只由票数决定：

- 普通议题按多数表决：三票中至少两票赞成才算通过，至少两票反对才算否决；弃权不计入任何一方，其余情况进入复核。
- 特别议案需要全票一致：不可逆的重大行动，不以破坏还是建设来区分，例如启动总部自爆、以牺牲人员为代价的行动、永久移交 MAGI 或 NERV 的最终决定权、决定组织存亡的事项。三票全赞成才通过，任何一票反对即告否决，其余情况进入复核。原作中 MAGI 对总部自爆就要求三体一致（《EoE》里 CASPER 的一票反对使自爆没有执行）。
- 有节点失败或被取消的判定不产生有效裁定。

「需要复核」表示按规则没有得出结论：赞成、反对、弃权各一票，或者有两票以上弃权。它就是这次判定的最终结果——议题既不算通过，也不算否决；MAGI 不会自动重投，目前也没有后续的复核步骤。设定书里同样没有再议的情节：达不到门槛，行动就没有执行。

议题类型由输入框旁的「议题类型」决定：

- 自动判断（默认）：有节点接入模型时，先由其中第一个接入的节点发一次请求，判断议题是否属于特别议案，然后才让三个节点投票。判断失败则整次判定失败，不会当作普通议题放行；没有接入任何模型时按普通议题处理。
- 手动指定：直接选「普通」或「特别议案」，不再发判断请求。

模型给出的判断理由会显示在裁定栏里。

## 模型回答的读取

节点需要返回 `{"vote":"approve|reject|abstain","reason":"结论、理由、风险和建议"}`，提示词要求理由不超过 150 字。读取时容忍常见的格式毛病：代码块、前后的说明文字、推理模型输出的 `<think>` 段、被当作字符串再包一层的 JSON、单引号与不带引号的键、尾随逗号、`True/False/None`、字符串里的真实换行，以及换名的字段（如 `decision`、`理由`）。

不会做的事：不从自由文字里猜投票；票值只认英文（及 approved / rejected / abstained 这类无歧义的写法）；没有理由的票不算数；被截断的 JSON 不补全，一票没送达就不算一票。

请求会带上 `response_format: {"type":"json_object"}`。服务若返回 400/422，或接受该参数却给出无法读取的答复，页面会自动去掉它重发一次，并在本次页面会话内不再向该地址发送。

## 开机动画与主页模式

访问主页会先播放 CRT 电源开机、系统自检动画，最后停在 `SELECT DISPLAY MODE` 供用户选择：

- `ORIGINAL / ANIME STYLE`：进入尽量还原原作构图的 MAGI Direct Link 界面。
- `MODERN / DECISION HOME`：进入可输入议题、执行三人格判定和查看历史的现代化主页。

电脑上用鼠标点击一行就直接进入，也可以用上/下方向键切换高亮、按 Enter 确认。手机这类触摸设备上是两步：先点选项，再点「进入…」按钮，避免误触直接跳转。

按 Esc 或点击底部的「跳过自动启动」（`BYPASS AUTO-IPL`）只会快进到模式选择，不会直接进入主页。确认后才会进行显示驱动交接、短促黑场和主页显示。启动完成状态与所选主页模式都保存在当前标签页的 `sessionStorage` 中；URL 加 `?boot=replay` 可强制重播。当系统启用“减少动态效果”时，会直接进入模式选择。

界面语言跟随浏览器，也可以用图标栏里的语言按钮切换，选过的语言会被记住。

未接入当前产品流程的页面与组件集中在 `frontend/design_test/`。其中 MAGI 几何启动组件仍由开机流程复用，只有它的独立预览入口位于该目录：

- `http://localhost:5173/design_test/nerv-logo-anime-test.html`
- `http://localhost:5173/design_test/magi-boot-test.html`（支持点击、Enter 或空格键重播）
- `http://localhost:5173/design_test/eva-waveform-test.html`（Three.js 实例化镂空圆柱线框束与 CRT 余辉）
- `http://localhost:5173/decision-home-anime-original.html`（原作风格直连页独立预览）

旧版 `DecisionConsole` 不再作为主页，保留在 `http://localhost:5173/design_test/decision-console-lab.html`，用于组件与视觉实验。BIOS 旧启动页位于 `http://localhost:5173/design_test/bios-start-test.html`。

## 当前网页产品流

- 开机结束后先选择原作风格直连界面或现代判定主页；所选模式在当前标签页中保持。
- 现代判定主页 `#/`：输入一个议题，按需指定议题类型，观察三个 MAGI 人格逐票形成裁定。
- 点击任一节点：打开该节点的配置弹窗。模拟连接给出随机投票；「OpenAI 兼容」连接由浏览器直接请求你填写的服务地址。
- `#/history`：读取当前浏览器 `localStorage` 中最多 30 条判定历史，包含成功和失败记录。
- `#/history/:id`：显示最终裁定、三票及实际返回的用户可见答复；没有答复时会明确标记为未提供。
- 原作风格直连界面：输入议题、选择议题类型后开始表决，三票逐个揭晓，随后结论写在画面上：横屏在右上角 `RESULT` 面板下方，竖屏在三个方块下方。左下角的「新建议题」开始下一项；右下角的图标栏是历史、设置、设定书、GitHub、切换界面和语言。
- 以上功能均由浏览器内的执行引擎完成。

## 部署

仓库自带发布工作流 `.github/workflows/pages.yml`：向 `Github_Pages` 分支推送（或在 Actions 页手动运行）后，自动安装依赖、运行测试、构建 `frontend/dist` 并发布到 GitHub Pages，通常一分钟内完成。`Github_Pages` 是本仓库唯一的分支，也是默认分支。

如果 `actions/deploy-pages` 这一步报 `Deployment failed, try again later.`，在 Actions 页点「Run workflow」重新发起一次运行即可。不要用「Re-run failed jobs」：那会在同一次运行里留下两份产物，报另一种错。

只想拿静态文件的话：`npm run build`，把 `frontend/dist/` 放到任意静态托管上即可。

## 项目结构

```text
docs/                             架构说明、前端分层说明、设计验证记录与设定书草稿
frontend/                         React / Vite 前端应用
frontend/design_test/             未接入当前产品流程的页面、组件与独立预览入口
frontend/scripts/                 生成界面标签所用子集字体的脚本
frontend/public/                  字体与网站图标，原样复制进构建产物
frontend/src/app/                 前端入口、根组件与全局样式
frontend/src/i18n.ts              四种界面语言的文案
frontend/src/domain/              领域模型、计票规则、节点配置与默认 Prompt
frontend/src/domain/home-mode.ts  两套主页模式与会话级保存
frontend/src/application/         执行生命周期、Provider 接口和历史组装
frontend/src/providers/           随机演示、模型回答的读取与 Chat Completions 适配
frontend/src/storage/             公开配置和历史的本地存储
frontend/src/services/            服务接口、轮询与组合根
frontend/src/features/
  boot-intro/                     开机动画与界面模式选择
  decision-home/                  现代判定主页：议题、三节点图形、历史与设置
  decision-home-anime-original/   原作风格直连界面
  decision-console/               现代判定主页复用的三节点原语
  magi-boot/                      开机流程复用的 MAGI 几何启动组件
frontend/src/components/          语言切换、界面切换等小组件
image/README/                     README 里的截图
.github/workflows/pages.yml       发布到 GitHub Pages 的工作流
package.json                      根工作区脚本与项目级工具
```

前端分层说明见 [docs/frontend-structure.md](docs/frontend-structure.md)。

## 许可证

本项目采用 **GNU AGPL-3.0-or-later** 单一许可：可以免费使用、修改及部署，但必须遵守 AGPL 的源码提供义务（含网络交互场景下向用户提供对应源代码）。

完整条款见仓库根目录的 [LICENSE](LICENSE) 或 [GNU AGPL-3.0 官方原文](https://www.gnu.org/licenses/agpl-3.0.html)。

## 二创声明

- 本项目是以《新世纪福音战士》（新世紀エヴァンゲリオン）中 MAGI 决策系统为主题的**非商业粉丝二次创作项目**，与 Khara 及任何相关权利方无关。
- 「新世纪福音战士」「エヴァンゲリオン」「MAGI」「NERV」等名称与相关素材的著作权、商标权归其原权利人所有；项目中由本项目作者编写的代码，其著作权归项目作者，并按上述 AGPL 许可发布。
- 本项目不用于任何商业用途。若权利人认为本项目内容不适当，请通过 [本仓库的 Issues](https://github.com/DouyuShinyruo/EVA-Magi-AI/issues) 或 [上游的 Issues](https://github.com/SEELE0/EVA-Magi-AI/issues) 联系，确认后将及时处理。
