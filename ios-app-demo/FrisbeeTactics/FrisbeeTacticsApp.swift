import SwiftUI

@main
struct FrisbeeTacticsApp: App {
    @StateObject private var viewModel = TacticsViewModel()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(viewModel)
        }
    }
}
