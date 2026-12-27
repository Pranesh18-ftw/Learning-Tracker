/**
 * AndroidOemSetupGuide.jsx
 *
 * Dedicated OEM Manufacturer Setup Guide for Android Companion.
 *
 * Covers specific background battery killers:
 * - Samsung One UI (Galaxy S25, S24, S23, A-series)
 * - Google Pixel (Pixel 7, 8, 9, Fold)
 * - OnePlus OxygenOS
 * - Xiaomi HyperOS / MIUI
 * - Oppo ColorOS / Vivo Funtouch OS
 * - Motorola & Standard Android
 */

import React, { useState } from 'react';
import { Smartphone, AlertTriangle, CheckCircle2, X } from 'lucide-react';

const OEM_DATA = [
  {
    id: 'samsung',
    name: 'Samsung (One UI)',
    modelExample: 'Galaxy S25, S24, Tab S9',
    badge: 'Verified on S25',
    steps: [
      {
        title: '1. Set Battery to Unrestricted',
        detail: 'Settings > Apps > Learning Tracker Companion > Battery > Select "Unrestricted" (do NOT use Optimized).'
      },
      {
        title: '2. Add to "Never Sleeping Apps"',
        detail: 'Settings > Device Care > Battery > Background usage limits > Never sleeping apps > Tap (+) and add Learning Tracker Companion.'
      },
      {
        title: '3. Lock App in Recent Tasks',
        detail: 'Open Android Recent Apps switcher, tap the Learning Tracker Companion icon at the top of the card, and select "Lock this app" or "Keep open".'
      },
      {
        title: '4. Verify Usage Access',
        detail: 'Settings > Security and privacy > More security settings > Usage data access > Enable for Learning Tracker Companion.'
      }
    ]
  },
  {
    id: 'pixel',
    name: 'Google Pixel',
    modelExample: 'Pixel 8, 9, Pixel Fold',
    badge: 'Stock Android',
    steps: [
      {
        title: '1. Set App Battery Usage to Unrestricted',
        detail: 'Settings > Apps > See all apps > Learning Tracker Companion > App battery usage > Select "Unrestricted".'
      },
      {
        title: '2. Grant Usage Access',
        detail: 'Settings > Apps > Special app access > Usage access > Enable Learning Tracker Companion.'
      },
      {
        title: '3. Enable Foreground Notifications',
        detail: 'Ensure the notification channel "Focus Monitoring Service" is allowed to ensure Android 14+ background execution.'
      }
    ]
  },
  {
    id: 'xiaomi',
    name: 'Xiaomi (HyperOS / MIUI)',
    modelExample: 'Xiaomi 13/14, Redmi, POCO',
    badge: 'High Aggression',
    steps: [
      {
        title: '1. Enable Autostart',
        detail: 'Settings > Apps > Manage Apps > Learning Tracker Companion > Turn ON "Autostart".'
      },
      {
        title: '2. Set Battery Saver to "No Restrictions"',
        detail: 'In the same app info menu, scroll to Battery Saver > Choose "No restrictions" (by default MIUI kills apps after 10 mins).'
      },
      {
        title: '3. Other Permissions',
        detail: 'Enable "Show on Lock screen" and "Display pop-up windows while running in background".'
      },
      {
        title: '4. Lock in Recent Apps',
        detail: 'Open recent apps tray, press and hold Learning Tracker Companion card, tap the padlock icon.'
      }
    ]
  },
  {
    id: 'oneplus',
    name: 'OnePlus (OxygenOS)',
    modelExample: 'OnePlus 11, 12, Nord',
    badge: 'Aggressive Optimizer',
    steps: [
      {
        title: '1. Allow Background Activity',
        detail: 'Settings > Battery > More settings > App battery management > Learning Tracker Companion > Enable "Allow background activity" & "Allow auto-launch".'
      },
      {
        title: '2. Disable Battery Optimization',
        detail: 'Settings > Apps > App management > Learning Tracker Companion > Battery usage > Select "Unrestricted".'
      },
      {
        title: '3. Lock in Recents',
        detail: 'In recent tasks tray, tap the three dots in top-right corner of the app preview and tap "Lock".'
      }
    ]
  },
  {
    id: 'oppo_vivo',
    name: 'Oppo / Vivo / Realme',
    modelExample: 'ColorOS / Funtouch OS',
    badge: 'Power Saver Guard',
    steps: [
      {
        title: '1. Allow High Background Power',
        detail: 'Settings > Battery > More battery settings > High background power consumption > Toggle ON for Learning Tracker Companion.'
      },
      {
        title: '2. Enable Auto-Launch',
        detail: 'Settings > Apps > Auto-launch > Enable Learning Tracker Companion.'
      },
      {
        title: '3. Usage Access',
        detail: 'Settings > Security > Special app access > Usage access > Allow.'
      }
    ]
  },
  {
    id: 'motorola_other',
    name: 'Motorola & Generic Android',
    modelExample: 'Moto G/Edge, Sony, Nothing OS',
    badge: 'Standard Android',
    steps: [
      {
        title: '1. Unrestricted Battery',
        detail: 'Settings > Apps > Learning Tracker Companion > Battery > Unrestricted.'
      },
      {
        title: '2. Usage Access',
        detail: 'Settings > Apps > Special app access > Usage access > Allow.'
      },
      {
        title: '3. Do Not Kill Notifications',
        detail: 'Keep the persistent active session notification visible so the OS dataSync foreground service is never paused.'
      }
    ]
  }
];

export default function AndroidOemSetupGuide({ isOpen, onClose }) {
  const [selectedOemId, setSelectedOemId] = useState('samsung');

  if (!isOpen) return null;

  const activeOem = OEM_DATA.find((o) => o.id === selectedOemId) || OEM_DATA[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md anim-fade-in">
      <div className="bg-[#111622] border border-white/10 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl text-slate-200">

        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-white">Android Background Setup Guide</h3>
              <p className="text-xs text-slate-400 font-mono">Manufacturer-specific battery optimization steps</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close setup guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* OEM Selector Tabs */}
        <div className="px-5 sm:px-6 pt-4 pb-2 flex items-center gap-2 overflow-x-auto border-b border-white/5 scrollbar-thin">
          {OEM_DATA.map((oem) => (
            <button
              key={oem.id}
              onClick={() => setSelectedOemId(oem.id)}
              className={`px-3 py-2 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedOemId === oem.id
                  ? 'bg-electric-600 text-white shadow-md'
                  : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {oem.name}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-bold text-base text-white">{activeOem.name}</h4>
              <p className="text-xs text-slate-400 font-mono">Examples: {activeOem.modelExample}</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-slate-800 border border-slate-700 text-emerald-400">
              {activeOem.badge}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-start gap-2.5 leading-relaxed font-sans">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              OEM background battery managers can forcefully freeze monitoring apps after 10–15 minutes of screen-off time. Complete the steps below so your companion reliably logs distraction intervals throughout long focus blocks.
            </span>
          </div>

          {/* Steps List */}
          <div className="space-y-3 pt-2">
            {activeOem.steps.map((step, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-1 hover:border-slate-700 transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-white font-mono">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{step.title}</span>
                </div>
                <p className="text-xs text-slate-300 font-sans pl-6 leading-relaxed">
                  {step.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono text-[11px]">Android 8.0+ (API 26–34) supported</span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-mono font-bold transition-colors cursor-pointer"
          >
            Got It
          </button>
        </div>

      </div>
    </div>
  );
}
