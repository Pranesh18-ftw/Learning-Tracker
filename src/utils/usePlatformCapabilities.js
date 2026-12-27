/**
 * usePlatformCapabilities.js
 *
 * Universal Platform Feature Detection & Hardware Capability Resolver.
 *
 * Principles:
 * - Feature Detection First: Checks actual API existence instead of assuming browser behavior.
 * - Truthful Reporting: Explains what is genuinely supported on the user's active device.
 * - Graceful Degradation: Guarantees full web learning orchestration even without companion apps.
 */

import { useState, useEffect, useMemo } from 'react';

export const PLATFORMS = {
  ANDROID: 'ANDROID',
  IOS: 'IOS',
  IPADOS: 'IPADOS',
  MACOS: 'MACOS',
  WINDOWS: 'WINDOWS',
  LINUX: 'LINUX',
  HARMONYOS: 'HARMONYOS',
  WEB_GENERIC: 'WEB_GENERIC'
};

export const CAPABILITY_TIERS = {
  FULL_AUTOMATIC: 'FULL_AUTOMATIC',       // Android UsageStatsManager
  SHIELD_THRESHOLD: 'SHIELD_THRESHOLD',   // iOS DeviceActivity / Screen Time
  STUDIO_ONLY: 'STUDIO_ONLY'              // Desktop & generic browser
};

/**
 * Resolves current client platform from navigator safely
 */
export function resolveClientPlatform() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      platform: PLATFORMS.WEB_GENERIC,
      platformName: 'Web Client',
      tier: CAPABILITY_TIERS.STUDIO_ONLY,
      isMobile: false,
      isTablet: false,
      isDesktop: true
    };
  }

  const ua = navigator.userAgent || '';

  // 1. HarmonyOS / OpenHarmony
  if (/HarmonyOS|OpenHarmony/i.test(ua)) {
    return {
      platform: PLATFORMS.HARMONYOS,
      platformName: 'Huawei HarmonyOS',
      tier: CAPABILITY_TIERS.STUDIO_ONLY,
      isMobile: /Mobile/i.test(ua),
      isTablet: !/Mobile/i.test(ua),
      isDesktop: false
    };
  }

  // 2. Android
  if (/Android/i.test(ua)) {
    const isTablet = !/Mobile/i.test(ua);
    return {
      platform: PLATFORMS.ANDROID,
      platformName: isTablet ? 'Android Tablet' : 'Android Phone',
      tier: CAPABILITY_TIERS.FULL_AUTOMATIC,
      isMobile: !isTablet,
      isTablet,
      isDesktop: false
    };
  }

  // 3. iPadOS (Includes modern iPad reporting as Macintosh with multi-touch)
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIPad) {
    return {
      platform: PLATFORMS.IPADOS,
      platformName: 'iPadOS',
      tier: CAPABILITY_TIERS.SHIELD_THRESHOLD,
      isMobile: false,
      isTablet: true,
      isDesktop: false
    };
  }

  // 4. iOS (iPhone / iPod)
  if (/iPhone|iPod/i.test(ua)) {
    return {
      platform: PLATFORMS.IOS,
      platformName: 'Apple iPhone',
      tier: CAPABILITY_TIERS.SHIELD_THRESHOLD,
      isMobile: true,
      isTablet: false,
      isDesktop: false
    };
  }

  // 5. Desktop Platforms
  if (/Macintosh|Mac OS X/i.test(ua)) {
    return {
      platform: PLATFORMS.MACOS,
      platformName: 'Apple macOS',
      tier: CAPABILITY_TIERS.STUDIO_ONLY,
      isMobile: false,
      isTablet: false,
      isDesktop: true
    };
  }

  if (/Windows NT/i.test(ua)) {
    return {
      platform: PLATFORMS.WINDOWS,
      platformName: 'Microsoft Windows',
      tier: CAPABILITY_TIERS.STUDIO_ONLY,
      isMobile: false,
      isTablet: false,
      isDesktop: true
    };
  }

  if (/Linux/i.test(ua)) {
    return {
      platform: PLATFORMS.LINUX,
      platformName: 'Linux Desktop',
      tier: CAPABILITY_TIERS.STUDIO_ONLY,
      isMobile: false,
      isTablet: false,
      isDesktop: true
    };
  }

  return {
    platform: PLATFORMS.WEB_GENERIC,
    platformName: 'Desktop / Laptop Browser',
    tier: CAPABILITY_TIERS.STUDIO_ONLY,
    isMobile: false,
    isTablet: false,
    isDesktop: true
  };
}

/**
 * Custom React Hook providing runtime capabilities and install prompt state
 */
export function usePlatformCapabilities() {
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if launched as installed standalone PWA
    const checkStandalone = () => {
      const isStandalone =
        (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)')?.matches) ||
        (typeof navigator !== 'undefined' && navigator.standalone === true);
      setIsInstalled(Boolean(isStandalone));
    };

    checkStandalone();

    // Listen for beforeinstallprompt (Blink engines: Chrome, Edge, Samsung Internet)
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    // Listen for appinstalled
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const platformInfo = useMemo(() => resolveClientPlatform(), []);

  // Detect feature availability
  const features = useMemo(() => {
    const hasWakeLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
    const hasNotifications = typeof window !== 'undefined' && 'Notification' in window;
    const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const hasWebShare = typeof navigator !== 'undefined' && 'share' in navigator;

    return {
      wakeLock: hasWakeLock,
      notifications: hasNotifications,
      serviceWorker: hasServiceWorker,
      webShare: hasWebShare
    };
  }, []);

  const triggerInstall = async () => {
    if (!deferredInstallPrompt) return false;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
    return outcome === 'accepted';
  };

  return {
    ...platformInfo,
    features,
    isInstalled,
    canInstall: Boolean(deferredInstallPrompt),
    triggerInstall
  };
}
