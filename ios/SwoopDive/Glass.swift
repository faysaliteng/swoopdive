import SwiftUI

/** SwoopDive's own look: dark blue glass, light ink, the sign with the wave and the arrow. The colours are those of the computer's app. */
enum Ink {
    static func c(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1) -> Color { Color(.sRGB, red: r / 255, green: g / 255, blue: b / 255, opacity: a) }
    static let ink = c(240, 248, 255), soft = c(195, 217, 236), sea = c(139, 224, 255), onSea = c(4, 36, 58), good = c(143, 240, 196), bad = c(255, 194, 187), ask = c(255, 214, 138), ring = c(95, 211, 255)
    static let line = c(160, 220, 255, 0.24), edge = c(160, 220, 255, 0.42), field = c(2, 12, 30, 0.42), card = c(225, 245, 255, 0.08)
    static let pane = LinearGradient(colors: [c(11, 50, 108), c(5, 26, 64)], startPoint: .top, endPoint: .bottom)
    static let go = LinearGradient(colors: [c(155, 232, 255), c(76, 195, 245)], startPoint: .top, endPoint: .bottom)
    static let sign = LinearGradient(colors: [c(26, 204, 184), c(8, 46, 107)], startPoint: .top, endPoint: .bottom)
}

struct Ground: View {
    var body: some View {
        ZStack {
            Ink.c(6, 26, 58); Ink.pane
            RadialGradient(colors: [Ink.c(26, 204, 184, 0.28), .clear], center: .topLeading, startRadius: 0, endRadius: 420)
            RadialGradient(colors: [Ink.c(76, 140, 245, 0.26), .clear], center: .bottomTrailing, startRadius: 0, endRadius: 520)
        }.ignoresSafeArea()
    }
}

/** app/ui/logo.svg, drawn. */
struct Sign: View {
    var size: CGFloat = 40; var level: Double = 0
    var body: some View {
        ZStack {
            Circle().fill(Ink.ring.opacity(0.28)).scaleEffect(1 + level * 0.35).opacity(level > 0.02 ? 1 : 0)
            Circle().fill(Ink.sign).padding(size * 0.02); Strokes().stroke(.white, style: StrokeStyle(lineWidth: size * 0.074, lineCap: .round, lineJoin: .round))
        }.frame(width: size, height: size).animation(.easeOut(duration: 0.12), value: level).accessibilityHidden(true)
    }
    struct Strokes: Shape {
        func path(in r: CGRect) -> Path {
            let k = r.width / 100; func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: r.minX + x * k, y: r.minY + y * k) }
            return Path { a in
                a.move(to: p(21, 30)); a.addCurve(to: p(50, 30), control1: p(31, 20), control2: p(40, 20)); a.addCurve(to: p(79, 30), control1: p(60, 40), control2: p(69, 40))
                a.move(to: p(50, 44)); a.addLine(to: p(50, 77)); a.move(to: p(35, 62)); a.addLine(to: p(50, 77)); a.addLine(to: p(65, 62))
            }
        }
    }
}

struct Pane: ViewModifier { var radius: CGFloat = 20; var fill: Color = Ink.card
    func body(content: Content) -> some View { content.background(fill, in: .rect(cornerRadius: radius)).overlay { RoundedRectangle(cornerRadius: radius).strokeBorder(LinearGradient(colors: [Ink.edge, Ink.line.opacity(0.4)], startPoint: .top, endPoint: .bottom), lineWidth: 1) } }
}
extension View { func pane(_ radius: CGFloat = 20, fill: Color = Ink.card) -> some View { modifier(Pane(radius: radius, fill: fill)) } }

struct Go: ButtonStyle { @Environment(\.isEnabled) private var on
    func makeBody(configuration c: Configuration) -> some View { c.label.font(.headline).foregroundStyle(Ink.onSea).padding(.horizontal, 22).frame(minHeight: 50).background(Ink.go, in: .capsule).opacity(on ? (c.isPressed ? 0.8 : 1) : 0.45) }
}
struct Quiet: ButtonStyle { func makeBody(configuration c: Configuration) -> some View { c.label.font(.subheadline.weight(.medium)).foregroundStyle(Ink.ink).padding(.horizontal, 16).frame(minHeight: 44).pane(22, fill: c.isPressed ? Ink.line : Ink.card) } }
