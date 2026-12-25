import DeviceActivity
import ManagedSettings
import Foundation

/// System extension invoked by iOS daemons when DeviceActivity thresholds or intervals fire.
/// Runs in a sandboxed extension process outside the main app.
class FocusDeviceActivityMonitor: DeviceActivityMonitor {
    let store = ManagedSettingsStore()

    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        // Log interval initiation to shared App Group container
        saveSessionEvent(type: "INTERVAL_START", timestamp: Date())
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        // Release shields automatically if session finished
        store.shield.applications = nil
        store.shield.webDomains = nil
        saveSessionEvent(type: "INTERVAL_END", timestamp: Date())
    }

    override func eventDidReachThreshold(for event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
        super.eventDidReachThreshold(for: event, activity: activity)
        // Record distraction threshold breach (e.g. 1 min spent inside shielded app)
        incrementDistractionCount()
        saveSessionEvent(type: "THRESHOLD_BREACH", timestamp: Date())
    }

    private func saveSessionEvent(type: String, timestamp: Date) {
        let defaults = UserDefaults(suiteName: "group.com.learningtracker.companion")
        var events = defaults?.array(forKey: "focus_events") as? [[String: Any]] ?? []
        events.append(["type": type, "timestamp": timestamp.timeIntervalSince1970])
        defaults?.set(events, forKey: "focus_events")
    }

    private func incrementDistractionCount() {
        let defaults = UserDefaults(suiteName: "group.com.learningtracker.companion")
        let count = defaults?.integer(forKey: "distraction_count") ?? 0
        defaults?.set(count + 1, forKey: "distraction_count")
    }
}
