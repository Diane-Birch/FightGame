# 《一拳下锅》模型与动效

游戏使用一块 WebGL 画布。没有导入图集、场景照片、字体图或离屏 UI 纹理。九张旧图只在 `art/reference/` 和[设计索引](ui-assets.json)中留作比对，不进小游戏或离线网页。系统应用图标、发布物截图不属于游戏画面。

## A3 立体美漫

- 模型轮廓、菌盖褶皱、金线、刻痕、衣料翻边和撞击碎片由 Blender 网格塑形。[engrave.py](../tools/engrave.py) 生成贴合曲面的刻线，使用模型本身的顶点色，不贴图。相机、材质不同，Blender 实体视图不会与游戏最终光照完全相同。
- [ink.js](../mini/ink.js) 里 `printLight` 把暖主光、湖面冷反光、掠射暗边和排线固定在模型坐标上。正交展示的轮廓只在首次装载时提取，和原网格共用风场与眼睑控制器。实战外轮廓随骨骼、动作及脸部压缩运动，使用共享顶点的精简索引；画质降档后先减少小部件描边，再保留仅单遍的边缘着色。
- 擂台远景的剔除不依赖截图。检查镜头投影确认铜盘遮住整个预分区时，才省略分区内的静态实体三角形；特写、移镜或震屏露出边缘时恢复。只对低画质省去远处樱花的第二层墨边，保留花瓣本体与风动。更改铜盘半径、地面或投影公式后，须同步检查 `covered` 与 `ink` 像素测试。
- 命中、格挡和挥空分开绘制。Blender 提供拳风、棱面、护盾及奥义实体，游戏按既有接触事件叠加刀锋状笔触和冲击线。降低动效时减少闪光、残影与飞散笔触，不改变技能时序。战斗、选角、商店、结算使用同一套外观编号，不改联机协议。

### 大厅选角、伤痕与看台

- [cabinet.py](../tools/cabinet.py) 的 `engraving` 沿菌盖、菌柄、拳套和鞋面的曲率布置刻痕。墨芯及两侧渐隐边缘的压力、覆盖率由顶点颜色传递，使用同一呼吸变形。展示角色的纸纹在形变前的模型坐标连续插值，不叠加另一套细划痕。
- [front.js](../mini/front.js) 的 `hall` 保存首页和选角栏各组变换；`pose` 让所有入口共用飞出轨迹。普通面板在 0.30 秒处切换，0.57 秒完成，返回时反向播放。排位与好友房的门板复用一条弧形轮廓，随屏幕比例重建缓存。0.42 秒完全闭合，0.52 秒切换，0.62 秒开始打开，1.04 秒完成。只有用户导航触发过渡，房间邀请等外部跳转不排队。
- 选角用独立的 0.62 秒镜头。起跳、收身、整圈前翻与落地回弹由同一个时钟驱动，[studio.js](../mini/studio.js) 在相机空间旋转站姿、法线和轮廓，鞋底投影和光环另走地面轨迹。返回时不再翻转。装扮和商店在拳手跳出画面时切换到试穿相机。
- 选角时拖动拳手只旋转预览，拖动底部卡片换人；角色切换和确认时回正。试穿、购物和称号共用底部滑动与吸附逻辑。[vector.js](../mini/vector.js) 同步变换字形、浮雕和裁剪框，滑动不重排菜单。仅点确认才写入装备或购买记录。排位与房间仍保留各自的选角返回路径。
- `studio.turntable` 从 GLB 的肩、拳套、菌盖、鞋和躯干关节生成十个矩阵；对应装备沿用同一关节。选角旋转、待机双拳和招牌动作不重建网格。试穿入场 0.565 秒触地，前拳撑地时手臂连接肩与腕，复用手臂网格的两段腿只在单膝下蹲时展开，1.13 秒内起身。
- [build.py](../tools/build.py) 的 `prize_ring` 与铜锅共用材质批次。看台的手套、头带、眉毛与闪电旗跟随 [stands.py](../tools/stands.py) 的关节和座位参数，两组观众共用网格。[lod.js](../tools/lod.js) 保留珐琅、菱形嵌饰、旗面与表情等小结构。修改后按下文顺序重建铜锅、看台、沸腾场景及低细节索引。
- 打包后运行 `./tools/check.ps1 -Cases picker,ttpicker,webpicker,hall,tthall,webhall,wardrobe,sculpt,ink`，检查微信、抖音和网页的菜单往返、空翻、滑选、取消、多指、关闭动效、试穿与购买、缓冲复用、呼吸刻线与场景遮挡。

