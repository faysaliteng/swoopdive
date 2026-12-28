// A picture or a short film of one part of the screen, for the user: `--shoot`.
//
// One line of JSON comes in: { film, seconds, area {x,y,w,h} in points of the screen, out, own [pids], badge, excludeBundle, hide [bundle ids], clip }.
// For a film `{"evt":"going"}` goes out with its first picture; it ends after `seconds`, or as soon as another line comes in or the input
// is closed. Then one line: { ok, width, height, bytes, seconds, clip }. The file is a PNG or an MP4 without sound, and lies in the
// clipboard too: the picture itself, the film as a file. SwoopDive's sign, pointer and windows and the windows of password managers are not
// in it; what it has drawn on the screen is. A process of its own, so that the hands go on while it films.
import AppKit
import AVFoundation
import CoreMedia
import Foundation
import ImageIO
import ScreenCaptureKit

/// The name of the windows that `draw` paints on: these alone of SwoopDive's own stay in a picture for the user.
let DRAWING = "SwoopDive drawing"

@available(macOS 12.3, *)
final class Shoot: NSObject, SCStreamOutput, SCStreamDelegate {
    private let lock = NSLock(), came = DispatchSemaphore(value: 0), over = DispatchSemaphore(value: 0)
    private var last: CVPixelBuffer?, began = CMTime.invalid, at = CMTime.zero, failed = "", done = false
    private var writer: AVAssetWriter?, input: AVAssetWriterInput?, frames: AVAssetWriterInputPixelBufferAdaptor?

