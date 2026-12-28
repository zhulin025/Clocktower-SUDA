# 钟楼行动 · iOS 1.1.0

本目录是苏大 GTA 项目衍生游戏《钟楼行动》的独立 iPhone、iPad 客户端源码。最低 iOS 16，支持横屏。地图、模型和机器人引擎随应用打包。项目含 SwiftUI 容器、WKWebView、原生 WebSocket 连接及按需授权的扫码页面。

## 本地构建

准备 macOS、Xcode 16 或更新版本及 Node.js 22.12 或更新版本。先在本目录执行下列命令，生成 Xcode 工程引用的 `Web/` 资源目录。

```sh
npm ci --prefix Game
npm ci --prefix Tools
node --test Tests/*.test.mjs
node Scripts/pack.mjs
open Clocktower.xcodeproj
```

在 Xcode 选择 `Clocktower` 方案及 iOS 模拟器后运行。真机安装时，进入目标的 **Signing & Capabilities**，选择自己的开发团队，将 **Bundle Identifier** 设为自己可用的唯一标识符，按 Xcode 提示完成签名。仓库没有包含开发者证书、团队 ID、设备清单或描述文件。若使用 XcodeGen 重新生成工程，请同步调整 `project.yml` 的标识符。

修改 `Game/` 后需要再次运行 `node Scripts/pack.mjs`，再由 Xcode 编译。图标源图位于 `Scripts/AirDrop.png`，如有更换，请在打包前运行 `swift Scripts/Icon.swift`。

## 联机和资源

局域网地址默认留空，手机与 Mac 连接同一 Wi-Fi 后可手输 Mac 内网地址与端口（默认 8796），或扫描邀请二维码。首次加入需允许访问本地网络。只有主动设置构建环境变量 `SUDA_MAC` 才会把指定的地址作为默认值写入包内。

公网默认连接 [钟楼行动公网服务](https://suda.halili.win/fps/)。若使用兼容的自建服务，需同步修改 `Game/public/ios.js` 和 `App/LANChannel.swift` 中的端点及邀请校验，更新 `Game/public/main.js` 中的提示文字以及对应测试。

引擎、地图、模型和依赖说明见[第三方声明](THIRD_PARTY.md)。

## 生成未签名 IPA

如需分发给能够自行签名的开发者，可以在打包 `Web/` 后执行下列命令。产物需要有效签名后才能装到 iOS 设备，不能直接在 Safari 点开安装。

```sh
set -e
xcodebuild -project Clocktower.xcodeproj -scheme Clocktower \
  -destination 'generic/platform=iOS' -configuration Release \
  -derivedDataPath "$PWD/DerivedData" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" DEVELOPMENT_TEAM="" \
  COPY_PHASE_STRIP=YES STRIP_INSTALLED_PRODUCT=YES STRIP_STYLE=non-global \
  DEPLOYMENT_POSTPROCESSING=YES GCC_GENERATE_DEBUGGING_SYMBOLS=NO \
  COMPILER_INDEX_STORE_ENABLE=NO build

stage=$(mktemp -d "$PWD/DerivedData/export.XXXXXX")
mkdir -p "$stage/Payload"
ditto --norsrc --noextattr "DerivedData/Build/Products/Release-iphoneos/Clocktower.app" "$stage/Payload/Clocktower.app"
test ! -e "$stage/Payload/Clocktower.app/embedded.mobileprovision"
test ! -e "$stage/Payload/Clocktower.app/_CodeSignature"
(cd "$stage" && ditto -c -k --norsrc --noextattr --keepParent Payload Clocktower-unsigned.ipa)
echo "$stage/Clocktower-unsigned.ipa"
```
