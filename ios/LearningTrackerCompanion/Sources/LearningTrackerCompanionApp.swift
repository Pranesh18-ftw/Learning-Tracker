import SwiftUI
import FamilyControls

@main
struct LearningTrackerCompanionApp: App {
    @StateObject private var monitorService = ScreenTimeMonitorService.shared
    @StateObject private var apiClient = PhoneApiClient.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(monitorService)
                .environmentObject(apiClient)
                .task {
                    // Check authorization on launch
                    await monitorService.checkAuthorizationStatus()
                }
        }
    }
}
