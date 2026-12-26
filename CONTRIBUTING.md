# 双人协作流程

两人默认直接在 `main` 上开发。任务完成、验证通过后就推送到 `origin/main`，无需新建分支、发起 PR 或等待另一人审批。第一次开发先完成[环境准备](docs/environment.md)。

**微信小游戏是主要开发和发布平台。** 拉取代码后在 `mini/` 修改共享源码，按[微信构建步骤](docs/environment.md#微信小游戏)生成 `wechat/`，再用微信开发者工具编译。共享改动同时检查抖音小游戏和网页版的受影响功能。`wechat/` 和 `douyin/` 由每位开发者本地生成，均不提交。

## 每次开发前先同步

在 Issue 或聊天中写清负责人、目标和涉及文件。两人都需要改 `mini/game.js` 时，先分好函数范围。每个 Blender 工程同时只由一人编辑，交接时注明导出文件。

先执行 `git status -sb`、`git diff` 和 `git diff --cached`，检查当前分支和未提交的修改。执行 `git fetch origin`，用 `git log --oneline main..origin/main` 查看队友的新提交。保留本地未完成的工作，避免把无关文件带进本次提交。工作区干净后执行以下命令。

```sh
git switch main
git pull --ff-only origin main
git status -sb
```

如果无法快进，按下文处理分叉。同步后检查依赖锁文件和环境要求，有变化时重新执行 setup。GitHub Desktop 用户选择 main，点 Fetch origin，有更新就点 Pull origin。

## 完成后直接推送到 main

1. 完成一项可独立验证的修改。按[检查清单](docs/environment.md#提交前检查)测试。
2. 查看 `git diff --stat`，只暂存本次文件。下面以文档修改为例。

   ```sh
   git add -- docs/environment.md
   git diff --cached --check
   git diff --cached --stat
   git diff --cached
   git commit -m "补充联机测试步骤"
   ```
3. 再次执行 `git fetch origin`，检查 `git log --oneline HEAD..origin/main`。如果有新提交，执行 `git merge origin/main`，解决冲突后重新打包和测试。用 `git log --oneline origin/main..HEAD` 确认待推送的提交都属于本次工作。
4. 在 `main` 执行 `git push origin main`。若因队友抢先推送被拒绝，重复上一步再推送。禁止强推。GitHub Desktop 用户使用 Commit to main、Fetch origin、必要时 Pull origin 和复测，最后 Push origin。
5. 执行 `git fetch origin` 和 `git status -sb`，确认本地 `main` 与 `origin/main` 同步。告诉队友提交号、测试结果、未覆盖设备和需要更新的依赖。微信端注明离线或联机构建、模拟器和真机各自的验证范围。服务端部署、平台上传、提审和发布均须单独授权。

## 同步和解决冲突

- 本地与远端分叉时，先检查双方提交，确认本地工作归属后，在干净的 `main` 上执行 `git merge origin/main`。若有冲突，用 `git status` 查文件，逐项解决并暂存，检查差异后完成合并提交。需要退回合并前状态可用 `git merge --abort`。
- 已在任务分支完成的工作，先在该分支提交，再切到 `main` 并同步远端，执行 `git merge 任务分支名`（替换为实际名称）。合并后复测，再按上面第 3 至 5 步推送和核对。
- 先合并源码。模型、贴图和二进制文件由负责人确认保留哪个版本，必要时重新导出。不要直接覆盖整批文件。
- 涉及游戏资源或脚本时，由本次提交者生成 Play.html。遇到冲突，确认 mini 下的源文件及资源均已合并，在根目录重新打包，暂存 Play.html，重新测试后完成合并。不要手改内嵌数据。
- 推送返回 403 时核对 Git 实际登录账号、邀请状态和写权限。修改 git user.name 只影响提交署名。不要把访问令牌写入仓库或聊天。
