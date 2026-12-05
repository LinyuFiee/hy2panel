---
name: hy2panel
description: 彩色背景上的深色玻璃工作区，以像素标题、紧凑数据和有限动效管理单台服务器
colors:
  primary: "#4766ad"
  primary-hover: "#365491"
  primary-foreground: "#ffffff"
  paper: "#e8edf4"
  paper-raised: "rgb(255 255 255 / 73%)"
  paper-sunk: "rgb(45 61 91 / 6%)"
  panel-bg: "rgb(241 244 251 / 49%)"
  window-bg: "rgb(236 241 249 / 78%)"
  window-head: "rgb(242 245 252 / 30%)"
  overlay-bg: "#f0f3f8"
  control-bg: "rgb(255 255 255 / 48%)"
  surface-border: "rgb(255 255 255 / 57%)"
  panel-border: "rgb(54 66 88 / 15%)"
  ink: "#202b3b"
  ink-soft: "#46536a"
  ink-faint: "#4e5c72"
  rule: "rgb(48 63 88 / 18%)"
  rule-soft: "rgb(48 63 88 / 11%)"
  rule-strong: "#7f8ea4"
  input: "#8290a5"
  mark: "rgb(82 107 158 / 12%)"
  accent: "rgb(89 122 194 / 13%)"
  accent-foreground: "#2d4a83"
  success: "#216344"
  success-wash: "#eaf6f0"
  danger: "#a52e40"
  danger-wash: "#fceef0"
  danger-foreground: "#ffffff"
  warning: "#785112"
  warning-wash: "#faf3e5"
  chart-reality: "#476eaf"
  chart-hysteria2: "#a56822"
  hairline-edge: "#7c899f"
  hairline-mid: "#b9c3d2"
  hairline-lo: "#e4e9f0"
  window-close: "#ff6059"
  window-minimize: "#ffbd2e"
  window-expand: "#28c840"
  ticket-paper: "#ffffff"
  ticket-ink: "#1d1d1f"
  dark-primary: "#a5bcef"
  dark-primary-hover: "#c0cff5"
  dark-primary-foreground: "#1b2b4c"
  dark-paper: "#171c28"
  dark-paper-raised: "rgb(14 19 28 / 26%)"
  dark-paper-sunk: "rgb(227 234 255 / 6%)"
  dark-panel-bg: "rgb(35 42 56 / 25%)"
  dark-window-bg: "rgb(18 23 34 / 62%)"
  dark-window-head: "rgb(31 32 49 / 42%)"
  dark-overlay-bg: "#202532"
  dark-control-bg: "rgb(213 224 255 / 7%)"
  dark-surface-border: "rgb(222 231 255 / 11%)"
  dark-panel-border: "rgb(222 231 255 / 17%)"
  dark-ink: "#eef2fb"
  dark-ink-soft: "#c5cddd"
  dark-ink-faint: "#b4bfd2"
  dark-rule: "rgb(218 229 255 / 16%)"
  dark-rule-soft: "rgb(218 229 255 / 10%)"
  dark-rule-strong: "#7d8aa4"
  dark-input: "#7d8aa4"
  dark-mark: "rgb(223 231 255 / 11%)"
  dark-accent: "rgb(157 182 243 / 16%)"
  dark-accent-foreground: "#c4d4fb"
  dark-success: "#a0e3be"
  dark-success-wash: "#233b31"
  dark-danger: "#ffacb6"
  dark-danger-wash: "#3e2a31"
  dark-danger-foreground: "#311c23"
  dark-warning: "#f1c98c"
  dark-warning-wash: "#3c3428"
  dark-chart-reality: "#92b2f0"
  dark-chart-hysteria2: "#e6b478"
  dark-hairline-edge: "#8996ad"
  dark-hairline-mid: "#4c5870"
  dark-hairline-lo: "#363f50"