## 实战比例、走位与翻滚

- `mini/duel.js` 使用半径 8.84 的新场地或 4.42 的旧场地，招式与受击都在战斗单位内结算。`stageView` 将擂台、观众与汤面映射到原始舞台单位；脚底、光环、食材和打击点用战斗相机。终结特写另用近景相机。
- `camera.figure` 只控制显示：大擂台实战为 1.18，旧场地、大厅与特写为 1。以脚底为原点缩放骨架，步幅反向补偿；跟身特效由 `bodyPoint` 定位。不要用它缩放场地、位移、落点或判定。技能字牌和字面同步缩放，`captionRoom` 同时留出两位拳手的头部空间，换边不换提示栏。
- 普通对战固定锅心、方位和俯角。`ringPush` 根据双方地面间距平滑调焦，锅沿预留头顶与脚下空间。联机只读已确认的坐标，不追摇杆、预测位置、双方中点或连线方向。`setCamera` 以锅心而非屏幕中心为缩放原点，`project` 和 `stageView` 共用垂直补偿，字牌避让只扣除瞬时震屏。受击震屏、食材鉴赏和终结特写与走位分开。
- 2P 的视图只镜像 X，摇杆和翻滚方向反向映射一次；坐标、命中和比分不换座。预测姿势重叠时只调整本机的显示位置。
- 新客户端在进房前发送 `rules.wideRing` 和 `rules.footwork`，不增加入房消息的字节数。服务端按双方能力在 `round` 回传；只有大场地且双方都明确支持 `footwork` 才启用走位碰撞。任一字段缺省按旧规则处理。显示预测沿用本局半径和走位规则，不自行切换。
- 走位接触时先扣除行走者朝向对方的穿入量，斜向绕行保留侧向分量。锅沿脱困的额外让步只在双方都迎向对方时生效。出拳前冲、翻滚和击飞仍按动作处理。
- `tools/dodges.py` 为三个 GLB 各生成前扑、抱膝滚和滑步。DGE2 按角色、动作、29 帧、8 个关节存储 3×4 矩阵，每项为 16 位有符号整数，除以 8192 解码。水平位移由固定步长模拟积分，根节点与地面接触由 Blender 曲线控制。

## 闪电裂锋字效与结算

- [strike.py](../tools/strike.py) 用轮廓交并和三角剖分构造字面、倒角、墨边、闪电和斜切底板。主字单独设计，其他字沿用 `Type.bin` 中的 OFL 轮廓。修改台词时同步更新字库及组合测试，先生成 Type，再生成 Strike。运行时 [comic.js](../mini/comic.js) 按短语合并成一批三角形，最多缓存 40 组。进场按底板和单字错时展开，退场独立计时，暂停不会跳帧。
- 扣血字模 0–9 和闪电减号独立绘制，使用 8 号爆裂底板、错位字高和斜向挤出。只显示实际扣血量，连击时提前淡出同一受击方的前一条数字，不影响另一方。
- 结算用实际出战 GLB 和装备。单机读本地拳手，联机整场打完读自己座位的确认状态，不读预测画面。保留血量和受伤侧，与实战共用 `expression`。举拳、点头、眨眼、衣带和舞台使用单独的展示时钟；回放、比分和伤害仍属于原对局。关闭「震屏与动效」后保留字效信息和伤势，不播放庆祝动作和飘带。
- [Jubilee.blend](../models/Jubilee.blend) 里有五种封闭的卷带与纸箔网格。风场 19 在角色背后，20 沿结算板边缘经过；保留正反面和实体折边。游戏旋转法线计算高光，每层各一次绘制。改过工程后用 `--export` 替换下面的 `--verify`。直接运行 `blender -b --factory-startup --python-exit-code 2 -P tools/jubilee.py` 会从脚本重建并覆盖工程，先备份手工改动。

以下只读检查字库和模型，随后重打包并在 Edge 中验证实际动效。字模使用下文相同的 Python 环境，去掉第二行的 `--verify` 可重建 `mini/Strike.bin`。

```powershell
py -3.12 tools/lettering.py --verify
py -3.12 tools/strike.py --verify
blender -b models/Jubilee.blend --python-exit-code 2 -P tools/jubilee.py -- --verify
.\dev.cmd bundle
node tools/boot.js
.\tools\check.ps1 -Cases strike,victory
```

