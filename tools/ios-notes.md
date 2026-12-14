# 一拳下锅 v2.2 · iPhone 测试包

Hotpot-v2.2-unsigned.ipa 是面向 ARM64 真机的未签名测试包。最低目标为 iOS 15，横屏，离线运行。签名工具需要为应用配置有效的证书和匹配的描述文件。默认包名为 studio.cangshan.hotpot.test。包内没有任何证书、密钥或设备信息。

## 复现构建

使用 Windows、Python 3.12、llvmlite 0.43、lief 0.12.3、LLVM lld 16 和带 System.Drawing 的 PowerShell。将 lld 和依赖项加入 PATH，也可通过 HOTPOT_LLD 指定 lld.exe 的路径。在本目录上一级运行以下命令。

~~~powershell
python tools/ios.py
~~~

脚本读取 Hotpot-v2.2.html 和 art/Icon.png，生成单个未签名的 IPA。后续换版本时同步更新脚本中的输入文件、输出文件、版本号和构建号。

## 实现与验证

包装器由 LLVM 交叉编译，使用 Objective-C 运行时注册 UIKit 的场景和控制器，通过 WKWebView 加载包内 Play.html。链接时只声明系统公开接口，运行时由 iOS 提供 UIKit、WebKit 和 Foundation。工程中没有 Xcode 或苹果 SDK。Info.plist 声明的部署目标是 iOS 15，尚未验证真机兼容性。

脚本核对 Mach-O 架构、入口、系统依赖、压缩包结构、可执行权限及资源字节。v2.2 使用 tools/mobile.py 复用 v0.7 的原生容器，仅替换离线网页和版本信息。已检查包内资源、ARM64 标记及执行权限，浏览器验证使用 Windows 版 Edge，未验证 iPhone 上的 WKWebView。签名后请在真机检查首次启动、横屏安全区、多点触摸、声音和后台恢复。
