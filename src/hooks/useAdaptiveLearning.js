import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  resolveAdaptiveState, acceptAdaptiveRecommendation, rejectAdaptiveRecommendation,
  revertAdaptiveRecommendation, startExperiment as startAdaptiveExperiment,
  cancelActiveExperiment, RECOMMENDATION_TYPES
} from '../adaptive';
import { saveHypotheses, saveRecommendations } from '../adaptive/adaptiveStorage';
import { loadIdentity } from '../utils/identityRealityResolver';
import { recommendationAction } from '../utils/learningStages';

export function useAdaptiveLearning({ sessions, roadmap, taskCompletions, learningPlan, settings, updateSettings,
  selectedSubjectId, startFocusSession, isResettingRef }) {
  const [adaptiveTick, setAdaptiveTick] = useState(0);

  const adaptiveState = useMemo(() => {
    const currentIdentity = loadIdentity();
    const state = resolveAdaptiveState({
      sessions,
      subjects: roadmap,
      identity: currentIdentity,
      learningPlan,
      persist: false
    });
    state.recommendations = state.recommendations.filter(rec => {
      if (![RECOMMENDATION_TYPES.RECOVERY_MOMENTUM, RECOMMENDATION_TYPES.PREREQUISITE_SCAFFOLD,
        RECOMMENDATION_TYPES.SPACED_RETRIEVAL].includes(rec.type)) return true;
      return Boolean(recommendationAction(rec.type, roadmap, sessions, selectedSubjectId, settings, taskCompletions));
    });
    const trial = settings.durationTrial;
    if (!trial) {
      state.recommendations = state.recommendations.filter(rec =>
        rec.type !== RECOMMENDATION_TYPES.SESSION_DURATION || Number(settings.pomodoroWorkDuration) !== rec.suggestedValue);
      state.recommendations.forEach(rec => {
        if (rec.type !== RECOMMENDATION_TYPES.RESOURCE_MODE) rec.isAccepted = false;
      });
    }
    if (trial) {
      const card = state.recommendations.find(r => r.id === trial.id);
      if (card) {
        card.isAccepted = true;
        card.title = 'Focus duration trial';
        card.reason = trial.suggested + ' minutes per session';
      }
      else state.recommendations.unshift({ id: trial.id, type: RECOMMENDATION_TYPES.SESSION_DURATION,
        title: 'Focus duration trial', reason: trial.suggested + ' minutes per session', surface: 'NOW', isAccepted: true });
    }
    return state;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, roadmap, learningPlan, adaptiveTick, settings, selectedSubjectId, taskCompletions]);

  // Persist hypotheses and recommendations in a React useEffect, keeping useMemo 100% pure
  useEffect(() => {
    if (isResettingRef.current) return;
    if (adaptiveState?.hypotheses) {
      saveHypotheses(adaptiveState.hypotheses);
    }
    if (adaptiveState?.recommendations) {
      saveRecommendations(adaptiveState.recommendations);
    }
  }, [adaptiveState, isResettingRef]);

  const acceptRecommendation = useCallback((id, recommendation) => {
    const type = recommendation?.type;
    if (type === RECOMMENDATION_TYPES.SESSION_DURATION) {
      const suggested = Number(recommendation.suggestedValue);
      if (!Number.isFinite(suggested) || suggested < 1 || settings.durationTrial) return;
      updateSettings({ pomodoroWorkDuration: suggested, durationTrial: {
        id, previous: settings.pomodoroWorkDuration ?? 25, suggested
      } });
      acceptAdaptiveRecommendation(id, recommendation);
    } else {
      const action = recommendationAction(type, roadmap, sessions, selectedSubjectId, settings, taskCompletions);
      if (!action) return;
      startFocusSession(action.topic, action.minutes);
    }
    setAdaptiveTick(t => t + 1);
  }, [settings, updateSettings, roadmap, sessions, selectedSubjectId, startFocusSession, taskCompletions]);

  const rejectRecommendation = useCallback((id, hypothesisKey) => {
    rejectAdaptiveRecommendation(id, hypothesisKey);
    setAdaptiveTick(t => t + 1);
  }, []);

  const revertRecommendation = useCallback(id => {
    const trial = settings.durationTrial;
    if (trial?.id === id) {
      updateSettings({
        durationTrial: null,
        ...(Number(settings.pomodoroWorkDuration) === trial.suggested && { pomodoroWorkDuration: trial.previous })
      });
    }
    revertAdaptiveRecommendation(id);
    setAdaptiveTick(t => t + 1);
  }, [settings, updateSettings]);

  const startExperiment = useCallback((params) => {
    const exp = startAdaptiveExperiment(params);
    setAdaptiveTick(t => t + 1);
    return exp;
  }, []);

  const cancelExperiment = useCallback((id) => {
    cancelActiveExperiment(id);
    setAdaptiveTick(t => t + 1);
  }, []);

  return { adaptiveState, acceptRecommendation, rejectRecommendation, revertRecommendation, startExperiment, cancelExperiment, setAdaptiveTick };
}
