# 钟楼行动 · Operation Clocktower

在苏州大学天赐庄校区空降、夺点，或骑车逛校园。基于苏大 GTA 场景制作的独立 FPS 游戏，支持单机机器人、局域网与公网联机。

**[下载官网](https://zhulin025.github.io/Clocktower-SUDA/)**　·　[网页版大厅](https://suda.halili.win/fps/)　·　[全部版本](https://github.com/zhulin025/Clocktower-SUDA/releases)

[![从林荫道望向钟楼](docs/assets/cover.jpg)](https://zhulin025.github.io/Clocktower-SUDA/)

## 手机下载 · v1.1.0

| 平台 | 下载 | 安装说明 |
| --- | --- | --- |
| Android 8.0+ | [已签名 APK · 11.6 MB](https://github.com/zhulin025/Clocktower-SUDA/releases/download/v1.1.0/Clocktower-SUDA-1.1.0.apk) | 打开安装包，按系统提示安装。需支持 WebGL 2 的 WebView 及 OpenGL ES 3.0。 |
| iOS / iPadOS 16+ | [未签名 IPA · 11.9 MB](https://github.com/zhulin025/Clocktower-SUDA/releases/download/v1.1.0/Clocktower-SUDA-1.1.0-unsigned.ipa) | **需自行签名**。无法从 Safari 直接安装。也可以按照 [Xcode 构建指南](ios/README.md) 连接真机运行。 |

下载 [SHA256SUMS](https://github.com/zhulin025/Clocktower-SUDA/releases/download/v1.1.0/SHA256SUMS) 和两个安装包，在同一目录执行 `shasum -a 256 -c SHA256SUMS` 即可校验。公开版不预填局域网地址，不含个人设备描述文件。

## 怎么玩

- **离线**　选择双楼攻防或空降生存，点「离线作战」与机器人对局。选「自由探索」可在 71 栋建筑间穿行，体验摩托车和汽车。
- **公网**　手机或网页版点「公网联机」创建房间。朋友用 6 位房间码或邀请链接加入，手机之间也能直接开局，不需要电脑做房主。
- **局域网**　需另行运行兼容的 Mac 游戏服务。手机和 Mac 连同一局域网，手机选「局域网联机」，扫码或填写 Mac 地址与端口（默认 8796），再加入对应的房间。两种联机方式的房间码互不通用。

## 本地开发

| 目录 | 内容 |
| --- | --- |
| [android/](android/README.md) | Java 容器、离线游戏、扫码和网络模块、构建脚本与测试 |
| [ios/](ios/README.md) | SwiftUI、WKWebView、离线游戏、原生网络、Xcode 工程与测试 |
| [docs/](docs/) | GitHub Pages 下载站与演示素材。可在该目录运行 `python3 -m http.server 8080` 预览。 |

两个客户端都可以独立构建。联机默认接入现有服务，仓库不含服务器、签名密钥或个人配置。官网只提供静态页面，安装包由 GitHub Releases 分发。

## 授权与致谢

本仓库的原创程序代码采用 [MIT 许可](LICENSE)。游戏名称、图标、场景模型、贴图、照片、视频、音效及其他美术资源不在这项代码许可内。第三方组件与数据按各自的许可使用，详见 [Android 声明](android/THIRD_PARTY.md) 与 [iOS 声明](ios/THIRD_PARTY.md)。

地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。周边建筑轮廓来自 [OpenFreeMap](https://openfreemap.org/)。校园模型来自原苏大 GTA 项目。本作为个人创作，与苏州大学官方无关。
