# FightGame 开发约定

适用于整个仓库。开始前阅读 [协作流程](CONTRIBUTING.md) 和 [环境说明](docs/environment.md)。

- 每次开发前先看 `git status -sb`、当前分支和相关差异，执行 `git fetch origin` 检查队友更新。保留未提交的工作，工作区干净后切到 `main`，执行 `git pull --ff-only origin main`，在最新的 `main` 上直接开发。已有任务分支按协作流程并回 `main`。
- 微信小游戏是主要开发和发布平台。客户端改动优先按[微信小游戏](docs/environment.md#微信小游戏)构建和验收，涉及共享逻辑时兼顾抖音小游戏和网页版。`wechat/` 和 `douyin/` 均为本地生成目录，不手改、不提交。
- 小范围修改，遵循文件现有风格，避免整文件格式化。改动 mini/game.js 前指出涉及的函数。修改公共协议时同步检查新旧客户端和服务端。
- mini/duel.js 由单机和服务端共用。保持固定时间步长、可复现的随机序列和服务端判定。显示预测放在 mini/netplay.js，不在渲染层结算伤害或比分。
- 先改 mini 下的源文件和资源。Play.html 只能由 tools/pack.js 生成。改动打包输入时先打包再测试，按协作流程提交生成物。文档改动无需重打包。
- Windows x64 使用 `.\dev.cmd test`，其他平台使用 `npm test`。按改动补充针对性验证，说明运行了哪些测试、失败项和未验证平台。更新操作方法时同步更新文档。
- 提交前检查暂存差异及文件列表。只暂存任务相关文件，使用中文提交说明。任务完成并验证后，默认直接合入 `main` 并执行 `git push origin main`，无需 PR 或另行确认。推送前再次 `git fetch origin`，如有更新，先合并、复测再推送，核对本地和远端提交一致。不得强推或覆盖他人工作。部署、上传和发布须单独授权。
- 不提交凭据、签名材料、设备私有配置、依赖目录和临时构建文件。
- 获得服务器部署授权后，按 [签名部署](docs/cloud.md#通过现有-https-签名部署) 使用本机 `tools/deploy/publish.ps1`，先查 Status 再 Publish。单独推送代码不触发部署。
