import SwiftUI
import FamilyControls

struct ContentView: View {
    @EnvironmentObject var monitorService: ScreenTimeMonitorService
    @EnvironmentObject var apiClient: PhoneApiClient
    @State private var showingPicker = false
    @State private var pairingCodeInput = ""

    @State private var pairing = false
    @State private var pairingFailed = false

    var body: some View {
        NavigationView {
            ZStack {
                Color(red: 0.04, green: 0.06, blue: 0.09).ignoresSafeArea()

                ScrollView {
                    VStack(spacing: 24) {
                        // Header Brand
                        HStack(spacing: 12) {
                            Image(systemName: "bolt.fill")
                                .font(.system(size: 20))
                                .foregroundColor(.white)
                                .padding(10)
                                .background(Color.blue)
                                .clipShape(RoundedRectangle(cornerRadius: 12))

                            VStack(alignment: .leading) {
                                Text("Learning Tracker")
                                    .font(.headline)
                                    .fontWeight(.bold)
                                    .foregroundColor(.white)
                                Text("iOS Companion")
                                    .font(.caption)
                                    .foregroundColor(.gray)
                            }
                            Spacer()
                        }
                        .padding(.horizontal)

                        Group {
                            if apiClient.isPaired {
                                Button("Disconnect this phone locally") { apiClient.disconnect() }
                            } else {
                                VStack(alignment: .leading, spacing: 10) {
                                    Text("Pair with your learning dashboard to share focus summaries.")
                                    SecureField("Pairing code", text: $pairingCodeInput)
                                        .textFieldStyle(.roundedBorder)
                                        .textInputAutocapitalization(.never)
                                        .autocorrectionDisabled()
                                    Button(pairing ? "Connecting..." : "Pair this phone") {
                                        pairing = true
                                        pairingFailed = false
                                        let code = pairingCodeInput.trimmingCharacters(in: .whitespacesAndNewlines)
                                        pairingCodeInput = ""
                                        Task {
                                            defer { pairing = false }
                                            pairingFailed = (try? await apiClient.completePairing(pairingCode: code, deviceName: "iPhone")) != true
                                        }
                                    }
                                    .disabled(pairing || pairingCodeInput.isEmpty)
                                    if pairingFailed { Text("Could not pair. Check your connection and try a new code.") }
                                }
                            }
                        }
                        .padding(.horizontal)
                        .foregroundColor(.white)
                        .preferredColorScheme(.dark)

                        if !monitorService.isAuthorized {
                            // Authorization Required Card
                            VStack(alignment: .leading, spacing: 12) {
                                Label("Screen Time Permission Required", systemImage: "shield.lefthalf.filled")
                                    .font(.subheadline)
                                    .fontWeight(.semibold)
                                    .foregroundColor(.orange)

                                Text("Learning Tracker uses Apple's Screen Time framework to shield distracting apps during active focus sessions. Your browsing history is never recorded.")
                                    .font(.caption)
                                    .foregroundColor(.gray)

                                Button(action: {
                                    Task {
                                        await monitorService.requestAuthorization()
                                    }
                                }) {
                                    Text("Authorize Screen Time")
                                        .fontWeight(.bold)
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 12)
                                        .background(Color.blue)
                                        .foregroundColor(.white)
                                        .clipShape(RoundedRectangle(cornerRadius: 14))
                                }
                            }
                            .padding()
                            .background(Color(white: 0.1))
                            .clipShape(RoundedRectangle(cornerRadius: 20))
                            .padding(.horizontal)
                        }

                        // App Selection Picker Card
                        VStack(alignment: .leading, spacing: 12) {
                            Text("Monitored Distraction Apps")
                                .font(.subheadline)
                                .fontWeight(.semibold)
                                .foregroundColor(.white)

                            Text("Select apps to shield while focus mode is active on your workstation.")
                                .font(.caption)
                                .foregroundColor(.gray)

                            Button(action: { showingPicker = true }) {
                                HStack {
                                    Image(systemName: "app.badge.checkmark")
                                    Text("Choose Apps & Web Categories")
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                }
                                .font(.subheadline)
                                .padding()
                                .background(Color(white: 0.12))
                                .foregroundColor(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 14))
                            }
                            .familyActivityPicker(isPresented: $showingPicker, selection: $monitorService.activitySelection)
                        }
                        .padding()
                        .background(Color(white: 0.08))
                        .clipShape(RoundedRectangle(cornerRadius: 20))
                        .padding(.horizontal)

                        // Active Shield Status Card
                        HStack {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Shield Status")
                                    .font(.caption)
                                    .foregroundColor(.gray)
                                Text(monitorService.isShieldActive ? "Shields Active (Focused)" : "Idle (Standby)")
                                    .font(.headline)
                                    .foregroundColor(monitorService.isShieldActive ? .green : .white)
                            }
                            Spacer()
                            Circle()
                                .fill(monitorService.isShieldActive ? Color.green : Color.gray)
                                .frame(width: 12, height: 12)
                        }
                        .padding()
                        .background(Color(white: 0.08))
                        .clipShape(RoundedRectangle(cornerRadius: 20))
                        .padding(.horizontal)

                        Spacer()
                    }
                    .padding(.top)
                }
            }
            .navigationBarHidden(true)
        }
    }
}