typography:
  display:
    fontFamily: '"Ark Pixel", "Cascadia Code", "Microsoft YaHei UI", monospace'
    fontSize: "24px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  group-title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    fontSize: "16px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  headline:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.45
    letterSpacing: "-0.01em"
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.3
  mono:
    fontFamily: '"Ark Pixel", "Cascadia Code", "SFMono-Regular", Consolas, "Liberation Mono", "Microsoft YaHei UI", monospace'
    fontSize: "12px"
    fontWeight: 400
  pixel-control:
    fontFamily: '"Ark Pixel", "Cascadia Code", "Microsoft YaHei UI", monospace'
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "14px"
  2xl: "18px"
  nav: "7px"
  surface: "16px"
  group: "20px"
  window: "22px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  page: "28px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.primary-foreground}"
  button-outline:
    backgroundColor: "{colors.control-bg}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.md}"
    padding: "7px 11px"
    height: "36px"
  input:
    backgroundColor: "{colors.control-bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "4px 12px"
    height: "36px"
  window:
    backgroundColor: "{colors.window-bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.window}"
  panel-group:
    backgroundColor: "{colors.panel-bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.group}"
    padding: "8px"
  work-surface:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
    padding: "24px"
  status-neutral:
    backgroundColor: "{colors.control-bg}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.sm}"
    padding: "3px 7px"
  status-success:
    backgroundColor: "{colors.success-wash}"
    textColor: "{colors.success}"
    rounded: "{rounded.sm}"
    padding: "3px 7px"
  nav-active:
    backgroundColor: "{colors.mark}"
    textColor: "{colors.ink}"
    rounded: "{rounded.nav}"
    padding: "6px 17px"
    height: "33px"
    typography: "{typography.pixel-control}"
  window-brand:
    textColor: "{colors.ink}"
    typography: "{typography.display}"
  receipt-paper:
    backgroundColor: "{colors.ticket-paper}"
    textColor: "{colors.ticket-ink}"
    padding: "23px 20px 17px"
---

# Design System: hy2panel

## Overview

**Creative North Star: "彩色背景上的玻璃工作区"**

深色半透明主窗口悬在青、橙、紫红和绿色的柔和背景上。顶部四项导航、统一主机摘要、带细亮边的任务分组和更深的内容面组织数据与操作。Ark Pixel 为页面标题、主窗口品牌和机器读数提供像素笔画；正文、表单和说明使用系统无衬线，保持紧凑运维界面的可读性。

