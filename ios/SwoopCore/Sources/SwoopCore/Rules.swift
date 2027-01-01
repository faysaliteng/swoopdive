import Foundation

/** What the three seconds before paying, and before deleting what the order never named, are about. Everything else is done at once. */
public struct Pause: Sendable, Equatable { public let words: String; public let seconds: Double }

public enum Rules {
    public static let seconds = 3.0
    static let PAYS = #"(?<!\p{L})(?:pay|pays|payment|buy|purchase|order|checkout|transfer|send money|donate|bezahl\p{L}*|zahl\p{L}*|kauf\p{L}*|überweis\p{L}*|pagar|pago|comprar|payer|paiement|acheter|paga|płac\p{L}*|zapłać|kup|оплат\p{L}*|купи\p{L}*|পেমেন্ট|কিনো|भुगतान|खरीद\p{L}*)(?!\p{L})"#
    static let ALL = #"(?<!\p{L})(?:all|every|everything|alle|alles|tous|toutes|tout|todos|todas|todo|tutti|tutto|wszystk\p{L}*|все|всё|সব|सब|सभी)(?!\p{L})"#

    /** `thing`: the title of what would go. */
    public static func pause(_ c: Call, thing: String, order: String) -> Pause? {
        switch c.name {
        case "calendar_delete", "reminder_delete": return named(thing, in: order) ? nil : Pause(words: "In three seconds I delete “\(thing)”.", seconds: seconds)
        case "chat": return c.args["do"].string == "delete_all" && order.range(of: ALL, options: [.regularExpression, .caseInsensitive]) == nil ? Pause(words: "In three seconds I delete all our talks.", seconds: seconds) : nil
        case "shortcut_run": return "\(thing) \(c.args["input"].string ?? "")".range(of: PAYS, options: [.regularExpression, .caseInsensitive]) != nil ? Pause(words: "In three seconds I run “\(thing)”, which may pay something.", seconds: seconds) : nil
        default: return nil
        }
    }
    /** Did the order name it, or everything? "Delete the dentist" names "Dentist, Dr. Moss". */
    static func named(_ thing: String, in order: String) -> Bool {
        if order.range(of: ALL, options: [.regularExpression, .caseInsensitive]) != nil { return true }
        let o = Set(Words.flat(order).split(separator: " ").map(String.init)); let filler: Set<String> = ["the", "and", "with", "for", "from", "der", "die", "das", "und", "mit", "les", "des", "una", "los", "las", "delete", "remove", "cancel", "appointment", "meeting", "event", "reminder", "termin", "entry"]
        let w = Words.flat(thing).split(separator: " ").map(String.init).filter { $0.count >= 3 && !filler.contains($0) }
        return w.contains { x in o.contains(x) || (x.count >= 5 && o.contains { $0.count >= 5 && ($0.hasPrefix(x) || x.hasPrefix($0)) }) }
    }
}