    func stream(_ stream: SCStream, didStopWithError error: Error) { lock.lock(); failed = error.localizedDescription; lock.unlock(); came.signal(); over.signal() }
    func stream(_ stream: SCStream, didOutputSampleBuffer sb: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen, let pb = CMSampleBufferGetImageBuffer(sb) else { return }
        if let all = CMSampleBufferGetSampleAttachmentsArray(sb, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]], let st = all.first?[.status] as? Int, st != SCFrameStatus.complete.rawValue { return }
        lock.lock(); defer { lock.unlock() }
        if done { return }
        let t = CMSampleBufferGetPresentationTimeStamp(sb), first = !began.isValid; if first { began = t }
        let when = CMTimeSubtract(t, began); last = pb
        if let f = frames, let i = input, i.isReadyForMoreMediaData, first || when > at { if f.append(pb, withPresentationTime: when) { at = when } else { failed = writer?.error?.localizedDescription ?? "the film cannot be written" } }
        if first { came.signal() }
    }

    static func png(_ pb: CVPixelBuffer, scale: Double, to url: URL) throws -> Data {
        CVPixelBufferLockBaseAddress(pb, .readOnly); defer { CVPixelBufferUnlockBaseAddress(pb, .readOnly) }
        let w = CVPixelBufferGetWidth(pb), h = CVPixelBufferGetHeight(pb), row = CVPixelBufferGetBytesPerRow(pb), out = NSMutableData()
        guard let base = CVPixelBufferGetBaseAddress(pb), let from = CGDataProvider(data: Data(bytes: base, count: row * h) as CFData), let space = CGColorSpace(name: CGColorSpace.sRGB),
              let image = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: row, space: space, bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue), provider: from, decode: nil, shouldInterpolate: false, intent: .defaultIntent),
              let into = CGImageDestinationCreateWithData(out, "public.png" as CFString, 1, nil) else { throw bad("capture", "the picture cannot be made") }
        // As many dots to the inch as the screen has: a program that pastes it shows it in the size it had there.
        CGImageDestinationAddImage(into, image, [kCGImagePropertyDPIWidth: 72 * scale, kCGImagePropertyDPIHeight: 72 * scale] as CFDictionary)
        guard CGImageDestinationFinalize(into) else { throw bad("capture", "the picture cannot be made") }
        let data = out as Data; do { try data.write(to: url, options: .atomic) } catch { throw bad("file", "the picture cannot be saved: \(error.localizedDescription)") }; return data
    }

    func take(_ r: [String: Any]) throws -> [String: Any] {
        guard let a = r["area"] as? [String: Any], num(a["w"]) >= 4, num(a["h"]) >= 4 else { throw bad("area", "which part of the screen?") }
        let film = r["film"] as? Bool == true, want = CGRect(x: num(a["x"]), y: num(a["y"]), width: num(a["w"]), height: num(a["h"])), url = URL(fileURLWithPath: text(r["out"]))
        let desk = FileManager.default.temporaryDirectory.appendingPathComponent("swoopdive-film-\(UUID().uuidString)"); defer { if film { try? FileManager.default.removeItem(at: desk) } }
        let got = DispatchSemaphore(value: 0); var content: SCShareableContent?, why: Error?
        SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: false) { c, e in content = c; why = e; got.signal() }
        if got.wait(timeout: .now() + 6) == .timedOut { throw bad("timeout", "macOS gives no picture of the screen (Screen Recording permission?)") }
        guard let c = content else { throw bad("sck", why?.localizedDescription ?? "macOS gives no picture of the screen") }
        guard let display = c.displays.first(where: { $0.frame.contains(CGPoint(x: want.midX, y: want.midY)) }) ?? c.displays.first(where: { $0.frame.intersects(want) }) else { throw bad("area", "that part is on no screen") }
        let part = want.intersection(display.frame).integral; if part.width < 4 || part.height < 4 { throw bad("area", "that part is on no screen") }

        let mine = Set(((r["own"] as? [Any]) ?? []).map { pid_t(Int(num($0))) }.filter { $0 > 0 }), badge = pid_t(Int(num(r["badge"]))), host = text(r["excludeBundle"])
        let hide = ((r["hide"] as? [String]) ?? []).map { $0.lowercased() }.filter { !$0.isEmpty }
        let left: (SCRunningApplication) -> Bool = { p in mine.contains(p.processID) || (badge > 0 && p.processID == badge) || (!host.isEmpty && p.bundleIdentifier == host) || Veil.belongs(p.bundleIdentifier, hide) }
        // Whole programs are left out, so that a window they open while it films does not come into it; what has been drawn is the exception.
        let drawn = c.windows.filter { badge > 0 && $0.owningApplication?.processID == badge && $0.title == DRAWING }
        // With one window chosen for the AI, that window alone is in it, whatever lies over it.
        let only = Int(num(r["only"])), one = only > 0 ? c.windows.first { Int($0.windowID) == only } : nil; if only > 0 && one == nil { throw bad("only_window", "the chosen window is not on the screen") }
        let filter = one.map { SCContentFilter(display: display, including: [$0] + drawn) } ?? SCContentFilter(display: display, excludingApplications: c.applications.filter(left), exceptingWindows: drawn)

        let mode = CGDisplayCopyDisplayMode(display.displayID), dots = mode.map { Double($0.pixelWidth) / Double(Swift.max(1, $0.width)) } ?? 1
        var scale = Swift.max(1, Swift.min(3, dots)); if film { scale = Swift.min(scale, 1920 / Double(Swift.max(part.width, part.height))) }
        let cfg = SCStreamConfiguration(), even = { (n: Double) -> Int in film ? Swift.max(16, Int(n.rounded()) / 2 * 2) : Swift.max(1, Int(n.rounded())) }
        cfg.sourceRect = CGRect(x: part.minX - display.frame.minX, y: part.minY - display.frame.minY, width: part.width, height: part.height)
        cfg.width = even(Double(part.width) * scale); cfg.height = even(Double(part.height) * scale); cfg.pixelFormat = kCVPixelFormatType_32BGRA; cfg.showsCursor = false
        cfg.colorSpaceName = CGColorSpace.sRGB; cfg.queueDepth = 6; cfg.minimumFrameInterval = CMTime(value: 1, timescale: 30)

        if film {
            // Written in a folder of its own and brought to its place whole: AVFoundation leaves a second file beside it.
            try FileManager.default.createDirectory(at: desk, withIntermediateDirectories: true); let w = try AVAssetWriter(outputURL: desk.appendingPathComponent("film.mp4"), fileType: .mp4)
            let i = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: cfg.width, AVVideoHeightKey: cfg.height,
                AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: Int(Swift.min(12e6, Swift.max(1.5e6, Double(cfg.width * cfg.height) * 5))), AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalDurationKey: 2] as [String: Any]])
            i.expectsMediaDataInRealTime = true; w.shouldOptimizeForNetworkUse = true; guard w.canAdd(i) else { throw bad("film", "this Mac writes no such film") }
            w.add(i); frames = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: i, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
            guard w.startWriting() else { throw bad("film", w.error?.localizedDescription ?? "the film cannot be written") }
            w.startSession(atSourceTime: .zero); writer = w; input = i
        }
        // A stream that is started right after another one ended sometimes never answers: then a fresh one.
        var stream: SCStream?
        for patience in [2.0, 3.0, 4.0] {
            let s = SCStream(filter: filter, configuration: cfg, delegate: self); try s.addStreamOutput(self, type: .screen, sampleHandlerQueue: DispatchQueue(label: "swoopdive.shoot"))
            s.startCapture { e in if let e = e { self.lock.lock(); self.failed = e.localizedDescription; self.lock.unlock(); self.came.signal() } }
            if came.wait(timeout: .now() + patience) == .success { stream = s; break }
            s.stopCapture { _ in }
        }
        guard let going = stream else { throw bad("timeout", "macOS gives no picture of the screen") }
        lock.lock(); let bad0 = began.isValid ? "" : failed; lock.unlock(); if !bad0.isEmpty { throw bad("sck", bad0) }

        var res: [String: Any] = ["ok": true, "width": cfg.width, "height": cfg.height]; var item: NSPasteboardWriting?
        if film, let w = writer, let i = input {
            let long = Swift.max(0.5, Swift.min(120, num(r["seconds"], 3))); send(["evt": "going"])
            Thread.detachNewThread { _ = readLine(); self.over.signal() }
            _ = over.wait(timeout: .now() + long)
            lock.lock(); done = true; let ran = CMTimeMinimum(CMTimeSubtract(CMClockGetTime(CMClockGetHostTimeClock()), began), CMTime(seconds: long, preferredTimescale: 600)), pb = last, had = at; lock.unlock()
            going.stopCapture { _ in }
            // A screen that stood still sends nothing: its last picture stays until the end.
            let end = CMTimeSubtract(ran, CMTime(value: 1, timescale: 30)); if let pb = pb, end > had { for _ in 0..<100 where !i.isReadyForMoreMediaData { usleep(5000) }; if i.isReadyForMoreMediaData { frames?.append(pb, withPresentationTime: end) } }
            i.markAsFinished(); w.endSession(atSourceTime: CMTimeMaximum(ran, had)); let ready = DispatchSemaphore(value: 0); w.finishWriting { ready.signal() }
            guard ready.wait(timeout: .now() + 20) == .success, w.status == .completed else { throw bad("film", w.error?.localizedDescription ?? "the film was not finished") }
            try? FileManager.default.removeItem(at: url); do { try FileManager.default.moveItem(at: w.outputURL, to: url) } catch { throw bad("file", "the film cannot be saved: \(error.localizedDescription)") }
            res["seconds"] = (ran.seconds * 100).rounded() / 100; item = url as NSURL
        } else {
            lock.lock(); let pb = last; lock.unlock(); going.stopCapture { _ in }; guard let p = pb else { throw bad("capture", "macOS gives no picture of the screen") }
            let data = try Shoot.png(p, scale: Double(cfg.width) / Double(part.width), to: url), one = NSPasteboardItem(); one.setData(data, forType: .png); item = one
        }
        res["bytes"] = ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.intValue ?? 0
        if r["clip"] as? Bool != false, let i = item { let named = text(r["board"]), pb = named.isEmpty ? NSPasteboard.general : NSPasteboard(name: NSPasteboard.Name(named)); pb.clearContents(); res["clip"] = pb.writeObjects([i]) } else { res["clip"] = false }
        return res
    }
}

func runShoot() -> Never {
    setvbuf(stdout, nil, _IOLBF, 0); Darwin.signal(SIGINT, SIG_IGN); Darwin.signal(SIGHUP, SIG_IGN); Darwin.signal(SIGPIPE, SIG_IGN); _ = CGMainDisplayID()
    var res: [String: Any]
    do {
        guard #available(macOS 12.3, *) else { throw bad("unsupported", "that needs macOS 12.3 or newer") }
        guard let l = readLine(), let r = (try? JSONSerialization.jsonObject(with: Data(l.utf8))) as? [String: Any] else { throw bad("bad_request", "one line of JSON") }
        if darkNow() == "locked" { throw bad("locked", "the screen is locked") }
        res = try Shoot().take(r)
    } catch let e as HelperError { res = ["ok": false, "code": e.code, "error": e.message] } catch { res = ["ok": false, "code": "error", "error": error.localizedDescription] }
    send(res); exit(res["ok"] as? Bool == true ? 0 : 1)
}
