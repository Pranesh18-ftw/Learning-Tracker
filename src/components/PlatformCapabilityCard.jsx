/**
 * PlatformCapabilityCard.jsx
 *
 * Adaptive Client Platform & Companion Capability Indicator.
 *
 * Features:
 * - Detects active client environment (Desktop, Android, iOS, iPadOS, PWA).
 * - Explains what tracking is possible without claiming unsupported features.
 * - Offers PWA installation prompt when browser supports beforeinstallprompt.
 * - Provides immediate link to Android OEM setup guide.
 */

import React, { useState } from 'react';
import { Smartphone, Laptop, Tablet, Download, Check, Info } from 'lucide-react';
import { usePlatformCapabilities, PLATFORMS } from '../utils/usePlatformCapabilities';
import AndroidOemSetupGuide from './AndroidOemSetupGuide';

export default function PlatformCapabilityCard({ className = '' }) {
  const {
    platform,
    platformName,
    isTablet,
    isDesktop,
    isInstalled,
    canInstall,
    triggerInstall,
    features
  } = usePlatformCapabilities();

  const [isOemGuideOpen, setIsOemGuideOpen] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);

  const handleInstallClick = async () => {
    const success = await triggerInstall();
    if (success) {
      setInstallSuccess(true);
    }
  };

  const getPlatformIcon = () => {
    if (isDesktop) return <Laptop className="w-5 h-5 text-electric-400" />;
    if (isTablet) return <Tablet className="w-5 h-5 text-violet-400" />;
    return <Smartphone className="w-5 h-5 text-emerald-400" />;
  };

  const getCapabilityDescription = () => {
    switch (platform) {
      case PLATFORMS.ANDROID:
        return {
          title: 'Full Hardware Usage Monitoring Supported',
          detail: 'Automatic foreground app detection and distraction classification are available via the companion APK.',
          statusBadge: 'Native APK Ready',
          badgeColor: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
        };
      case PLATFORMS.IOS:
      case PLATFORMS.IPADOS:
        return {
          title: 'Screen Time & DeviceActivity Integration',
          detail: 'Apple Screen Time authorization required. Background threshold alerts supported; raw package logging is restricted by iOS privacy sandbox.',
          statusBadge: 'iOS Sandbox',
          badgeColor: 'bg-violet-500/10 border-violet-500/30 text-violet-400'
        };
      case PLATFORMS.HARMONYOS:
        return {
          title: 'Web Learning Studio Active',
          detail: 'Full roadmap, timers, and offline notes are active. Native system tracking requires signed HarmonyOS capability.',
          statusBadge: 'Web Mode',
          badgeColor: 'bg-amber-500/10 border-amber-500/30 text-amber-400'
        };
      default:
        return {
          title: 'Universal Learning Studio (Local-First Offline)',
          detail: 'Full learning orchestration, timers, evidence capture, and spaced revision are active in this browser. Mobile companion apps are optional.',
          statusBadge: 'Active Studio',
          badgeColor: 'bg-blue-500/10 border-blue-500/30 text-blue-400'
        };
    }
  };

  const capability = getCapabilityDescription();

  return (
    <>
      <div className={`p-5 rounded-3xl bg-slate-900/60 border border-white/10 space-y-4 text-slate-200 ${className}`}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
              {getPlatformIcon()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-display font-bold text-sm text-white">{platformName}</h4>
                {isInstalled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Installed PWA
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 font-mono">
                {isDesktop ? 'Desktop Workstation' : (isTablet ? 'Tablet Workstation' : 'Mobile Host Device')}
              </p>
            </div>
          </div>

          <span className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold border ${capability.badgeColor}`}>
            {capability.statusBadge}
          </span>
        </div>

        {/* Capability Explanation */}
        <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-xs">
          <div className="font-bold text-white flex items-center gap-1.5 font-sans">
            <Info className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{capability.title}</span>
          </div>
          <p className="text-slate-300 font-sans leading-relaxed pl-5.5">
            {capability.detail}
          </p>
        </div>

        {/* Feature Badges & Quick Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5">
              <Check className="w-3 h-3 text-emerald-400" />
              Offline Sync
            </span>
            {features.wakeLock && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5" title="Keeps screen awake during focus">
                <Check className="w-3 h-3 text-emerald-400" />
                Wake Lock
              </span>
            )}
            {features.notifications && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5" title="Web push revision reminders">
                <Check className="w-3 h-3 text-emerald-400" />
                Notifications
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Android OEM Guide Button */}
            <button
              type="button"
              onClick={() => setIsOemGuideOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
              <span>Android OEM Guide</span>
            </button>

            {/* PWA Install Trigger */}
            {canInstall && !isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="px-3.5 py-1.5 rounded-xl bg-electric-600 hover:bg-electric-500 text-white text-xs font-mono font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install App</span>
              </button>
            )}

            {installSuccess && (
              <span className="text-xs text-emerald-400 font-mono font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Installed
              </span>
            )}
          </div>
        </div>
      </div>

      {/* OEM Setup Guide Modal */}
      <AndroidOemSetupGuide
        isOpen={isOemGuideOpen}
        onClose={() => setIsOemGuideOpen(false)}
      />
    </>
  );
}
