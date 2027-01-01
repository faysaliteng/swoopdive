import Foundation

/** What SwoopDive's own browser opens, and what not. */
public enum Web {
    /** Searches go there when somebody types words instead of an address. */
    public static let SEARCH = "https://duckduckgo.com/?q="
    /** What was typed or said → the page to open: an address, or a search for the words. nil: nothing was given. */
    public static func place(_ text: String) -> URL? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines); guard !t.isEmpty else { return nil }
        if t.range(of: #"^https?://\S+$"#, options: [.regularExpression, .caseInsensitive]) != nil, let u = URL(string: t), u.host?.isEmpty == false { return u }
        if t.range(of: #"^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?::\d{1,5})?(?:[/?#]\S*)?$"#, options: .regularExpression) != nil, let u = URL(string: "https://" + t) { return u }
        return URL(string: SEARCH + Doer.quoted(t))
    }
    public enum Way: Equatable, Sendable {
        case here
        /** The same page, but encrypted. */
        case encrypted(URL)
        /** Another app: only after a yes of the person. */
        case app
        case no(String)
    }
    /** `inside`: for a part of a page, not for the page itself. `tests`: a page of this very machine may come without encryption; only the test build says so. */
    public static func way(_ u: URL, inside: Bool = false, tests: Bool = false) -> Way {
        let s = u.scheme?.lowercased() ?? ""
        switch s {
        case "https": return .here
        case "http":
            if tests, u.host == "127.0.0.1" { return .here }; var c = URLComponents(url: u, resolvingAgainstBaseURL: false); c?.scheme = "https"; if c?.port == 80 { c?.port = nil }
            guard !inside, let e = c?.url else { return inside ? .here : .no("This is not a web address.") }; return .encrypted(e) // parts without encryption are refused by Apple's web engine itself
        case "about": return inside || u.absoluteString == "about:blank" ? .here : .no("This address leads to no page.")
        case "blob", "data": return inside ? .here : .no("This address leads to no page.")
        case "", "javascript", "file", "swoopdive", "shortcuts", "app-settings", "app-prefs", "prefs", "x-apple-helpbasic": return .no("This address leads to no page.") // they would do something in this iPhone at once
        default: return inside ? .no("A part of this page wanted to open another app. SwoopDive did not do it.") : .app
        }
    }
    /** What another app is called, as far as an address tells it. */
    public static func app(_ u: URL) -> String { ["tel": "the phone", "sms": "Messages", "imessage": "Messages", "facetime": "FaceTime", "facetime-audio": "FaceTime", "mailto": "your mail app", "maps": "Maps", "itms-apps": "the App Store", "itms-appss": "the App Store", "whatsapp": "WhatsApp", "tg": "Telegram"][u.scheme?.lowercased() ?? ""] ?? "another app" }

    /** Why a file is not kept; nil: it may be. Sound and film are not taken from websites (App Review 5.2.3), and programs do not belong on an iPhone. */
    public static func refused(name: String, type: String) -> String? {
        let t = type.lowercased(), e = (name as NSString).pathExtension.lowercased()
        if t.hasPrefix("audio/") || t.hasPrefix("video/") || t.contains("mpegurl") || t.contains("dash+xml") || ["mp3", "m4a", "aac", "wav", "flac", "ogg", "oga", "opus", "mid", "mp4", "m4v", "mov", "avi", "mkv", "webm", "ogv", "mpg", "mpeg", "wmv", "flv", "3gp", "ts", "m3u", "m3u8", "mpd", "torrent"].contains(e) || t.contains("bittorrent") { return "SwoopDive does not save sound or films from websites." }
        if ["ipa", "apk", "exe", "msi", "dmg", "pkg", "app", "bat", "cmd", "com", "scr", "jar", "deb", "rpm", "mobileconfig", "mobileprovision"].contains(e) || t.contains("apple-aspen") || t.contains("x-msdownload") || t.contains("android.package") { return "SwoopDive does not save programs or settings from websites." }
        return nil
    }
    /** A name for the file that cannot lead anywhere else. */
    public static func name(_ t: String) -> String { let n = t.components(separatedBy: CharacterSet(charactersIn: "/\\:\u{202E}\u{202D}\u{2066}\u{2067}\u{2068}\u{2069}").union(.controlCharacters)).joined(separator: "_").trimmingCharacters(in: CharacterSet(charactersIn: ". ")); return n.isEmpty ? "file" : n.count > 120 ? String(n.suffix(120)) : n }
    public static func size(_ bytes: Int64) -> String { bytes > 0 ? bytes.formatted(.byteCount(style: .file)) : "size not known" }

    /** Why a page did not come, in words for people. nil: nothing went wrong that one has to tell. */
    public static func why(_ e: any Error, host: String) -> String? {
        let n = e as NSError; if n.domain == "WebKitErrorDomain" { return [102, 204].contains(n.code) ? nil : "This page could not be shown." } // 102: we stopped it ourselves, 204: a film plays in its own way
        guard n.domain == NSURLErrorDomain else { return "This page could not be shown." }; let h = host.isEmpty ? "The page" : host
        switch URLError.Code(rawValue: n.code) {
        case .cancelled: return nil
        case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed, .internationalRoamingOff: return "There is no internet connection right now."
        case .cannotFindHost, .dnsLookupFailed: return "There is no page called \(h)."
        case .timedOut: return "\(h) did not answer in time."
        case .secureConnectionFailed, .serverCertificateHasBadDate, .serverCertificateUntrusted, .serverCertificateHasUnknownRoot, .serverCertificateNotYetValid, .clientCertificateRejected, .appTransportSecurityRequiresSecureConnection: return "\(h) has no safe connection, so it was not opened."
        default: return "\(h) cannot be reached."
        }
    }
}
