import Foundation
import FamilyControls
import DeviceActivity
import ManagedSettings
import Combine

/// Manages Screen Time authorization, app shielding, and session activity tracking on iOS.
@MainActor
final class ScreenTimeMonitorService: ObservableObject {
    static let shared = ScreenTimeMonitorService()

    @Published var isAuthorized: Bool = false
    @Published var authorizationError: String?
    @Published var activitySelection = FamilyActivitySelection()
    @Published var isShieldActive: Bool = false
    @Published var thresholdBreachCount: Int = 0

    private let store = ManagedSettingsStore()
    private let activityCenter = DeviceActivityCenter()
    private let activityName = DeviceActivityName("com.learningtracker.companion.focus")

    private init() {
        // Load saved selection from UserDefaults if available
    }

    /// Requests individual self-monitoring authorization (iOS 16+)
    func requestAuthorization() async {
        do {
            try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            self.isAuthorized = true
            self.authorizationError = nil
        } catch {
            self.isAuthorized = false
            self.authorizationError = error.localizedDescription
        }
    }

    /// Checks active authorization status
    func checkAuthorizationStatus() async {
        let status = AuthorizationCenter.shared.authorizationStatus
        self.isAuthorized = (status == .approved)
    }

    /// Engages native distraction shields and starts DeviceActivity schedule
    func startFocusSession(durationMinutes: Int) {
        guard isAuthorized, durationMinutes > 0, durationMinutes < 1440 else { return }

        // 1. Apply ManagedSettings shields to selected distracting apps & web domains
        store.shield.applications = activitySelection.applicationTokens.isEmpty ? nil : activitySelection.applicationTokens
        store.shield.webDomains = activitySelection.webDomainTokens.isEmpty ? nil : activitySelection.webDomainTokens
        self.isShieldActive = true

        // 2. Schedule DeviceActivity window matching focus block
        let now = Date()
        let end = Calendar.current.date(byAdding: .minute, value: durationMinutes, to: now) ?? now.addingTimeInterval(TimeInterval(durationMinutes * 60))

        let startComponents = Calendar.current.dateComponents([.hour, .minute, .second], from: now)
        let endComponents = Calendar.current.dateComponents([.hour, .minute, .second], from: end)

        let schedule = DeviceActivitySchedule(
            intervalStart: startComponents,
            intervalEnd: endComponents,
            repeats: false
        )

        // Register 1-minute threshold breach event for distraction monitoring
        let thresholdEvent = DeviceActivityEvent(
            applications: activitySelection.applicationTokens,
            categories: activitySelection.categoryTokens,
            webDomains: activitySelection.webDomainTokens,
            threshold: DateComponents(minute: 1)
        )

        do {
            try activityCenter.startMonitoring(
                activityName,
                during: schedule,
                events: [DeviceActivityEvent.Name("distraction_threshold"): thresholdEvent]
            )
        } catch {
            endFocusSession()
            authorizationError = "Could not schedule this session. App restrictions have been removed."
        }
    }

    /// Releases shields and halts monitoring
    func endFocusSession() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        self.isShieldActive = false
        activityCenter.stopMonitoring([activityName])
    }
}
