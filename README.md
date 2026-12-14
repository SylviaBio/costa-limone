# Costa Limone · 阿马尔菲海岸夏日旅行手帖

在线地址：https://sylviabio.github.io/costa-limone/
仓库：https://github.com/SylviaBio/costa-limone

![Costa Limone 首屏](preview/desktop-hero.png)

一个以“意大利阿马尔菲海岸”为目的地的单页宣传网站。视觉语言参考《明日方舟》SideStory「直到大地变成一颗酸橙」活动宣传 PV：把夏日公路海报的拼贴感、手绘感、大字排印、旅行票据与阿马尔菲的柠檬黄、第勒尼安海蓝、陶土橙放在同一张纸上。

## 打开它

~~~bash
cd costa-limone
python3 -m http.server 4173
# 然后访问 http://127.0.0.1:4173/
~~~

主入口是 [index.html](index.html)。请通过本地服务器打开，而不是直接双击文件：明信片的 Canvas 导出需要同源图片。

## 页面里有什么

- **Hero**：波西塔诺全景，巨型中文标题、柠檬切片标点、手绘邮戳，以及一颗实时渲染的 3D 阿马尔菲柠檬。支持鼠标/触屏拖动、惯性旋转、双击回正和方向键操作。
- **SS163 六站地图**：基于 OpenStreetMap 海岸线数据重新绘制的可交互地图。点击图钉、站名标签或前后按钮换站；支持键盘 ←/→；移动端地图可横向滑动，选站会自动滚到对应图钉。
- **三种慢法**：神之路的横版山崖照片与海拔剖面、WebGL 实时水光（翡翠洞）、橙色柠檬三联画（Limoncello / Delizia al limone / Spaghetti al limone）。
- **三日草稿与行前手帖**：可展开的三天路线、交通提示、八项可勾选的行李清单（localStorage 持久化），以及三句意大利语——每句后都有小喇叭，点一下即可听意大利语朗读。
- **明信片工作室**：四种风景、可编辑短文与署名；Canvas 实时绘制明信片，按钮会把一张 1200 × 1500 PNG 存到下载文件夹。
- **Closing / Footer**：Praiano 落日、完整图片与字体署名、设计参考说明。

## 设计说明

- 字体：Fraunces（拉丁展示/斜体）+ Noto Serif SC（中文标题与正文）。两种字体族，自托管 WOFF2 子集。
- 颜色：柠檬黄 <code>#f3db3c</code>、陆上橙 <code>#c2491a</code>、海绿 <code>#0c3f4d</code>、水青 <code>#a5e1dd</code>、纸色 <code>#f7efd9</code>。
- 画面：全幅摄影 + 剪贴簿式歪斜纸框 + 胶带 + 邮戳/邮票 + 手绘星芒 + 斜纹路线缎带。文字与照片均以内容驱动，不做通用卡片堆叠。
- 3D：手写 Three.js 场景，程序化柠檬几何、顶点色、微孔凹凸、叶片、茎与萼片。水光为自定义 GLSL 着色器。
- 响应式：320 px 到 1440 px 逐档验证；不产生横向溢出。移动端改为单列、3×2 站名按钮与可滑动地图。
- 动效：CSS 入场、IntersectionObserver 滚动显现、滚动进度、细微视差；全部在 <code>prefers-reduced-motion</code> 下关闭或缩短。
- 语音：三句意大利语各配一个小喇叭按钮，点击后用浏览器 Web Speech API 的意大利语语音朗读（优先自然音色的 it-IT 语音，语速略放慢）。再点一次停止，点另一句会直接切换，支持键盘操作与屏幕阅读器状态播报；缺少语音支持或意大利语语音时给出提示，不加载外部音频文件。
- 无障碍：语义地标、跳转链接、焦点样式、焦点陷阱菜单、aria-pressed 状态、键盘换站、可读替代文本和表格化署名；朗读按钮带可读标签、播放状态和 aria-live 提示。axe-core WCAG 2 A/AA 自动审计为 0 violations。

## 文件结构

~~~text
index.html                 页面本体（内容、SVG 符号、图标、地图、全部文案）
assets/
  css/style.css            主要样式与响应式规则
  css/fonts.css            本地字体 @font-face 声明
  fonts/*.woff2            Fraunces / Noto Serif SC 子集
  js/app.js                esbuild 产物（含 Three.js）
  img/*                    照片、纹理、favicon、OG 图
src/
  main.js                  滚动、显现、菜单、六站地图、行李清单、三句意大利语朗读
  lemon.js                 Three.js 柠檬
  grotto.js                WebGL 水光着色器
  postcard.js              Canvas 明信片绘制与导出
  data.js                  六站内容数据
scripts/                   开发/验收截图与交互测试脚本
preview/                   视觉验收截图
CREDITS.md                 图片、字体、地图与参考资料署名
~~~

## 开发

~~~bash
npm install
npm run build   # esbuild src/main.js -> assets/js/app.js
npm run serve   # python3 -m http.server 4173
~~~

如改动中文文案，需要重新生成 Noto Serif SC 的 text= 子集；当前字体子集覆盖了构建当时 HTML 与 JS 里的全部字符（776 码位）。当前子集由 Noto Serif SC VF 2.003 经 `pyftsubset --flavor=woff2 --layout-features+=palt --no-hinting` 生成，并同步更新 `assets/css/fonts.css` 的 `unicode-range`。Three.js 被完整打包进 app.js，页面运行时不请求任何外部资源。

## 验收

- 桌面 1440 × 900 与移动 390 × 844 的全页逐段截图在 [preview/](preview/)。
- 交互测试覆盖了：站点切换、键盘、移动端地图自动滚动、菜单焦点、行李持久化、三句意大利语朗读（播放/切换/停止/键盘/异常回退）、明信片预览/下载、3D 交互、WebGL 动画。
- 朗读专项检查：`node scripts/phrase-check.mjs`，覆盖真实播放、连续切换、键盘、无语音/无响应/缺失结束事件回退、无 JS 与响应式布局。
- 响应式检查覆盖 1440 / 1280 / 1024 / 900 / 768 / 600 / 480 / 390 / 360 / 320 px。
- 自动可访问性审计：axe-core 4.14.1，WCAG 2 A/AA tags，0 violations（背景图上的对比度为 incomplete，已通过遮罩手动校验）。
- 运行时无 console error、无 page error、无外部请求依赖。

完整验收记录见 [QA.md](QA.md)。

## 署名与授权

完整图片授权、字体授权、地图数据与参考资料见 [CREDITS.md](CREDITS.md)。这是一个非商业的旅行概念设计；与鹰角网络、Wikimedia Commons 或任何旅游局无关。照片来自 Wikimedia Commons（以及其中转存的 Unsplash CC0 图片）；按原授权使用并署名。
