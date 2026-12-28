// From the Android or iOS project root: swift Scripts/Icon.swift
// Export the selected full-bleed illustration at native platform sizes.
import Foundation
import CoreGraphics
import ImageIO

let files = FileManager.default
let ios = files.fileExists(atPath: "Clocktower.xcodeproj")
let android = files.fileExists(atPath: "app/src/main/AndroidManifest.xml")
precondition(ios || android, "Run in the mobile project root")
let art = URL(fileURLWithPath: "Scripts/AirDrop.png")
let image = CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(art as CFURL, nil)!, 0, nil)!
precondition(image.width == image.height && image.width >= 1024)
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!

func exportPNG(_ path: String, _ size: Int, rounded: Bool = false, adaptive: Bool = false) {
    let info: CGImageAlphaInfo = rounded ? .premultipliedLast : .noneSkipLast
    let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
        bytesPerRow: size*4, space: srgb, bitmapInfo: info.rawValue)!
    context.interpolationQuality = .high
    let rect = CGRect(x: 0, y: 0, width: size, height: size)
    if rounded {
        let r = CGFloat(size) * 0.219
        context.addPath(CGPath(roundedRect: rect, cornerWidth: r, cornerHeight: r, transform: nil))
        context.clip()
    }
    if adaptive {
        // Android reveals a central 72dp mask. Reflect the illustration into
        // the extra space used for animation so there is no empty border.
        let side = CGFloat(size) * 71.0 / 108.0
        let margin = (CGFloat(size) - side) / 2
        let box = CGRect(x: 0, y: 0, width: side, height: side)
        for row in -1...1 {
            for col in -1...1 {
                context.saveGState()
                context.translateBy(x: margin + (col == 1 ? 4*side : 0),
                                    y: margin + (row == 1 ? 4*side : 0))
                context.scaleBy(x: col == 0 ? 1 : -3, y: row == 0 ? 1 : -3)
                context.draw(image, in: box)
                context.restoreGState()
            }
        }
    } else {
        context.draw(image, in: rect)
    }
    let url = URL(fileURLWithPath: path)
    let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, context.makeImage()!, nil)
    precondition(CGImageDestinationFinalize(dest))
}

exportPNG("Game/public/art/airdrop.png", 192, rounded: true)
if ios {
    exportPNG("App/Assets.xcassets/AppIcon.appiconset/AppIcon.png", 1024)
}
if android {
    exportPNG("app/src/main/icon.png", 1024)
    exportPNG("app/src/main/res/mipmap-xxxhdpi/ic_launcher.png", 192)
    exportPNG("app/src/main/res/drawable-xxxhdpi/airdrop.png", 432, adaptive: true)
}
