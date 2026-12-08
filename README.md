# 达里奥骑车

Live2D 角色「达里奥」坐在自行车上，跟着 BGM《邦友の酒》44–63 秒（约 129.8 BPM）的节拍起伏、跳跃。时长 19.4 秒。

- 场景：Three.js（r187）卡通渲染。自行车用几何体拼成，路、树、云按不同速度滚动出视差
- 角色：pixi-live2d-display 在离屏画布渲染 Live2D，再作为贴图放到一块始终朝向镜头的面片上
- 动画：每一帧由时间 `t` 算出，结果确定。物理从第 0 帧开始重放，多进程逐帧渲染时画面也一致。嘴型跟人声音量走，缩扁、弹高和 7 次跳跃都卡在拍点上
- 渲染管线：[Chiaki's-video-skill](https://github.com/qianqiucn/Chiakis-video-skill)。逐帧渲染后合成 2K MP4

## 目录

| 路径 | 内容 |
| --- | --- |
| `web/index.html` | 入口页，带时间轴配置（30 fps，0–19.4 s） |
| `web/segments/ride.js` | 全部场景、角色和镜头动画 |
| `web/engine.js`、`web/lib/` | 渲染引擎和第三方库 |
| `web/assets/model/` | 达里奥 Live2D 模型（源仓库目录名「刚的门」） |
| `web/assets/master.wav` | BGM 片段（19.4 s，已做母带处理） |
| `web/assets/audio_env.js` | 由人声分轨生成的音量包络，驱动嘴型 |
| `tools/audio_env.py` | 生成音量包络的脚本 |
| `deliver.json` | 2K 成片的交付配置 |

## 运行

1. **下载 Live2D Cubism Core。** 它是 Live2D 官方的专有授权文件，本仓库不附带。请先阅读并同意 [Live2D 授权条款](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_cn.html)，再下载到 `web/lib/live2d/`：

   ```powershell
   curl.exe -L -o web/lib/live2d/live2dcubismcore.min.js https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js
   ```

2. **预览。** 页面通过 file:// 加载模型，需要允许本地文件访问。可以用任意静态服务器打开：

   ```powershell
   npx serve web
   ```

   也可以用 Chrome 加 `--allow-file-access-from-files` 参数直接打开 `web/index.html`。

3. **渲染成片。** 需要安装 Chiaki's-video-skill。安装后在项目根目录执行其中的 `deliver.mjs`，会按 `deliver.json` 输出 2K MP4 到 `out/final/`。

## 授权

- 本项目代码以 [GPL-3.0](LICENSE) 发布。这是为了和所用模型的授权保持一致
- 达里奥模型来自 [Xnmk029/L2D_library](https://github.com/Xnmk029/L2D_library) 的「刚的门」目录，GPL-3.0。文件名做过改动，模型内容未改
- 渲染引擎（`web/engine.js`、`web/lib/` 中的 Chiaki 模块）来自 Chiaki's-video-skill，MIT
- 第三方库：three.js（MIT）、GSAP（GSAP 标准授权）、PixiJS 6（MIT）、pixi-live2d-display（MIT）、Bodoni Moda 字体（SIL OFL 1.1）
- **BGM《邦友の酒》的著作权归原作者所有。** 仓库里的片段仅用于演示本项目，不在 GPL-3.0 授权范围内。如有侵权请提 issue，会立即移除
- Live2D Cubism Core 归 Live2D Inc. 所有，本仓库不附带
