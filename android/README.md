# 钟楼行动 · Android 1.1.0

本目录是苏大 GTA 项目衍生游戏《钟楼行动》的独立 Android 客户端源码。离线机器人、校园模型、贴图和游戏逻辑随应用打包。支持连接 Mac 局域网服务，也可直接在公网开房。最低 Android 8.0，需支持 WebGL 2 的系统 WebView 和 OpenGL ES 3.0。

## 本地构建

在本目录执行下列命令。使用 Node.js 22.12 或更新版本、Android Studio JBR、Android SDK Platform android-37.0、Build Tools 36.0.0，另需 Bash、curl、OpenSSL、shasum、zip、unzip。默认路径适用于 macOS，可用 `JAVA_HOME`、`ANDROID_SDK_ROOT`、`ANDROID_PLATFORM` 和 `BUILD_TOOLS` 指定本机环境。

```sh
npm ci --prefix Game
npm ci --prefix Tools
node --test Tests/*.test.mjs
bash Scripts/build.sh
(cd Release && shasum -a 256 -c SHA256SUMS)
```

- `Scripts/libraries.sh` 在首次构建时下载四个固定版本的 JAR 到 `app/libs/`，每次都核对 SHA-256。离线使用时可设置 `SUDA_ANDROID_LIBS` 指向提前备好的同名 JAR 目录。
- 构建脚本调用 `Scripts/pack.mjs` 生成内置资源，随后编译、对齐并签名。安装包生成在 `Release/`。首次运行会为本机生成独立签名，默认目录为 `~/.android/suda-clocktower/`，可用 `SUDA_SIGNING_DIR` 修改。请私下备份整个目录，勿上传密钥或口令。
- 自行构建的 APK 签名与发布包可能不同。要保留原安装及数据，应使用同一签名更新，或在单独设备上测试。
- 如更换图标，可在 macOS 修改 `Scripts/AirDrop.png` 后执行 `swift Scripts/Icon.swift`，再构建。

## 联机和资源

局域网地址默认留空，手机与 Mac 连接同一 Wi-Fi 后可手输 Mac 内网地址与端口（默认 8796），或扫描邀请二维码。仅点击扫码时申请相机权限。只有主动设置构建环境变量 `SUDA_MAC` 才会把指定的地址作为默认值写入包内。

公网默认连接 [钟楼行动公网服务](https://suda.halili.win/fps/)。若使用兼容的自建服务，需同步修改 `Game/public/android.js` 和 `app/src/main/java/com/zhulin014/clocktower/RoomChannel.java` 中的端点及邀请校验，更新 `Game/public/main.js` 中的提示文字以及对应测试。

引擎、地图、模型和依赖说明见[第三方声明](THIRD_PARTY.md)。
