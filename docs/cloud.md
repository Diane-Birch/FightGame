# 微信、抖音云存档与网页擂台部署

微信与抖音小游戏的默认构建只读写本机 pot2，不发起平台登录。网页擂台仍用原有游客协议。安装服务端依赖后，未设置 DB_NAME 时仍能运行原有服务。

## 微信接入

在服务端进程的私有环境中配置 `WX_APP_ID` 和 `WX_APP_SECRET`。客户端通过 wx.login 获取临时 code，仅向 POST /cloud/wx-login 提交 code。服务端调用微信 code2Session，用平台前缀、AppID 和 OpenID 的摘要标识账号，沿用现有 MySQL 表。抖音仍使用 POST /cloud/login，原账号和存档不变。不要记录含密钥的请求地址，不要将密钥写入小游戏、仓库或构建命令。

代理需转发 `POST /cloud/wx-login`、`POST /cloud/save` 和 `POST /cloud/wardrobe`，并支持 `/arena/ranked` 的 WebSocket 升级。微信与抖音账号独立，移动端共用排位池和全服榜。微信端将本人的联网排位战绩写入微信托管数据 `arenaV1`，好友信息仅在开放数据域内读取和绘制，游戏服务器不保存好友关系。客户端配置和验收见[微信小游戏](environment.md#微信小游戏)。

微信用户更改昵称时，服务器用本次会话中的 OpenID 和服务器凭据调用微信内容安全检查（msg_sec_check，version 2，scene 1），仅 pass 可写入。OpenID 留在会话内存中，客户端只接收游戏身份摘要。token 在进程内复用。拒绝返回 403，单会话每分钟超过 8 次返回 429，接口故障返回 503。保持原名的存档不重复审核。历史存量昵称未批量复核。真机上线前用正常昵称验证微信接口权限和服务器出口配置。

## Windows 单机部署

1. 宝塔 MySQL 8 新建 fightgame 库和同名本机用户，字符集 utf8mb4。服务端只连接 127.0.0.1。MySQL 配置的 mysqld 段设置 bind-address 和 mysqlx-bind-address 为 127.0.0.1。不要对公网开放 3306、33060、8787。
2. 从项目根目录运行 `npm ci --prefix server --ignore-scripts`。使用 Node 22，保留 server、mini/duel.js 和 Play.html 的相对路径。项目目录不要作为静态文件根目录。
3. 通过安全的服务器控制台在项目外创建仅服务账号和管理员可读的 C:\FightGamePrivate\server.env。逐行填写 `DB_NAME=fightgame`、`DB_USER=fightgame`、`DB_PASSWORD`、`WX_APP_ID`、`WX_APP_SECRET`，均使用 `KEY=value` 格式。保留抖音服务时同时配置 `DY_APP_ID` 和 `DY_SECRET`。不要把真实文件提交或通过明文面板传输。DB_PORT 默认 3306，PORT 默认 8787。
4. 在仓库根目录执行 `node --env-file=C:\FightGamePrivate\server.env server/index.js`。首次启动自动执行 [建表脚本](../server/schema.sql)，需本库 CREATE、REFERENCES、SELECT、INSERT、UPDATE 权限。配置 DB_NAME 后仅监听回环地址。数据库初始化失败会退出。缺少对应平台凭据时，服务端换码会返回 503。将启动命令配置为单实例开机运行。
5. game.3feather.cn 的 A 记录指向游戏服务器。确认 443 未被占用，在云防火墙和系统防火墙放行 TCP 443。使用 Caddy 时运行 `caddy run --config server/Caddyfile --adapter caddyfile`，保留证书目录并配置开机运行。如果已有站点代理，只添加该域名的独立站点并保留 Host 和 WebSocket 升级。本配置通过 443 使用 TLS-ALPN-01 验证证书，提供 HTTPS 和 WSS，保留原有 80 服务。
6. 从外网检查 `https://game.3feather.cn/health` 返回 hotpot-v1。向 `/cloud/wx-login` 提交 JSON 空对象应返回 400。这个检查只验证路由和参数校验。按[微信联机与真机验收](environment.md#微信联机与真机验收)配置域名、构建联机版并验证登录、读写与对战。
7. 兼容抖音时，将 https://game.3feather.cn 加到抖音小游戏 request 合法域名，将 `wss://game.3feather.cn` 加到 Socket 合法域名，确保 `/arena/ranked` 支持 WebSocket 升级。PowerShell 运行 `$env:DY_API_ORIGIN='https://game.3feather.cn'` 后执行 `.\dev.cmd douyin`，导入 douyin。用同一账号修改设置、完成单机比赛，在另一设备重启核对。清除变量并重新构建即可关闭同步。

## 当前 Windows 部署的维护

### 通过现有 HTTPS 签名部署

仅在用户明确要求部署服务器时执行。提交或推送到 GitHub 不触发部署。使用首次配置时的 Windows 账号，在仓库根目录运行。

```powershell
powershell.exe -NoProfile -NonInteractive -File tools/deploy/publish.ps1 -Action Status
powershell.exe -NoProfile -NonInteractive -File tools/deploy/publish.ps1 -Action Publish
```

- `Status` 只查询状态。核对 `current` 和 `phase`，有在线连接或待处理请求时先等待。`Publish` 默认要求本地和远端 main 一致，工作树中已跟踪文件无改动，线上提交是本地提交的祖先。测试通过后，从提交打包，通过 `https://game.3feather.cn/ops/game-release` 上传并等待结果。切换会短暂重启 FightGameAPI，原登录会话会失效。
- 明确要求部署且不推 GitHub 时，在 Status 确认空闲后对 Publish 或 Verify 附加 `-LocalOnly`。仍要求干净的本地 main 包含最新 origin/main 及线上提交，保留全部签名与测试。请保留本地提交，其他电脑在获取此提交之前无法沿此版本继续部署。
- 接收端和更新任务各自验签，并检查时间戳和包摘要。任务每分钟检查一次，只处理 Play.html、mini/duel.js、server 下的 index.js、league.js、cloud.js 和 schema.sql，拒绝数据库结构变化。切换前暂停新对局连接，再查在线状态。遇到 `busy` 等空闲后重试，`rejected` 先排查部署前检查，`rolled-back` 表示已恢复旧版本，`failed` 需管理员检查备份和任务。超时先查询状态，避免重复提交。
- 同版本可用 `-Action Verify` 发送签名包，核对线上六个文件和登录路由，不替换文件、不重启。部署通过后还要做公网及双人对战检查。数据库、依赖、启动配置、接收端和更新任务的变更需另行安排维护。

**一次性安装** 先确保现网已运行与本地一致的游戏文件，允许 server/index.js 存在接入部署的差异。在本机用 `-Action Bootstrap` 生成安装文件。签名私钥保留在当前用户的 Windows CNG 密钥存储中，禁止导出。只将 `work/Install-FightGame-<提交号前10位>.ps1` 传到服务器，管理员对照本机输出校验 SHA256，在无玩家时执行。不要运行模板。看到 `FightGameDeploy installed` 后从本机执行 Verify。安装文件和密钥均不入库。

安装目录为 `C:\Program Files\FightGameDeploy`。FightGameDeploy 以 SYSTEM 运行固定的本地脚本，游戏进程仍使用 LOCAL SERVICE，仅收件目录允许游戏账号写入。初始备份在 private/original，常规更新保留最近三份备份。换电脑、丢失密钥或怀疑签名权限泄露时，先由管理员禁用 FightGameDeploy，核对现网文件和备份，清空待处理请求并重新配对公钥后再启用。不要将私钥、服务器配置或登录凭据放进发布包。

### 手工维护与首次部署

已安装签名部署时，手工替换会使版本记录失准。先停用更新任务，维护后由管理员重新核对线上文件和版本再恢复。

1. 先打包、测试、提交并核对 `main`。在仓库根目录运行 `node tools/windows-release.js`，从当前 HEAD 生成 `work/release-<提交号前10位>/FightGame-<提交号前10位>.ps1` 和同名 ZIP。包中仅含 Play.html、共享对战逻辑和四个服务端文件。依赖或启动方式变化时需另行处理。
2. 将这两个文件传至服务器 `C:\FightGameCloud`，保持文件名不变，无需解压。在服务器管理员 PowerShell 运行 `& 'C:\FightGameCloud\FightGame-<提交号前10位>.ps1' -CheckPackage` 仅校验发布包。不要直接运行源码模板。
3. 确认没有玩家对战后，去掉 `-CheckPackage` 执行更新。脚本使用 schtasks.exe 查询、停止和启动 FightGameAPI，保留 HTTPS 进程。缺少微信密钥时按提示在服务器安全控制台输入，已有密钥轮换时加 `-ChangeSecret`。密钥只写入服务器私有配置，不放在命令行或部署包中。
4. 旧程序和配置备份在 `C:\FightGamePrivate\before-时间戳`。停止前若本机 8787 持续有已建立连接，脚本会中止，请在空闲时重试。启动会按 schema.sql 补齐缺失的表，已有表和数据保留。复制、启动或登录路由检查失败时脚本尝试回退。若回退也报错，保留备份并检查任务状态，不要反复重启。
5. 看到 `Updated. Health and both login routes OK.` 后，按下文从外网核验，再用两个不同微信账号同时匹配。空请求返回 400 并不能证明 AppSecret 正确。

### 日常检查

两项计划任务 FightGameAPI 和 FightGameHTTPS 使用 LOCAL SERVICE，程序位于 `C:\FightGameCloud`。80 端口的旧站独立运行。私有配置位于 `C:\FightGamePrivate\server.env`，保留 HOST=127.0.0.1 和 PORT=8787。请勿在工单、聊天或命令历史中填写密码。

在安全桌面更新配置后，确认 DB_NAME 已取消注释。等没有玩家对战时，在管理员 PowerShell 里运行以下命令。重启会清空在线房间和登录会话。

```powershell
schtasks.exe /End /TN FightGameAPI
schtasks.exe /Run /TN FightGameAPI
schtasks.exe /Query /TN FightGameAPI
schtasks.exe /Query /TN FightGameHTTPS
curl.exe -sS https://game.3feather.cn/health
curl.exe -i -H 'Content-Type: application/json' -d '{}' https://game.3feather.cn/cloud/wx-login
curl.exe -i -H 'Content-Type: application/json' -d '{}' https://game.3feather.cn/cloud/login
```

正常情况下两项任务都在运行，健康检查返回 hotpot-v1，空登录请求应返回 400。若微信登录路径返回 404，检查已启动的服务端版本和代理路由。若返回 405，检查 DB_NAME 和启动配置。若返回 502，检查后端是否成功启动、MySQL 是否正常及 8787 是否只监听回环地址。实际登录仍需小游戏真机测试。

## 存储边界

- players 只保留应用和 OpenID 的组合摘要及时间。登录码经服务端换取身份，短期令牌只保存在内存。不要记录请求体、Authorization 或包含密钥的上游 URL。
- player_wardrobes 按玩家保存已解锁角色、商品编号和穿戴，使用独立版本号。登录返回 wardrobe，购买或穿戴后经登录会话写入。若两台设备同时修改，合并已购物品，按角色和拳套保留本机修改的槽位。断网后下次登录重试。旧客户端写入 solo_saves 不会删除装扮。
- 在原 wallet JSON 内增加可选的 journal，记录当日进度、领奖、历史奖励、邮件和公告状态。先更新服务端，无需改表。旧客户端未携带 journal 时保留原记录。服务端校验任务条件，合并同日领取标记并按固定奖励计算历史金币。测试阶段仍信任客户端的任务进度和商品申报，接入付费前需改为服务端判定和核价扣款。
- solo_saves 保存角色、难度、音画选项、按键布局、单机局数、胜场和最佳成绩。客户端自报数据只用于恢复存档，不用于奖励或排行榜。首次登录有云档时以云档为准。上传使用版本号，遇到并发冲突停止写入，保留本地副本，暂不自动合并。
- arena_matches 记录完整联机比赛的双方角色、比分、回合和时间。房间、排队和进行中的输入留在内存。对局写入失败只报错，不阻塞结算。
- 微信成长版本在原 wallet 内新增 career。登录响应 progression=1 时开启新版存档写入，旧服务器下保留本机改动。先更新服务端再更新客户端。首次迁移根据已有云端物品设定免补差价标记。服务器按北京时间校验签到、重算余额并限制对局金币。旧客户端不得覆盖已升级的钱包。单机挑战和部分成就依赖本地上报，未按付费经济设计。
- 登录返回 profile=1 时同步个人昵称 nickname 和历史奖励 legacyBonus，均存放在原有钱包中。服务端从原存档加载昵称并在保存成功后更新，移动端榜单和对局共用同一名称。round.names 按座次发送，旧版缺少该字段时沿用角色名。好友榜 arenaV1 使用个人战绩中的 tag 辨认自己，允许重名，显示游戏昵称。客户端在旧服务器保留本地昵称，旧客户端提交时服务器保留已有昵称。玩家经验合计原有六个本地和联网计数，旧档多次领取的 5 级奖励由服务器按原存档核定，之后不再按角色重复发放。
- 微信通过 rules 消息协商 growth 和 auto，不扩大原有入场包。自动补位在服务器队列内处理，waitHuman 取消本次自动补位。对局采用相同的输入帧、规则和裁决。完整联网比赛由服务器更新账号经验和对局金币，使用钱包版本冲突重试并推送 growth。排位积分独立结算。陪练只占第二席，不写虚拟排行榜记录。
- arena_ratings 保存平台隔离的拳手标识、最近出战角色、积分、胜负数。单实例首次排位请求加载榜单，结算时用一条 SQL 更新参赛玩家，成功后更新内存。未配置数据库时网页版排行榜仅在进程内保存。微信和抖音排位均需要登录会话，网页游客密钥仅保存在浏览器，清除网站数据将失去原游客身份。
- 在宝塔为 fightgame 配置每日加密备份和异机保存，定期在隔离库演练恢复。升级前先备份。回退时停用客户端云存档，再移除 DB_NAME 重启，保留数据库。

## 测试

常规运行 `.\dev.cmd test`。真实数据库验证使用独立临时实例，预建 fightgame_test，设置 TEST_MYSQL_PORT 后运行同一命令。测试使用仅限回环地址的临时 root 空口令账号，写入随机身份和模拟比赛，禁止指向生产实例。抖音换码使用测试替身。