用户提供的五张“Obsidian 的夜间模式太绝了”参考图确定深色玻璃、透色背景与紧凑控制的方向；用户随后明确要求 macOS 风格三色窗口点、像素字体、二维码出票动画和立体图。截图中的专有图标、像素山景、图表源码和 JPEG 不随应用发布。背景与业务界面独立实现；[Hairline](https://github.com/lucasmarkes/hairline) 0.5.1（MIT）的组件与依赖仍在源码中，当前页面未挂载。Ark Pixel 简体中文等宽字体按 OFL 1.1 本地分发。两者来源记入 THIRD_PARTY_NOTICES.md；完整许可随静态资源提供，分别为 `web/public/licenses/Hairline-MIT.txt` 和 `web/public/fonts/OFL-ArkPixel.txt`。参考图来源和版本记录保留在 PRODUCT.md 与 surface brief。

运动跟随操作发生：每次打开凭据送出一次纸条，进入立体图显示柱体，工作区切换和复制给出短反馈。HY2 结果收到后逐项揭示，全通过收起，有异常展开；背景静止。减少动态效果时保留可读终态和全部操作。

**Key Characteristics:**

- 默认深色；保存过的亮色或跟随系统偏好继续生效。
- 登录页以全页居中的玻璃表单组呈现，保留窗口条、密码说明和安全信息，随主题切换。
- 最大 1280px 的玻璃窗口，净内容宽度约 1160px；主机资源在四个工作区及手机上可见。
- 22px 主窗口、20px 任务组与 16px 内层表面，透色、细边和阴影共同形成层级。
- 像素标题与数据配无衬线正文；三色圆点只是窗口装饰。
- 接入双栏，流量以页内切换分开趋势与明细测速；趋势占整行并配下方四个即时读数。维护按任务分栏，设置以四个页内分类分别呈现。
- 节点侧栏最大 560px，仅显示所选协议；紧凑标题栏、独立滚动字段区与底部独立保存区保持同一工作面。
- 白纸黑字的凭据票据、可键盘选择的双协议立体图，以及有限、可关闭的动作反馈。
- 服务状态、设备验证、代理流量与主机网络各自陈述，视觉分组不改变数据含义。

## Colors

背景负责色彩，表面负责阅读，蓝色负责动作和协议识别。全局运行值来自 `web/src/styles/globals.css`。frontmatter 中未加前缀的全局语义颜色对应 `:root` 亮色值，`dark-*` 对应 `.dark` 覆写；组件通过同名 CSS 变量切换主题，前缀不是运行时变量名。窗口点和票据的固定色值来自各自组件。半透明值保留原始 `rgb(... / ...%)`，不能替换成固定不透明近似色。

### Primary

- **Action Blue**：按钮、键盘焦点与部分交互提示。深色按钮使用浅蓝底和深色文字，亮色使用蓝底白字；各自使用独立 hover 值。
- **Selection Surface**：`mark` 为选中导航及悬停提供浅层变化；当前导航使用主文字色和细边。`accent` 用于组件库辅助交互。

### Secondary

- **Reality Blue / Hysteria2 Orange**：协议图表和标记使用蓝、橙两色，图例标明协议。未归属流量只列在明细，不增画第三个协议。
- **Success Green**：表达已确认的核心运行或检查通过，不能据此推断设备已连接。

### Neutral

- **Window / Group / Surface**：深色主窗口透明度 62%，任务组 25%，内层表面 26%；叠加后保留背景色相及稳定的文字底面。亮色使用对应的半透明浅色层。
- **Control / Border**：输入和次操作使用 `control-bg`，任务组和内层表面分别使用 `panel-border`、`surface-border`，细分隔线使用 `rule` 系列。
- **Text**：主文字、说明与辅助信息三级，数值和机器地址仍采用主文字色。暗色辅助文字使用较亮的蓝灰，不能仅降低整体 opacity 来制造层级。
- **Overlay**：Sheet、凭据对话框和相关固定操作区使用不透明 `overlay-bg`，保证叠在页面上时仍可清楚阅读。二维码保持白底。
- **Hairline / Ticket**：保留组件中的线稿使用 `hairline-edge`、`hairline-mid`、`hairline-lo` 的主题明暗面和不透明衬底，当前页面未挂载该组件；这些令牌继续保留。票据和二维码固定使用 `ticket-paper` 与 `ticket-ink`，不跟随暗色反转。

三色窗口点固定使用 `window-close`、`window-minimize`、`window-expand`。这些名称描述 macOS 风格的颜色位置，不提供关闭、最小化或放大行为，也不表示服务器状态。

危险与失败使用 danger，提醒使用 warning；均有对应文字和底色。`stamp`、`seal`、`amber-ink` 是这些状态色的实际 CSS 名称。

**The Explicit State Rule.** 主机与协议共用 `describeServiceStatus`：缺失或未知为中性“状态未知”，unavailable 为中性“状态不可用”；启动中、停止中、重载中也为中性。inactive 显示危险色“已停止”，failed 显示危险色“启动失败”，active 显示成功色“运行中”；启用协议对应“已启用”。协议主动停用保持中性“已停用”，设备状态独立标明“未测试”或“未启用”。

## Typography

**Display Font:** `--font-pixel` 使用 Ark Pixel，回退 Cascadia Code / Microsoft YaHei UI / monospace。实际资源为 `web/public/fonts/ark-pixel-12px-zh-hans.woff2`（565200 字节），只注册 normal / 400，`font-display: swap`；许可证在同目录 `OFL-ArkPixel.txt`。

**Body Font:** `--font-ui` 使用系统无衬线栈；`--font-record` 为 UI 字体的兼容别名。正文和表单无需外部字体 CDN。

**Mono Font:** `--font-mono` 首选 Ark Pixel，再回退 Cascadia Code / SFMono-Regular / Consolas / Liberation Mono / Microsoft YaHei UI / monospace。地址、端口、版本、时间、字节、日志沿用这个栈，全局数字使用 `tabular-nums`。

像素字承担身份和读数，系统字承担解释和输入。正文基础字号 14px，界面说明常用 12–13px，票据辅助注释存在 11px。标题以尺寸和笔画区别建立层次，不另加装饰眉题。

- **Display:** 页面标题、已登录窗口品牌、Sheet 标题和票据标题采用 24px 像素字、400 字重、零字距；主标题行高 1.5。
- **Group title:** 接入工作面与诊断标题使用系统无衬线 16px、600 字重。
- **Headline:** 流量等任务面板标题使用系统无衬线约 15px、600 字重。
- **Body / Label:** 帮助说明行高约 1.6–1.85，保持与控件标签的区别。
- **Pixel control:** 四项工作区导航、流量和设置的页内切换、时间范围采用 12px 像素字；登录窗口条中的小品牌沿用 12px。
- **Mono:** 即时流量主要读数 24px，单位和精确字节说明约 12px；立体图选中读数为 1.15rem，时间读数为 12–13px。

**The Pixel Roles Rule.** 像素字体用于标题、窗口品牌、导航、时间范围和机器读数，正文与表单保留系统无衬线。像素标题使用真实 400 字重和 `font-synthesis: none`，不从单字重字体合成粗体。

## Layout

`.desk` 最大宽度 1280px，宽度 `calc(100% - 64px)`，上下外边距 28px，最小高度 `calc(100svh - 56px)`；1440px 桌面上两侧各留 80px。顶栏和主区域最大宽度 1216px，左右内边距 28px，净内容宽度约 1160px。顶栏最小高 68px，包含三色圆点、像素品牌、流量/接入/维护/设置四项导航，右上角仅保留主题与退出工具；默认路由仍为接入（`overview`）。

各工作区顶部共用主机摘要：地址、核心状态、CPU、内存、磁盘、负载和运行时长。页面按任务采用不同列关系：

- **接入**：左侧订阅任务和元数据，右侧协议列表，列比约 0.82:1.18；诊断结果另起完整任务组。
- **流量**：在「流量观测」标题下以「流量趋势 / 明细与测速」切换两个页内视图，默认显示趋势。趋势图占完整一行，可切换折线和立体模式，下面四个即时读数为 Reality、Hysteria2、代理总速率、活动代理流；缺采样保留缺口。明细视图左列为协议流量明细与主机网络，右列为供应商套餐与 VPS 到测速站，列比约 1.8:1。两个视图分别保留相关统计口径说明。
- **维护**：检查与日志为主要列，故障恢复与 SSH 说明在侧列，约 1.9:1。
- **设置**：标题下以「版本与更新 / 网络 / 供应商 / 安全与外观」切换四个内容面，默认「版本与更新」。版本内容使用完整宽度，内部核心与面板更新约 1.25:1；网络与供应商各自独立显示，最大宽度 52rem、左对齐。安全与外观使用完整宽度，保留安全说明与主题的内部分栏。维护锁提示位于分类标签下方、所有内容面上方，各分类均可看到。
- **登录**：最大 480px 的玻璃表单组在全页居中，窗口条含三色点和品牌；像素标题、内层表单、密码说明和安全信息同组。居中区域上下内边距为 32px，540px 以下为 24px。

1050px 以下主窗口外边距降至 18px，主机身份和资源分两行；760px 以下窗口外边距 12px，导航移到顶栏第二行，主机读数三列；420px 以下主窗口全屏、移除外框圆角，资源改两列、CPU 独占一行，读数不隐藏。接入在 700px 以下变单列；流量明细在 1080px 以下堆叠，四个读数在 850px 以下变两列，620px 以下继续收紧，页内切换铺满内容宽度、两项等宽且最小高度 40px。维护在 800px 以下改为单列；设置的安全与外观在 900px 以下堆叠，版本内容在 700px 以下改为单列，560px 以下分类标签改为等宽的两行两列、每项最小高度 40px。

节点编辑使用宽度 `min(560px, 100vw)` 的右侧 Sheet，只显示所选协议。标题栏由标题与关闭按钮组成，内边距 `14px 24px`，没有插图或说明。正文容器不滚动、不设内边距；表单占满余高，以 `minmax(0, 1fr) auto` 分为独立滚动字段区和固定在底部的独立保存区，两区不叠盖。字段区内边距 24px；420px 以下标题栏为 `12px 16px`、字段区为 `20px 16px`，保存区留出底部安全区。Reality 内含公网地址，协议字段不再包一层外框。点击线路后聚焦该协议标题，关闭后返回触发按钮；两条线路共享草稿与保存，切换不会丢失修改。

## Elevation & Depth

背景在 `body::before` 上独立绘制：四个青、橙、紫红、绿色径向渐变叠在紫蓝色线性渐变之上，不依赖参考图片或外部资源。body 透明，`isolation: isolate` 约束背景层。已登录界面只在主窗口使用 `blur(30px) saturate(1.05)`；业务任务组和内层内容面通过透明底色、细边及阴影区分，不再添加嵌套背景模糊。登录页没有主窗口，因此登录组单独使用 `--glass-blur: 22px`。

- **Surface shadow:** 亮色 `0 3px 8px -4px rgb(12 22 43 / 20%)`；深色 `0 4px 10px -5px rgb(0 0 0 / 55%)`。
- **Window shadow:** 亮色 `0 24px 70px -22px rgb(12 16 40 / 52%)`；深色 `0 24px 70px -18px rgb(5 8 20 / 72%)`。
- **Floating shadow:** 亮色 `0 20px 64px -24px rgb(24 32 50 / 26%)`；深色 `0 20px 64px -24px rgb(0 0 0 / 65%)`。Sheet/Dialog 另保留组件库规则。

**The One Blur Layer Rule.** 已登录界面只由主窗口承担 30px 背景模糊，业务组和内层面不重复叠加滤镜；登录没有主窗口，由登录组承担 22px 模糊。侧栏与凭据浮层保持实色。

导航颜色切换 150ms，按钮和范围切换 160ms，节点 Sheet 开关 180ms。工作区与订阅管理展开各为一次 220ms，复制对勾反馈 260ms；它们使用 `cubic-bezier(.16, 1, .3, 1)`。每次打开凭据，二维码图像首次加载后沿裁切槽送纸一次，700ms、`cubic-bezier(.2, .75, .25, 1)`；轮询与凭据更新不重播。立体柱体进入时生长 460ms、`cubic-bezier(.2, .8, .25, 1)`，每组延迟 7ms、总延迟上限 210ms。HY2 自检收到完整结果后每 120ms 揭示一项，末项停留 180ms 后进入收起或展开终态；这是结果呈现，不是后端实时进度。网络请求中的加载指示与这些有限动作分开。

用户切换折线与立体模式时，先测量图表容器当前高度，再在新视图挂载后测量目标高度，通过 Web Animations API 完成一次 260ms、`cubic-bezier(.16, 1, .3, 1)` 的高度过渡，让下方读数随容器移动。仅在这次操作期间设置 `overflow: clip`；结束后移除动画填充、恢复自然高度并移除裁切，反向切换或卸载会取消旧动画并清理裁切。实时采样不触发容器高度动画，高度变化不足 1px 时也跳过。

**The Motion Ends Rule.** 操作反馈只播放一次，不给背景、票据或立体柱体添加循环。`prefers-reduced-motion` 下票据、柱体和诊断结果直接显示终态，图表模式切换跳过容器高度动画；全局动画与过渡缩至 `0.01ms`，平滑滚动关闭，节点 Sheet 另有显式覆写。未挂载的 Hairline 组件仍保留静态与禁用指针响应的降级行为。

## Shapes

公共 Tailwind 圆角刻度保留 6 / 8 / 12 / 14 / 18px。实际主窗口 22px、任务组 20px、内层表面及主机摘要 16px、读数块 12px、常用控件 8px；窄屏再按组件收紧。导航外组 10px、选项 7px。三色点为直径 12px 的正圆，420px 以下收至 10px。票据为直边白纸配锯齿下缘；立体柱用前、侧、顶三面和浅网格表达深度，不把纸面或柱体变成新的玻璃层。任务组只包标题和相关内容，图表和日志保持完整的阅读区域。

## Components

### Buttons

浅蓝主操作、透明描边次操作与低强调文字动作。常规按钮高 34–36px，接入订阅主操作 40px，登录 41px。危险操作使用对应危险色并保留后果确认。全局 focus-visible 为 2px 主色外框、3px 偏移；组件库按钮和输入保留 ring 状态。

### Chips

紧凑底色、5–6px 圆角，状态由文字和颜色共同表达。未知、不可用、过渡状态及设备未测试采用中性样式，不用旋转或装饰动画暗示健康。

### Cards / Containers

半透明任务组配更深的内层工作面，暗色下仍能看到外部背景色相。内部留白通常 20–28px，组间约 20–24px。接入页两条协议线路共享一个工作面，用细线分隔；单节点侧栏的表单直接排在正文中，不另套协议卡片。主窗口承担背景模糊，业务组不追加模糊。

### Inputs / Fields

`control-bg` 底色、完整细边框和独立标签。公共输入高 36px，登录高 43px，标准圆角 8px；部分兼容字段保留 6px。密码默认隐藏，错误说明配合 `aria-invalid`，焦点使用主色。禁用状态有明确的样式和交互约束。

### Navigation

半透明分段导航，当前项以 `mark`、细亮边及主文字色标明。Lucide 线图标配像素中文，窄屏保留四个入口。图标悬停上移 2px、180ms，切换工作区有一次短入场。节点 Sheet 使用 Reka 的焦点圈定与层叠 Escape 处理，退出恢复焦点；节点编辑中的凭据仍按会话边界清理。

流量页内采用 Reka Tabs，`aria-label="流量视图"`，两项为「流量趋势」和「明细与测速」，方向键自动激活相邻项。分段控件沿用顶栏的像素字、半透明底色、10px 外组与 7px 选项圆角，桌面选项最小高度 36px，与内容间距 1rem；不增加顶级入口或修改 `#/traffic`。两个内容面始终挂载，非当前内容通过 `hidden` 与 `display: none` 退出显示和键盘访问；切换保留图表模式、时间范围、所选时间点，父级轮询与已启动的测速继续运行。页内切换不新增内容入场动画。

设置采用同样材质、字体、尺寸和焦点样式的 Reka Tabs，`aria-label="设置分类"`，默认值 `version` 对应「版本与更新」，其余为「网络」「供应商」「安全与外观」。方向键自动激活相邻项，分类切换保持 `#/settings`；原滚动目录已移除。非当前面板保持挂载但隐藏，切换保留目标版本、API 凭据草稿及原生详情展开状态，父级维护任务继续更新，冲突操作沿用原维护锁禁用规则。流量页套餐区的「连接 RackNerd / 检查配置」直接打开设置的「供应商」分类。分类切换不新增动画。

### Window & Hairline Figures

三色点在已登录顶栏和登录窗口条中复用，间距 8px，420px 以下为 6px。仅已登录顶栏的 `.window-brand > .window-lights` 使用 `translateX(-16px)` 左移，视口宽度 ≤760px 时为 `-8px`、≤420px 时为 `-4px`，品牌和导航位置保持不变，登录页三色点不受影响。整个装饰组 `aria-hidden="true"`，没有按钮角色、点击事件或键盘焦点。实际关闭节点 Sheet 的按钮单独保留名称与焦点。

节点 Sheet 与登录页均不挂载 Hairline 插图。`HairlineFigure.vue`、依赖、主题令牌和 MIT 许可继续保留；组件现有强度为 0.4，`play` 默认关闭，减少动态效果时关闭指针响应。这是保留源码的行为，不是当前页面上的视觉元素。

### Credential Receipt

凭据对话框由现有客户端链接本地生成二维码，320px 输出、4 模块静区、M 级纠错、白底深色码点。纸面最长宽度 336px，二维码显示宽度至多 232px；不施加滤镜、透视或主题反转。纸面包含名称、协议、地址和受信任客户端说明，真实链接保留在相邻只读字段，可直接复制。

每次打开凭据，二维码图像首次加载后才开始一次 700ms 出票，裁切容器隐藏送纸过程中的溢出，结束后完整展示。相同状态轮询或另一协议变动不重新生成当前二维码；当前凭据更新时刷新二维码和链接，但本次弹窗不再次出票。关闭后清除凭据，再次打开可播放一次；生成失败或加载失败均给出说明和复制路径。切换协议或会话结束沿用现有失效与清理机制。票据是凭据呈现，不提供实体打印服务。

### Data & Diagnostics

蓝/橙协议趋势占整行，默认折线，工具栏可切换立体视图。折线按分钟显示，Reality 实线、Hysteria2 虚线，API 明确标记的采样缺口断开；立体图沿用同一份历史记录，Reality 在前、Hysteria2 在后。立体图根据宽度把分钟记录聚合为时间组，柱高是组内有效上行与下行字节之和，不是分钟平均值。BigInt 保留计数精度，只把绘图比例转换成浮点数，选择读数同时提供精确字节和记录分钟数。

立体图采用斜投影：底面、地板网格和柱体共用 `project(time, depth, height)`。时间轴向右下延伸，整段下降量为 `Math.min(118, width * 0.145)`（`width` 为场景宽度）；深度轴向右上延伸，两排柱体共用同一垂直字节标尺。按用户后续要求移除透明后壁、侧壁及墙面网格，底面保留现有主题令牌的浅透明填色；时间刻度位于 SVG 前缘下方，文字保持水平。窄屏缩短景深和柱高范围，聚合、BigInt、零值与缺口语义保持原有规则。沿用 460ms 柱体入场与 260ms 模式容器过渡，不新增动效。

立体图的空心虚线框表示没有有效采样，框高不表示流量；部分缺口用斜线标识，真实零值仅显示底面。时间滑块已移除；指针悬停、点按、图表上的左右键与 Home/End、前后按钮均可选择时间组。所选时间与两协议精确读数保留，读数通过 `aria-live` 更新。加载和无数据状态如实说明，不生成装饰柱体。

切到「明细与测速」时，立体图仍保留组件实例。宽度观察忽略隐藏内容产生的零宽测量，保留上次可见宽度对应的时间分组，返回趋势视图后按实际宽度更新。

其下四个即时读数独立呈现。活动代理流明确不是在线设备数，未归属流量单列，代理载荷、主机网卡和供应商用量分别统计。日志单元手动选择；服务端检查和设备连接状态始终分开。

接入页保留一个「诊断 HY2」入口。主动点击后以 `block: nearest` 将结果区滚入视野，正常模式平滑滚动、减少动态效果时立即定位；轮询与返回页面不触发该滚动。等待服务端时显示等待状态，结果返回后每 120ms 揭示配置、核心服务、监听、证书、DNS 五项，末项停留 180ms。全通过后自动收起报告；有提醒、失败或缺失项时保留报告并展开对应详情，通过项默认收起，用户仍可手动展开。减少动态效果时直接进入同一终态，不延迟展示结果。

DNS 由服务器原生解析器查询，将 HY2 全部 A/AAAA 地址与 `public_host` 的 IP 或解析结果及独立网卡公网 IP 比对。任一地址不匹配则提醒；域名与 `public_host` 相同且无独立 IP 参照时保持提醒。检查不调用第三方 DNS API，也不把解析匹配等同于设备连通。

### Theme

`theme.js` 与首屏 `theme-init.js` 均默认深色，使用 `hy2panel-theme` 保存偏好。已有 light、dark、auto 设置继续生效，auto 跟随系统。首屏脚本为同源资源，主题色同时更新为亮色 `#e8edf4` 或深色 `#171c28`。

## Do's and Don'ts

### Do:

- **Do** 保持彩色背景、玻璃主窗口、顶栏和内容边缘的共同结构。
- **Do** 使用实际语义变量同步亮暗主题，保留透明度、文字对比与清晰焦点。
- **Do** 让登录表单在全页居中，并随当前主题切换。
- **Do** 让主窗口承担已登录界面的背景模糊，保持业务分组轻量。
- **Do** 保留真实状态、手机主机资源、单位、数据来源及操作后果。
- **Do** 按像素字角色分配字体，随本地字体保留 OFL，随 Hairline 保留 MIT 许可信息。
- **Do** 为票据和立体图保留静态终态、键盘操作、真实数据及缺口说明。

### Don't:

- **Don't** 搬入截图中的专有图标、山景或图表源码，或把五张参考 JPEG 发布成页面背景；已授权采用的 Hairline 与 Ark Pixel 按各自许可证分发。
- **Don't** 用无依据的业务数据补充视觉效果。
- **Don't** 将透明玻璃层扁平化为旧白色表面，或在每个业务组继续叠加 blur。
- **Don't** 用零代替未知，把服务运行说成设备已连接，或常驻暴露连接凭据。
- **Don't** 把三色圆点变成假的窗口控制，给二维码添加主题滤镜，或给装饰运动添加自动循环。