`strike` 逐层读回像素，用固定骨架单独检查三位角色的眼睑和飘带。还检查两边技能和食材同时触发、字效为人脸让位、绕位前后技能提示不换边、终结特写脸部与描边网格一致、联机击倒时对手不提前消失、结算冻结、再战及离场。模拟器与真机仍需复核帧率、配色和触控。

## 皮肤和拳套

大厅、商店、装扮和选角统一使用 GLB 试穿相机。每个角色按最高头饰预留空间，所有配色、服装和拳套共用同一方形取景框，脚底对齐。增加更高的饰品时统一调整该角色的取景框，避免按单套皮肤缩放。浏览器 wardrobe 测试会检查主预览和缩略图的投影比例。

[Finery.blend](../models/Finery.blend) 的 Hats、Coats、Cuffs 场景分别包含 9 件头饰、9 件短衣与 5 款拳套。手工修改后从该工程导出，按脚本重建则修改 [finery.py](../tools/finery.py)。头饰、短衣、左右拳套分别使用原 GLB 的 Cap、Torso、GloveL 和 GloveR 局部坐标。[studio.js](../mini/studio.js) 在首次试穿或装备时读取 Finery.bin，复用网格；[gear.js](../mini/gear.js) 保留搭配、颜色与穿戴逻辑。改动后分别检查试穿、头像和实战，单独修改 Finery 不需要重新生成 Detail.bin。

皮肤编号 0 至 2 保留旧配色，3 至 5 为新造型。联机可选字段 outfit 的十位是皮肤编号，个位是通用拳套编号。服务端仅在 round 消息的 outfits 数组里按座位转发外观，缺失或无效时使用 0。禁止把外观编号写入联机属性或伤害判定。

运行 `node tools/boot.js` 和 `.\tools\check.ps1 -Cases wardrobe` 检查购买、重复扣费、穿戴及实战绘制。真机还要检查镜像对局、击倒特写和关闭动效后的表现。

## 青头菌

[青头菌工程](../models/Jade.blend) 使用 Blender 5.3.1，所有网格由 `tools/green.py` 和通用建模工具 `tools/studio_mesh.py` 生成，不依赖其他角色模型。可在 Blender 顶部切换场景。

- Jade 保留商店与旧版展示姿势，导出到 `mini/Jade.bin`。出战模型也用于战斗头像及动态结算。
- Jade • Combat 包含实战的分件网格和关节原点，导出到 `mini/Jade.glb`。关节集合的 joint、link 和 origin 属性决定父子关系与旋转中心。战斗、闪避和胜利动作由 `mini/game.js` 驱动。A3 完整网格 19,780 个三角面，低细节版 8,824 个。
- Jade • Gale 包含三片螺旋叶刃与金边，导出到 `mini/Gale.bin`。普攻、奥义演示和终结镜头都使用这组几何体。特效不参与碰撞或扣血。

保留手工修改时执行以下命令。用 `--verify` 代替 `--export` 可只读核对三份导出物。需要从脚本**重新生成并覆盖工程**时，先备份手工修改，再将第一条命令替换为 `blender -b --factory-startup --python-exit-code 2 -P tools/green.py`。

```powershell
blender -b models/Jade.blend --python-exit-code 2 -P tools/green.py -- --export
node tools/lod.js
.\dev.cmd bundle
.\dev.cmd test
```

## 打开工程看什么

| Blender 工程 | 相机和可编辑部件 | 游戏入口 |
| --- | --- | --- |
| [Cabinet](../models/Cabinet.blend) | Fighters：1254 × 1254，两个站姿、两种庆祝动作；Medals：864 × 864，9 枚浮雕图标；Seals：864 × 288，邮件、公告与设置 | Cabinet.bin → Hero0–3、Medal0–8、Seal0–2 |
| [Finery](../models/Finery.blend) | Hats、Coats、Cuffs：23 组可独立编辑的角色装备 | Finery.bin → Hat、Coat、Cuff |
| [Jubilee](../models/Jubilee.blend) | Jubilee：1440 × 720，53 片远景纸箔、28 片前景彩带 | Jubilee.bin → Foil、Curl |
| [Terraces](../models/Terraces.blend) | Gym（日景）、Inn（夜景）、Stage（黄昏）各 1440 × 720；Dali（擂台外景）1672 × 941 | Terraces.bin |
| [BoilingPot](../models/BoilingPot.blend) | 角色、擂台、锅和汤面；外景相对链接到同目录的 Terraces.blend，须成对保留 | 实战分层绘制，Boiling.bin 不重复存一套外景 |
| [Feast](../models/Feast.blend)、[Hotpot-v3](../models/Hotpot-v3.blend) | 7 个食材相机和 2 组角色头像相机 | Views.bin（仅矩阵），复用 Feast.bin 与两个角色 GLB |
| [Impacts](../models/Impacts.blend)、[Wakes](../models/Wakes.blend) | 撞击、挡击、双重扩散环、拳风与动作曲线 | Impact.bin、Wake.bin |
| [Phantoms](../models/Phantoms.blend)、[Jade](../models/Jade.blend) | 双拳、双靴和青叶回旋体 | Phantom.bin、Gale.bin |
| [ChargeRing](../models/ChargeRing.blend) | 分块蓄力环和 7 个可编辑色标 | ChargeRing.bin（CHI3），线性空间插值，无查找纹理 |

