#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../LearningTrackerCompanion/Sources"
sdk="$(xcrun --sdk iphonesimulator --show-sdk-path)"
out="$(mktemp -d)"
target="$(uname -m)-apple-ios16.0-simulator"
xcrun swiftc -swift-version 5 -parse-as-library -sdk "$sdk" -target "$target" \
  LearningTrackerCompanionApp.swift Network/PhoneApiClient.swift \
  Services/ScreenTimeMonitorService.swift Views/Screens.swift -o "$out/LearningTracker"
xcrun swiftc -swift-version 5 -parse-as-library -application-extension -sdk "$sdk" \
  -target "$target" -emit-library Services/DeviceActivityMonitorExtension.swift \
  -o "$out/Monitor.dylib"
echo "Compiled and linked simulator app and extension code in $out"
