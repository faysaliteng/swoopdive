import Foundation

/** The way to the service. In tests somebody else answers. */
public protocol Wire: Sendable { func open(_ r: URLRequest) async throws -> (status: Int, wait: Double?, lines: AsyncThrowingStream<String, Error>) }

public struct Net: Wire {
    let session: URLSession
    public init() {
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 60; c.timeoutIntervalForResource = 600; c.urlCache = nil; c.httpCookieStorage = nil; c.waitsForConnectivity = false
        session = URLSession(configuration: c, delegate: Same(), delegateQueue: nil)
    }
    public func open(_ r: URLRequest) async throws -> (status: Int, wait: Double?, lines: AsyncThrowingStream<String, Error>) {
        let (bytes, response) = try await session.bytes(for: r); let h = response as? HTTPURLResponse
        let lines = AsyncThrowingStream<String, Error> { out in
            let t = Task { do { for try await l in bytes.lines { out.yield(l) }; out.finish() } catch { out.finish(throwing: error) } }
            out.onTermination = { _ in t.cancel(); bytes.task.cancel() }
        }
        return (h?.statusCode ?? 0, h?.value(forHTTPHeaderField: "retry-after").flatMap(Double.init), lines)
    }
    /** The key goes to the address the person gave, and nowhere else: a page that sends us on to another place is not followed. */
    final class Same: NSObject, URLSessionTaskDelegate, Sendable {
        func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { newRequest.url?.host == task.originalRequest?.url?.host && newRequest.url?.scheme == task.originalRequest?.url?.scheme ? newRequest : nil }
    }
}

public struct Trouble: LocalizedError, Equatable { public let words: String; public init(_ w: String) { words = w }; public var errorDescription: String? { words } }

/** Asks one service. What it says about a mistake in the question is put right once, in silence. */
public struct Client: Sendable {
    public let service: Service; public let base: URL; public let model: String; let key: String; let wire: any Wire; let nap: @Sendable (Double) async throws -> Void
    public init(service: Service, address: String? = nil, key: String, model: String, wire: any Wire = Net(), nap: @escaping @Sendable (Double) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }) throws {
        self.service = service; base = try Services.base(address.flatMap { $0.isEmpty ? nil : $0 } ?? service.url); self.key = key.trimmingCharacters(in: .whitespacesAndNewlines); self.model = model; self.wire = wire; self.nap = nap
    }
    var name: String { service.id == "other" ? (base.host ?? "The service") : service.name }

    func request(_ path: String, _ body: JSONValue?) -> URLRequest {
        var r = URLRequest(url: base.appending(path: path)); r.setValue("application/json", forHTTPHeaderField: "content-type")
        if service.format == .anthropic { r.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version"); if !key.isEmpty { r.setValue(key, forHTTPHeaderField: "x-api-key") } } else if !key.isEmpty { r.setValue("Bearer \(key)", forHTTPHeaderField: "authorization") }
        if let body { r.httpMethod = "POST"; r.httpBody = body.data; r.setValue("text/event-stream", forHTTPHeaderField: "accept") }
        return r
    }

    /** The models this key may use. */
    public func models() async throws -> [String] {
        let (status, _, lines) = try await opened(request("models", nil)); var t = ""; for try await l in lines { t += l }
        guard status == 200, let j = JSONValue.parse(t) else { throw Trouble(why(status, t)) }
        return (j["data"].array.isEmpty ? j["models"].array : j["data"].array).compactMap { $0["id"].string ?? $0["name"].string }
    }

    public func ask(_ talk: inout Talk, tools: [Tool], words: @Sendable (String) async -> Void) async throws -> Answer {
        var bends: Set<String> = []; var naps = 0
        while true {
            try Task.checkCancellation()
            let (status, wait, lines) = try await opened(request(service.format == .anthropic ? "messages" : "chat/completions", Writing.request(talk, tools: tools, model: model, service: service.id, format: service.format, bends: bends)))
            if status != 200 {
                var t = ""; for try await l in lines { t += l; if t.count > 20_000 { break } }
                if status == 400 || status == 413 || status == 422 {
                    if status == 413 || Self.says(t, #"too (?:long|large)|context[ _](?:window|length|size|limit)|maximum (?:context|prompt)"#) { let was = talk.size; talk.cut(to: was / 2); if talk.size < was { continue } }
                    if Self.says(t, "signature|thinking"), service.format == .anthropic, bends.insert("no thoughts").inserted { talk.forget(); continue }
                    if Self.says(t, "effort|output_config|reasoning|thinking"), bends.insert("no effort").inserted { continue }
                    if Self.says(t, "cache_control"), bends.insert("uncached").inserted { continue }
                }
                if [429, 500, 502, 503, 504, 529].contains(status), naps < 2, (wait ?? 0) <= 8 { naps += 1; try await nap(wait ?? Double(naps)); continue }
                throw Trouble(why(status, t))
            }
            var reader = Reader(service.format)
            do { for try await l in lines { try Task.checkCancellation(); let w = reader.read(l); if !w.isEmpty { await words(w) } } } catch is CancellationError { throw CancellationError() } catch { if Task.isCancelled { throw CancellationError() }; throw Trouble("The connection to \(name) broke off in the middle of the answer.") }
            try Task.checkCancellation() // a stream that was cut ends like one that is over
            if let t = reader.trouble { if reader.answer.text.isEmpty, naps < 2, Self.says(t, "overloaded|try again") { naps += 1; try await nap(Double(naps)); continue }; throw Trouble(Self.says(t, Self.SPENT) ? "The limit or the credit at \(name) is used up." : Self.says(t, "overloaded|rate.?limit|too many") ? "\(name) gets too many questions right now. Try again in a moment." : "\(name) broke off its answer. Please ask again.") }
            return reader.finished()
        }
    }
    static func says(_ t: String, _ what: String) -> Bool { t.range(of: what, options: [.regularExpression, .caseInsensitive]) != nil }

    private func opened(_ r: URLRequest) async throws -> (status: Int, wait: Double?, lines: AsyncThrowingStream<String, Error>) {
        do { return try await wire.open(r) } catch is CancellationError { throw CancellationError() } catch let e as URLError {
            switch e.code {
            case .cancelled: throw CancellationError()
            case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed: throw Trouble("There is no internet connection right now.")
            case .timedOut: throw Trouble("\(name) did not answer in time.")
            case .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed: throw Trouble("\(name) cannot be reached.")
            default: throw Trouble("The connection to \(name) did not work.")
            }
        }
    }
    static let SPENT = "quota|credit|billing|balance"
    /** What went wrong, in words for people. What the service itself wrote is only looked at, never shown: it is meant for programmers, and the key may stand in it. */
    func why(_ status: Int, _ body: String) -> String {
        switch status {
        case 401, 403: return "\(name) does not accept the key. Look at it again in the settings."
        case 402: return "There is no credit left at \(name)."
        case 404: return "\(name) does not know the model “\(model)”, or the address is not right."
        case 429: return Self.says(body, Self.SPENT) ? "The limit or the credit at \(name) is used up." : "\(name) gets too many questions right now. Try again in a moment."
        case 500...599: return "\(name) has a problem of its own right now."
        default: return "\(name) did not take the question (\(status)). Say it in other words, or choose another model in the settings."
        }
    }
}
