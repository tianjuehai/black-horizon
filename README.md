# BLACK HORIZON：黑色地平线

一款用 **Three.js、WebGL2 和 Web Audio** 制作的单人科幻 FPS。暴雨刚停，雨港工业区里还有三波失控的机械守卫。你可以用 ARC-9 逐个击破，也可以等它们靠近能源核心，再一枪引爆。

**[下载单文件游戏 · v1.0.0](https://github.com/tianjuehai/black-horizon/releases/download/v1.0.0/BLACK-HORIZON.html)** · [版本发布页](https://github.com/tianjuehai/black-horizon/releases/tag/v1.0.0) · [运行测试报告](TESTING.md)

![雨港工业区实机画面：ARC-9 发射器、巡航无人机与湿路面上的爆炸倒影](docs/images/gameplay.jpg)

## 直接玩

1. 下载上方的 `BLACK-HORIZON.html`，用桌面版 Chrome 或 Edge 打开。**不需要安装 Node.js，也不需要联网。**
2. 点击「开始行动」，允许浏览器锁定鼠标。若浏览器拒绝锁定，按住鼠标拖动或用方向键转向。
3. 击败三波敌人，分别为 **4、6、8 台**。每波之间有 3.5 秒休整，进入下一波时会恢复部分生命和护盾。

开局正前方的青蓝色装置是第一枚能源核心。场内共三枚，每枚只能引爆一次，靠得过近也会受到伤害。引爆不是通关条件，等敌人聚在一起再开火往往更划算。

> 浏览器需要启用硬件加速并支持 WebGL2 和 `EXT_color_buffer_float`。游戏含短时闪光、低频冲击和耳鸣音效，初次体验建议先调低音量。可在「设置」中把镜头震动调至零、关闭动态模糊，或切换低、中、高、极致四档画质。

### 键鼠操作

| 操作 | 按键 |
| --- | --- |
| 移动 / 奔跑 | `W` `A` `S` `D` / 按住 `Shift` |
| 跳跃 / 下蹲 | `Space` / 按住 `Ctrl` 或 `C` |
| 发射 / 聚焦 | 左键单击或按住连射 / 按住右键 |
| 补充能量 | `R`，充满后为 60 格 |
| 暂停 / 调整设置 | `Esc`，切出窗口也会暂停 |
| 重新开始 | 在暂停或结算界面选择「重新部署」 |

## 近看一次爆炸

不想进入战斗？在主菜单选择「爆炸预览」。拖动 **0–12 秒**时间轴，可以用 0.01 秒的步长定格同一次爆炸。点击「重放」会生成新的一组随机运动并从头播放音效。拖动时间轴只定位画面，不会倒放声音。

![同一次核心爆炸的八个实机采样，展示闪光、火焰翻滚、烟团上升与余烟消散](docs/images/explosion-timeline.jpg)

| 时间 | 可以观察到的细节 |
| --- | --- |
| 0–0.05 秒 | 核心闪光照亮附近的车身和湿路面 |
| 0.05–0.2 秒 | 热浪折射、飞散碎片和扩散的地面冲击环 |
| 0.2–0.5 秒 | 不规则火焰翻滚，扬尘扩散，积水映出火光 |
| 0.5–1.5 秒 | 各团火焰分别冷却，浓烟逐渐盖过火焰 |
| 1.5–5 秒 | 黑烟上升，余烬漂移并逐渐熄灭 |
| 5–12 秒 | 残烟消散，地面留下焦痕 |

预览与实战共用 `ExplosionFX`。烟火图集的 36 帧分别记录消光、入射光与温度，GLSL 按粒子寿命插值，并用 FBM、旋度噪声和深度软交界改变烟团的轮廓与运动。画面由浏览器实时渲染，不是视频回放。

## 本地开发

以下命令使用 Git、Node.js 和 npm，项目在 Node.js 24 上完成验证。只想游玩请下载发布页的 HTML；源码根目录的 `index.html` 是开发入口，不能直接双击运行。

```sh
git clone https://github.com/tianjuehai/black-horizon.git
cd black-horizon
npm ci
npm run dev
```

打开终端显示的本地地址。开发模式下，在地址后加 `?qa=1`，点击「运行关卡回归测试」即可检查移动、碰撞、射击、材质反馈、音频信号和三波结算。测试期间保持标签页在前台。生产构建不包含测试面板。

| 命令 | 结果 |
| --- | --- |
| `npm run build:single` | 将脚本、贴图和字体内联到 `dist/index.html`，可直接离线打开 |
| `npm run build` | 生成分文件的静态网站，适合部署到站点根目录 |
| `npm run preview` | 在本地预览构建结果 |

两个构建命令共用 `dist/`，后一次构建会覆盖前一次。发布版的 `BLACK-HORIZON.html` 就是单文件构建生成的 `dist/index.html` 改名而来。

### 源码导览

| 路径 | 内容 |
| --- | --- |
| [src/main.js](src/main.js) | `buildWorld` 搭建工业区，`buildWeapon` 和 `buildUnit` 创建装备与机械单位，`ExplosionFX`、`AudioSystem` 分别管理特效和声音 |
| [src/art/](src/art/) | PBR 颜色、法线和 ORM 贴图，天空、雨水扰动、烟火图集和字体 |
| [src/style.css](src/style.css) · [index.html](index.html) | 中文 HUD、菜单与爆炸预览控制 |
| [tools/bake.py](tools/bake.py) | 离线生成材质、天空和烟火图集，已有贴图可直接使用 |
| [vite.single.config.js](vite.single.config.js) | 离线单文件打包配置 |

如果需要修改程序化美术资源，在独立 Python 环境中安装 `numpy`、`scipy` 和 `Pillow`，再运行 `python tools/bake.py`。该脚本会覆盖 `src/art/` 下的同名图像。

## 实现与限制

- **渲染**：PBR、HDR、ACES、深度环境遮蔽、平面反射及高画质下的局部屏幕空间反射。热浪先作用于场景，再合成第一人称装备，避免枪身跟着背景扭曲。
- **战斗**：机械单位通过视线检测和网格广度优先距离场追踪玩家。金属、混凝土、玻璃、泥土和积水有不同的命中反馈。声音由 Web Audio 实时合成并按位置衰减。
- **范围**：单人关卡的可活动区域约 25 × 51 米，外围厂房和天际线主要用于远景。碰撞使用简化包围体，密集爆炸时会复用最早的特效实例。实测帧率与硬件、画质和同时出现的特效数量有关。

## 第三方许可

[Three.js · MIT](src/art/three-MIT.txt) 和 [Anton 字体 · SIL OFL 1.1](src/art/Anton-OFL.txt) 的许可文本随源码和离线版提供。这两份许可仅适用于对应的第三方组件。
