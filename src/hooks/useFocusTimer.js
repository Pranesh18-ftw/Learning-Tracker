import { loadIdentity } from '../utils/identityRealityResolver';
import { notifyFocusStarted, notifyFocusEnded } from '../services/focusIntegrityService';

export function focusMinutes(settings, weekdayMinutes) {
  return settings?.durationTrial || settings?.manualFocusDuration ? settings.pomodoroWorkDuration : weekdayMinutes || settings?.pomodoroWorkDuration || 25;
}

export function useFocusTimer(focusSession, setFocusSession, settings) {
  const startFocusSession = (taskToLaunch, durationMinutes = undefined) => {
    if (!taskToLaunch) return;
    const identityMins = loadIdentity()?.timeReality?.weekdayMinutes;
    const configuredMins = focusMinutes(settings, identityMins);
    const mins = Number(durationMinutes || taskToLaunch.time || configuredMins);
    const sessionId = taskToLaunch.sessionId || `session-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const sessionObj = {
      sessionId,
      id: sessionId,
      task: taskToLaunch,
      status: 'ready',
      targetMinutes: mins,
      timeLeftSeconds: mins * 60,
      sessionStartTime: null,
      sessionEndTime: null,
      elapsedMs: 0,
      pomodoroCycle: 1,
      completedCycles: 0,
      breakDurationMinutes: settings?.pomodoroBreakDuration || 5,
      isBreak: false
    };
    setFocusSession(sessionObj);
    notifyFocusStarted(sessionObj);
  };

  const beginFocusRunning = () => {
    setFocusSession(prev => {
      if (!prev) return null;
      const secs = typeof prev.timeLeftSeconds === 'number' && prev.timeLeftSeconds > 0
        ? prev.timeLeftSeconds
        : prev.targetMinutes * 60;
      const now = Date.now();
      return {
        ...prev,
        status: 'running',
        isBreak: false,
        initialStartTime: prev.initialStartTime || now,
        sessionStartTime: now,
        sessionEndTime: now + secs * 1000
      };
    });
  };

  const closePause = session => session.pausedAt == null ? {} : ({
    pausedAt: null,
    pauses: [...(session.pauses || []), { startTime: session.pausedAt, endTime: Date.now() }]
  });

  const pauseFocusSession = () => {
    setFocusSession(prev => {
      if (!prev || (prev.status !== 'running' && prev.status !== 'break')) return prev;
      const isBreak = prev.status === 'break';
      const remainingSecs = prev.sessionEndTime
        ? Math.max(0, Math.ceil((prev.sessionEndTime - Date.now()) / 1000))
        : (typeof prev.timeLeftSeconds === 'number' ? prev.timeLeftSeconds : (isBreak ? (prev.breakDurationMinutes || 5) * 60 : prev.targetMinutes * 60));
      const maxRemainingMs = prev.sessionStartTime && prev.sessionEndTime
        ? Math.max(0, prev.sessionEndTime - prev.sessionStartTime)
        : (typeof prev.timeLeftSeconds === 'number' ? prev.timeLeftSeconds : prev.targetMinutes * 60) * 1000;
      const additionalElapsed = (!isBreak && prev.sessionStartTime)
        ? Math.min(Date.now() - prev.sessionStartTime, maxRemainingMs)
        : 0;
      const maxTotalMs = (prev.targetMinutes || 25) * 60 * 1000;
      const newElapsedMs = isBreak ? (prev.elapsedMs || 0) : Math.min(maxTotalMs, (prev.elapsedMs || 0) + additionalElapsed);
      return {
        ...prev,
        status: isBreak ? 'break-paused' : 'paused',
        pausedAt: prev.pausedAt ?? Date.now(),
        timeLeftSeconds: remainingSecs,
        sessionStartTime: null,
        sessionEndTime: null,
        elapsedMs: newElapsedMs
      };
    });
  };

  const resumeFocusSession = () => {
    setFocusSession(prev => {
      if (!prev || (prev.status !== 'paused' && prev.status !== 'break-paused')) return prev;
      const isBreak = prev.status === 'break-paused';
      const secs = typeof prev.timeLeftSeconds === 'number' && prev.timeLeftSeconds > 0
        ? prev.timeLeftSeconds
        : (isBreak ? (prev.breakDurationMinutes || 5) * 60 : prev.targetMinutes * 60);
      return {
        ...prev,
        status: isBreak ? 'break' : 'running',
        ...(isBreak ? {} : closePause(prev)),
        sessionStartTime: Date.now(),
        sessionEndTime: Date.now() + secs * 1000
      };
    });
  };

  const extendFocusSession = (additionalMinutes = 5) => {
    const addMins = Number(additionalMinutes) || 5;
    const addSecs = addMins * 60;
    setFocusSession(prev => {
      if (!prev) return prev;
      const newTargetMinutes = (prev.targetMinutes || 25) + addMins;
      const currentRemaining = prev.sessionEndTime
        ? Math.max(0, Math.ceil((prev.sessionEndTime - Date.now()) / 1000))
        : (typeof prev.timeLeftSeconds === 'number' ? prev.timeLeftSeconds : prev.targetMinutes * 60);
      const newTimeLeft = currentRemaining + addSecs;
      const newEndTime = prev.sessionEndTime ? prev.sessionEndTime + (addSecs * 1000) : null;
      return {
        ...prev,
        targetMinutes: newTargetMinutes,
        timeLeftSeconds: newTimeLeft,
        sessionEndTime: newEndTime
      };
    });
  };

  const startFocusBreak = (breakMinutes = null) => {
    setFocusSession(prev => {
      if (!prev) return prev;
      const maxRemainingMs = prev.sessionStartTime && prev.sessionEndTime
        ? Math.max(0, prev.sessionEndTime - prev.sessionStartTime)
        : (typeof prev.timeLeftSeconds === 'number' ? prev.timeLeftSeconds : prev.targetMinutes * 60) * 1000;
      const additionalElapsed = (prev.status === 'running' && prev.sessionStartTime)
        ? Math.min(Date.now() - prev.sessionStartTime, maxRemainingMs)
        : 0;
      const newElapsedMs = (prev.elapsedMs || 0) + additionalElapsed;

      const resolvedBreakMins = Number(breakMinutes || prev.breakDurationMinutes || settings?.pomodoroBreakDuration || 5);
      const now = Date.now();
      return {
        ...prev,
        status: 'break',
        pausedAt: prev.pausedAt ?? now,
        isBreak: true,
        sessionStartTime: now,
        sessionEndTime: now + (resolvedBreakMins * 60 * 1000),
        timeLeftSeconds: resolvedBreakMins * 60,
        elapsedMs: newElapsedMs,
        breakDurationMinutes: resolvedBreakMins,
        completedCycles: (prev.completedCycles || 0) + 1
      };
    });
  };

  const resumeFocusFromBreak = (workMinutes = null) => {
    setFocusSession(prev => {
      if (!prev) return prev;
      const identityMins = loadIdentity()?.timeReality?.weekdayMinutes;
      const nextWorkMins = Number(workMinutes || settings?.pomodoroWorkDuration || identityMins || 25);
      const now = Date.now();
      const nextCycle = (prev.pomodoroCycle || 1) + 1;
      return {
        ...prev,
        status: 'running',
        isBreak: false,
        pomodoroCycle: nextCycle,
        ...closePause(prev),
        targetMinutes: (prev.targetMinutes || 0) + nextWorkMins,
        sessionStartTime: now,
        sessionEndTime: now + (nextWorkMins * 60 * 1000),
        timeLeftSeconds: nextWorkMins * 60
      };
    });
  };

  const openReflectionSession = () => {
    if (focusSession?.sessionId) {
      notifyFocusEnded(focusSession.sessionId);
    }
    setFocusSession(prev => {
      if (!prev) return null;
      if (prev.sessionId && prev.sessionId !== focusSession?.sessionId) {
        notifyFocusEnded(prev.sessionId);
      }
      const maxRemainingMs = prev.sessionStartTime && prev.sessionEndTime
        ? Math.max(0, prev.sessionEndTime - prev.sessionStartTime)
        : (typeof prev.timeLeftSeconds === 'number' ? prev.timeLeftSeconds : prev.targetMinutes * 60) * 1000;
      const additionalElapsed = (prev.status === 'running' && prev.sessionStartTime)
        ? Math.min(Date.now() - prev.sessionStartTime, maxRemainingMs)
        : 0;
      const maxTotalMs = (prev.targetMinutes || 25) * 60 * 1000;
      const newElapsedMs = Math.min(maxTotalMs, (prev.elapsedMs || 0) + additionalElapsed);
      return {
        ...prev,
        status: 'reflection',
        ...closePause(prev),
        finishedAt: Date.now(),
        timeLeftSeconds: 0,
        sessionStartTime: null,
        sessionEndTime: null,
        elapsedMs: newElapsedMs
      };
    });
  };

  return { startFocusSession, beginFocusRunning, pauseFocusSession, resumeFocusSession, extendFocusSession, startFocusBreak, resumeFocusFromBreak, openReflectionSession };
}
