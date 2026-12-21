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

start 默认仅监听本机。打开两个窗口访问 [游戏首页](http://127.0.0.1:8787/)，一方创建好友房，另一方输入六位房号。确认双方都能操作、结算并再战。用 Ctrl+C 停止服务。更多设置见[服务端文档](../server/README.md)。

## macOS、Linux 和其他架构

按 [.nvmrc](../.nvmrc) 选择 Node.js 22.24.0，npm 使用 10.9.4。已安装 nvm 的 macOS 或 Linux 可运行 `nvm install` 和 `nvm use`。用 `node -v` 和 `npm -v` 核对版本。升级时同步修改 .nvmrc、根 package.json 的 engines、dev.cmd 及本文。

```sh
npm run setup
npm test
HOST=127.0.0.1 npm start
```

其他 Windows 架构使用对应版本的 Node.js 和 npm，在 PowerShell 中执行 `npm.cmd run setup`、`npm.cmd test`，启动前设置 `$env:HOST='127.0.0.1'` 再运行 `npm.cmd start`。

## 提交前检查

| 改动 | 验证方式 |
| --- | --- |
| 文档 | 检查链接、命令和 git diff --cached --check |
| 脚本、资源 | Windows x64 运行 `.\dev.cmd bundle`，其余平台用 `npm run bundle`，再跑测试，检查 Play.html 变化 |
| 战斗、网络 | 运行 `.\dev.cmd test` 或 `npm test`，包含 tools/test.js、server/test.js 和 tools/netplay.test.js。联机改动补做双窗口验证 |
| 画面、输入 | 重打包后检查横屏、键鼠和触控。Windows 可补跑 tools/check.ps1，记录浏览器及未通过项 |
| 角色、擂台、看台模型 | 使用 Blender 5.3.1 对齐原工程，按 [README](../README.md) 导出。用 Node 22 运行 `node tools/lod.js` 更新 Detail.bin，然后打包、检查模型及动画 |

更新 Play.html 后重启服务器并刷新两端。单元测试无法替代手机真机验证。依赖版本变更需同时提交对应子目录的 package.json 和 package-lock.json。根目录只提供命令入口。
