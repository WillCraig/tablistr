import SwiftUI

@main
struct TabListrApp: App {
    @StateObject private var extensionState = ExtensionState()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        Window("TabListr", id: "main") {
            ContentView()
                .environmentObject(extensionState)
                .task {
                    await extensionState.refresh()
                }
                .onChange(of: scenePhase) { _, newPhase in
                    guard newPhase == .active else { return }
                    Task {
                        await extensionState.refresh()
                    }
                }
        }
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentSize)
        .defaultPosition(.center)
    }
}
