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
    /** This phone, or something in the user's own network: a router, a printer, a camera. An AI opens none of these, in whatever way the address is written. The user still can, by hand. */
    public static func isPrivate(_ host: String) -> Bool {
        var h = host.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "[].")); if let p = h.firstIndex(of: "%") { h = String(h[..<p]) }; guard !h.isEmpty else { return true }
        var six = in6_addr(); if h.contains(":") { guard inet_pton(AF_INET6, h, &six) == 1 else { return true }; return isPrivate(withUnsafeBytes(of: six) { Array($0) }) }
        var four = in_addr(); if inet_aton(h, &four) == 1 { return isPrivate(withUnsafeBytes(of: four) { Array($0) }) } // also 2130706433, 0x7f.1 and 127.1
        return !h.contains(".") || ["localhost", "local", "internal", "intranet", "lan", "home", "corp", "private", "arpa", "test"].contains(h.split(separator: ".").last.map(String.init) ?? "") || h.hasSuffix(".fritz.box") || h == "fritz.box"
    }
    /** An address as its bytes, 4 or 16. */
    static func isPrivate(_ b: [UInt8]) -> Bool {
        if b.count == 16 { if b.prefix(10).allSatisfy({ $0 == 0 }), b[10] == b[11], b[10] == 0 || b[10] == 255 { return isPrivate(Array(b.suffix(4))) }; if Array(b.prefix(12)) == [0, 0x64, 0xff, 0x9b, 0, 0, 0, 0, 0, 0, 0, 0] { return isPrivate(Array(b.suffix(4))) }; return b[0] & 0xfe == 0xfc || b[0] == 0xfe && b[1] & 0x80 == 0x80 || b[0] == 0xff }
        guard b.count == 4 else { return true }; switch (b[0], b[1]) { case (0, _), (10, _), (127, _), (169, 254), (192, 168), (224..., _): return true; case (100, 64...127), (172, 16...31), (198, 18...19): return true; case (192, 0): return b[2] == 0; default: return false }
    }
    /** Does this name lead into the user's own network? It is asked where the page would be looked up anyway, so nothing takes longer. A name that leads nowhere is left to the loading. */
    public static func leadsHome(_ host: String) async -> Bool {
        if isPrivate(host) { return true }
        return await Task.detached(priority: .userInitiated) {
            var r: UnsafeMutablePointer<addrinfo>?, want = addrinfo(); want.ai_socktype = SOCK_STREAM; guard getaddrinfo(host, nil, &want, &r) == 0 else { return false }; defer { freeaddrinfo(r) }; var p = r
            while let a = p { if let s = a.pointee.ai_addr { let b: [UInt8]? = a.pointee.ai_family == AF_INET ? s.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { withUnsafeBytes(of: $0.pointee.sin_addr) { Array($0) } } : a.pointee.ai_family == AF_INET6 ? s.withMemoryRebound(to: sockaddr_in6.self, capacity: 1) { withUnsafeBytes(of: $0.pointee.sin6_addr) { Array($0) } } : nil; if let b, isPrivate(b) { return true } }; p = a.pointee.ai_next }
            return false
        }.value
    }
    public static let HOME = "Addresses inside the user's own network are not opened by you. The user can open them by hand."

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
