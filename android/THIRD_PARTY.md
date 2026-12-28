# 《钟楼行动》Android 版第三方声明

## 应用依赖

下列四个 JAR 在首次构建时按版本号和 SHA-256 校验值缓存于 `app/libs/`，均采用 [Apache License 2.0](licenses/Apache-2.0.txt)。组件链接指向对应版本的 Maven Central 目录。

| 组件与版本 | 作者或维护方 | 用途 |
| --- | --- | --- |
| [com.squareup.okhttp3:okhttp:4.12.0](https://repo.maven.apache.org/maven2/com/squareup/okhttp3/okhttp/4.12.0/) | Square, Inc. 及贡献者 | 房间 WebSocket 连接 |
| [com.squareup.okio:okio-jvm:3.6.0](https://repo.maven.apache.org/maven2/com/squareup/okio/okio-jvm/3.6.0/) | Square, Inc. 及贡献者 | 网络数据读写 |
| [org.jetbrains.kotlin:kotlin-stdlib:1.9.25](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/1.9.25/) | JetBrains s.r.o. 及 Kotlin 贡献者 | Kotlin 标准库 |
| [com.google.zxing:core:3.5.3](https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/) | ZXing Authors | 识别房间二维码 |

OkHttp 中的 [Public Suffix List](https://publicsuffix.org/list/public_suffix_list.dat) 另采用 [MPL 2.0](licenses/MPL-2.0.txt)。[原始声明](licenses/okhttp-publicsuffix-NOTICE.txt) 取自 JAR 内的 `okhttp3/internal/publicsuffix/NOTICE`。

[Three.js r170](https://github.com/mrdoob/three.js/tree/r170)（npm `three@0.170.0`）及其附加模块用于渲染、模型加载和几何处理。Copyright © 2010–2024 three.js authors。[MIT 许可原文](licenses/three-MIT.txt) 取自 `Game/node_modules/three/LICENSE`。其中的 [Earcut 移植代码](https://github.com/mrdoob/three.js/blob/r170/src/extras/Earcut.js) 来自 Mapbox [earcut v2.2.4，ISC 许可](https://github.com/mapbox/earcut/blob/v2.2.4/LICENSE)。

## 地图和素材

地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。周边建筑轮廓由 [OpenFreeMap](https://openfreemap.org/) 的本地缓存瓦片生成。校园模型、贴图和参考照片沿用苏大 GTA 工程。

## 构建和许可来源

[esbuild 0.27.7](https://github.com/evanw/esbuild/tree/v0.27.7)（MIT）仅用于打包。

Apache 2.0 全文复制自 Android Studio 的 `plugins/Kotlin/kotlinc/license/LICENSE.txt`。MPL 2.0 全文摘自 Eclipse Temurin 25 的 `legal/java.base/public_suffix.md` 中的 MPL v2.0 段落。
