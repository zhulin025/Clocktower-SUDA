#if os(macOS) && LOCAL_ASSETS_SMOKE
// swiftc -DLOCAL_ASSETS_SMOKE App/LocalAssets.swift Tests/LocalAssetsSmoke.swift -o /tmp/assets-check
// /tmp/assets-check Web
import Foundation

@main enum LocalAssetsSmoke {
    static func main() throws {
        let root = URL(fileURLWithPath:CommandLine.arguments[1], isDirectory:true)
        let models = try LocalAssets(root:root)
        let files = try FileManager.default.subpathsOfDirectory(atPath:root.path).filter{$0.hasSuffix(".glb")}
        precondition(files.count == 81)
        for file in files {
            let disk = try Data(contentsOf:root.appendingPathComponent(file))
            let decoded = try Data(base64Encoded:models.encoded(file))
            precondition(decoded == disk)
        }
        for key in ["index.html","models/../index.html","models/%2e%2e/main.js","models/suda_gate.glb?x=2","/models/suda_clocktower.glb","trees/absent.glb","../Info.plist"] {
            precondition((try? models.encoded(key)) == nil)
        }
        print("OK: \(files.count) local GLB files byte-identical, 7 invalid names rejected")
    }
}
#endif
