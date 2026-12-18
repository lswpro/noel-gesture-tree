# 第三方资源

项目的场景、音效和界面由本仓库的代码生成。单文件版包含这部分代码和样式。手势识别另外使用以下网络资源，它们没有打包进仓库。

| 资源 | 当前版本或路径 | 加载时机 |
| --- | --- | --- |
| MediaPipe Tasks Vision | [@mediapipe/tasks-vision 0.10.14](https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm) | 点击「开启手势」后动态导入 |
| MediaPipe WebAssembly 运行文件 | [同版本的 wasm 目录](https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/) | 由运行库选择所需文件 |
| Hand Landmarker | [float16 / 1 / hand_landmarker.task](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) | 创建手部识别器前获取 |

加载逻辑位于 [src/app.js](src/app.js) 的 `loadHands()`。网络请求发往 `cdn.jsdelivr.net` 和 `storage.googleapis.com`。模型加载完成后，`startCamera()` 请求视频权限，音频输入关闭。手部关键点由 `detect()` 交给 `applyHand()` 处理。

本仓库的 [LICENSE](LICENSE) 适用于本项目代码。外部组件和模型各自的许可信息请查阅 [MediaPipe 项目](https://github.com/google-ai-edge/mediapipe) 和 [Hand Landmarker 模型说明](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)。

`docs/media/` 中的图片与视频为项目场景演示。星光笔视频使用模拟指尖轨迹，没有录入摄像头画面。
