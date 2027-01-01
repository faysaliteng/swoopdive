import Foundation

/** The spoken side of a talk. Each piece that is heard goes in, and out comes what is to be done: everything that decides it is here, so that it can be tested without a microphone. */
public struct Listening: Sendable {
    public enum Act: Sendable, Equatable { case nothing, stop
        /** Its name was called while it speaks: it is quiet at once and listens; the work goes on. */
        case quiet }
    public private(set) var shown = ""
    private var hearing = Hearing(), turn: Turn, wasBusy = false, lively: Double?
    /** After so many seconds without a word the microphone goes off: it costs battery, and nobody should forget that it is on. */
    public static let REST = 180.0
    public mutating func tired(at: Double, busy: Bool, after: Double = REST) -> Bool { if busy || lively == nil { lively = at }; return at - lively! >= after }
    public init(pause: Double = 1.5) { turn = Turn(pause: pause) }
    public var pause: Double { get { turn.pause } set { turn.pause = newValue } }

    /** `busy`: it works or speaks. `saying`: what its own voice says right now or said a moment ago. */
    public mutating func hear(_ p: Hearing.Piece, at: Double, name: String, busy: Bool, saying: String = "") -> Act {
        settle(busy); if p.text.contains(where: \.isLetter) { lively = at }; hearing.add(p); let all = hearing.text, last = hearing.latest(); guard !all.isEmpty else { return .nothing }
        if Words.isStop(all, name: name) || Words.isStop(last, name: name), !Self.own(last, saying) { clear(); return .stop }
        if Self.own(all, saying) || Self.own(last, saying) { return .nothing }
        for t in [all, last] where busy || t == all {
            guard case .order(let o) = Heard.judge(t, name: name, busy: busy) else { continue }; shown = o; turn.hear(o, at: at); return busy && Words.called(t, name) != nil ? .quiet : .nothing
        }
        if busy { shown = ""; turn.clear(); return Words.called(all, name) != nil || Words.called(last, name) != nil ? .quiet : .nothing }
        return .nothing
    }
    /** What was heard while it spoke or worked and was not meant for it does not become the beginning of the next order. */
    private mutating func settle(_ busy: Bool) { if wasBusy, !busy, turn.text.isEmpty { hearing.take(); shown = "" }; wasBusy = busy }
    /** A voice is heard, also when there are no new words yet. */
    public mutating func voice(at: Double) { turn.voice(at: at) }
    /** The order, as soon as it is finished. */
    public mutating func due(at: Double, busy: Bool) -> String? { settle(busy); guard let o = turn.due(at: at) else { return nil }; hearing.take(); shown = ""; return o }
    public mutating func clear() { hearing.take(); turn.clear(); shown = "" }
    static func own(_ t: String, _ saying: String) -> Bool { !saying.isEmpty && " \(Words.flat(saying)) ".contains(" \(Words.flat(t)) ") }
}
