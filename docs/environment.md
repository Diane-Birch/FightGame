# 开发环境

只试玩可直接用支持 WebGL 的浏览器打开根目录 Play.html。联机需从 HTTP 服务打开。以下命令均在仓库根目录运行。

## Windows x64

安装 Git 和带 npm 的 Node.js，确认 `git --version`、`node -v`、`npm.cmd -v` 可运行。首次或版本、依赖锁文件变化后执行 setup。

```powershell
.\dev.cmd setup
.\dev.cmd test
.\dev.cmd start
```

setup 从 npm 安装 Node.js 22.24.0 和 npm 10.9.4 到已忽略的 work/runtime，再根据 server 和 tools 各自的 package-lock.json 重装依赖。脚本只在运行期间调整 PATH。终端直接执行 node 仍使用系统版本。首次安装需要联网，失败后可重试 setup。

start 默认仅监听本机。打开两个窗口访问 [游戏首页](http://127.0.0.1:8787/)，双方都先选「好友房 → 联机对战」，再由一方创建好友房，另一方输入六位房号。外层「创建房间」和「输入房号」用于本地预览。确认双方都能操作、结算并再战。用 Ctrl+C 停止服务。更多设置见[服务端文档](../server/README.md)。

## macOS、Linux 和其他架构

按 [.nvmrc](../.nvmrc) 选择 Node.js 22.24.0，npm 使用 10.9.4。已安装 nvm 的 macOS 或 Linux 可运行 `nvm install` 和 `nvm use`。用 `node -v` 和 `npm -v` 核对版本。升级时同步修改 .nvmrc、根 package.json 的 engines、dev.cmd 及本文。

```sh
npm run setup
npm test
HOST=127.0.0.1 npm start
```

其他 Windows 架构使用对应版本的 Node.js 和 npm，在 PowerShell 中执行 `npm.cmd run setup`、`npm.cmd test`，启动前设置 `$env:HOST='127.0.0.1'` 再运行 `npm.cmd start`。

## 微信小游戏

1. 在仓库根目录执行 `.\dev.cmd wechat` 或 `npm run wechat`，用微信开发者工具以小游戏导入生成目录 `wechat/`。工程使用 AppID wxd5fd21a617b44ee5，横屏 WebGL。修改 mini 后重新构建。构建覆盖同名资源和公共工程配置，保留 project.private.config.json。不要在生成目录开发。
2. 主包按顺序加载 scenes、fighters 和 ring，网络失败时重试当前包。默认只使用本机存档，训练可用，排位等待 10 至 15 秒后匹配人机，人机不计分。用模拟器验证进入训练、出拳、暂停与返回，再用真机检查音量、触控和切后台恢复。
3. 联机前按[云服务说明](cloud.md)部署包含微信登录的新服务端。微信后台分别设置 request 合法域名 `https://game.3feather.cn` 和 socket 合法域名 `wss://game.3feather.cn`，开发工具刷新域名信息。PowerShell 执行 `$env:WX_API_ORIGIN='https://game.3feather.cn'` 后重新构建并编译。清除该变量并重新构建即可恢复离线。保持域名校验开启。
4. 用两个账号测试存档、同段位匹配、排行榜、六位房号和邀请卡片。卡片只预填房号，需手动点加入。好友房不计分。榜单由游戏服务器提供，不读取微信好友列表。

## 抖音小游戏

1. 完成 setup 后，在仓库根目录执行 `.\dev.cmd douyin` 或 `npm run douyin`。首次构建生成独立的 `douyin/project.config.json`，默认 AppID 留空，供本地模拟器调试。
2. 在抖音开发者工具中以「小游戏」导入 `douyin/`，确认横屏下能看到木台、沙包和拳手。点击换人检查头巾和眨眼，进入「训练场」→「自由训练」检查木桩、移动和攻击；暂停返回后检查排位和好友房页面。检查游戏设置能否在重启后保留。
3. 修改 `mini/` 源文件后重新生成抖音目录并编译。构建会覆盖同名脚本和资源，保留已有工程配置。旧版导出的九张图片仅在与仓库的参考原件一致时自动清理。若本地改过，请自行核对。勿直接在生成目录开发。提交时仍需单独执行 bundle 更新 Play.html。
4. 使用 `node tools/boot.js` 检查浏览器、微信和抖音入口的模拟测试。模拟器通过后仍需使用有效的小游戏 AppID 在真机检查包体、声音、触控、切后台恢复和帧率。按[云服务说明](cloud.md)启用抖音登录、存档同步和真人排位，默认关闭。用两个不同账号测试排位，结束后核对两端榜单。网页端可用两个独立浏览器配置文件在本机测试，同账号不可互相匹配。

### 抖音画质

点大厅头像旁的齿轮打开「游戏设置」，点击底部中间的画质按钮切换，选择会保存在本机。默认「高清」按设备像素比绘制，游戏区域上限为 2688 × 1200。大厅复用场景、角色和界面顶点缓冲，更新风场与眨眼时间，点击光效单独批绘，目标为每秒 60 帧。关闭「震屏与动效」后停止环境与待机动画。详见[建模流程](modeling.md)。

高清模式下，战斗帧率持续低于每秒 50 帧时会自动降低渲染分辨率。帧率稳定后逐档恢复，回到大厅立即恢复高清。遇到发热或卡顿时仍可手动切换「流畅」。两档共用按键位置，画质调整不改变战斗判定。

### 抖音声音验证

打开总声音和背景配乐，进入正式对战。倒计时结束后应能听到《沸点》，自由训练使用较稀疏的编曲。先打空，再贴近对手连续出拳，比较挥拳风声和命中的拍击声。命中时伴奏应短暂减弱并恢复。暂停时应静音，关闭配乐后继续对战应只保留音效。

运行 `node tools/audioqa.js` 检查采样和调度，运行 `node tools/mixcheck.js` 检查混音峰值。开发者工具的 `[Hotpot] score` 和 `[Hotpot] impact` 日志只说明启动了配乐和命中音的播放流程，仍需在手机上验证听感。

## 提交前检查

| 改动 | 验证方式 |
| --- | --- |
| 文档 | 检查链接、命令和 git diff --cached --check |
| 脚本、资源 | Windows x64 运行 `.\dev.cmd bundle`，其余平台用 `npm run bundle`，再跑测试，检查 Play.html 变化 |
| 模型、动效 | 运行 `node tools/boot.js` 和 Windows 的 `.\tools\check.ps1`，按 [建模流程](modeling.md) 核对源文件及导出物 |
| 战斗、网络 | 运行 `.\dev.cmd test` 或 `npm test`，包含 tools/test.js、server/test.js 和 tools/netplay.test.js。联机改动补做双窗口验证 |
| 画面、输入 | 重打包后检查横屏、键鼠和触控。Windows 可补跑 tools/check.ps1，记录浏览器及未通过项 |
| 角色、擂台、看台模型 | 使用 Blender 5.3.1 对齐原工程，按 [README](../README.md) 导出。用 Node 22 运行 `node tools/lod.js` 更新 Detail.bin，然后打包、检查模型及动画 |

更新 Play.html 后重启服务器并刷新两端。单元测试无法替代手机真机验证。依赖版本变更需同时提交对应子目录的 package.json 和 package-lock.json。根目录只提供命令入口。
