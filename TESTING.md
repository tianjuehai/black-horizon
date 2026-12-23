# 《BLACK HORIZON：黑色地平线》运行验证

2026 年 12 月 14 日，在 Windows 桌面环境使用 Playwright 启动 Chrome 158.0.8127.108 无头模式，浏览器报告的图形设备为 NVIDIA GeForce RTX 5080，后端为 ANGLE / D3D11。下面的短时帧率仅代表本次开发版采样，不能推算其他硬件或持续高负载下的最低帧率。

## 独立 HTML

- 在禁用网络的浏览器上下文通过 `file://` 打开。只请求本地 HTML，14 张 WebP、一张烟火 PNG 图集和一份 WOFF2 字体均已内嵌，开发测试按钮已移除。
- 原生 Pointer Lock 返回画布节点。单独模拟拒绝锁定时也能拖动、右键聚焦和连续发射。在该测试中，第一次点击令能量从 60 变为 59，持续发射后松开鼠标，能量稳定在 55。
- 锁定模式下，连续发射后能量显示 56，按 R 回到 60。Esc 暂停并重新部署后，生命 100、能量 60、得分 0。切换了四档画质、动态模糊、性能显示，并调整窗口大小。
- 预览定格、继续、重放、完整播放到 12.00 秒、回拖到 0.41 秒均通过。画面检查覆盖核心闪光、火焰、火星、热折射、水洼倒影、冷却、浓烟和残留焦痕。
- 本轮未捕获页面异常或控制台错误。WebGL 的 `getError()` 返回 0。

## 开发版关卡回归

通过 `?qa=1` 入口驱动模拟输入。材质测试直接调用五类命中逻辑，通关测试使用自动瞄准和移动，场景遮挡、命中检测、发射间隔、敌人状态、伤害和波次结算仍由游戏代码处理。失败测试使用强制伤害。音频由 Web Audio 分析节点验证信号，未进行人工试听。

```text
WebGL2 · 1920 × 1080
PASS   WebGL2
PASS   W 前进 17.82
PASS   起跳
PASS   落地
PASS   下蹲
PASS   核心碰撞 9.25
PASS   聚焦 43.06
PASS   命中核心 370
PASS   Web Audio 输出 0.1861
PASS   补充能量
PASS   暂停
PASS   失败结算
PASS   重开重置
PASS   五类命中特效
波次 1   敌人 4
实测 1920×1080 帧率 81 FPS
波次 2   敌人 6
波次 3   敌人 8
PASS   三波胜利 3060 end 100
PASS   GL 错误检查
回归结束　29.3 s
```

## 文件校验

[v1.0.0 发布文件 `BLACK-HORIZON.html`](https://github.com/tianjuehai/black-horizon/releases/download/v1.0.0/BLACK-HORIZON.html) 的 SHA-256 如下。`dist/` 为本地构建目录，不在 Git 仓库中。

```text
6bdddd0ce9076ced8fccdc28411f23e0ace2f15f029e5689af06084f61c9f148
```
