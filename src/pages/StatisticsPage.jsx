import { learningStages, reviewQueue } from '../utils/learningStages';
import { RecallPanel } from '../components/StudyChoices';
import MasteryView from '../components/MasteryView';
/**
 * StatisticsPage.jsx
 *
 * LEARNING TRACKER — GROWTH REDESIGN
 *
 * Purpose:
 * GROWTH is the learner's development mirror answering:
 * "What is actually changing because I've been doing this?"
 *
 * Core Philosophy:
 * 1. Growth is NOT statistics (not a wall of arbitrary percentages).
 * 2. Primary experience: BEFORE → EVIDENCE → NOW.
 * 3. Never invent psychological scores (no fake "Brain Score" or "Focus IQ").
 * 4. Distinct from Archive: Growth interprets change; Archive preserves activity records.
 */

import React, { useState, useRef } from 'react';
import { useRoadmap } from '../context/RoadmapContext';
import {
  Flame,
  Clock,
  Target,
  TrendingUp,
  BarChart3,
  Archive
} from 'lucide-react';
import { getLocalDateKey, parseLocalDateKey, compareDateKeys } from '../utils/dateUtils';
import {
  resolveDevelopmentSummary,
  buildDevelopmentTimeline,
  resolveBeforeAndAfter,
  resolveProofOfGrowth,
  resolveFocusGrowthSignals,
  resolveRecoverySignal,
  resolveIndependenceSignals,
  resolveProjectProgression
} from '../utils/growthEvidenceResolver';

import GrowthDevelopmentHero from '../components/GrowthDevelopmentHero';
import GrowthTimeline from '../components/GrowthTimeline';
import GrowthBeforeAfter from '../components/GrowthBeforeAfter';
import GrowthProofCards from '../components/GrowthProofCards';
import GrowthSignalsBar from '../components/GrowthSignalsBar';
import GrowthProjectProgression from '../components/GrowthProjectProgression';
import GrowthEvidenceModal from '../components/GrowthEvidenceModal';
import AttentionAnalyticsSection from '../components/AttentionAnalyticsSection';

