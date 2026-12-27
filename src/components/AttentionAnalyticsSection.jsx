import React, { useState, useMemo } from 'react';
import AttentionTimeline from './AttentionTimeline';
import { buildAttentionTimeline } from '../shared/focusIntegrityProtocol';
import { useRoadmap } from '../context/RoadmapContext';
import {
  Smartphone,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Sparkles,
  BarChart2,
  ListFilter,
  RefreshCw,
  ArrowUpDown,
  BookOpen,
  Info,
  Clock,
  ShieldCheck
} from 'lucide-react';

/**
 * Formats epoch millisecond timestamp or date string to local readable format
 */
function formatSessionDate(dateVal) {
  if (!dateVal) return 'Unknown date';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return String(dateVal);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Format duration in minutes and seconds
 */
function formatDurationMinSec(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const remSecs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins === 0) return `${remSecs}s`;
  if (remSecs === 0) return `${mins}m`;
  return `${mins}m ${remSecs}s`;
}

/**
 * AttentionAnalyticsSection
 *
 * Dedicated section in Growth experience visualizing historical attention patterns,
 * topic/subject comparisons, and empirical learning-oriented observations.
 */
export default function AttentionAnalyticsSection({ sessions: propSessions }) {
  const contextRoadmap = useRoadmap() || {};

  const contextSessions = contextRoadmap?.sessions;
  const rawSessions = useMemo(() => {
    return propSessions !== undefined ? propSessions : (contextSessions || []);
  }, [propSessions, contextSessions]);

  const [expandedSessionId, setExpandedSessionId] = useState(null);
  const [selectedSessionForChart, setSelectedSessionForChart] = useState(null);
  const [activeTab, setActiveTab] = useState('sessions'); // 'sessions' | 'topics'
  const [timeRangeFilter, setTimeRangeFilter] = useState('all'); // '7d' | '30d' | 'all'
  const [chartMode, setChartMode] = useState('stacked'); // 'stacked' | 'distractionDuration' | 'interruptionCount' | 'trends'
  const [sortOrder, setSortOrder] = useState('chronological'); // 'chronological' (oldest first) | 'reverse' (newest first)
  const [showMeasurementGuide, setShowMeasurementGuide] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);

  // Normalize and extract completed focus sessions with telemetry or duration
  const normalizedFocusSessions = useMemo(() => {
    if (!Array.isArray(rawSessions)) return [];

    const effectiveSubjects = contextRoadmap?.roadmap || contextRoadmap?.subjects || [];

    return rawSessions
      .filter(s => s && (s.type === 'focus' || !s.type) && (s.durationMinutes || s.duration || s.endedAt))
      .map(s => {
        const id = s.id || s.sessionId || `session-${s.startedAt || s.date || Math.random()}`;
        const taskName = s.taskName || s.conceptName || s.subjectName || 'Focus Session';
        const date = s.endedAt || s.startedAt || s.date || Date.now();
        const durationMinutes = Number(s.durationMinutes || s.duration || 0);
        const durationSeconds = durationMinutes * 60;

        // Subject / Topic resolution
        const subjectId = s.subjectId || null;
        const matchedSubject = effectiveSubjects.find(sub => sub.id === subjectId);
        const subjectName = s.subjectName || matchedSubject?.name || 'Unassigned Subject';
        const topicName = s.phaseName || s.topicName || s.taskName || 'General';

        const telemetry = s.companionTelemetry || null;
        const hasTelemetry = Boolean(telemetry && (telemetry.observedSeconds !== undefined || telemetry.timeline?.length));

        const interruptionCount = telemetry?.interruptionCount ?? 0;
        const distractionSeconds = telemetry?.distractionSeconds ?? 0;
        const observedSeconds = typeof telemetry?.observedSeconds === 'number'
          ? telemetry.observedSeconds
          : (telemetry?.timeline?.length ? telemetry.timeline.reduce((total, interval) => ['FOCUSED', 'DISTRACTION'].includes(interval.classification || interval.type) ? total + Number(interval.durationSeconds || 0) : total, 0) : null);

        const observedWithoutDistractionSeconds = observedSeconds !== null
          ? Math.max(0, observedSeconds - distractionSeconds)
          : 0;

        // Longest uninterrupted interval: ONLY when timestamped intervals exist or calculated by companion
        let timelineIntervals = Array.isArray(telemetry?.timeline) ? telemetry.timeline : [];
        let hasTimestampedIntervals = false;
        let longestUninterruptedSeconds = null;

        if (timelineIntervals.length > 0) {
          hasTimestampedIntervals = true;
          let currentStretch = 0;
          let maxStretch = 0;
          for (const inv of timelineIntervals) {
            const type = inv.type || inv.classification;
            const dur = Number(inv.durationSeconds) || 0;
            if (type === 'FOCUSED') {
              currentStretch += dur;
              if (currentStretch > maxStretch) maxStretch = currentStretch;
            } else {
              currentStretch = 0;
            }
          }
          longestUninterruptedSeconds = maxStretch;
        } else if (typeof telemetry?.longestUninterruptedSeconds === 'number' && telemetry.longestUninterruptedSeconds > 0) {
          longestUninterruptedSeconds = telemetry.longestUninterruptedSeconds;
        } else {
          // Strictly null when timestamped records are unavailable
          longestUninterruptedSeconds = null;
        }

        const coveragePercent = durationSeconds > 0 && observedSeconds !== null
          ? Math.min(100, Math.round((observedSeconds / durationSeconds) * 100))
          : 0;

        const distractionRatePercent = (observedSeconds && observedSeconds > 0)
          ? Math.round((distractionSeconds / observedSeconds) * 1000) / 10
          : 0;

        const normalizedInterruptionPerHour = (observedSeconds && observedSeconds > 0)
          ? Math.round((interruptionCount / (observedSeconds / 3600)) * 10) / 10
          : 0;

        let isHistoricalWithoutTimeline = false;
        if (timelineIntervals.length === 0 && hasTelemetry) {
          isHistoricalWithoutTimeline = true;
        } else if (timelineIntervals.length === 0 && !hasTelemetry) {
          const sessionStart = s.startedAt ? new Date(s.startedAt).getTime() : new Date(date).getTime() - durationSeconds * 1000;
          const sessionEnd = s.endedAt ? new Date(s.endedAt).getTime() : new Date(date).getTime();
          timelineIntervals = buildAttentionTimeline({
            sessionStart,
            sessionEnd,
            pauses: s.pauses || [],
            observedIntervals: [],
            isCompanionPaired: false,
            hasUsageAccess: false,
            isHistoricalWithoutTimeline: true
          });
          isHistoricalWithoutTimeline = true;
        }

        return {
          id,
          rawSession: s,
          taskName,
          subjectId,
          subjectName,
          topicName,
          date,
          timestamp: new Date(date).getTime(),
          durationMinutes,
          durationSeconds,
          hasTelemetry,
          telemetry,
          interruptionCount,
          distractionSeconds,
          observedSeconds: observedSeconds !== null ? observedSeconds : durationSeconds,
          focusedSeconds: observedWithoutDistractionSeconds, // Kept for backwards compatibility
          observedWithoutDistractionSeconds,
          longestUninterruptedSeconds,
          hasTimestampedIntervals,
          coveragePercent,
          distractionRatePercent,
          normalizedInterruptionPerHour,
          timelineIntervals,
          isHistoricalWithoutTimeline
        };
      });
  }, [rawSessions, contextRoadmap?.roadmap, contextRoadmap?.subjects]);

  // Filtered by 7d, 30d, or All Time
  const timeFilteredSessions = useMemo(() => {
    const now = Date.now();
    if (timeRangeFilter === '7d') {
      return normalizedFocusSessions.filter(s => s.timestamp >= now - 7 * 86400000);
    }
    if (timeRangeFilter === '30d') {
      return normalizedFocusSessions.filter(s => s.timestamp >= now - 30 * 86400000);
    }
    return normalizedFocusSessions;
  }, [normalizedFocusSessions, timeRangeFilter]);

  // Sorted list according to learner's preference (chronological vs reverse)
  const displaySessions = useMemo(() => {
    const list = [...timeFilteredSessions];
    if (sortOrder === 'chronological') {
      return list.sort((a, b) => a.timestamp - b.timestamp);
    }
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [timeFilteredSessions, sortOrder]);

  // Subject and Topic Analysis
  const topicAnalytics = useMemo(() => {
    const subjectMap = new Map();

    for (const s of timeFilteredSessions) {
      const key = s.subjectName || 'Unassigned Subject';
      if (!subjectMap.has(key)) {
        subjectMap.set(key, {
          subjectName: key,
          subjectId: s.subjectId,
          sessions: [],
          totalPlannedSeconds: 0,
          totalObservedSeconds: 0,
          totalDistractionSeconds: 0,
          totalInterruptions: 0,
          telemetrySessionCount: 0
        });
      }
      const item = subjectMap.get(key);
      item.sessions.push(s);
      item.totalPlannedSeconds += s.durationSeconds;
      if (s.hasTelemetry) {
        item.totalObservedSeconds += s.observedSeconds;
        item.totalDistractionSeconds += s.distractionSeconds;
        item.totalInterruptions += s.interruptionCount;
        item.telemetrySessionCount += 1;
      }
    }

    const result = [];
    for (const item of subjectMap.values()) {
      const distractionRate = item.totalObservedSeconds > 0
        ? Math.round((item.totalDistractionSeconds / item.totalObservedSeconds) * 1000) / 10
        : 0;
      const avgInterruptions = item.telemetrySessionCount > 0
        ? Math.round((item.totalInterruptions / item.telemetrySessionCount) * 10) / 10
        : 0;
      const hasSufficientRecords = item.sessions.length >= 2;

      result.push({
        ...item,
        distractionRate,
        avgInterruptions,
        hasSufficientRecords
      });
    }

    return result.sort((a, b) => b.sessions.length - a.sessions.length);
  }, [timeFilteredSessions]);

  // Generate learning-oriented empirical observations
  const empiricalObservations = useMemo(() => {
    const observations = [];
    if (timeFilteredSessions.length === 0) return observations;

    // 1. Longest uninterrupted focus interval (ONLY when supported by timestamped records)
    const sessionsWithUninterrupted = timeFilteredSessions.filter(
      s => typeof s.longestUninterruptedSeconds === 'number' && s.longestUninterruptedSeconds > 0
    );

    if (sessionsWithUninterrupted.length > 0) {
      const maxUninterrupted = sessionsWithUninterrupted.reduce((max, s) => {
        return s.longestUninterruptedSeconds > (max?.dur || 0)
          ? { dur: s.longestUninterruptedSeconds, session: s }
          : max;
      }, null);

      if (maxUninterrupted && maxUninterrupted.dur >= 300) {
        observations.push({
          id: 'longest-uninterrupted',
          title: 'Longest Continuous Focus Interval',
          text: `Your longest uninterrupted period was ${formatDurationMinSec(maxUninterrupted.dur)}, observed during "${maxUninterrupted.session.taskName}".`,
          type: 'observation'
        });
      }
    }

    // 2. Total classified distraction time in current window
    const totalDistraction = timeFilteredSessions.reduce((sum, s) => sum + s.distractionSeconds, 0);
    const windowLabel = timeRangeFilter === '7d' ? 'this week' : timeRangeFilter === '30d' ? 'in the last 30 days' : 'across all records';
    if (timeFilteredSessions.length > 0) {
      observations.push({
        id: 'weekly-distraction-total',
        title: 'Classified Distractions in Window',
        text: `Total classified distraction time was ${formatDurationMinSec(totalDistraction)} across ${timeFilteredSessions.length} session(s) ${windowLabel}.`,
        type: 'trend'
      });
    }

    // 3. Comparison between latest two comparable sessions (duration difference <= 35%)
    const reverseList = [...timeFilteredSessions].sort((a, b) => b.timestamp - a.timestamp);
    if (reverseList.length >= 2) {
      const latest = reverseList[0];
      const previousComparable = reverseList.slice(1).find(s => {
        const diff = Math.abs(s.durationMinutes - latest.durationMinutes);
        return diff <= Math.max(5, latest.durationMinutes * 0.35);
      });

      if (previousComparable && latest.hasTelemetry && previousComparable.hasTelemetry) {
        if (latest.distractionSeconds < previousComparable.distractionSeconds) {
          const savedSecs = previousComparable.distractionSeconds - latest.distractionSeconds;
          observations.push({
            id: 'distraction-improvement',
            title: 'Interruption Duration Comparison',
            text: `Classified distraction time was ${formatDurationMinSec(savedSecs)} lower than your previous comparable session (${previousComparable.durationMinutes}m planned).`,
            type: 'comparison'
          });
        } else if (latest.distractionSeconds > previousComparable.distractionSeconds) {
          observations.push({
            id: 'distraction-increase',
            title: 'Interruption Duration Observation',
            text: `Observed distractions totaled ${formatDurationMinSec(latest.distractionSeconds)} across this session compared to ${formatDurationMinSec(previousComparable.distractionSeconds)} previously.`,
            type: 'comparison'
          });
        }
      }
    }

    // 4. Observed interruption frequency in recent sessions
    const recentWithTelemetry = reverseList.filter(s => s.hasTelemetry).slice(0, 5);
    if (recentWithTelemetry.length > 0) {
      const totalInterruptions = recentWithTelemetry.reduce((sum, s) => sum + s.interruptionCount, 0);
      const avgInterruptions = Math.round((totalInterruptions / recentWithTelemetry.length) * 10) / 10;
      observations.push({
        id: 'interruption-frequency',
        title: 'Observed Interruption Frequency',
        text: `An average of ${avgInterruptions} phone distraction ${avgInterruptions === 1 ? 'event was' : 'events were'} classified across your last ${recentWithTelemetry.length} tracked session(s).`,
        type: 'trend'
      });
    }

    return observations;
  }, [timeFilteredSessions, timeRangeFilter]);

  // Chart data: Chronologically ordered completed sessions (latest 10 in window)
  const chartSessions = useMemo(() => {
    return [...timeFilteredSessions]
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-10);
  }, [timeFilteredSessions]);

  const maxChartDurationMinutes = useMemo(() => {
    return Math.max(...chartSessions.map(s => s.durationMinutes), 25);
  }, [chartSessions]);

  const maxDistractionSeconds = useMemo(() => {
    return Math.max(...chartSessions.map(s => s.distractionSeconds), 60);
  }, [chartSessions]);

  const maxInterruptionCount = useMemo(() => {
    return Math.max(...chartSessions.map(s => s.interruptionCount), 3);
  }, [chartSessions]);

  // Multi-week aggregated trends across 4 buckets
  const weeklyTrends = useMemo(() => {
    const weeks = [];
    const now = Date.now();
    for (let w = 3; w >= 0; w--) {
      const startMs = now - (w + 1) * 7 * 24 * 60 * 60 * 1000;
      const endMs = now - w * 7 * 24 * 60 * 60 * 1000;
      const sessInWeek = normalizedFocusSessions.filter(s => s.timestamp >= startMs && s.timestamp < endMs);
      const totalObservedSeconds = sessInWeek.reduce((sum, s) => sum + s.observedSeconds, 0);
      const totalDistractionSeconds = sessInWeek.reduce((sum, s) => sum + s.distractionSeconds, 0);
      const totalFocusedSeconds = Math.max(0, totalObservedSeconds - totalDistractionSeconds);
      const totalInterruptions = sessInWeek.reduce((sum, s) => sum + s.interruptionCount, 0);

      weeks.push({
        weekLabel: w === 0 ? 'This Week' : `${w}w ago`,
        sessionCount: sessInWeek.length,
        focusedHours: Math.round((totalFocusedSeconds / 3600) * 10) / 10,
        distractionMinutes: Math.round(totalDistractionSeconds / 60),
        totalInterruptions
      });
    }
    return weeks;
  }, [normalizedFocusSessions]);

  const hasCoverageDisparity = useMemo(() => {
    if (chartSessions.length < 2) return false;
    const coverages = chartSessions.map(s => s.coveragePercent);
    const minCov = Math.min(...coverages);
    const maxCov = Math.max(...coverages);
    return (maxCov - minCov) > 35;
  }, [chartSessions]);

  const hasDurationDisparity = useMemo(() => {
    if (chartSessions.length < 2) return false;
    const durations = chartSessions.map(s => s.durationMinutes);
    const minDur = Math.min(...durations);
    const maxDur = Math.max(...durations);
    return minDur > 0 && (maxDur / minDur) >= 2.0;
  }, [chartSessions]);

  // Handle server telemetry sync
  const handleSyncTelemetry = async () => {
    if (!contextRoadmap?.syncHistoricalTelemetryFromServer) return;
    setIsSyncing(true);
    setSyncStatus(null);
    try {
      const res = await contextRoadmap.syncHistoricalTelemetryFromServer();
      if (res.success) {
        setSyncStatus(`Synced ${res.count || 0} historical records.`);
      } else {
        setSyncStatus(res.error || 'Sync unavailable');
      }
    } catch (err) {
      setSyncStatus(err?.message || 'Sync failed');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncStatus(null), 4000);
    }
  };

  const handleSelectSession = (session) => {
    if (selectedSessionForChart?.id === session.id) {
      setSelectedSessionForChart(null);
    } else {
      setSelectedSessionForChart(session);
      setExpandedSessionId(session.id);
    }
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-8 anim-fade-in"
      role="region"
      aria-label="Attention Analytics"
    >
      {/* ── SECTION HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
              Empirical Attention Analytics
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-mono text-slate-500">Live + Historical</span>
          </div>
          <h2 className="font-display font-black text-xl sm:text-2xl text-slate-900 dark:text-white">
            Attention Distribution & Historical Patterns
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-sans max-w-xl">
            Observable behavioral telemetry from actual device sensors. Zero arbitrary scores, productivity games, or unverified claims.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {contextRoadmap?.syncHistoricalTelemetryFromServer && (
            <button
              type="button"
              onClick={handleSyncTelemetry}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
              title="Query backend for historical phone telemetry summaries"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-500' : 'text-slate-400'}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Server Records'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMeasurementGuide(prev => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-mono bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            title="Learn how attention and distraction measurements are collected"
          >
            <Info className="w-3.5 h-3.5 text-slate-400" />
            <span>Guide</span>
          </button>

          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <Smartphone className="w-3.5 h-3.5 text-slate-400" />
            <span>Android Companion Verified</span>
          </div>
        </div>
      </div>

      {syncStatus && (
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-600 dark:text-emerald-400">
          {syncStatus}
        </div>
      )}

      {/* ── MEASUREMENT ACCURACY GUIDE DRAWER ── */}
      {showMeasurementGuide && (
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 space-y-3 text-xs font-mono text-slate-600 dark:text-slate-300 anim-fade-in">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Understanding Attention Telemetry & Measurement Boundaries</span>
            </div>
            <button
              type="button"
              onClick={() => setShowMeasurementGuide(false)}
              className="text-slate-400 hover:text-slate-200 text-[11px]"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 font-sans text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/50" />
                <span>Observed (No Distraction Classified)</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-[11px]">
                The companion was actively observing device state during this interval, and no applications classified as distractions (social media, entertainment, feeds) were foregrounded. Note: This proves device non-distraction, not neurological concentration.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono font-bold text-amber-600 dark:text-amber-400 text-xs">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/60" />
                <span>Classified Distraction</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-[11px]">
                Foreground usage of an application categorized as distracting. Interruption counts represent switches into distraction apps.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono font-bold text-indigo-600 dark:text-indigo-400 text-xs">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-900/60" />
                <span>Paused Duration</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-[11px]">
                The Focus timer was intentionally paused on the web client. These intervals are tracked separately and excluded from active distraction calculation.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 font-mono font-bold text-slate-500 text-xs">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-800" />
                <span>Unobserved / Missing Telemetry</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-[11px]">
                Intervals where companion telemetry was offline, unlinked, or permission was missing. Missing data is never converted into assumed focus or distraction.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TOP CONTROLS: SUB-VIEW TABS & TIME RANGE FILTER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        {/* View Switcher: Sessions vs Topics */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs font-mono">
          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'sessions'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>Session Analytics</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('topics')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'topics'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
            <span>Topic & Subject Analysis</span>
          </button>
        </div>

        {/* Time-Range Selector: 7d, 30d, All Time */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs font-mono">
          <button
            type="button"
            onClick={() => setTimeRangeFilter('7d')}
            className={`px-3 py-1 rounded-lg transition-all ${
              timeRangeFilter === '7d'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => setTimeRangeFilter('30d')}
            className={`px-3 py-1 rounded-lg transition-all ${
              timeRangeFilter === '30d'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            Last 30 Days
          </button>
          <button
            type="button"
            onClick={() => setTimeRangeFilter('all')}
            className={`px-3 py-1 rounded-lg transition-all ${
              timeRangeFilter === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            All Time ({normalizedFocusSessions.length})
          </button>
        </div>
      </div>

      {/* ── C. LEARNING-ORIENTED INTERPRETATION (FACTUAL OBSERVATIONS) ── */}
      {empiricalObservations.length > 0 && activeTab === 'sessions' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            <span className="font-bold uppercase tracking-wider">Behavioral Observations</span>
            <span className="text-[10px] text-slate-400 font-normal">(Empirical records only)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {empiricalObservations.map(obs => (
              <div
                key={obs.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5"
              >
                <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 block">
                  {obs.title}
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-400 font-sans leading-relaxed">
                  "{obs.text}"
                </p>
              </div>
            ))}
          </div>

          <p className="text-[10px] font-mono text-slate-400 italic">
            * Observations represent observable physical device interactions. They do not directly measure neural activity, cognitive capacity, or neuroplasticity.
          </p>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          TAB 1: SESSION ANALYTICS & ATTENTION TIMELINE
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'sessions' && (
        <div className="space-y-8">
          {/* ── B. HISTORICAL COMPARISONS & CHARTS ── */}
          {chartSessions.length > 0 && (
            <div className="space-y-4 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-300 font-bold">
                  <BarChart2 className="w-4 h-4 text-emerald-500" />
                  <span>Session Attention Patterns (Last {chartSessions.length} Sessions)</span>
                </div>

                {/* Chart Mode Selector Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setChartMode('stacked')}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      chartMode === 'stacked'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    Observed vs Distracted
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('distractionDuration')}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      chartMode === 'distractionDuration'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    Distraction Duration
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('interruptionCount')}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      chartMode === 'interruptionCount'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    Interruption Counts
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('trends')}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      chartMode === 'trends'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-sm'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    Weekly Trends
                  </button>
                </div>
              </div>

              {/* Disparity / Compatibility Warnings */}
              {(hasDurationDisparity || hasCoverageDisparity) && chartMode !== 'trends' && (
                <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs font-mono text-slate-600 dark:text-slate-400">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300">Session Comparability Notice:</span>
                    <p className="font-sans leading-relaxed text-[11px]">
                      {hasDurationDisparity && 'Sessions vary in planned duration (e.g. 15m vs 60m). Compare ratios rather than absolute heights.'}
                      {hasDurationDisparity && hasCoverageDisparity && ' '}
                      {hasCoverageDisparity && 'Incomplete telemetry coverage indicates missing sensor window, not distraction.'}
                    </p>
                  </div>
                </div>
              )}

              {/* ── 1. MODE: STACKED OBSERVED VS DISTRACTED ── */}
              {chartMode === 'stacked' && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-end gap-3 text-[11px] font-mono text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/50" />
                      <span>Observed Focused</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/60" />
                      <span>Classified Distraction</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-slate-700" />
                      <span>Unobserved</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-3 items-end h-44 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    {chartSessions.map((s, idx) => {
                      const totalMinutes = Math.max(1, s.durationMinutes);
                      const barHeightPercent = Math.min(100, (totalMinutes / maxChartDurationMinutes) * 100);

                      const focusedMins = s.focusedSeconds / 60;
                      const distractionMins = s.distractionSeconds / 60;

                      const focusedPct = (focusedMins / totalMinutes) * 100;
                      const distractionPct = (distractionMins / totalMinutes) * 100;
                      const unobservedPct = Math.max(0, 100 - (focusedPct + distractionPct));

                      const isSelected = selectedSessionForChart?.id === s.id;

                      return (
                        <div
                          key={`chart-bar-stacked-${s.id}-${idx}`}
                          className="flex flex-col items-center h-full justify-end group cursor-pointer"
                          onClick={() => handleSelectSession(s)}
                          role="button"
                          tabIndex={0}
                          aria-label={`Session on ${formatSessionDate(s.date)}: ${s.durationMinutes}m planned, ${Math.round(focusedMins)}m focused`}
                        >
                          <div
                            style={{ height: `${barHeightPercent}%` }}
                            className={`w-full max-w-[38px] rounded-t-lg overflow-hidden flex flex-col-reverse transition-all ${
                              isSelected ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-950' : 'hover:opacity-90'
                            }`}
                          >
                            <div
                              style={{ height: `${focusedPct}%` }}
                              className="w-full bg-emerald-500/40 border-t border-emerald-400/50 transition-all"
                              title={`Observed (Focused): ${formatDurationMinSec(s.focusedSeconds)}`}
                            />
                            {distractionPct > 0 && (
                              <div
                                style={{ height: `${distractionPct}%` }}
                                className="w-full bg-amber-500/60 border-t border-amber-400/50 transition-all"
                                title={`Distraction: ${formatDurationMinSec(s.distractionSeconds)}`}
                              />
                            )}
                            {unobservedPct > 0 && (
                              <div
                                style={{ height: `${unobservedPct}%` }}
                                className="w-full bg-slate-800 border-t border-slate-700 transition-all"
                                title={`Unobserved: ${Math.round(s.durationMinutes - focusedMins - distractionMins)}m`}
                              />
                            )}
                          </div>

                          <div className="pt-2 text-center w-full">
                            <span className="text-[10px] font-mono text-slate-500 block truncate">
                              {new Date(s.date).toLocaleDateString(undefined, { weekday: 'narrow', day: 'numeric' })}
                            </span>
                            <span className="text-[9px] font-mono text-slate-400 block font-bold">
                              {s.durationMinutes}m
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── 2. MODE: DISTRACTION DURATION ACROSS SESSIONS ── */}
              {chartMode === 'distractionDuration' && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>Classified Distraction Seconds / Minutes Across Sessions</span>
                    <span className="text-amber-400 font-bold">Peak: {formatDurationMinSec(maxDistractionSeconds)}</span>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-3 items-end h-44 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    {chartSessions.map((s, idx) => {
                      const barHeightPct = maxDistractionSeconds > 0
                        ? Math.max(4, (s.distractionSeconds / maxDistractionSeconds) * 100)
                        : 4;
                      const isSelected = selectedSessionForChart?.id === s.id;

                      return (
                        <div
                          key={`chart-distraction-${s.id}-${idx}`}
                          className="flex flex-col items-center h-full justify-end group cursor-pointer"
                          onClick={() => handleSelectSession(s)}
                          role="button"
                          tabIndex={0}
                          aria-label={`Distraction on ${formatSessionDate(s.date)}: ${formatDurationMinSec(s.distractionSeconds)}`}
                        >
                          <div
                            style={{ height: `${barHeightPct}%` }}
                            className={`w-full max-w-[34px] rounded-t-lg transition-all ${
                              s.distractionSeconds > 0
                                ? 'bg-amber-500/70 border-t border-amber-400'
                                : 'bg-emerald-500/20 border-t border-emerald-400/40'
                            } ${isSelected ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-slate-950' : 'hover:opacity-90'}`}
                            title={`Distraction: ${formatDurationMinSec(s.distractionSeconds)}`}
                          />

                          <div className="pt-2 text-center w-full">
                            <span className="text-[10px] font-mono text-slate-500 block truncate">
                              {new Date(s.date).toLocaleDateString(undefined, { weekday: 'narrow', day: 'numeric' })}
                            </span>
                            <span className="text-[9px] font-mono font-bold block text-amber-500">
                              {formatDurationMinSec(s.distractionSeconds)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── 3. MODE: INTERRUPTION COUNTS ACROSS SESSIONS ── */}
              {chartMode === 'interruptionCount' && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>Classified Interruption Events Per Session</span>
                    <span className="text-slate-300 font-bold">Max: {maxInterruptionCount} events</span>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-3 items-end h-44 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    {chartSessions.map((s, idx) => {
                      const barHeightPct = maxInterruptionCount > 0
                        ? Math.max(6, (s.interruptionCount / maxInterruptionCount) * 100)
                        : 6;
                      const isSelected = selectedSessionForChart?.id === s.id;

                      return (
                        <div
                          key={`chart-counts-${s.id}-${idx}`}
                          className="flex flex-col items-center h-full justify-end group cursor-pointer"
                          onClick={() => handleSelectSession(s)}
                          role="button"
                          tabIndex={0}
                          aria-label={`${s.interruptionCount} interruptions on ${formatSessionDate(s.date)}`}
                        >
                          <div
                            style={{ height: `${barHeightPct}%` }}
                            className={`w-full max-w-[34px] rounded-t-lg transition-all ${
                              s.interruptionCount > 0
                                ? 'bg-rose-500/60 border-t border-rose-400'
                                : 'bg-emerald-500/30 border-t border-emerald-400'
                            } ${isSelected ? 'ring-2 ring-rose-400 ring-offset-2 ring-offset-slate-950' : 'hover:opacity-90'}`}
                            title={`${s.interruptionCount} interruptions`}
                          />

                          <div className="pt-2 text-center w-full">
                            <span className="text-[10px] font-mono text-slate-500 block truncate">
                              {new Date(s.date).toLocaleDateString(undefined, { weekday: 'narrow', day: 'numeric' })}
                            </span>
                            <span className="text-[9px] font-mono font-bold block text-slate-300">
                              {s.interruptionCount} {s.interruptionCount === 1 ? 'evt' : 'evts'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── 4. MODE: WEEKLY / HISTORICAL TRENDS ── */}
              {chartMode === 'trends' && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>Multi-Week Aggregate Focus vs Distraction</span>
                    <span className="text-emerald-400 font-bold">4-Week Window</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    {weeklyTrends.map((w, idx) => (
                      <div
                        key={`weekly-trend-${idx}`}
                        className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="font-bold text-slate-800 dark:text-slate-200">{w.weekLabel}</span>
                          <span className="text-[10px] text-slate-500">{w.sessionCount} sessions</span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] font-mono">
                            <span className="text-slate-500">Focused:</span>
                            <span className="text-emerald-500 font-bold">{w.focusedHours}h</span>
                          </div>
                          <div className="flex justify-between text-[11px] font-mono">
                            <span className="text-slate-500">Distractions:</span>
                            <span className="text-amber-500 font-bold">{w.distractionMinutes}m</span>
                          </div>
                          <div className="flex justify-between text-[11px] font-mono">
                            <span className="text-slate-500">Events:</span>
                            <span className="text-slate-400">{w.totalInterruptions}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Session Inspector Banner */}
              {selectedSessionForChart && (
                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-slate-300">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{selectedSessionForChart.taskName}</span>
                    <span className="text-slate-500">·</span>
                    <span>{formatSessionDate(selectedSessionForChart.date)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-emerald-400 font-bold">Focused: {formatDurationMinSec(selectedSessionForChart.focusedSeconds)}</span>
                    <span className="text-amber-400 font-bold">Distractions: {formatDurationMinSec(selectedSessionForChart.distractionSeconds)} ({selectedSessionForChart.interruptionCount})</span>
                    <button
                      type="button"
                      onClick={() => setSelectedSessionForChart(null)}
                      className="text-slate-400 hover:text-white transition-colors text-[10px] underline ml-2"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── A. ATTENTION HISTORY (ORDERED SESSION LIST) ── */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono text-slate-700 dark:text-slate-300 font-bold">
              <div className="flex items-center gap-2">
                <ListFilter className="w-4 h-4 text-emerald-500" />
                <span>Completed Focus Session History</span>
                <span className="text-slate-500 font-normal">
                  ({displaySessions.length} {displaySessions.length === 1 ? 'session' : 'sessions'})
                </span>
              </div>

              {/* Sort Order Selector */}
              <div className="flex items-center gap-2 self-start sm:self-auto font-normal">
                <span className="text-slate-400 text-[11px]">Sort:</span>
                <button
                  type="button"
                  onClick={() => setSortOrder(prev => prev === 'chronological' ? 'reverse' : 'chronological')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] transition-colors"
                  title="Toggle sort between chronological (oldest first) and newest first"
                >
                  <ArrowUpDown className="w-3 h-3 text-emerald-500" />
                  <span>{sortOrder === 'chronological' ? 'Chronological (Oldest First)' : 'Most Recent (Newest First)'}</span>
                </button>
              </div>
            </div>

            {displaySessions.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500 space-y-2">
                <Clock className="w-8 h-8 mx-auto text-slate-400/60 mb-2" />
                <p className="font-bold text-slate-700 dark:text-slate-300">
                  {timeRangeFilter !== 'all'
                    ? `No Focus sessions found in the selected time range (${timeRangeFilter === '7d' ? 'Last 7 Days' : 'Last 30 Days'}).`
                    : 'No completed Focus sessions recorded yet.'}
                </p>
                <p className="text-[11px] text-slate-400 font-sans">
                  {timeRangeFilter !== 'all'
                    ? 'Switch filter to "All Time" to view your historical sessions.'
                    : 'Start a Focus session from the roadmap to observe genuine attention intervals.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {displaySessions.map(session => {
                  const isExpanded = expandedSessionId === session.id;
                  const isSelectedFromChart = selectedSessionForChart?.id === session.id;

                  // Telemetry coverage badge
                  let badgeClass = 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700';
                  let badgeText = 'Unobserved / Offline';
                  if (session.hasTimestampedIntervals) {
                    badgeClass = 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
                    badgeText = 'Full Telemetry';
                  } else if (session.isHistoricalWithoutTimeline) {
                    badgeClass = 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30';
                    badgeText = 'Historical Record';
                  }

                  return (
                    <div
                      key={session.id}
                      id={`session-card-${session.id}`}
                      className={`rounded-2xl bg-slate-50 dark:bg-slate-950/60 border transition-all shadow-sm overflow-hidden ${
                        isSelectedFromChart
                          ? 'border-emerald-500/70 ring-1 ring-emerald-500/50'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {/* Summary Row */}
                      <div
                        className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900/60 transition-colors"
                        onClick={() => setExpandedSessionId(isExpanded ? null : session.id)}
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        aria-label={`Session on ${session.taskName}, ${session.durationMinutes} minutes`}
                      >
                        {/* Left: Learning Task, Subject & Session Date */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                              {session.taskName}
                            </span>
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold ${badgeClass}`}>
                              {badgeText}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                            <span className="text-slate-700 dark:text-slate-300 font-bold">
                              {session.subjectName}
                            </span>
                            <span>·</span>
                            <span>{formatSessionDate(session.date)}</span>
                            <span>·</span>
                            <span className="text-slate-600 dark:text-slate-400 font-bold">
                              {session.durationMinutes}m actual
                            </span>
                          </div>
                        </div>

                        {/* Right: Key Metrics Strip (Observed, Focused, Distraction, Interruptions, Coverage) */}
                        <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs font-mono">
                          <div>
                            <span className="text-[10px] text-slate-400 block uppercase">Observed</span>
                            <span className="text-slate-700 dark:text-slate-300 font-bold">
                              {formatDurationMinSec(session.observedSeconds)}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 block uppercase">Focused</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              {formatDurationMinSec(session.focusedSeconds)}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 block uppercase">Distractions</span>
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {formatDurationMinSec(session.distractionSeconds)} ({session.interruptionCount})
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 block uppercase">Coverage</span>
                            <span className={`font-bold ${session.coveragePercent >= 80 ? 'text-emerald-500' : 'text-slate-500'}`}>
                              {session.coveragePercent}%
                            </span>
                          </div>

                          <button
                            type="button"
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 transition-colors ml-auto sm:ml-0"
                            aria-label={isExpanded ? 'Collapse timeline' : 'Expand timeline'}
                          >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Expanded Detailed Attention Timeline & Session Drilldown */}
                      {isExpanded && (
                        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800/80 bg-slate-100/60 dark:bg-slate-900/40 space-y-4 anim-fade-in">
                          {/* Granular Normalized Analytics Bar */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                              <span className="text-[10px] text-slate-400 block uppercase">Distraction Rate</span>
                              <span className="text-amber-400 font-bold text-sm">{session.distractionRatePercent}% of observed</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                              <span className="text-[10px] text-slate-400 block uppercase">Normalized Events</span>
                              <span className="text-slate-200 font-bold text-sm">{session.normalizedInterruptionPerHour} / hr</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                              <span className="text-[10px] text-slate-400 block uppercase">Max Uninterrupted</span>
                              <span className="text-emerald-400 font-bold text-sm">
                                {session.longestUninterruptedSeconds !== null
                                  ? formatDurationMinSec(session.longestUninterruptedSeconds)
                                  : 'N/A (requires timestamps)'}
                              </span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                              <span className="text-[10px] text-slate-400 block uppercase">Subject Context</span>
                              <span className="text-slate-300 font-bold text-sm truncate block">{session.subjectName}</span>
                            </div>
                          </div>

                          <AttentionTimeline
                            intervals={session.timelineIntervals}
                            sessionStart={session.rawSession.startedAt ? new Date(session.rawSession.startedAt).getTime() : new Date(session.date).getTime() - session.durationSeconds * 1000}
                            sessionEnd={session.rawSession.endedAt ? new Date(session.rawSession.endedAt).getTime() : new Date(session.date).getTime()}
                            intendedDurationSeconds={session.durationSeconds}
                            isLive={false}
                            isHistoricalWithoutTimeline={session.isHistoricalWithoutTimeline}
                            summaryMetrics={{
                              totalSeconds: session.durationSeconds,
                              focusedSeconds: session.focusedSeconds,
                              distractionSeconds: session.distractionSeconds,
                              pausedSeconds: 0,
                              unobservedSeconds: Math.max(0, session.durationSeconds - session.observedSeconds),
                              distractionCount: session.interruptionCount,
                              coveragePercent: session.coveragePercent
                            }}
                          />

                          {/* App Breakdown Table (if telemetry provided app breakdown) */}
                          {Array.isArray(session.telemetry?.appBreakdown) && session.telemetry.appBreakdown.length > 0 && (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                              <div className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                                Observed Application Distribution
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                {session.telemetry.appBreakdown.map((app, aIdx) => (
                                  <div
                                    key={`app-${session.id}-${aIdx}`}
                                    className="p-2 rounded-xl bg-slate-950/40 border border-slate-800 flex items-center justify-between text-xs font-mono"
                                  >
                                    <span className="text-slate-300 truncate max-w-[150px]">{app.packageName}</span>
                                    <span className={`font-bold ${app.category === 'distraction' ? 'text-amber-400' : 'text-slate-400'}`}>
                                      {formatDurationMinSec(app.durationSeconds)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Session Reflection Notes & Difficulty */}
                          {session.rawSession.notes && (
                            <div className="p-3 rounded-xl bg-slate-950/30 border border-slate-800 text-xs font-mono space-y-1">
                              <span className="text-slate-500 uppercase tracking-wider text-[10px] block">Learner Session Note</span>
                              <p className="text-slate-300 font-sans">{session.rawSession.notes}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          TAB 2: TOPIC & SUBJECT ATTENTION ANALYSIS
          ═══════════════════════════════════════════════════════════════ */}
      {activeTab === 'topics' && (
        <div className="space-y-6 pt-2">
          {/* Factual disclaimer on subject comparison */}
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs font-mono text-slate-600 dark:text-slate-400">
            <Info className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1 font-sans">
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200 block text-xs">
                Objective Subject & Topic Evidence
              </span>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Subject comparisons reflect empirical phone distraction intervals observed during study sessions. Different topics inherently involve varying study materials, device interactions, or reference requirements; variation in distraction rate does not reflect subject difficulty or cognitive capability.
              </p>
            </div>
          </div>

          {topicAnalytics.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500">
              No sessions available to group by topic in this time range.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {topicAnalytics.map((topic, tIdx) => {
                return (
                  <div
                    key={`topic-card-${tIdx}`}
                    className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                      <div className="space-y-0.5">
                        <span className="font-display font-bold text-base text-slate-900 dark:text-white block">
                          {topic.subjectName}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {topic.sessions.length} {topic.sessions.length === 1 ? 'session' : 'sessions'} recorded
                        </span>
                      </div>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold border ${
                        topic.hasSufficientRecords
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                      }`}>
                        {topic.hasSufficientRecords ? 'Evaluated' : 'Insufficient Records (<2)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-500 block uppercase">Study Time</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {Math.round(topic.totalPlannedSeconds / 60)}m
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-500 block uppercase">Distraction</span>
                        <span className="font-bold text-amber-500">
                          {formatDurationMinSec(topic.totalDistractionSeconds)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] text-slate-500 block uppercase">Distraction Rate</span>
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {topic.distractionRate}%
                        </span>
                      </div>
                    </div>

                    {topic.hasSufficientRecords && (
                      <div className="space-y-1 text-xs font-mono text-slate-500">
                        <div className="flex justify-between text-[11px]">
                          <span>Average Interruptions:</span>
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {topic.avgInterruptions} per session
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px]">
                          <span>Observed Coverage:</span>
                          <span className="font-bold text-emerald-500">
                            {topic.totalPlannedSeconds > 0
                              ? Math.round((topic.totalObservedSeconds / topic.totalPlannedSeconds) * 100)
                              : 0}%
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
