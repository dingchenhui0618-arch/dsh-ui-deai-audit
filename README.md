# dsh-ui-deai-audit

[![CI](https://github.com/dingchenhui0618-arch/dsh-ui-deai-audit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dingchenhui0618-arch/dsh-ui-deai-audit/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

把「间距只走 4/8pt、禁大面积渐变、图标不用 emoji、字体显式指定、文案给信息、颜色先 token」六条硬门槛做成**能跑的交付检查器**：扫真实 HTML/CSS/TSX，输出带文件行号、原始片段、改法和真实浏览器截图的报告。

它同时提供三种入口：CLI、DSH 智能体工具 `ui_deai_audit`、对话视图里的「交付门槛」面板。

![真实审计报告：六条规则、真实截图、逐行定位](docs/screenshot-1.png)

[打开生成好的示例报告](docs/report-demo.html)（单文件、自包含，截图已内嵌）。

## 为什么做这个

设计方法论通常以 skill、提示词或口头约定存在，交付前靠人记得去检查；这六条又恰好是最容易在生成式 UI 里复发的错误：13px 内边距、整屏紫蓝渐变、emoji 当图标、Arial 兜底、问候语当文案、组件里现调色。

这个仓库把它们做成机械门槛：规则是固定的，检查是对真实产物跑的，失败会指出文件、行、列和原片段，截图来自本机 Chrome/Chromium/Edge 的真实渲染，不是生成的缩略图。

> 日报里这条方向标注为「无直接证据」。本仓库交付的是可运行实现，**不把「生态里没有同类」当作已核实事实**；它也不声称替代任何设计方法论。

## 快速开始

### CLI（零依赖，装不装插件都能用）

```sh
node src/cli.mjs ./my-site \
  --page ./my-site/index.html \
  --screenshot \
  --html report.html \
  --out report.json
```

- 审计通过返回 `0`；有阻断项返回 `1`；用法/IO 错误返回 `2`。
- `--strict` 让警告也返回 `1`。
- `--require-screenshot` 在无法截真实图时返回 `2`，不允许静默降级。
- 支持的入口文件：`.html`、`.htm`、`.css`、`.tsx`、`.jsx`、`.ts`（`.ts` 主要用于 `tokens.ts` 这类设计 token 文件）。

### 安装为 DSH 插件

```sh
dsh plugin --profile <你的 profile> add github:dingchenhui0618-arch/dsh-ui-deai-audit
```

装好后：

- 对话视图出现「交付门槛」Tab，显示最近一次审计的规则矩阵、真实截图和逐行 findings。
- 智能体可以调用 `ui_deai_audit` 工具，参数是 `root`、可选的 `page` 与 `screenshot`。
- 报告写到 `$DSH_HOME/ui-deai-audit/report.json`、`report.html` 与 `screenshot.png`。

### 本仓库自检

```sh
node --test              # 56 个测试
node scripts/build.mjs   # 零依赖构建到 lib/
node scripts/preflight.mjs  # 推送前三步检查
node scripts/screenshot-demo.mjs # 重新生成 docs/ 里的真实截图与报告
```

## 六条规则

| ID | 门槛 | 阻断条件 | 放行/警告 |
| --- | --- | --- | --- |
| `spacing` | 间距只走 4/8pt 栅格 | `padding`/`margin`/`gap`/`inset` 出现 0/4/8/12/16/24/32/48/64px 之外的值；Tailwind `p-5`、`p-[13px]`、`gap-2.5` 折算后越界；CSS-in-JS 数字值按 px 检查 | `auto`、百分比、`var(--space-…)`、4/8 栅格值放行；`em` 记警告，因为依赖字号 |
| `gradient` | 禁大面积渐变 | `body`/根容器/`100vh` 区块/hero 上的 `linear-gradient`；Tailwind `bg-gradient-*` 与 `min-h-screen` 组合 | 组件内小面积渐变记警告，要求人工确认 ≤10% 面积 |
| `emoji` | 图标不用 emoji | 按钮/导航/图标位/独立 emoji 文本/控件 `aria-label`、`title`、`placeholder`、CSS `content` 里的 emoji | 聊天、消息、prose 语境放行；标题/普通文案里的 emoji 记警告 |
| `fonts` | 字体显式指定 | 整套审计范围没有具名字体；`Arial`/`Helvetica`/`system-ui`/`sans-serif` 单独成栈；Tailwind `font-sans`；`font-[Arial]` | `"Inter"`、`"Noto Sans SC"`、`"PingFang SC"` 等具名栈放行；`var(--font-…)` 会解析 token |
| `copy` | 文案给信息不给寒暄 | 问候语 + 感叹号/emoji 连发；口号 + 感叹号/emoji 连发 | 只有问候/口号记警告；`Morning run · 6.2 km / 32:14` 这类信息句放行 |
| `colors` | 颜色先 token 后动手 | 六角色 `bg`/`surface`/`border`/`text`/`muted`/`accent` 缺失；token 块之外的十六进制/rgb/hsl/命名色；组件作用域自定义颜色；Tailwind 任意色值 | `var(--token)`、`color-mix(...var(--token)...)` 放行；固定调色板类记警告 |

### 报告长什么样

一次审计同时给出：

- 总览：PASS/BLOCKED、score、文件数、阻断/警告数、六条规则的逐条状态。
- 六个颜色 token 的覆盖情况；缺失会直接列出角色名。
- 被审页面的真实浏览器截图（内嵌为 data URI，报告单文件可拷走）。
- 每一条 finding：`path:line:column`、规则、严重度、原始代码片段、改法。
- `report.json` 保留完整结构化结果，便于 CI 或后续工具消费。

运行示例：

```sh
node src/cli.mjs examples/showcase --page examples/showcase/index.html --screenshot --html docs/report-demo.html
```

`examples/showcase` 是一张故意做反的页面（整屏紫蓝渐变、emoji 图标、Arial、13/26px 间距、问候语、硬编码颜色）；`examples/good` 是同一套页面的合规版本，测试会要求它 0 阻断。

## 设计取舍与边界

- **静态扫描，不是编译器。** 它识别 CSS 声明、CSS-in-JS 的 `style={{…}}`、JSX 文本、类名里的 Tailwind 工具类、`tokens.ts` 这类 token 源；它不会计算最终层叠结果，也不会追踪运行时拼接的类名。
- **只在能证明的地方阻断。** 组件内渐变可能只有 2% 面积，静态无法证明，所以记警告而不是阻断；大面积渐变（根容器、100vh、hero）才阻断。
- **颜色要求六个数。** 这是交付门槛，不是可选项；项目必须能给出 `bg`/`surface`/`border`/`text`/`muted`/`accent` 六个角色，否则组件无法只靠 token 完成配色。
- **截图必须真实。** 不生成占位图，不用 DOM 断言冒充视觉验收；找不到浏览器时报告明确写 `skipped`/`failed`，CLI 可用 `--require-screenshot` 把它升级为失败。
- **可抑制，但要在代码里留痕。** 支持 `/* deai-audit-disable-next-line spacing */` 与 `<!-- deai-audit-disable-next-line emoji -->`；作用域只匹配指定规则，避免“一处禁用全文件”。
- **不扫 `node_modules`、`dist`、`test`、`examples` 等目录**（显式把 `examples/showcase` 当根目录时除外），避免把依赖、构建产物和反例算进交付页面。

## 参考与差异

- 工程骨架（零依赖构建、`cordis.patch.yml`、host/client 双半区、README、测试布局）按要求参考了同作者的 [`dsh-warden`](https://github.com/dingchenhui0618-arch/dsh-warden)。**只借结构，没有复制它的审查逻辑或业务代码。**
- 六条规则来自用户全局 `AGENTS.md` 的「视觉交付去 AI 味」永久门槛；方法论名词（`hallmark`、`interface-design`、`design-taste-frontend`、`impeccable`）只作为设计判断参考，本仓库未整段搬运其代码。
- 与“用提示词让模型自己检查”的做法相比，这里把判断固化成可重复的规则、报告格式和测试；与“只做 lint”的做法相比，多了真实截图、token 覆盖检查和六条规则的交付语义。

## 安全

- 本地运行，不发起网络请求，不需要任何 API key。
- 只读取被审计目录里的源码，写入 `$DSH_HOME/ui-deai-audit/` 或用户显式指定的输出路径。
- 报告会包含源码片段与页面截图；分享报告前请自行确认是否含客户资产。
- 截图通过本机浏览器命令行捕获；不会读取浏览器登录态、Cookie 或历史记录。

## 开发

```sh
node --test
node scripts/build.mjs
node scripts/preflight.mjs
```

`lib/` 是入库的预构建产物；改 `src/` 后必须重新 build，CI 会检查 `lib/` 与 `src/` 不一致就失败。

## License

MIT