const StatisticsPage = ({ initialView, onViewChange }) => {
  const {
    subjects,
    roadmap,
    sessions,
    taskCompletions,
    settings,
    startFocusSession,
    learningPlan,
    getStats,
    updateSettings,
    calculateStreak,
    getDailyGoalStats,
    getDailyFocusMinutes,
    adaptiveState
  } = useRoadmap();

  // Active view mode: 'growth' (Development Mirror) or 'archive' (Activity Archive)
  const [localView, setLocalView] = useState('growth');
  const viewMode = initialView || localView;
  const setViewMode = onViewChange || setLocalView;

  // Selected domain filter ('all' or subjectId)
  const [selectedDomainId, setSelectedDomainId] = useState('all');

  // Selected evidence for deep-dive modal
  const [selectedEvidence, setSelectedEvidence] = useState(null);

  const timelineRef = useRef(null);

  const effectiveRoadmap = roadmap && roadmap.length > 0 ? roadmap : subjects;

  // Resolve truthful developmental data
  const summary = resolveDevelopmentSummary(sessions, taskCompletions, effectiveRoadmap, selectedDomainId);
  const timelineEvents = buildDevelopmentTimeline(sessions, taskCompletions, effectiveRoadmap, selectedDomainId);
  const beforeAfterData = resolveBeforeAndAfter(effectiveRoadmap, taskCompletions, sessions, selectedDomainId);
  const proofCards = resolveProofOfGrowth(taskCompletions, sessions, effectiveRoadmap, selectedDomainId);
  const focusSignals = resolveFocusGrowthSignals(sessions);
  const recoverySignal = resolveRecoverySignal(sessions);
  const independenceSignal = resolveIndependenceSignals(learningPlan, sessions);
  const projectProgression = resolveProjectProgression(effectiveRoadmap);

  // Archive data calculation for the secondary Activity Archive view
  const stats = getStats();
  const streak = calculateStreak();
  const topics = learningStages(effectiveRoadmap, sessions, taskCompletions, settings, selectedDomainId);
  const queue = reviewQueue(topics);
  const recalled = topics.filter(t => t.lastAnswer === 'yes' && !t.needsRetry);
  const checked = topics.filter(t => t.lastCheck?.correct && !t.needsRetry);
  const retries = queue.filter(t => t.needsRetry);
  const showStreaks = settings?.showStreaks !== false;
  const dailyGoalStats = getDailyGoalStats();

  const totalFocusMinutes = stats?.totalFocusMinutes ?? (sessions?.reduce((sum, session) => {
    if (session.type !== 'focus' && session.type) return sum;
    const minutes = Number(session.durationMinutes || session.duration || 0);
    return sum + minutes;
  }, 0) || 0);

  const totalHours = Math.floor(totalFocusMinutes / 60);
  const totalMinutes = Math.round(totalFocusMinutes % 60);

  const calculateWeeklyHours = () => {
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date();
    const todayKey = getLocalDateKey(today);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay());
    weekStart.setHours(0, 0, 0, 0);

    return weekDays.map((day, index) => {
      const dayDate = new Date(weekStart);
      dayDate.setDate(weekStart.getDate() + index);

      const dayKey = getLocalDateKey(dayDate);
      const totalMins = typeof getDailyFocusMinutes === 'function'
        ? getDailyFocusMinutes(sessions, dayKey)
        : (sessions?.filter(s => (s.date ? getLocalDateKey(s.date) : (s.startedAt ? getLocalDateKey(s.startedAt) : null)) === dayKey)
            .reduce((sum, s) => sum + Number(s.durationMinutes || s.duration || 0), 0) || 0);

      const hours = totalMins / 60;
      return {
        day,
        date: dayDate,
        hours: Math.round(hours * 10) / 10,
        isToday: dayKey === todayKey,
        isFuture: compareDateKeys(dayKey, todayKey) > 0
      };
    });
  };

  const weeklyHours = calculateWeeklyHours();
  const maxWeeklyHours = Math.max(...weeklyHours.map(d => d.hours), 1);

  const scrollToTimeline = () => {
    if (timelineRef.current) {
      timelineRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <section className="space-y-4 rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-xl">Practice and review</h2>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showStreaks} onChange={e => updateSettings({ showStreaks: e.target.checked })} />
            Show streaks
          </label>
        </div>
        <p className="text-sm">Your confidence is self-reported. Checked answers come from practice questions. Time and completed tasks are tracked separately.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[['Confident by self-report', recalled], ['Last check correct', checked], ['Needs another try', retries], ['Scheduled reviews due', queue.filter(t => t.status.isDue)]].map(([label, items]) => (
            <div key={label} className="border-l-2 border-teal-600 pl-3">
              <h3 className="text-sm font-semibold">{label} ({items.length})</h3>
              <ul className="mt-2 space-y-1 text-sm break-words">{items.slice(0,3).map(t => <li key={t.key}>{t.name}</li>)}</ul>
            </div>
          ))}
        </div>
        <RecallPanel queue={queue} onStart={startFocusSession} />
      </section>

      {/* ── TOP HERO & SCRIPTED IDENTITY ── */}
      <GrowthDevelopmentHero
        summary={summary}
        roadmap={effectiveRoadmap}
        selectedDomainId={selectedDomainId}
        onSelectDomain={setSelectedDomainId}
        onExploreTimeline={scrollToTimeline}
        activeViewMode={viewMode}
        onChangeViewMode={setViewMode}
      />

      {/* ═══════════════════════════════════════════════════════════════
          VIEW 1: GROWTH MIRROR (DEVELOPMENT OVER TIME)
          ═══════════════════════════════════════════════════════════════ */}
      {viewMode === 'mastery' ? (
        <MasteryView roadmap={effectiveRoadmap} sessions={sessions} completions={taskCompletions}
          settings={settings} domain={selectedDomainId} startFocusSession={startFocusSession} />
      ) : viewMode === 'growth' ? (
        <div className="space-y-8 anim-fade-in">

          {/* Section 1: Before → After Transformation Scrubber */}
          <GrowthBeforeAfter beforeAfterData={beforeAfterData} />

          {/* Section 2: Concrete Proof of Growth Cards */}
          <GrowthProofCards
            proofs={proofCards}
            onInspectEvidence={(proof) => {
              setSelectedEvidence({
                title: proof.title,
                conceptName: proof.conceptName,
                displayDate: 'Recorded Session',
                durationMinutes: proof.durationMinutes,
                explainWithoutNotes: proof.explainWithoutNotes || null,
                notes: proof.evidenceSnippet,
                worldConnection: 'Foundations → Core Principles'
              });
            }}
          />

          {/* Section 3: Truthful Developmental Signals (No Fake IQ) */}
          <GrowthSignalsBar
            focusSignals={focusSignals}
            recoverySignal={recoverySignal}
            independenceSignal={independenceSignal}
          />

          {/* Section 3.5: Observed Behavioral Patterns (Prompt #21 & #40) */}
          {adaptiveState?.hypotheses?.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-coral-500 bg-coral-500/10 px-2.5 py-0.5 rounded-full border border-coral-500/20">
                    Observed Behavioral Patterns
                  </span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs font-mono text-slate-500">
                    Empirical Working Hypotheses
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                  Non-diagnostic · Evidence-derived
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {adaptiveState.hypotheses.filter(h => h.status === 'supported' || h.status === 'candidate').map(h => (
                  <div key={h.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {h.statement}
                      </span>
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30">
                        {h.status === 'supported' ? 'Supported' : 'Candidate'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-sans leading-relaxed">
                      {h.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 3.6: Attention Analytics & Historical Patterns */}
          <AttentionAnalyticsSection sessions={sessions} />

          {/* Section 4: Practical Project Progression */}
          <GrowthProjectProgression
            projects={projectProgression}
            onInspectProject={(proj) => {
              setSelectedEvidence({
                title: `Build Progress: ${proj.name}`,
                conceptName: proj.name,
                displayDate: 'Practical Milestone',
                durationMinutes: 45,
                explainWithoutNotes: 'no',
                notes: `Advanced to ${proj.currentStage} stage in roadmap progression.`,
                worldConnection: `${proj.subjectName} → Hardware Engineering`
              });
            }}
          />

          {/* Section 5: Primary Development Timeline */}
          <div ref={timelineRef}>
            <GrowthTimeline
              events={timelineEvents}
              onSelectEvent={setSelectedEvidence}
            />
          </div>

        </div>
      ) : (
        /* ═══════════════════════════════════════════════════════════════
           VIEW 2: ACTIVITY ARCHIVE ("WHAT HAVE I DONE?")
           Historical logs, weekly hours, and raw task metrics
           ═══════════════════════════════════════════════════════════════ */
        <div className="space-y-8 anim-entrance-1">

          <div className="bg-stone-100 dark:bg-[#1F1D1B] p-4 rounded-2xl border border-stone-200 dark:border-[#2A2725] flex items-center justify-between text-xs font-mono">
            <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
              <Archive className="w-4 h-4 text-stone-500" />
              <span>
                Study history and task totals · <a className="underline" href="/achievements">Achievements and reflections</a>
                {' · '}<a className="underline" href="/trajectory">Skill progress</a>
              </span>
            </div>
            <button
              onClick={() => setViewMode('growth')}
              className="text-[#4D6B58] dark:text-[#5F826D] font-bold hover:underline cursor-pointer"
            >
              ← Return to Growth Mirror
            </button>
          </div>

          {/* Key Numerical Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {showStreaks && (
            <div className="card-workbench bg-white dark:bg-[#1F1D1B] rounded-3xl border border-stone-200 dark:border-[#2A2725] p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <Flame className="w-8 h-8 text-[#C25524]" />
                <span className="text-2xl font-black text-[#141312] dark:text-[#FAF8F5] font-mono">{streak}</span>
              </div>
              <div className="text-xs font-mono uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400">Learning Streak (days)</div>
            </div>
            )}

            <div className="card-workbench bg-white dark:bg-[#1F1D1B] rounded-3xl border border-stone-200 dark:border-[#2A2725] p-6 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <Clock className="w-8 h-8 text-[#3B5571] dark:text-[#486581]" />
                <span className="text-2xl font-black text-[#141312] dark:text-[#FAF8F5] font-mono">{totalHours}h {totalMinutes}m</span>
              </div>
              <div className="text-xs font-mono uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400">Total Study Time</div>
            </div>

            <div className="card-workbench bg-white dark:bg-[#1F1D1B] rounded-3xl border border-stone-200 dark:border-[#2A2725] p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <Target className="w-8 h-8 text-[#4D6B58] dark:text-[#5F826D]" />
                <span className="text-2xl font-black text-[#141312] dark:text-[#FAF8F5] font-mono">{stats.completedSubtasks}</span>
              </div>
              <div className="text-xs font-mono uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400">Completed Tasks</div>
            </div>

            <div className="card-workbench bg-white dark:bg-[#1F1D1B] rounded-3xl border border-stone-200 dark:border-[#2A2725] p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <TrendingUp className="w-8 h-8 text-[#8E5B8E]" />
                <span className="text-2xl font-black text-[#141312] dark:text-[#FAF8F5] font-mono">{stats.completionRate}%</span>
              </div>
              <div className="text-xs font-mono uppercase tracking-wider font-bold text-stone-500 dark:text-stone-400">Completion Rate</div>
            </div>
          </div>

          {/* Daily Goals Section */}
          <div className="card-workbench bg-white dark:bg-[#1F1D1B] rounded-3xl border border-stone-200 dark:border-[#2A2725] p-6 shadow-sm">
            <h2 className="text-xl font-bold text-[#141312] dark:text-[#FAF8F5] mb-4 flex items-center gap-2">
              <Target className="w-6 h-6 text-[#3B5571]" />
              Daily Goal Performance
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              {showStreaks && (
              <div className="text-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-3xl font-black text-indigo-600 font-mono">{dailyGoalStats.currentStreak}</div>
                <div className="text-xs font-mono text-slate-500 mt-1">Current Goal Streak</div>
              </div>
              )}
              <div className="text-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-3xl font-black text-emerald-600 font-mono">{dailyGoalStats.recentRate}%</div>
                <div className="text-xs font-mono text-slate-500 mt-1">Last 7 Days</div>
              </div>
              <div className="text-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-3xl font-black text-blue-600 font-mono">{dailyGoalStats.achievementRate}%</div>
                <div className="text-xs font-mono text-slate-500 mt-1">All Time Target Met</div>
              </div>
            </div>

            {/* Last 7 Days Chart */}
            <div className="space-y-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400">Last 7 Days Performance</h3>
              <div className="space-y-2">
                {dailyGoalStats.recent7Days.map((day) => {
                  const date = parseLocalDateKey(day.date) || new Date(day.date);
                  const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
                  const percentage = day.targetMinutes > 0 ? Math.round((day.actualMinutes / day.targetMinutes) * 100) : 0;

                  return (
                    <div key={day.date} className="flex items-center gap-3">
                      <div className="w-12 text-xs font-mono font-bold text-slate-600 dark:text-slate-400">{dayName}</div>
                      <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-full h-5 relative overflow-hidden">
                        <div
                          className={`h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold transition-all ${
                            day.achieved ? 'bg-emerald-500 text-white' : 'bg-blue-500 text-white'
                          }`}
                          style={{ width: `${Math.min(percentage, 100)}%` }}
                        >
                          {percentage > 20 && `${percentage}%`}
                        </div>
                      </div>
                      <div className="w-16 text-xs font-mono text-slate-500 text-right">
                        {Math.round(day.actualMinutes / 60 * 10) / 10}h
                      </div>
                      {day.achieved && (
                        <div className="w-5 h-5 text-emerald-500">
                          <Target className="w-4 h-4" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Weekly Hours Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-200 dark:border-slate-800 p-6 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-600" />
              Weekly Study Hours
            </h3>

            <div className="space-y-3">
              {weeklyHours.map((day, index) => (
                <div key={index} className="flex items-center gap-4">
                  <div className="w-12 text-xs font-mono font-bold text-slate-600 dark:text-slate-400">
                    {day.day}
                  </div>
                  <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-full h-5 relative overflow-hidden">
                    {!day.isFuture && (
                      <div
                        className="bg-blue-600 h-5 rounded-full transition-all duration-300 flex items-center justify-end pr-2"
                        style={{ width: `${maxWeeklyHours > 0 ? (day.hours / maxWeeklyHours) * 100 : 0}%` }}
                      >
                        <span className="text-[10px] font-mono text-white font-bold">{day.hours}h</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
              <span className="text-slate-500">Total this week:</span>
              <span className="font-bold text-slate-800 dark:text-white">
                {weeklyHours.filter(d => !d.isFuture).reduce((sum, day) => sum + day.hours, 0)} hours
              </span>
            </div>
          </div>

        </div>
      )}

      {/* ── EVIDENCE DEEP-DIVE MODAL ── */}
      {selectedEvidence && (
        <GrowthEvidenceModal
          event={selectedEvidence}
          onClose={() => setSelectedEvidence(null)}
        />
      )}

    </div>
  );
};

export default StatisticsPage;
