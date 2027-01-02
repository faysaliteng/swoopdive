import SwiftUI
import SwoopCore

@main struct SwoopDiveApp: App {
    @State private var model = Model.shared
    init() {
        #if DEBUG
        Beat.start()
        #endif
    }
    var body: some Scene { WindowGroup { Group { if !model.settings.started { StartView() } else if !model.settings.asked { DoorsView() } else { TalkView() } }.environment(model).tint(Ink.sea).preferredColorScheme(.dark).onOpenURL { Front.shared.came($0) } } }
}

/** The first page asks only for the name. */
struct StartView: View {
    @Environment(Model.self) private var model; @State private var name = ""; @State private var wrong: String?; @FocusState private var typing: Bool
    var body: some View {
        ZStack { Ground()
            VStack(spacing: 26) {
                Sign(size: 104).shadow(color: Ink.ring.opacity(0.5), radius: 30)
                Text("Hello. What do you want to call me?").font(.title2.weight(.semibold)).foregroundStyle(Ink.ink).multilineTextAlignment(.center)
                TextField("", text: $name, prompt: Text("SwoopDive").foregroundStyle(Ink.soft.opacity(0.7))).font(.title3).foregroundStyle(Ink.ink).multilineTextAlignment(.center).textInputAutocapitalization(.words).autocorrectionDisabled().submitLabel(.go).focused($typing).padding(.horizontal, 18).frame(minHeight: 54).pane(27, fill: Ink.field).accessibilityIdentifier("name").accessibilityLabel("Name").onSubmit(go).onChange(of: name) { wrong = nil; if name.count > 24 { name = String(name.prefix(24)) } }
                if let w = wrong { Text(w).font(.subheadline).foregroundStyle(Ink.ask).multilineTextAlignment(.center).accessibilityIdentifier("wrong-name") }
                Button("Start", action: go).buttonStyle(Go()).accessibilityIdentifier("start")
            }.padding(28).frame(maxWidth: 460)
        }
    }
    private func go() { withAnimation { wrong = model.start(name: name) } }
}
