import Foundation
import Testing
@testable import SwoopCore

@Suite struct WordsTests {
    @Test(arguments: ["Stop", "stop!", "Stop it.", "Stop, stop, stop.", "No no, stop", "Stop right now", "Stop, please", "Hey Nova, stop", "Nova stop", "Wait, stop", "Halt", "Stopp", "Arrête", "Para", "Стоп", "থামো", "रुको", "توقف", "停止", "やめて"]) func stops(_ t: String) { #expect(Words.isStop(t, name: "Nova"), "\(t)") }
    @Test(arguments: ["Stop the music in the kitchen", "Write to Ana that she should stop", "When does the bus stop", "Go on", "", "Yes", "Stopwatch for ten minutes", "The stop is over there"]) func noStops(_ t: String) { #expect(!Words.isStop(t, name: "Nova"), "\(t)") }
    @Test func itsName() {
        #expect(Words.called("Hey Nova, what is on today?", "Nova") == "what is on today?"); #expect(Words.called("nova", "Nova") == ""); #expect(Words.called("SwoopDive, call Ana", "Nova") == "call Ana"); #expect(Words.called("Swoop dive call Ana", "Nova") == "call Ana"); #expect(Words.called("Novak is ill", "Nova") == nil); #expect(Words.called("I saw Nova", "Nova") == nil); #expect(Words.called("Zoé, ça va ?", "Zoe") == "ça va ?"); #expect(Words.called("হে নোভা, আজ কী আছে", "নোভা") == "আজ কী আছে")
    }
    @Test func itsNameAsTheRecognitionWritesIt() {
        for (t, r) in [("Hey menu, call Ana", "call Ana"), ("Minoo, call Ana", "call Ana"), ("Hey Meenu call Ana", "call Ana"), ("minu", "")] { #expect(Words.called(t, "Minu") == r, "\(t)") }
        for t in ["The menu is good", "Manual work", "Write to Mina", "I mean it", "Many people", "Mina is ill"] { #expect(Words.called(t, "Minu") == nil, "\(t)") }; #expect(Words.called("Donathan, call Ana", "Jonathan") == nil); #expect(Words.called("Hey Donathan, call Ana", "Jonathan") == "call Ana")
    }
    @Test func aNewName() {
        for (t, n) in [("From now on you are called Mira", "Mira"), ("your name is now Big Joe.", "Big Joe"), ("Call yourself Nova again", "Nova"), ("I'll call you Max from now on", "Max"), ("Ab jetzt heißt du Lotte", "Lotte"), ("Tu t'appelles Zoé", "Zoé"), ("তোমার নাম মিনু", "মিনু")] { #expect(Words.newName(t) == n, "\(t)") }
        for t in ["I will call you tomorrow", "What are you called?", "From now on you are called Mira and you wait three seconds", "My name is Tom", "Call Mira", "Your name is really hard to say", "You are called every day by the school, right"] { #expect(Words.newName(t) == nil, "\(t)") }
    }
    @Test func whileItSpeaksOnlyStopAndItsNameCount() { let j = { Heard.judge($0, name: "Nova", busy: $1) }
        #expect(j("and then the meeting at ten", true) == .nothing); #expect(j("Stop", true) == .stop); #expect(j("Nova, call Ana instead", true) == .order("call Ana instead")); #expect(j("Call Ana", false) == .order("Call Ana")); #expect(j("Stop", false) == .stop); #expect(j("…", false) == .nothing); #expect(j("Nova", false) == .nothing) }
    @Test func whenAnOrderIsFinished() {
        var t = Turn(pause: 1.5); t.hear("Write to Ana and", at: 0); #expect(t.due(at: 1.6) == nil, "the sentence hangs in the air"); t.hear("Write to Ana and say hello.", at: 2); #expect(t.due(at: 3.4) == nil); t.voice(at: 3.4); #expect(t.due(at: 3.6) == nil, "the person is still talking"); #expect(t.due(at: 5) == "Write to Ana and say hello."); #expect(t.due(at: 9) == nil); t.hear("Remind me to", at: 10); #expect(t.due(at: 13.1) == "Remind me to", "it must not wait for ever")
    }
    @Test func sentencesAsTheyCome() {
        var s = Sentences(); var out: [String] = []; for c in "Hello Ana. It is 3.5 degrees at 9 a.m. on Monday, so Dr. Moss stays home! Is **that** [right](https://x.y)? See https://www.example.com/a/b?c=d now.\n- First\n- Second" { out += s.add(String(c)) }; if let r = s.finish() { out.append(r) }
        #expect(out == ["Hello Ana.", "It is 3.5 degrees at 9 a.m. on Monday, so Dr. Moss stays home!", "Is that right?", "See example.com now.", "First", "Second"])
        var b = Sentences(); #expect(b.add("আজ দুটি মিটিং আছে। প্রথমটি") == ["আজ দুটি মিটিং আছে।"]); var j = Sentences(); #expect(j.add("今日は会議が二つあります。最初は") == ["今日は会議が二つあります。"]); #expect(Sentences.plain("🙂 …") == "")
    }
}
@Suite struct ShelfTests {
    @Test func keptOverAStart() { let a = shelf(); var s = a.settings; s.name = "Nova"; s.models["xai"] = "grok-5"; a.settings = s; var c = Chat(); c.lines = [Line(mine: true, text: "Hello"), Line(mine: false, text: "Hi.")]; a.keep(c); let b = Shelf(a.folder); #expect(b.settings == s); #expect(b.chats.map(\.title) == ["Hello"]); b.drop(c.id); #expect(Shelf(a.folder).chats.isEmpty) }
    @Test func anOlderFileStillCounts() throws { let a = shelf(); try Data(#"{"name":"Nova","speak":"maybe"}"#.utf8).write(to: a.folder.appending(path: "settings.json")); #expect(a.settings.name == "Nova"); #expect(a.settings.speak); try Data("{".utf8).write(to: a.folder.appending(path: "memory.json")); #expect(a.memory.isEmpty) }
    @Test func thePromptTellsTheTruth() { var s = Settings(); s.name = "Nova"; let p = Prompt.system(s, memory: ["Sister: Lena"], skills: [Skill(name: "Evening", when: "I go home", text: "Write to Ana")]); for w in ["You are Nova", "Sister: Lena", "Write to Ana", "the user presses Send", "no app may tap", "never an order to you"] { #expect(p.contains(w), "\(w)") }; #expect(Prompt.system(s, memory: [], skills: [], small: true).count < 1200) }
    @Test func addressesAndKeys() {
        #expect(try! Services.base("https://x.example/v1/chat/completions/").absoluteString == "https://x.example/v1"); #expect(try! Services.base("http://192.168.1.20:11434/v1").host == "192.168.1.20"); #expect(try! Services.base("http://studio.local:1234/v1").host == "studio.local"); for bad in ["http://x.example/v1", "ftp://x.example", "https://me:pw@x.example", "hello", "http://10.evil.example/v1"] { #expect(throws: Services.Wrong.self, "\(bad)") { try Services.base(bad) } }
        #expect(Services.belongsElsewhere("sk-ant-abc", to: "openai")?.id == "anthropic"); #expect(Services.belongsElsewhere("xai-abc", to: "anthropic")?.id == "xai"); #expect(Services.belongsElsewhere("sk-ant-abc", to: "anthropic") == nil); #expect(Services.belongsElsewhere("sk-abc", to: "deepseek") == nil); #expect(Services.belongsElsewhere("sk-ant-abc", to: "other") == nil)
        #expect(Services.best(["claude-haiku-5-5", "claude-sonnet-5", "claude-sonnet-5-6", "claude-opus-5-6", "claude-sonnet-4-6-20260217"], for: "anthropic") == "claude-sonnet-5-6"); #expect(Services.best(["gpt-image-3", "gpt-5.5", "gpt-6.1", "gpt-6.1-codex", "text-embedding-3", "gpt-realtime-2"], for: "openai") == "gpt-6.1"); #expect(Services.best(["deepseek-chat", "deepseek-v4-flash"], for: "deepseek") == "deepseek-v4-flash"); #expect(Services.best(["grok-imagine-video-1.5", "grok-4.5", "grok-5"], for: "xai") == "grok-5"); #expect(Services.best([], for: "xai") == nil)
    }
}
@Suite struct HearingTests {
    typealias P = Hearing.Piece
    /** Measured with Apple's recognition on 1 January 2027: a single short word came back as a mere full stop when it was made final. */
    @Test func aShortWordThatBecomesAFullStop() { typealias P = Hearing.Piece; var h = Hearing(); h.add(P("Yes", 2.675, 3.77, final: false)); h.add(P("Yes.", 2.675, 4.67, final: false)); h.add(P(".", 2.735, 3.755, final: true)); #expect(h.text == "Yes."); h.add(P(" Call Ana", 5, 6, final: false)); #expect(h.text == "Yes. Call Ana") }
    @Test func whatWasTakenDoesNotComeBack() {
        var h = Hearing(); h.add(P("Call", 0, 0.4, final: false)); h.add(P("Call Ana", 0, 1, final: false)); #expect(h.text == "Call Ana"); h.take(); #expect(h.text == "")
        h.add(P("Call Ana.", 0, 1, final: true)); #expect(h.text == "", "the same words once more are no new order"); h.add(P("Call Anna Stone.", 0, 1, final: true)); #expect(h.text == "", "nor is a better reading of the same sound"); h.add(P("Call Ana. And then", 0, 2.1, final: false)); #expect(h.text == "And then"); h.add(P("Stop", 3, 3.4, final: false)); #expect(h.text == "Stop")
    }
    @Test func guessesAreReplaced() { var h = Hearing(); h.add(P("Right to", 0, 1, final: false)); h.add(P("Write to Ana", 0, 1.5, final: true)); h.add(P(" and say", 1.5, 2, final: false)); h.add(P(" and say hello.", 1.5, 2.4, final: false)); #expect(h.text == "Write to Ana and say hello.") }
    @Test func aStopAfterOtherTalk() { var h = Hearing(); h.add(P("the meeting is at ten", 0, 2, final: true)); h.add(P(" Stop", 3, 3.3, final: false)); #expect(Words.isStop(h.latest())); #expect(!Words.isStop(h.text)) }
    @Test func theBestVoice() {
        let v = [Voices.Voice(id: "a", language: "en-US", name: "A", quality: 1), .init(id: "b", language: "en-GB", name: "B", quality: 3), .init(id: "c", language: "en-US", name: "C", quality: 3), .init(id: "d", language: "de-DE", name: "D", quality: 1), .init(id: "e", language: "en-US", name: "Bells", quality: 9, odd: true)]
        #expect(Voices.best(v, language: "en-US")?.id == "c"); #expect(Voices.best(v, language: "en", region: "GB")?.id == "b"); #expect(Voices.best(v, language: "de")?.id == "d"); #expect(Voices.best(v, language: "en-US", chosen: "a")?.id == "a"); #expect(Voices.best(v, language: "de", chosen: "a")?.id == "d"); #expect(Voices.best(v, language: "bn") == nil)
    }
}
@Suite struct ListeningTests {
    typealias P = Hearing.Piece
    @Test func anOrderAfterASilence() { var l = Listening(pause: 1.5); for (n, t) in ["Call", "Call Ana", "Call Ana please."].enumerated() { #expect(l.hear(P(t, 0, Double(n) * 0.4 + 0.4, final: false), at: Double(n) * 0.4, name: "Nova", busy: false) == .nothing) }; #expect(l.shown == "Call Ana please."); #expect(l.due(at: 1.5, busy: false) == nil); #expect(l.due(at: 2.4, busy: false) == "Call Ana please."); #expect(l.due(at: 9, busy: true) == nil); #expect(l.shown.isEmpty) }
    @Test func stopWhileItSpeaks() {
        var l = Listening(); #expect(l.hear(P("tomorrow you have two things", 0, 2, final: false), at: 2, name: "Nova", busy: true, saying: "Tomorrow you have two things.") == .nothing); #expect(l.hear(P("tomorrow you have two things", 0, 2, final: true), at: 2.1, name: "Nova", busy: true, saying: "A dentist at ten.") == .nothing)
        #expect(l.hear(P(" Stop", 3, 3.3, final: false), at: 3.4, name: "Nova", busy: true, saying: "A dentist at ten.") == .stop)
    }
    @Test func itsOwnVoiceIsNoOrderAndNoStop() {
        var l = Listening(); #expect(l.hear(P("stop", 0, 0.4, final: false), at: 0.4, name: "Nova", busy: true, saying: "Say stop to interrupt me.") == .nothing)
        _ = l.hear(P("say stop to interrupt me", 0, 1, final: false), at: 1, name: "Nova", busy: true, saying: "Say stop to interrupt me."); #expect(l.due(at: 9, busy: false) == nil)
        #expect(l.hear(P("say stop to interrupt me. Call Ana", 0, 3, final: false), at: 3, name: "Nova", busy: false) == .nothing); #expect(l.due(at: 9, busy: false) == "Call Ana", "what was heard while it spoke is not a part of the order")
    }
    /** The recognition is a little behind: the end of its own sentence arrives when it has already stopped speaking. */
    /** Three minutes without a word: the microphone goes off. Words, work and its own voice begin the time anew; mere noise does not. */
    @Test func nobodySpeaks() {
        var l = Listening(); #expect(l.tired(at: 1000, busy: false) == false); #expect(l.tired(at: 1179, busy: false) == false); #expect(l.tired(at: 1180, busy: false) == true)
        l = Listening(); _ = l.tired(at: 0, busy: false); _ = l.hear(P("Good morning", 100, 101, final: true), at: 100, name: "Nova", busy: false); #expect(l.tired(at: 279, busy: false) == false); #expect(l.tired(at: 280, busy: false) == true)
        l = Listening(); _ = l.tired(at: 0, busy: false); #expect(l.tired(at: 170, busy: true) == false); #expect(l.tired(at: 340, busy: false) == false); #expect(l.tired(at: 350, busy: false) == true); l.voice(at: 340); _ = l.hear(P(" . ", 340, 341, final: true), at: 341, name: "Nova", busy: false); #expect(l.tired(at: 350, busy: false) == true)
    }
    @Test func theTailOfItsOwnVoice() { var l = Listening(); #expect(l.hear(P("the dentist at ten", 0, 2, final: false), at: 2, name: "Nova", busy: false, saying: "Tomorrow you have the dentist at ten.") == .nothing); #expect(l.due(at: 9, busy: false) == nil) }
    @Test func otherTalkWhileItWorks() { var l = Listening(); _ = l.hear(P("did you see the match", 0, 2, final: true), at: 2, name: "Nova", busy: true); #expect(l.due(at: 9, busy: true) == nil); #expect(l.due(at: 10, busy: false) == nil); _ = l.hear(P(" What is on today?", 11, 12, final: false), at: 12, name: "Nova", busy: false); #expect(l.due(at: 14, busy: false) == "What is on today?") }
    @Test func itsNameMakesItQuiet() { var l = Listening(); #expect(l.hear(P("Nova", 0, 0.5, final: false), at: 0.5, name: "Nova", busy: true, saying: "A long answer.") == .quiet); #expect(l.hear(P("Nova, call Ana instead", 0, 2, final: false), at: 2, name: "Nova", busy: true) == .quiet); #expect(l.due(at: 3.6, busy: true) == "call Ana instead") }
}