在 Blender 顶部切换场景，小键盘 0 进入相机，按空格播放。材质预览或渲染可查看顶点色，实体视图主要用于检查造型。采用原画板和裁剪框作为坐标基准，按原尺度摆放，不是从像素还原不可见的背面。相机朝向固定，远山、水面、花瓣等采用分层曲面或浮雕；形体、材质和实时光照不保证逐像素相同。

- `tools/studio_mesh.py` 负责实体、扫掠线、放样、材料、实例、枢轴和 OBJ2 导出。导出阶段合并编码完全一致的网格，不合并材质、骨骼或实例变换。只对固定正交视角正视的封闭不透明网格剔除背面；透明、倾斜和易大幅变形的部件保留双面。大厅会空翻的 Hero0、Hero1、Jade0 与可穿戴的 Finery 必须保留完整背面。布景还会剔除完全在镜头外的静物和树枝，给风场保留位移余量。
- `tools/cabinet.py`、`tools/medals.py` 负责两位拳手与图标。服装单独标注染色部件，不影响眼睛、脸颊等。`tools/terraces.py`、`landscape.py`、`veranda.py`、`deck.py` 负责四个场景。
- `tools/erhai.py` 单独生成 Gym 与 Dali 的日景山脊、沿岸村落、湖面和三艘帆船。坐标按各自相机画板标定，`veranda.py` 的白墙、瓦檐和窗棂用于两处近景。湖水网格和浪花用控制器 15，岸边倒影 16，帆船 17，船影与尾波 18。每艘船及其水影共用水线轴心和运动相位。倒影是按该固定视角建造的分段透明几何，不采样画面。Blender 时间轴显示循环的短程运动，运行时的风浪、反光、漂航和转向由 `mini/studio.js` 在 GPU 上驱动，关闭动效后定格。
- 源文件中每组 Wind 控制器有 240 帧循环，第一帧为导出姿态。运行时 `mini/studio.js` 用相同枢轴和类别控制网格，补充头巾沿长度传递的波、双眨眼、起伏和粒子循环；并非逐帧导出顶点。沙包绕吊点摆，花枝在根部固定，落瓣翻转，铜锅固定而蒸汽、食材、汤波、破泡与涟漪分别运动。关闭「震屏与动效」可还原静态姿态。不向对局模拟写入时间或随机数。
- `mini/vector.js` 将渐变、按钮轮廓、标签和文字直接组装成三角形。模型以独立投影顺序嵌入界面；静态列表可以重放，动效不需要每帧重传场景网格。文字用字形几何，不是 Blender 按字建模。

## 不进游戏看动效

在仓库根目录执行 `node tools/model-preview.js`，用支持 WebGL 的浏览器打开生成的 `work/Motion.html`。文件可以离线打开，不读取存档，也不连接服务器或播放声音。它直接调用游戏的模型渲染器，使用同一份 Cabinet 和 Terraces 数据，没有录屏或贴图。

- 默认日景仅场景。切换拳手或四个布景，检查镜头里的整体比例。选择「洱海拳馆」或「大理小院」后可切换「苍山洱海特写」查看湖面、船影和屋檐。
- 选择「拳手特写」「沙包特写」「樱花特写」「火锅特写」看细节。特写仅在对应布景可用。
- 点击「定格眨眼」后点「下一帧」按 1/60 秒步进，或用 0.25× 慢放检查眼睑、布料和锅内气泡。按空格也可以暂停或继续。这个检视页不进小游戏包。

## 只读检查与导出

以下在仓库根目录执行，使用 Blender 5.3.1（可将 blender 换成实际可执行文件）。手改前备份源文件。先检查，不会写入模型：

