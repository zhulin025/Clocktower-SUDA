import Foundation

/// Only the GLBs are loaded on demand. Files are resolved once from the
/// signed app bundle, never from an arbitrary path supplied by the page.
struct LocalAssets: Sendable {
    private let files: [String:URL]
    init(root:URL) throws {
        var allowed = [String:URL]()
        for subdirectory in ["models","trees"] {
            let dir = root.appendingPathComponent(subdirectory,isDirectory:true)
            for file in try FileManager.default.contentsOfDirectory(at:dir,includingPropertiesForKeys:[.isRegularFileKey,.isSymbolicLinkKey]) where file.pathExtension == "glb" {
                let meta = try file.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey])
                guard meta.isRegularFile == true, meta.isSymbolicLink != true else { continue }
                allowed[subdirectory + "/" + file.lastPathComponent] = file
            }
        }
        guard allowed["models/suda_clocktower.glb"] != nil else { throw CocoaError(.fileReadNoSuchFile) }
        files = allowed
    }
    func encoded(_ name:String) throws -> String {
        guard let file = files[name] else { throw CocoaError(.fileReadNoPermission) }
        let data = try Data(contentsOf:file,options:.mappedIfSafe)
        guard data.count >= 12, data.count <= 16*1024*1024, data.starts(with:[0x67,0x6c,0x54,0x46])
        else { throw CocoaError(.fileReadCorruptFile) }
        return data.base64EncodedString()
    }
}
