# 双人协作流程

第一次开发先完成[环境准备](docs/environment.md)。本流程是团队约定，GitHub 分支保护需由仓库管理员另行配置。

## 领取任务和开分支

在 Issue 或聊天中写清负责人、目标和涉及文件。两人都需要改 `mini/game.js` 时，先分好函数范围。每个 Blender 工程同时只由一人编辑，交接时注明导出文件。

确认 `git status -sb` 没有未保存的工作后，按下面示例开分支。已有任务请直接切回原分支。

```sh
git switch main
git pull --ff-only origin main
git switch -c feature/guard-feedback
```

功能用 `feature/`，修复用 `fix/`，文档用 `docs/`，工具用 `chore/`。GitHub Desktop 中依次选择 main、Fetch origin、Pull origin、New Branch。

## 提交与评审

1. 完成一项可独立验证的修改。按[检查清单](docs/environment.md#提交前检查)测试。
2. 查看 `git diff --stat`，只暂存本次文件。下面以文档修改为例。

   ```sh
   git add -- docs/environment.md
   git diff --cached --check
   git diff --cached --stat
   git commit -m "docs: 补充联机测试步骤"
   git push -u origin HEAD
   ```
3. 在 GitHub 新建 Pull Request，目标选 main。说明变更、复现步骤、测试结果和未覆盖设备。界面修改附截图。另一人检查后合并，保持 main 可运行。
4. 合并后双方切回 main 并执行 `git pull --ff-only origin main`。只推功能分支时，另一人拉 main 看不到变更。

## 同步和解决冲突

- 先在自己的任务分支提交当前工作，再执行 `git fetch origin` 和 `git merge origin/main`。有冲突时用 `git status` 查文件。需要退回合并前状态可用 `git merge --abort`。
- 先合并源码。模型、贴图和二进制文件由负责人确认保留哪个版本，必要时重新导出。不要直接覆盖整批文件。
- 每个涉及游戏资源或脚本的 PR 指定一人生成 Play.html。遇到冲突，确认 mini 下的源文件及资源均已合并，在根目录重新打包，暂存 Play.html，重新测试后完成合并。不要手改内嵌数据。
- 推送返回 403 时核对 Git 实际登录账号、邀请状态和写权限。修改 git user.name 只影响提交署名。不要把访问令牌写入仓库或聊天。
