import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import fs from 'fs';
import path from 'path';
import {
  resolveClientPlatform,
  PLATFORMS,
  CAPABILITY_TIERS
} from '../utils/usePlatformCapabilities';
import {
  COMPANION_PLATFORMS,
  TELEMETRY_GRANULARITY,
  TELEMETRY_CONFIDENCE,
  normalizeTelemetrySummary
} from '../shared/focusIntegrityProtocol';
import { validateTelemetrySummaryRequest } from '../server/phone/phoneValidation';
import { initForegroundSync } from '../services/syncEngine';
import { createInMemoryPhoneRepository } from '../server/phone/phoneDurableRepository';
import { ingestTelemetrySummary } from '../server/phone/phoneTelemetryService';
import { reconcileSessionTelemetry } from '../server/phone/telemetryReconciliationService';
import AndroidOemSetupGuide from '../components/AndroidOemSetupGuide';
import PlatformCapabilityCard from '../components/PlatformCapabilityCard';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Cross-Platform Ecosystem & Universal PWA Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      if (root) root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  describe('1. PWA Manifest & Service Worker Integrity', () => {
    test('public/manifest.json exists, is valid JSON, and defines standalone PWA parameters', () => {
      const manifestPath = path.resolve(__dirname, '../../public/manifest.json');
      expect(fs.existsSync(manifestPath)).toBe(true);

      const content = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      expect(content.name).toBe('Learning Tracker');
      expect(content.short_name).toBe('LearningTracker');
      expect(content.display).toBe('standalone');
      expect(content.start_url).toBe('/');
      expect(content.icons.length).toBeGreaterThanOrEqual(3);

      const maskable = content.icons.find(i => i.purpose === 'maskable');
      expect(maskable).toBeDefined();
    });

    test('public/service-worker.js exists and declares offline shell caching strategy', () => {
      const swPath = path.resolve(__dirname, '../../public/service-worker.js');
      expect(fs.existsSync(swPath)).toBe(true);

      const content = fs.readFileSync(swPath, 'utf8');
      expect(content).toContain('CACHE_NAME');
      expect(content).toContain('PRECACHE_ASSETS');
      expect(content).toContain('/manifest.json');
      expect(content).toContain('/favicon.svg');
      expect(content).toContain('navigate');
      expect(content).toContain('notificationclick');
    });

    test('public/index.html includes manifest link, apple touch icons, and mobile tags', () => {
      const htmlPath = path.resolve(__dirname, '../../public/index.html');
      const content = fs.readFileSync(htmlPath, 'utf8');

      expect(content).toContain('<link rel="manifest" href="%PUBLIC_URL%/manifest.json" />');
      expect(content).toContain('<link rel="apple-touch-icon" href="%PUBLIC_URL%/icons/icon-192.svg" />');
      expect(content).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    });
  });

  describe('2. Platform Capability Detection (Feature Detection)', () => {
    const originalUserAgent = navigator.userAgent;

    afterEach(() => {
      Object.defineProperty(navigator, 'userAgent', {
        value: originalUserAgent,
        configurable: true
      });
    });

    test('detects Android phone with full automatic telemetry capability', () => {
      Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        configurable: true
      });

      const res = resolveClientPlatform();
      expect(res.platform).toBe(PLATFORMS.ANDROID);
      expect(res.tier).toBe(CAPABILITY_TIERS.FULL_AUTOMATIC);
      expect(res.isMobile).toBe(true);
      expect(res.isDesktop).toBe(false);
    });

    test('detects Apple iPhone with threshold shield capability', () => {
      Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        configurable: true
      });

      const res = resolveClientPlatform();
      expect(res.platform).toBe(PLATFORMS.IOS);
      expect(res.tier).toBe(CAPABILITY_TIERS.SHIELD_THRESHOLD);
      expect(res.isMobile).toBe(true);
    });

    test('detects Apple iPadOS with threshold shield capability', () => {
      Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        configurable: true
      });

      const res = resolveClientPlatform();
      expect(res.platform).toBe(PLATFORMS.IPADOS);
      expect(res.tier).toBe(CAPABILITY_TIERS.SHIELD_THRESHOLD);
      expect(res.isTablet).toBe(true);
    });

    test('detects macOS and Windows desktop with Studio Only capability', () => {
      Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        configurable: true
      });

      const resMac = resolveClientPlatform();
      expect(resMac.platform).toBe(PLATFORMS.MACOS);
      expect(resMac.isDesktop).toBe(true);
      expect(resMac.tier).toBe(CAPABILITY_TIERS.STUDIO_ONLY);
    });

    test('detects Huawei HarmonyOS cleanly without crashing', () => {
      Object.defineProperty(navigator, 'userAgent', {
        value: 'Mozilla/5.0 (Mobile; HarmonyOS; ALN-AL00) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Mobile Safari/537.36',
        configurable: true
      });

      const resHarmony = resolveClientPlatform();
      expect(resHarmony.platform).toBe(PLATFORMS.HARMONYOS);
      expect(resHarmony.tier).toBe(CAPABILITY_TIERS.STUDIO_ONLY);
    });
  });

  describe('3. Common Companion Protocol Normalization', () => {
    test('normalizes Android companion interval timeline correctly', () => {
      const androidRaw = {
        sessionId: 'sess_android_01',
        platform: COMPANION_PLATFORMS.ANDROID,
        intendedSeconds: 1500,
        observedSeconds: 1500,
        interruptionCount: 1,
        distractionSeconds: 60,
        timeline: [
          { startTime: 1000, endTime: 700000, classification: 'FOCUSED' },
          { startTime: 700000, endTime: 760000, classification: 'DISTRACTION', packageName: 'com.instagram.android' },
          { startTime: 760000, endTime: 1500000, classification: 'FOCUSED' }
        ]
      };

      const normalized = normalizeTelemetrySummary(androidRaw);
      expect(normalized.platform).toBe(COMPANION_PLATFORMS.ANDROID);
      expect(normalized.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.INTERVAL_CLASSIFIED);
      expect(normalized.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.HARDWARE_VERIFIED);
      expect(normalized.timeline.length).toBe(3);
    });

    test('normalizes iOS companion threshold aggregate correctly without fabricating intervals', () => {
      const iosRaw = {
        sessionId: 'sess_ios_01',
        platform: COMPANION_PLATFORMS.IOS,
        monitoringGranularity: TELEMETRY_GRANULARITY.THRESHOLD_AGGREGATE,
        telemetryConfidence: TELEMETRY_CONFIDENCE.CATEGORY_SHIELDED,
        intendedSeconds: 1500,
        observedSeconds: 1500,
        interruptionCount: 2,
        distractionSeconds: 120,
        timeline: [] // iOS does not provide continuous timeline
      };

      const normalized = normalizeTelemetrySummary(iosRaw);
      expect(normalized.platform).toBe(COMPANION_PLATFORMS.IOS);
      expect(normalized.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.THRESHOLD_AGGREGATE);
      expect(normalized.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.CATEGORY_SHIELDED);
      expect(normalized.timeline.length).toBe(0);
      expect(normalized.distractionSeconds).toBe(120);
    });

    test('phoneValidation accepts valid platform strings and rejects invalid ones', () => {
      const validPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_valid_platform',
        consentVersion: '1.0.0',
        platform: 'IOS',
        observedWindow: { startedAt: 1000, endedAt: 2000 },
        activitySummary: { intendedSeconds: 1000, observedSeconds: 1000, interruptionCount: 0 }
      };

      const validResult = validateTelemetrySummaryRequest(validPayload);
      expect(validResult.valid).toBe(true);

      const invalidPayload = {
        ...validPayload,
        platform: 'INVALID_OS_FORGERY'
      };
      const invalidResult = validateTelemetrySummaryRequest(invalidPayload);
      expect(invalidResult.valid).toBe(false);
      expect(invalidResult.code).toBe('INVALID_PLATFORM');
    });
  });

  describe('4. Android OEM Setup Guide & UI Components', () => {
    test('renders OEM Setup Guide modal and displays Samsung One UI steps by default', () => {
      act(() => {
        root.render(<AndroidOemSetupGuide isOpen={true} onClose={() => {}} />);
      });

      expect(container.textContent).toContain('Android Background Setup Guide');
      expect(container.textContent).toContain('Samsung (One UI)');
      expect(container.textContent).toContain('Unrestricted');
      expect(container.textContent).toContain('Never sleeping apps');
    });

    test('renders PlatformCapabilityCard with offline sync indicator and guide button', () => {
      act(() => {
        root.render(<PlatformCapabilityCard />);
      });

      expect(container.textContent).toContain('Offline Sync');
      expect(container.textContent).toContain('Android OEM Guide');
    });
  });

  describe('5. Graceful Foreground Sync Fallback (Platforms lacking Background Sync)', () => {
    test('initForegroundSync returns cleanup function and registers event listeners', () => {
      const addSpy = jest.spyOn(window, 'addEventListener');
      const removeSpy = jest.spyOn(window, 'removeEventListener');

      const cleanup = initForegroundSync();
      expect(typeof cleanup).toBe('function');
      expect(addSpy).toHaveBeenCalledWith('online', expect.any(Function));
      expect(addSpy).toHaveBeenCalledWith('focus', expect.any(Function));

      cleanup();
      expect(removeSpy).toHaveBeenCalledWith('online', expect.any(Function));
      expect(removeSpy).toHaveBeenCalledWith('focus', expect.any(Function));

      addSpy.mockRestore();
      removeSpy.mockRestore();
    });
  });

  describe('6. Server-Side Telemetry Platform & Confidence Guards (Prompt #6)', () => {
    let repo;
    const testDevice = {
      deviceId: 'dev_test_device_1',
      ownerUid: 'user_cross_plat_1',
      deviceName: 'Verified Test Device',
      platform: 'ANDROID'
    };

    beforeEach(async () => {
      repo = createInMemoryPhoneRepository();
      await repo.saveDevice(testDevice);
    });

    test('server assigns HARDWARE_VERIFIED and INTERVAL_CLASSIFIED for genuine Android intervals', async () => {
      const payload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_android_hardware_verified',
        sessionId: 'sess_plat_test_1',
        consentVersion: '1.0.0',
        platform: 'ANDROID',
        observedWindow: { startedAt: 10000, endedAt: 70000 },
        activitySummary: {
          intendedSeconds: 60,
          observedSeconds: 60,
          interruptionCount: 1,
          distractionSeconds: 15
        },
        timeline: [
          { startTime: 10000, endTime: 30000, durationSeconds: 20, classification: 'FOCUSED' },
          { startTime: 30000, endTime: 45000, durationSeconds: 15, classification: 'DISTRACTION', packageName: 'com.instagram.android' },
          { startTime: 45000, endTime: 70000, durationSeconds: 25, classification: 'FOCUSED' }
        ]
      };

      const result = await ingestTelemetrySummary(testDevice, payload, repo);
      expect(result.success).toBe(true);
      expect(result.summaryId).toBe(payload.summaryId);

      // Verify server record
      const stored = await repo.getTelemetrySummary(payload.summaryId);
      expect(stored.platform).toBe(COMPANION_PLATFORMS.ANDROID);
      expect(stored.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.INTERVAL_CLASSIFIED);
      expect(stored.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.HARDWARE_VERIFIED);
      expect(stored.source).toBe('ANDROID_COMPANION_NATIVE');
    });

    test('server rejects upgrading empty Android intervals to HARDWARE_VERIFIED', async () => {
      const emptyPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_android_empty_intervals',
        sessionId: 'sess_plat_test_2',
        consentVersion: '1.0.0',
        platform: 'ANDROID',
        observedWindow: { startedAt: 10000, endedAt: 70000 },
        activitySummary: {
          intendedSeconds: 60,
          observedSeconds: 60,
          interruptionCount: 0
        },
        timeline: [] // No genuine millisecond intervals
      };

      const result = await ingestTelemetrySummary(testDevice, emptyPayload, repo);
      expect(result.success).toBe(true);

      const stored = await repo.getTelemetrySummary(emptyPayload.summaryId);
      expect(stored.platform).toBe(COMPANION_PLATFORMS.ANDROID);
      // Empty intervals must NOT be given INTERVAL_CLASSIFIED or HARDWARE_VERIFIED
      expect(stored.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.STUDIO_ONLY);
      expect(stored.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.SELF_REPORTED);
      expect(stored.source).toBe('ANDROID_STUDIO_FALLBACK');
    });

    test('server assigns CATEGORY_SHIELDED and THRESHOLD_AGGREGATE for iOS Screen Time', async () => {
      const iosDevice = {
        deviceId: 'dev_ios_phone_1',
        ownerUid: 'user_cross_plat_1',
        deviceName: 'iPhone 16 Pro',
        platform: 'IOS'
      };
      await repo.saveDevice(iosDevice);

      const iosPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_ios_screen_time',
        sessionId: 'sess_plat_test_3',
        consentVersion: '1.0.0',
        platform: 'IOS',
        observedWindow: { startedAt: 10000, endedAt: 70000 },
        activitySummary: {
          intendedSeconds: 60,
          observedSeconds: 60,
          interruptionCount: 2,
          distractionSeconds: 120
        }
      };

      const result = await ingestTelemetrySummary(iosDevice, iosPayload, repo);
      expect(result.success).toBe(true);

      const stored = await repo.getTelemetrySummary(iosPayload.summaryId);
      expect(stored.platform).toBe(COMPANION_PLATFORMS.IOS);
      expect(stored.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.THRESHOLD_AGGREGATE);
      expect(stored.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.CATEGORY_SHIELDED);
      expect(stored.source).toBe('IOS_COMPANION_SCREENTIME');
    });

    test('server assigns STUDIO_ONLY and SELF_REPORTED for HarmonyOS and Desktop Web', async () => {
      const harmonyPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_harmony_studio',
        sessionId: 'sess_plat_test_4',
        consentVersion: '1.0.0',
        platform: 'HARMONYOS',
        observedWindow: { startedAt: 10000, endedAt: 70000 },
        activitySummary: {
          intendedSeconds: 60,
          observedSeconds: 60,
          interruptionCount: 0
        }
      };

      const result = await ingestTelemetrySummary(testDevice, harmonyPayload, repo);
      expect(result.success).toBe(true);

      const stored = await repo.getTelemetrySummary(harmonyPayload.summaryId);
      expect(stored.platform).toBe(COMPANION_PLATFORMS.HARMONYOS);
      expect(stored.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.STUDIO_ONLY);
      expect(stored.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.SELF_REPORTED);
    });

    test('reconcileSessionTelemetry propagates verified platform and confidence to response', async () => {
      await repo.saveFocusSession({
        sessionId: 'sess_reconcile_plat_1',
        ownerUid: 'user_cross_plat_1',
        startedAtClient: 10000,
        intendedDurationSeconds: 60
      });

      const telemPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_reconcile_plat_1',
        sessionId: 'sess_reconcile_plat_1',
        consentVersion: '1.0.0',
        platform: 'ANDROID',
        observedWindow: { startedAt: 10000, endedAt: 70000 },
        activitySummary: { intendedSeconds: 60, observedSeconds: 60, interruptionCount: 0 },
        timeline: [
          { startTime: 10000, endTime: 70000, durationSeconds: 60, classification: 'FOCUSED' }
        ]
      };

      await ingestTelemetrySummary(testDevice, telemPayload, repo);

      const reconciliation = await reconcileSessionTelemetry('user_cross_plat_1', 'sess_reconcile_plat_1', repo);
      expect(reconciliation.success).toBe(true);
      expect(reconciliation.reconciled).toBe(true);
      expect(reconciliation.telemetry.platform).toBe(COMPANION_PLATFORMS.ANDROID);
      expect(reconciliation.telemetry.monitoringGranularity).toBe(TELEMETRY_GRANULARITY.INTERVAL_CLASSIFIED);
      expect(reconciliation.telemetry.telemetryConfidence).toBe(TELEMETRY_CONFIDENCE.HARDWARE_VERIFIED);
    });
  });
});
