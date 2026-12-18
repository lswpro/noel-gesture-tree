# 开发指南

## 第一次改动

用编辑器打开整个项目目录。在终端运行 `npm start`，打开 [本地页面](http://127.0.0.1:8080/)。找到 [src/app.js](src/app.js) 开头的 `looks` 数组，将第一套主题的 `gold` 颜色从 `#ffac3b` 改成 `#ff8c56`。保存并刷新页面，就能看到灯带颜色的变化。

如果只想改变界面文字，直接编辑 [index.html](index.html)。修改按钮和弹窗的外观时编辑 [src/style.css](src/style.css)。

## 代码入口

| 功能 | 在 src/app.js 中搜索 | 用途 |
| --- | --- | --- |
| 树形与灯带 | `needles`、`windLights`、`lightTree` | 分布枝叶粒子、绕线和六色小灯 |
| 画面渲染 | `particleEngine`、`tree`、`frame` | 绘制图层，更新每一帧 |
| 雪与烟花 | `snowfall`、`show`、`burst` | 控制飘落、烟花位置、数量和延时 |
| 摄像头 | `loadHands`、`startCamera`、`stopCamera` | 加载模型、请求权限、释放视频流 |
| 手势 | `classify`、`applyHand` | 将关键点转换成动作 |
| 食指画光 | `sampleTip`、`cursorAt`、`trace` | 区分实测笔迹和临时预测的笔尖 |
| 许愿 | `hangBatch`、`advanceWishes`、`openGift` | 挂瓶、单向转换、拆礼物 |
| 声音 | `bell`、`song`、`playMusic` | 合成铃音，控制音序和节拍 |

每个愿望独立经历 `hung → dust → gift → spent`。需要调整许愿特效时，可以先改 `wishModel` 的造型或 `scatterWish` 的运动轨迹，保留这个状态顺序。

## 构建与测试

使用 Node.js 20 或更高版本。下面的命令只使用 Node.js 内置模块。

```sh
npm run build
npm run check
npm test
```

- `build` 把 CSS 和脚本嵌入页面，覆盖根目录下的 `interactive_christmas_tree.html`。请先修改源文件。
- `check` 比较源码与单文件版，发现不同步时退出并报错。
- `test` 检查页面引用、本地服务、手势分类、连续追踪、许愿、灯光和烟花。测试使用模拟的浏览器接口和手部关键点。

在真实浏览器里还可以做三项检查。

1. 同时挂两个瓶子，张掌再握拳。拆开其中一个，另一个应留在树上。
2. 用食指画折线，停顿，再把手移出画面。重新伸手后，笔迹不应跨屏连线。
3. 关闭摄像头，检查摄像头指示灯。确认鼠标拖动、滚轮缩放和空格键仍然可用。

## 提交改动

说明改动前后的行为和测试方法。如果改动涉及视觉效果，可以附上画面或短视频。提交前先检查文件列表，避免带入自己的摄像头画面、真实愿望或本地配置。

## 发布文件

作为静态网页部署时，保持 `index.html` 和 `src/` 的相对位置。分享单文件版时可以直接使用 `interactive_christmas_tree.html`。两种方式的手势功能都需要访问 [外部资源](THIRD_PARTY.md)。
