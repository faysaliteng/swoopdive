// The way of SwoopDive's own voice into a call: the command `line`.
//
// Programs that make calls take every sound of a loudspeaker out of their microphone again. So the voice does not go through the room: it is played into
// "SwoopDive Voice" (native/voice-mac), a microphone made of software, and that is the microphone of the Mac while the call goes on.
//
// line { do: "state", pid }: { there, on, mic, uses } – whether that microphone is installed, which one the Mac uses, and which ones the program with this pid has open
// line { do: "open" }: from now on it is the microphone of the Mac; the one before is remembered. line { do: "say", pcm, rate }: 16-bit samples, one channel, base64
// line { do: "hush" }: silence at once. line { do: "close" }: the microphone from before is there again.
// The microphone of a phone is never taken: when the one from before is gone, it is the Mac's own or another one that is plugged in.
import AVFoundation
import CoreAudio
import Foundation

let VOICE_UID = "com.swoopdive.voice.device"

final class Line {
    static let one = Line()
    private let lock = NSRecursiveLock(), queue = DispatchQueue(label: "swoopdive.line")
    private var on = false, engine: AVAudioEngine?, player: AVAudioPlayerNode?, form: AVAudioFormat?, watch: NSObjectProtocol?, listens = false
    private let kept = UserDefaults(suiteName: "com.swoopdive.voice")