```powershell
blender -b --factory-startup --python-exit-code 2 -P tools/audit_models.py
blender -b models/Cabinet.blend --python-exit-code 2 -P tools/cabinet.py -- --verify
blender -b models/Finery.blend --python-exit-code 2 -P tools/finery.py -- --verify
blender -b models/Wakes.blend --python-exit-code 2 -P tools/wakes.py -- --verify
blender -b models/Victory.blend --python-exit-code 2 -P tools/victory.py -- --verify
blender -b models/Terraces.blend --python-exit-code 2 -P tools/terraces.py -- --verify
blender -b --factory-startup --python-exit-code 2 -P tools/views.py -- --verify
blender -b models/BoilingPot.blend --python-exit-code 2 -P tools/boiling.py -- --verify
blender -b models/Feast.blend --python-exit-code 2 -P tools/feast.py -- --verify
blender -b models/ChargeRing.blend --python-exit-code 2 -P tools/charge_ring.py -- --verify
```

编辑已有模型后，Cabinet、Finery、Terraces、Jade、Feast 用 `--export` 替代 `--verify`；Wakes 使用 `--export-only`；其余按各导出脚本说明操作。编辑自定义网格时保留 Pigment 顶点色、对象 finish、motion 和集合 key、frame。每个模型集合只用一个相机坐标系，父节点仅用于动画控制。头像和食材的相机变化需同步导出 Views。

如要完全按脚本重建（会覆盖对应的手工修改）：

```powershell
blender -b --factory-startup --python-exit-code 2 -P tools/cabinet.py
blender -b --factory-startup --python-exit-code 2 -P tools/terraces.py
blender -b --factory-startup --python-exit-code 2 -P tools/finery.py
blender -b --factory-startup --python-exit-code 2 -P tools/build.py -- --save-only
blender -b --factory-startup --python-exit-code 2 -P tools/build.py -- --game
blender -b --factory-startup --python-exit-code 2 -P tools/stands.py -- --game
blender -b models/Ringside.blend --python-exit-code 2 -P tools/boiling.py -- --build
blender -b --factory-startup --python-exit-code 2 -P tools/impacts.py -- --game --save-only
blender -b --factory-startup --python-exit-code 2 -P tools/phantoms.py -- --save-only
blender -b --factory-startup --python-exit-code 2 -P tools/wakes.py
node tools/lod.js
```

以上为主体与打击效果的重建顺序。角色或场景变化后还要按需更新依赖它们的 Dodges、Guard、Knockouts、Victory 与 Views；青头菌按上文单独导出。改过出战 GLB 或 Gallery.bin 后务必最后运行 `node tools/lod.js`。生成脚本的 `--save-only` 跳过预览渲染，不是只读验证。

## 增加中文文案

已提交 `mini/Type.bin` 和 [SIL OFL 授权](../mini/OFL.txt)，正常启动和构建不需要额外依赖。若有新增字形，以下为可选离线开发环境（Python 3.12）。工具按非零绕组先合并笔画再剖分，避免把「下」等字的重叠部分误判为洞：

```powershell
npm install --prefix work/sculpt --ignore-scripts --no-save @fontsource/noto-sans-sc@5.3.2
python -m pip install --target work/sculpt/python numpy==1.26.4 fonttools==4.51.0 brotli==1.1.0 mapbox-earcut==1.0.3 pyclipper==1.3.0.post6
python tools/lettering.py
python tools/lettering.py --verify
```

## 游戏验证

```powershell
.\dev.cmd wechat
.\dev.cmd bundle
.\dev.cmd test
node tools/boot.js
.\tools\check.ps1
.\dev.cmd douyin
```

`tools/studio.test.js` 检查模型索引、投影、控制器、字形与无图片约束。浏览器烟测中的 `sculpt` 用真实 WebGL 读回像素，分别检查眼睛闭合再打开、丝带、树枝、沙包、蒸汽、沸汤、其他场景及关闭动效后的稳定性；`ring` 测量方向及色阶。`ink` 对比冷暖冲击色、镜像、空挥、格挡、降档和遮挡前后的像素，`arts` 与 `wardrobe` 检查奥义与试穿。可单独执行 `.\tools\check.ps1 -Cases sculpt,ring,ink,arts,wardrobe`。输入与打击效果还要检查 `.\tools\check.ps1 -Cases gestures,ttgestures`：同一套触控用例分别模拟微信和抖音。微信上滑防键用于弹反，弹反成功后点处决；抖音上滑防键用于破防。模拟输入不代替真机。更新模型后重新生成 `wechat/`，在微信开发者工具中编译并检查大厅和实战。验证抖音兼容性时同样重新生成并编译 `douyin/`，详见[环境说明](environment.md)。
