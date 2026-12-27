import React, { useState, useMemo } from 'react';
import { TIMELINE_INTERVAL_TYPES } from '../shared/focusIntegrityProtocol';
import { Clock, ShieldCheck, AlertCircle, PauseCircle, HelpCircle, Smartphone } from 'lucide-react';

/**
 * Formats epoch millisecond timestamp to local time string (e.g. 10:45:00 AM)
 */
function formatClockTime(epochMs) {
  if (!epochMs || isNaN(epochMs)) return '--:--';
  const d = new Date(epochMs);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/**
 * Formats duration in seconds to human-readable string (e.g. "18m 20s" or "45s")
 */
function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (hrs > 0) {
    return `${hrs}h ${mins}m ${secs}s`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

/**
 * AttentionTimeline
 *
 * Horizontal segmented timeline visualizing real observed intervals of attention.
 * Fully compliant with liquid glass aesthetics (dark, calm, realistic, restrained).
 */
export default function AttentionTimeline({
  intervals = [],
  sessionStart = null,
  sessionEnd = null,
  intendedDurationSeconds = null,
  isLive = false,
  elapsedSeconds = 0,
  isHistoricalWithoutTimeline = false,
  summaryMetrics = null,
  showSummaryStrip = true,
  className = '',
  emptyNotice = null
}) {
  const [activeTooltip, setActiveTooltip] = useState(null);

  // Normalize intervals from array or result object
  const actualIntervals = useMemo(() => {
    if (Array.isArray(intervals)) return intervals;
    if (intervals && Array.isArray(intervals.intervals)) return intervals.intervals;
    return [];
  }, [intervals]);

  // Calculate effective bounds
  const effectiveStart = sessionStart || (actualIntervals.length > 0 ? (actualIntervals[0].startTimeMs || actualIntervals[0].startTime) : Date.now());
  const effectiveEnd = sessionEnd || (isLive ? Date.now() : (actualIntervals.length > 0 ? (actualIntervals[actualIntervals.length - 1].endTimeMs || actualIntervals[actualIntervals.length - 1].endTime) : effectiveStart + (intendedDurationSeconds || 1500) * 1000));
  const totalWindowMs = Math.max(1000, effectiveEnd - effectiveStart);
  const totalWindowSeconds = totalWindowMs / 1000;

  // Compute metrics from intervals if not explicitly provided
  const metrics = useMemo(() => {
    if (summaryMetrics) return summaryMetrics;
    if (intervals && intervals.metrics) return intervals.metrics;

    let focused = 0;
    let distraction = 0;
    let paused = 0;
    let unobserved = 0;
    let distractionCount = 0;

    for (const inv of actualIntervals) {
      const dur = Number(inv.durationSeconds) || 0;
      const type = inv.type || inv.classification;
      switch (type) {
        case TIMELINE_INTERVAL_TYPES.FOCUSED:
          focused += dur;
          break;
        case TIMELINE_INTERVAL_TYPES.DISTRACTION:
          distraction += dur;
          distractionCount += 1;
          break;
        case TIMELINE_INTERVAL_TYPES.PAUSED:
          paused += dur;
          break;
        case TIMELINE_INTERVAL_TYPES.UNOBSERVED:
        default:
          unobserved += dur;
          break;
      }
    }

    const observedTotal = focused + distraction + paused;
    const allTotal = observedTotal + unobserved;
    const coveragePercent = allTotal > 0 ? Math.round((observedTotal / allTotal) * 100) : 0;

    return {
      focusedSeconds: focused,
      distractionSeconds: distraction,
      pausedSeconds: paused,
      unobservedSeconds: unobserved,
      distractionCount,
      coveragePercent
    };
  }, [intervals, actualIntervals, summaryMetrics]);

  // Compute time markers (e.g. 0m, 5m, 10m, ...)
  const timeMarkers = useMemo(() => {
    const markers = [];
    const stepSeconds = totalWindowSeconds <= 900 ? 300 // 5m intervals for sessions <= 15m
      : totalWindowSeconds <= 1800 ? 300 // 5m intervals for sessions <= 30m
      : totalWindowSeconds <= 3600 ? 600 // 10m intervals for sessions <= 60m
      : 900; // 15m intervals for longer

    for (let s = 0; s <= totalWindowSeconds; s += stepSeconds) {
      const percent = (s / totalWindowSeconds) * 100;
      const mins = Math.round(s / 60);
      markers.push({ seconds: s, label: `${mins}m`, percent });
    }

    // Always include end marker if not already close to last marker
    const lastMarker = markers[markers.length - 1];
    if (!lastMarker || (100 - lastMarker.percent) > 6) {
      const endMins = Math.round(totalWindowSeconds / 60);
      markers.push({ seconds: totalWindowSeconds, label: `${endMins}m`, percent: 100 });
    }

    return markers;
  }, [totalWindowSeconds]);

  // Playhead percent during live sessions
  const playheadPercent = useMemo(() => {
    if (!isLive) return null;
    if (totalWindowSeconds <= 0) return 0;
    const pct = Math.min(100, Math.max(0, (elapsedSeconds / totalWindowSeconds) * 100));
    return pct;
  }, [isLive, elapsedSeconds, totalWindowSeconds]);

  // If this is a historical session without detailed intervals
  if (isHistoricalWithoutTimeline) {
    return (
      <div className={`p-4 rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-400 space-y-3 ${className}`}>
        <div className="flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2 text-slate-300">
            <Smartphone className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-bold">Historical Attention Record</span>
          </div>
          <span className="text-[11px] text-slate-500">Aggregate telemetry only</span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed font-sans">
          This session was recorded prior to live interval timeline tracking. Aggregate metrics are preserved faithfully below, but second-by-second interval reconstruction is unavailable to prevent artificial estimation.
        </p>

        {/* Proportional Aggregate Bar (Without Fabricating Timestamps) */}
        {metrics.totalSeconds > 0 && (
          <div className="space-y-1.5 py-1">
            <div className="h-3 w-full rounded-full overflow-hidden bg-slate-800 flex border border-slate-700/60">
              {metrics.focusedSeconds > 0 && (
                <div
                  style={{ width: `${Math.min(100, (metrics.focusedSeconds / metrics.totalSeconds) * 100)}%` }}
                  className="bg-emerald-500/50 h-full transition-all"
                  title={`Focused: ${formatDuration(metrics.focusedSeconds)}`}
                />
              )}
              {metrics.distractionSeconds > 0 && (
                <div
                  style={{ width: `${Math.min(100, (metrics.distractionSeconds / metrics.totalSeconds) * 100)}%` }}
                  className="bg-amber-500/60 h-full transition-all border-l border-amber-400/40"
                  title={`Distraction: ${formatDuration(metrics.distractionSeconds)}`}
                />
              )}
              {metrics.unobservedSeconds > 0 && (
                <div
                  style={{ width: `${Math.min(100, (metrics.unobservedSeconds / metrics.totalSeconds) * 100)}%` }}
                  className="bg-slate-700 h-full transition-all border-l border-slate-600/40"
                  title={`Unobserved: ${formatDuration(metrics.unobservedSeconds)}`}
                />
              )}
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>Aggregate Proportions (Not timestamped timeline)</span>
              <span>{Math.round(metrics.totalSeconds / 60)}m session total</span>
            </div>
          </div>
        )}

        {showSummaryStrip && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80 text-xs font-mono">
            <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
              <span className="text-[10px] text-slate-500 block uppercase">Observed (No Distraction)</span>
              <span className="text-emerald-400 font-bold">{formatDuration(metrics.focusedSeconds)}</span>
            </div>
            <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
              <span className="text-[10px] text-slate-500 block uppercase">Distraction</span>
              <span className="text-amber-400 font-bold">{formatDuration(metrics.distractionSeconds)}</span>
            </div>
            <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
              <span className="text-[10px] text-slate-500 block uppercase">Interruptions</span>
              <span className="text-slate-200 font-bold">{metrics.distractionCount}</span>
            </div>
            <div className="p-2 rounded-xl bg-slate-950/60 border border-slate-800/60">
              <span className="text-[10px] text-slate-500 block uppercase">Telemetry</span>
              <span className="text-slate-300 font-bold">{metrics.coveragePercent}% Coverage</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // If no intervals exist at all
  if (!actualIntervals || actualIntervals.length === 0) {
    return (
      <div className={`p-4 rounded-2xl bg-slate-900/40 border border-slate-800 text-slate-400 text-center py-6 space-y-2 ${className}`}>
        <p className="text-xs font-mono text-slate-400">
          {emptyNotice || (isLive ? 'Waiting for companion telemetry observations...' : 'No telemetry intervals recorded for this session.')}
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-3 select-none ${className}`} role="region" aria-label="Attention Timeline">
      {/* Header and Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-2 text-slate-300 font-bold">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>{isLive ? 'Active Focus Session' : 'Attention Distribution'}</span>
          {isLive && (
            <span
              className="flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded-full"
              title="Timer elapsed state; companion phone telemetry reconciles upon session finalization"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Active Timer State
            </span>
          )}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/40 border border-emerald-500/60" />
            <span>Observed Focused (No distraction)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/50 border border-amber-500/70" />
            <span>Classified Distraction</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-900/60 border border-indigo-400/50" />
            <span>Paused</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 border border-slate-700" />
            <span>Unobserved</span>
          </div>
        </div>
      </div>

      {/* Main Track Container */}
      <div className="relative pt-1 pb-4">
        {/* The Segmented Bar */}
        <div
          className="relative h-7 w-full rounded-xl overflow-hidden bg-slate-950/80 border border-slate-800 shadow-inner flex items-stretch"
          tabIndex={0}
          aria-label="Attention timeline track"
        >
          {actualIntervals.map((inv, idx) => {
            const invStart = inv.startTimeMs || inv.startTime || effectiveStart;
            const invEnd = inv.endTimeMs || inv.endTime || effectiveEnd;
            const invType = inv.type || inv.classification;
            const startRel = Math.max(0, invStart - effectiveStart);
            const endRel = Math.max(startRel, invEnd - effectiveStart);
            const widthPct = Math.max(0.5, ((endRel - startRel) / totalWindowMs) * 100);

            // Style configuration based on type
            let bgClass = 'bg-slate-800/60 border-r border-slate-700/60';
            let label = 'Unobserved';
            let icon = <HelpCircle className="w-3 h-3 text-slate-400" />;

            if (invType === TIMELINE_INTERVAL_TYPES.FOCUSED) {
              bgClass = 'bg-emerald-500/30 hover:bg-emerald-500/40 border-r border-emerald-500/40 transition-colors';
              label = 'Observed (No distraction classified)';
              icon = <ShieldCheck className="w-3 h-3 text-emerald-400" />;
            } else if (invType === TIMELINE_INTERVAL_TYPES.DISTRACTION) {
              bgClass = 'bg-amber-500/50 hover:bg-amber-500/60 border-r border-amber-500/60 transition-colors';
              label = inv.appName ? `Distraction: ${inv.appName}` : 'Classified Distraction';
              icon = <AlertCircle className="w-3 h-3 text-amber-300" />;
            } else if (invType === TIMELINE_INTERVAL_TYPES.PAUSED) {
              bgClass = 'bg-indigo-950/50 hover:bg-indigo-950/70 border-r border-indigo-500/40 transition-colors';
              label = 'Session Paused';
              icon = <PauseCircle className="w-3 h-3 text-indigo-300" />;
            }

            return (
              <div
                key={`interval-${idx}-${invStart}`}
                style={{ width: `${widthPct}%` }}
                className={`relative group h-full cursor-pointer transition-all ${bgClass}`}
                onMouseEnter={() => setActiveTooltip({ interval: inv, label, icon })}
                onMouseLeave={() => setActiveTooltip(null)}
                onClick={() => setActiveTooltip(activeTooltip?.interval === inv ? null : { interval: inv, label, icon })}
                role="button"
                tabIndex={0}
                aria-label={`${label}, duration ${formatDuration(inv.durationSeconds)}`}
              >
                {/* Subtle sheen highlight */}
                <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
              </div>
            );
          })}

          {/* Live Playhead Marker */}
          {playheadPercent !== null && (
            <div
              className="absolute top-0 bottom-0 z-20 pointer-events-none transition-all duration-500 flex flex-col items-center"
              style={{ left: `${playheadPercent}%` }}
            >
              <div className="w-0.5 h-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
              <div className="w-2 h-2 rounded-full bg-cyan-300 -mt-1 shadow-[0_0_6px_rgba(34,211,238,1)]" />
            </div>
          )}
        </div>

        {/* Time Calibration Markers (X-Axis) */}
        <div className="relative w-full h-4 mt-1.5 text-[10px] font-mono text-slate-500">
          {timeMarkers.map((m, idx) => (
            <div
              key={`marker-${idx}`}
              className="absolute transform -translate-x-1/2 flex flex-col items-center"
              style={{ left: `${m.percent}%` }}
            >
              <div className="w-px h-1 bg-slate-700 mb-0.5" />
              <span>{m.label}</span>
            </div>
          ))}
        </div>

        {/* Active Interval Popover / Tooltip */}
        {activeTooltip && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 w-72 p-3 rounded-2xl bg-[#0F131C] border border-slate-700 shadow-2xl backdrop-blur-md text-xs font-mono space-y-1.5 anim-pop">
            <div className="flex items-center justify-between pb-1 border-b border-slate-800">
              <div className="flex items-center gap-1.5 font-bold text-slate-200">
                {activeTooltip.icon}
                <span>{activeTooltip.label}</span>
              </div>
              <span className="text-[10px] text-slate-400">
                {formatDuration(activeTooltip.interval.durationSeconds)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-400 pt-0.5">
              <div>
                <span className="text-slate-500 block text-[9px] uppercase">Start</span>
                <span>{formatClockTime(activeTooltip.interval.startTimeMs)}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[9px] uppercase">End</span>
                <span>{formatClockTime(activeTooltip.interval.endTimeMs)}</span>
              </div>
            </div>
            {activeTooltip.interval.packageName && (
              <div className="text-[10px] text-slate-400 truncate pt-1 border-t border-slate-800/80">
                App: <span className="text-slate-300 font-sans">{activeTooltip.interval.appName || activeTooltip.interval.packageName}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Summary Metrics Strip */}
      {showSummaryStrip && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs font-mono">
          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Observed (No Distraction)</span>
            <span className="text-emerald-400 font-bold text-sm">{formatDuration(metrics.focusedSeconds)}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Classified Distraction</span>
            <span className="text-amber-400 font-bold text-sm">{formatDuration(metrics.distractionSeconds)}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Interruptions</span>
            <span className="text-slate-200 font-bold text-sm">{metrics.distractionCount}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 flex flex-col">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Telemetry Coverage</span>
            <span className={`font-bold text-sm ${metrics.coveragePercent >= 80 ? 'text-emerald-400' : metrics.coveragePercent >= 50 ? 'text-amber-400' : 'text-slate-400'}`}>
              {metrics.coveragePercent}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
