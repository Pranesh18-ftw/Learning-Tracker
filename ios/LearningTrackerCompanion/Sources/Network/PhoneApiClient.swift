import Foundation
import Combine
import Security

private final class RejectRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// Authenticated API client integrating iOS companion with existing Learning Tracker backend.
@MainActor
final class PhoneApiClient: ObservableObject {
    static let shared = PhoneApiClient()

    @Published var isPaired: Bool = false
    @Published var deviceId: String?
    @Published var activeSession: FocusSessionInfo?

    private let baseUrl: URL = URL(string: "https://learningtracker001.netlify.app")!
    private let session = URLSession(configuration: .ephemeral, delegate: RejectRedirects(), delegateQueue: nil)
    private struct Credential: Codable {
        let deviceId: String
        let token: String
    }
    private var credential: Credential?
    private let key: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.learningtracker.companion",
        kSecAttrAccount as String: "phone-api"
    ]

    struct FocusSessionInfo: Codable {
        let sessionId: String
        let startedAt: Double
        let intendedDurationSeconds: Int
        let taskName: String
        let subjectName: String
    }

    struct TelemetrySummaryPayload: Codable {
        let schemaVersion: String
        let summaryId: String
        let sessionId: String
        let consentVersion: String
        let platform: String
        let monitoringGranularity: String
        let observedWindow: ObservedWindow
        let activitySummary: ActivitySummary
    }

    struct ObservedWindow: Codable {
        let startedAt: Double
        let endedAt: Double
    }

    struct ActivitySummary: Codable {
        let intendedSeconds: Int
        let observedSeconds: Int
        let interruptionCount: Int
        let interruptionSeconds: Int
        let distractionSeconds: Int
        let referenceSeconds: Int
    }

    private init() {
        var query = key
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        if SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
           let data = result as? Data,
           let saved = try? JSONDecoder().decode(Credential.self, from: data),
           !saved.token.isEmpty, !saved.deviceId.isEmpty {
            credential = saved
            deviceId = saved.deviceId
            isPaired = true
        }
        UserDefaults.standard.removeObject(forKey: "lt_device_id")
    }

    func disconnect() {
        let status = SecItemDelete(key as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { return }
        credential = nil
        deviceId = nil
        activeSession = nil
        isPaired = false
    }

    /// Redeems pairing challenge code scanned from Web workstation QR Code
    func completePairing(pairingCode: String, deviceName: String) async throws -> Bool {
        let url = baseUrl.appendingPathComponent("/api/v1/phone/pair/complete")
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let devId = "dev_ios_\(UUID().uuidString.prefix(8).lowercased())"
        let body: [String: Any] = [
            "pairingCode": pairingCode,
            "deviceId": devId,
            "deviceName": deviceName,
            "protocolVersion": "1.0.0",
            "platform": "IOS",
            "consent": ["consentVersion": "1.0.0"]
        ]

        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await session.data(for: request)

        guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
            return false
        }

        if let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
           json["success"] as? Bool == true, json["deviceId"] as? String == devId,
           let token = json["deviceToken"] as? String, !token.isEmpty {
            let saved = Credential(deviceId: devId, token: token)
            var item = key
            item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            item[kSecValueData as String] = try JSONEncoder().encode(saved)
            guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { return false }
            credential = saved
            deviceId = devId
            isPaired = true
            return true
        }

        return false
    }

    /// Uploads normalized focus session telemetry summary
    func uploadTelemetrySummary(summary: TelemetrySummaryPayload) async throws -> Bool {
        let url = baseUrl.appendingPathComponent("/api/v1/phone/telemetry-summaries")
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")

        guard let saved = credential else { return false }
        request.setValue("Bearer \(saved.token)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONEncoder().encode(summary)
        let (_, response) = try await session.data(for: request)

        guard let httpResponse = response as? HTTPURLResponse else { return false }
        if httpResponse.statusCode == 401 && credential?.deviceId == saved.deviceId { disconnect() }
        return (httpResponse.statusCode == 200 || httpResponse.statusCode == 201)
    }
}
