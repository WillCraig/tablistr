#!/usr/bin/env swift
//
// Generates every PNG icon used by the Safari extension and the macOS app
// from the two SVG sources in assets/. Run from the repository root:
//
//     swift scripts/generate-icons.swift
//

import AppKit
import Foundation

enum IconError: Error, CustomStringConvertible {
    case missingImage(String)
    case bitmapFailure(Int)
    case pngFailure(Int)

    var description: String {
        switch self {
        case .missingImage(let path): return "Could not load SVG image at \(path)"
        case .bitmapFailure(let size): return "Could not create a \(size)px bitmap"
        case .pngFailure(let size): return "Could not encode a \(size)px PNG"
        }
    }
}

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let brandSource = root.appendingPathComponent("assets/icon.svg")
let toolbarSource = root.appendingPathComponent("assets/toolbar.svg")
let extensionIcons = root.appendingPathComponent("extension/icons")
let appIconSet = root.appendingPathComponent("TabListr/Assets.xcassets/AppIcon.appiconset")
let brandMarkSet = root.appendingPathComponent("TabListr/Assets.xcassets/BrandMark.imageset")

func loadImage(_ url: URL) throws -> NSImage {
    guard let image = NSImage(contentsOf: url), image.isValid else {
        throw IconError.missingImage(url.path)
    }
    return image
}

func renderPNG(
    _ image: NSImage,
    pixelSize: Int,
    insetRatio: CGFloat = 0,
    shadow: Bool = false
) throws -> Data {
    guard let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: pixelSize,
        pixelsHigh: pixelSize,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else {
        throw IconError.bitmapFailure(pixelSize)
    }
    bitmap.size = NSSize(width: pixelSize, height: pixelSize)

    guard let context = NSGraphicsContext(bitmapImageRep: bitmap) else {
        throw IconError.bitmapFailure(pixelSize)
    }

    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    context.imageInterpolation = .high

    let side = CGFloat(pixelSize)
    let inset = side * insetRatio
    let destination = NSRect(x: inset, y: inset, width: side - inset * 2, height: side - inset * 2)

    if shadow {
        let shadowStyle = NSShadow()
        shadowStyle.shadowColor = NSColor.black.withAlphaComponent(0.30)
        shadowStyle.shadowBlurRadius = side * 0.028
        shadowStyle.shadowOffset = NSSize(width: 0, height: -side * 0.018)
        shadowStyle.set()
    }

    image.draw(in: destination, from: .zero, operation: .sourceOver, fraction: 1)
    NSGraphicsContext.restoreGraphicsState()

    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        throw IconError.pngFailure(pixelSize)
    }
    return png
}

func write(_ data: Data, to url: URL) throws {
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try data.write(to: url, options: .atomic)
}

let brand = try loadImage(brandSource)
let toolbar = try loadImage(toolbarSource)

// Safari toolbar icons: monochrome glyphs with transparency so Safari can tint them.
for pixelSize in [16, 32, 48, 64] {
    let data = try renderPNG(toolbar, pixelSize: pixelSize)
    try write(data, to: extensionIcons.appendingPathComponent("toolbar-\(pixelSize).png"))
}

// Extension store / popup artwork.
for pixelSize in [48, 96, 128, 256, 512] {
    let data = try renderPNG(brand, pixelSize: pixelSize)
    try write(data, to: extensionIcons.appendingPathComponent("icon-\(pixelSize).png"))
}

// macOS app icon: the brand tile inset on Apple's icon grid with a soft shadow.
for pixelSize in [16, 32, 64, 128, 256, 512, 1024] {
    let data = try renderPNG(brand, pixelSize: pixelSize, insetRatio: 0.085, shadow: true)
    try write(data, to: appIconSet.appendingPathComponent("icon_\(pixelSize).png"))
}

// Artwork used inside the container app's onboarding window.
for (suffix, pixelSize) in [("", 256), ("@2x", 512)] {
    let data = try renderPNG(brand, pixelSize: pixelSize, insetRatio: 0.085, shadow: true)
    try write(data, to: brandMarkSet.appendingPathComponent("brandmark\(suffix).png"))
}

print("Generated icons in extension/icons, AppIcon.appiconset, and BrandMark.imageset.")
