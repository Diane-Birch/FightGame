# 开发环境

项目以微信小游戏为主要开发和发布平台，保留抖音小游戏与网页版兼容。以下命令均在仓库根目录运行。完成对应系统的环境准备后，按[微信小游戏](#微信小游戏)导入工程。

## Windows x64

安装 Git 和带 npm 的 Node.js，确认 `git --version`、`node -v`、`npm.cmd -v` 可运行。首次或版本、依赖锁文件变化后执行 setup。

```powershell
.\dev.cmd setup
.\dev.cmd wechat
.\dev.cmd test
```

setup 从 npm 安装 Node.js 22.24.0 和 npm 10.9.4 到已忽略的 work/runtime，再根据 server 和 tools 各自的 package-lock.json 重装依赖。脚本只在运行期间调整 PATH。终端直接执行 node 仍使用系统版本。首次安装需要联网，失败后可重试 setup。

## macOS、Linux 和其他架构

按 [.nvmrc](../.nvmrc) 选择 Node.js 22.24.0，npm 使用 10.9.4。已安装 nvm 的 macOS 或 Linux 可运行 `nvm install` 和 `nvm use`。用 `node -v` 和 `npm -v` 核对版本。升级时同步修改 .nvmrc、根 package.json 的 engines、dev.cmd 及本文。

```sh
npm run setup
npm run wechat
npm test
```

其他 Windows 架构使用对应版本的 Node.js 和 npm，在 PowerShell 中执行 `npm.cmd run setup`、`npm.cmd run wechat`、`npm.cmd test`。

## 微信小游戏

1. 在仓库根目录执行 `.\dev.cmd wechat` 或 `npm run wechat`，用微信开发者工具以小游戏导入生成目录 `wechat/`。工程使用 AppID wxd5fd21a617b44ee5，横屏 WebGL。修改 mini 后重新构建。构建覆盖同名资源和公共工程配置，保留 project.private.config.json。不要在生成目录开发。
2. 主包按顺序加载 scenes、fighters 和 ring，网络失败时重试当前包。默认只使用本机存档，训练可用，排位等待 10 至 15 秒后匹配人机，人机不计分。用模拟器验证进入训练、出拳、暂停与返回，再用真机检查音量、触控和切后台恢复。

### 微信联机与真机验收

按[云服务说明](cloud.md#微信接入)确认服务端支持 `POST /cloud/wx-login` 和 `WSS /arena/ranked`。在微信后台分别设置 request 合法域名 `https://game.3feather.cn` 和 socket 合法域名 `wss://game.3feather.cn`，在开发者工具刷新域名信息，保持域名校验开启。

`WX_API_ORIGIN` 在构建时写入客户端。Windows x64 用 PowerShell 执行以下命令，再在开发者工具重新编译。构建日志末尾应显示云存档地址。

```powershell
$env:WX_API_ORIGIN='https://game.3feather.cn'
.\dev.cmd wechat
```

macOS 或 Linux 执行 `WX_API_ORIGIN=https://game.3feather.cn npm run wechat`。恢复离线时，在 PowerShell 执行 `Remove-Item Env:WX_API_ORIGIN -ErrorAction SilentlyContinue`，在 macOS 或 Linux 执行 `unset WX_API_ORIGIN`，然后重新构建、编译。

- 用同一微信账号在两台设备上依次登录，修改设置并完成训练挑战，在另一台设备重启核对存档。
- 用两个同段位的微信账号在两台手机上同时匹配，确认双方进入同一场真人对局，结算后刷新积分榜和胜场榜。双方使用联机构建，进入排位先点亮「只等真人」，再点「开始匹配」。先排队的一方应显示「已进入排位队列」，第二人可直接进入对局。未见确认而显示「本地练习」说明使用了离线包。登录或排位连接失败时会自动重试一次，同一账号重复排队会收到提示。单独排队测试服务器补位，青铜 5–8 秒、白银 8–12 秒、黄金及以上 10–15 秒。确认对手标注陪练，结算加减分和发放经验与真人一致，离线回退不计分。
- 首次启动检查跳过，从训练场重学，再走完四步和首次挑战。检查七日签到、同日重复点击、重登恢复和称号佩戴。在档案里改名并重登，切换拳手确认玩家等级与经验进度不变，核对段位、排位胜场和总场次。Windows 可运行 `./tools/check.ps1 -Cases touch,growth,profile,titles,academy,foyer,wardrobe,daily` 检查界面及触控。
- 分别用六位房号和邀请卡片测试好友房。卡片只预填房号，需手动点「加入房间」。好友房不计分。全服榜由游戏服务器提供。
- 微信构建会生成 `openDataContext`。好友榜需在微信后台完成对应的用户隐私保护指引配置，未配置时可继续使用全服榜。用两个互为微信好友的账号完成真人排位后，在积分榜和胜场榜分别切换全服、好友并刷新。
- 每日挑战用训练场验证命中、连击和大招，用整场对战验证出战及胜场。领取后重新登录检查余额和已领状态，跨北京时间零点确认只重置每日进度。右上角邮件分别检查单封和一键清理，未领附件应保留。打开公告后检查未读红点。

## 网页兼容验证

用支持 WebGL 的浏览器直接打开 `Play.html` 可离线试玩。测试网页联机时，Windows x64 执行 `.\dev.cmd start`，macOS 或 Linux 执行 `HOST=127.0.0.1 npm start`。其他 Windows 架构在 PowerShell 设置 `$env:HOST='127.0.0.1'` 后执行 `npm.cmd start`。

打开两个窗口访问[本机游戏](http://127.0.0.1:8787/)，双方都先选「好友房 → 联机对战」，再由一方创建好友房，另一方输入六位房号。外层「创建房间」和「输入房号」用于本地预览。确认双方都能操作、结算并再战。用 Ctrl+C 停止服务。更多设置见[服务端文档](../server/README.md)。

镜像视角验收：两端选不同角色，确认各自的角色、头像、血条和胜场都在左侧，向右推摇杆都能靠近对手。贴身侧移绕圈、定向翻滚，在锅沿和再战开局复查左右位置；两端只显示自己的蓄力环。若房主先胜一局，房主应看到 1:0，客人应看到 0:1。再选相同角色复查，确保不会按角色类型分配左右。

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
| 客户端脚本、资源 | 重新构建微信工程并编译，确认分包加载、大厅与训练正常。涉及共享代码时验证抖音和网页。改动网页打包输入时先运行 `.\dev.cmd bundle` 或 `npm run bundle`，再跑测试，核对并提交 `Play.html` |
| 模型、动效 | 运行 `node tools/boot.js` 和 Windows 的 `.\tools\check.ps1`，按 [建模流程](modeling.md) 核对源文件及导出物 |
| 战斗、网络 | 运行 `.\dev.cmd test` 或 `npm test`，覆盖战斗、服务端、云存档和联机预测。微信联机改动按[真机验收](#微信联机与真机验收)检查，网页联机另做双窗口验证 |
| 画面、输入 | 重打包后检查横屏、键鼠和触控。Windows 可补跑 tools/check.ps1，记录浏览器及未通过项 |
| 角色、擂台、看台模型 | 使用 Blender 5.3.1 对齐原工程，按 [README](../README.md) 导出。用 Node 22 运行 `node tools/lod.js` 更新 Detail.bin，然后打包、检查模型及动画 |

更新 Play.html 后重启服务器并刷新两端。单元测试无法替代手机真机验证。依赖版本变更需同时提交对应子目录的 package.json 和 package-lock.json。根目录只提供命令入口。
