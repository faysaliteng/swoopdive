// Draws the app's icon from our own sign (app/ui/logo.svg): swift ios/tools/icon.swift ios/SwoopDive/Assets.xcassets/AppIcon.appiconset/icon.png
import CoreGraphics
import Foundation
import ImageIO
let n = 1024, space = CGColorSpace(name: CGColorSpace.sRGB)!, c = CGContext(data: nil, width: n, height: n, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
func col(_ r: Double, _ g: Double, _ b: Double) -> CGColor { CGColor(srgbRed: r / 255, green: g / 255, blue: b / 255, alpha: 1) }
c.translateBy(x: 0, y: CGFloat(n)); c.scaleBy(x: CGFloat(n) / 100, y: -CGFloat(n) / 100)
c.drawLinearGradient(CGGradient(colorsSpace: space, colors: [col(26, 204, 184), col(8, 46, 107)] as CFArray, locations: [0, 1])!, start: .zero, end: CGPoint(x: 0, y: 100), options: [])
c.setStrokeColor(col(255, 255, 255)); c.setLineWidth(6.6); c.setLineCap(.round); c.setLineJoin(.round); c.translateBy(x: 8, y: 7.5); c.scaleBy(x: 0.84, y: 0.84)
c.move(to: CGPoint(x: 21, y: 30)); c.addCurve(to: CGPoint(x: 50, y: 30), control1: CGPoint(x: 31, y: 20), control2: CGPoint(x: 40, y: 20)); c.addCurve(to: CGPoint(x: 79, y: 30), control1: CGPoint(x: 60, y: 40), control2: CGPoint(x: 69, y: 40))
c.move(to: CGPoint(x: 50, y: 44)); c.addLine(to: CGPoint(x: 50, y: 77)); c.move(to: CGPoint(x: 35, y: 62)); c.addLine(to: CGPoint(x: 50, y: 77)); c.addLine(to: CGPoint(x: 65, y: 62)); c.strokePath()
let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: CommandLine.arguments[1]) as CFURL, "public.png" as CFString, 1, nil)!; CGImageDestinationAddImage(d, c.makeImage()!, nil); print(CGImageDestinationFinalize(d))
