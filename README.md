# 2048 (`community.game-2048`)

Orahako (酸橙盒) API v1 玩具箱插件：经典 4×4 2048 益智小游戏，适配移动端与桌面端、亮色与暗色主题。

## 功能特性

- **完整 2048 规则**：标准 4×4 棋盘、单步单次合并规则、合成 2048 弹窗庆祝，并支持「继续挑战」进入无尽模式（4096+）。
- **多端流畅操作**：
  - 移动端 / 触控板：棋盘内任意方向滑动（`touch-action: none` 防止误触页面下拉刷新），支持 Android 语义触觉反馈（`ctx.haptics`）。
  - 桌面端：支持方向键 / `WASD` 移动、`Z` / `Ctrl+Z` / `Backspace` 撤回、`R` 快速开新局，以及鼠标拖拽滑动。
- **自动存档与撤回**：通过 Orahako 插件作用域存储（`ctx.storage`）自动保存当前棋盘进度与最高分，并支持最多 20 步撤回。
- **原生主题融合**：自动跟随 Orahako 亮色 / 暗色模式与设计令牌，内置平滑滑动与合并弹出动效（尊重系统减少动态效果偏好）。

## 开发与打包

```bash
npm install
npm run typecheck
npm test
npm run pack
npm run inspect
```

打包产物 `community.game-2048-1.0.0.zip` 可直接在 Orahako 插件管理器中侧载安装测试。