    private func address(_ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress { AudioObjectPropertyAddress(mSelector: s, mScope: scope, mElement: 0) }
    private func number(_ o: AudioObjectID, _ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> UInt32? { var a = address(s, scope), v: UInt32 = 0, n: UInt32 = 4; return AudioObjectGetPropertyData(o, &a, 0, nil, &n, &v) == 0 ? v : nil }
    private func text(_ o: AudioObjectID, _ s: AudioObjectPropertySelector) -> String { var a = address(s), v: Unmanaged<CFString>?, n = UInt32(MemoryLayout<CFString?>.size); return AudioObjectGetPropertyData(o, &a, 0, nil, &n, &v) == 0 ? (v?.takeRetainedValue() as String? ?? "") : "" }
    private func list(_ o: AudioObjectID, _ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> [AudioObjectID] {
        var a = address(s, scope), n: UInt32 = 0; guard AudioObjectGetPropertyDataSize(o, &a, 0, nil, &n) == 0, n >= 4 else { return [] }
        var l = [AudioObjectID](repeating: 0, count: Int(n) / 4); return AudioObjectGetPropertyData(o, &a, 0, nil, &n, &l) == 0 ? Array(l.prefix(Int(n) / 4)) : []
    }
    private let system = AudioObjectID(kAudioObjectSystemObject)
    private func devices() -> [AudioObjectID] { list(system, kAudioHardwarePropertyDevices) }
    private func uid(_ d: AudioObjectID) -> String { text(d, kAudioDevicePropertyDeviceUID) }
    private func name(_ d: AudioObjectID) -> String { text(d, kAudioObjectPropertyName) }
    private func hears(_ d: AudioObjectID) -> Bool { !list(d, kAudioDevicePropertyStreams, kAudioObjectPropertyScopeInput).isEmpty }
    /// 'ccwd' and 'ccwl': the camera and microphone of an iPhone, with a cable and without.
    private func phone(_ d: AudioObjectID) -> Bool { let t = number(d, kAudioDevicePropertyTransportType) ?? 0; return t == 0x6363_7764 || t == 0x6363_776C || name(d).lowercased().contains("iphone") || name(d).lowercased().contains("ipad") }
    private func voice() -> AudioObjectID? { devices().first { uid($0) == VOICE_UID } }
    private func current() -> AudioObjectID { number(system, kAudioHardwarePropertyDefaultInputDevice) ?? 0 }
    @discardableResult private func take(_ d: AudioObjectID) -> Bool { var a = address(kAudioHardwarePropertyDefaultInputDevice), v = d; return AudioObjectSetPropertyData(system, &a, 0, nil, 4, &v) == 0 }
    /// The microphone from before, else the Mac's own, else any that is no phone and not ours.
    private func usual() -> AudioObjectID? {
        let all = devices().filter { hears($0) && uid($0) != VOICE_UID && !phone($0) && number($0, kAudioDevicePropertyDeviceCanBeDefaultDevice, kAudioObjectPropertyScopeInput) != 0 }; let was = kept?.string(forKey: "microphone") ?? ""
        return all.first { uid($0) == was } ?? all.first { number($0, kAudioDevicePropertyTransportType) == kAudioDeviceTransportTypeBuiltIn } ?? all.first
    }
    /// After a crash the voice may still be the microphone of the Mac: nobody would hear the user any more. Put right whenever the helper looks.
    func mend() { lock.lock(); defer { lock.unlock() }; if !on, uid(current()) == VOICE_UID, let u = usual() { take(u) } }

    /// The microphones that the program with this pid has open at the moment; nil when the Mac does not tell (before 14.2).
    private func used(_ pid: pid_t) -> [String]? {
        var a = address(0x6964_3270 /* 'id2p' */), p = pid, o: AudioObjectID = 0, n: UInt32 = 4; guard AudioObjectGetPropertyData(system, &a, UInt32(MemoryLayout<pid_t>.size), &p, &n, &o) == 0 else { return nil }
        if o == 0 { return [] }; return list(o, 0x7064_7623 /* 'pdv#' */, kAudioObjectPropertyScopeInput).filter(hears).map(name)
    }
    func state(_ pid: pid_t) -> [String: Any] { mend(); var r: [String: Any] = ["ok": true, "there": voice() != nil, "on": on, "mic": name(current())]; if pid > 0, let u = used(pid) { r["uses"] = u }; return r }

    private func wake() { // the engine is stopped by the system whenever a sound device comes or goes, and a call makes one
        guard on, let e = engine, let p = player else { return }; if !e.isRunning { p.stop(); do { try e.start() } catch { return } }; if !p.isPlaying { p.play() }
    }
    func open() throws -> [String: Any] {
        lock.lock(); defer { lock.unlock() }; guard var d = voice() else { return ["ok": false, "there": false] }; if on { wake(); return ["ok": true, "there": true] }
        let was = current(); if was != 0, was != d, !phone(was) { kept?.set(uid(was), forKey: "microphone") }
        let e = AVAudioEngine(), p = AVAudioPlayerNode(), f = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 1)!
        guard let u = e.outputNode.audioUnit, AudioUnitSetProperty(u, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &d, 4) == 0 else { throw bad("line", "the voice could not be connected") }
        e.attach(p); e.connect(p, to: e.mainMixerNode, format: f); do { try e.start() } catch { throw bad("line", "the voice could not be connected: \(error.localizedDescription)") }; p.play(); engine = e; player = p; form = f; on = true
        watch = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: e, queue: nil) { [weak self] _ in self?.queue.asyncAfter(deadline: .now() + 0.05) { guard let s = self else { return }; s.lock.lock(); s.wake(); s.lock.unlock() } }
        guard take(d) else { close(); throw bad("line", "the microphone of the Mac could not be changed") }
        if !listens { listens = true; var a = address(kAudioHardwarePropertyDefaultInputDevice); AudioObjectAddPropertyListenerBlock(system, &a, queue) { [weak self] _, _ in guard let s = self else { return }; s.lock.lock(); defer { s.lock.unlock() }; if s.on, let v = s.voice(), s.current() != v { s.take(v) } } } // headphones that come or go, or a phone that offers itself, do not take the call's microphone away
        return ["ok": true, "there": true, "was": name(was)]
    }
    func say(_ pcm: Data, _ rate: Double) throws -> [String: Any] {
        lock.lock(); defer { lock.unlock() }; guard on, let p = player, let f = form else { throw bad("line", "the line is not open") }; let n = pcm.count / 2; guard n > 0, rate >= 8000, rate <= 192_000 else { throw bad("line", "no sound") }
        let step = rate / f.sampleRate, m = max(1, Int(Double(n) / step)); guard let b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(m)) else { throw bad("line", "no room for the sound") }; b.frameLength = AVAudioFrameCount(m); let out = b.floatChannelData![0]
        pcm.withUnsafeBytes { raw in let x = raw.bindMemory(to: Int16.self); for i in 0..<m { let at = Double(i) * step, k = min(n - 1, Int(at)), t = Float(at - Double(k)); let u = Float(Int16(littleEndian: x[k])) / 32768, w = Float(Int16(littleEndian: x[min(n - 1, k + 1)])) / 32768; out[i] = u + (w - u) * t } }
        wake(); p.scheduleBuffer(b); return ["ok": true, "ms": Int(Double(m) / f.sampleRate * 1000)]
    }
    func hush() { lock.lock(); defer { lock.unlock() }; if let p = player { p.stop(); p.play() } }
    func close() {
        lock.lock(); defer { lock.unlock() }; let was = on; on = false; if let w = watch { NotificationCenter.default.removeObserver(w); watch = nil }; player?.stop(); engine?.stop(); player = nil; engine = nil
        if was || uid(current()) == VOICE_UID, uid(current()) == VOICE_UID || phone(current()), let u = usual() { take(u) }
    }
}

func lineFor(_ req: [String: Any]) throws -> [String: Any] {
    switch req["do"] as? String ?? "" {
    case "state": return Line.one.state(pid_t((req["pid"] as? NSNumber)?.int32Value ?? 0))
    case "open": atexit { Line.one.close() }; return try Line.one.open()
    case "say": guard let s = req["pcm"] as? String, let d = Data(base64Encoded: s) else { throw bad("line", "no sound") }; return try Line.one.say(d, (req["rate"] as? NSNumber)?.doubleValue ?? 0)
    case "hush": Line.one.hush(); return ["ok": true]
    case "close": Line.one.close(); return ["ok": true]
    default: throw bad("line", "do: state, open, say, hush or close") }
}
