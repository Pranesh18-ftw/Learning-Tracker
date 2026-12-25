import { GuidedPractice, StudyChoices, RecallPanel } from './StudyChoices';
import { learningStages, reviewQueue, topicKey } from '../utils/learningStages';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRoadmap } from '../context/RoadmapContext';
import { parseLocalDateKey, getLocalDateKey, addDaysToDateKey } from '../utils/dateUtils';
import { CURATED_ROADMAPS } from '../data/curatedRoadmaps';
import LearningVisual from './LearningVisual';
import VisualGuidedPath from './VisualGuidedPath';
import OpenInContextLinks from './OpenInContextLinks';
import AdaptiveInterventionCard from './AdaptiveInterventionCard';
import { resolveLearningVisual, resolveProofCriteria, resolveChallengePrompt } from '../utils/visualResolver';
import { resolveTaskWhyTrace } from '../utils/whyResolver';
import { updateTrajectoryDestination } from '../utils/trajectoryResolver';
import { loadIdentity } from '../utils/identityRealityResolver';
import { Play, CheckCircle2, RotateCcw, Clock, BookOpen, Trophy, Compass, X, Layers } from 'lucide-react';

const DashboardTasks = () => {
  const navigate = useNavigate();
  const {
    subjects,
    getNextSubtask,
    getNextSubtaskForSubject,
    completeSubtask,
    completeTask,
    toggleSubtask,
    toggleTaskCompletion,
    addFocusSession,
    isTaskCompleted,
    sessions,
    taskCompletions,
    updateSettings,
    setLearningPlan,
    learningPlan,
    storeCompleteAction,
    undoLastAction,
    clearLastAction,
    lastAction,
    settings,
    selectedSubjectId,
    setSelectedSubjectId,
    importRoadmap,
    startFocusSession,
    currentLearningContext,
    selectLearningContext,
    adaptiveState,
    acceptRecommendation,
    rejectRecommendation,
    revertRecommendation
  } = useRoadmap();

  // Workflow states: 'idle' | 'focus' | 'reflection' | 'postpone'
  const [workflowState, setWorkflowState] = useState('idle');
  const [nextTask, setNextTask] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);

  // Progressive Disclosure: Proof Criteria, Global Why & Daily Mission Structure
  const [showCriteria, setShowCriteria] = useState(false);
  const [showWhy, setShowWhy] = useState(false);
  const [showMissionBrief, setShowMissionBrief] = useState(false);

  // Identity Time Reality Synchronization
  const [identityState, setIdentityState] = useState(() => loadIdentity());

  useEffect(() => {
    const handleIdentityUpdated = (e) => {
      setIdentityState(e.detail || loadIdentity());
    };
    window.addEventListener('learningTracker_identity_updated', handleIdentityUpdated);
    return () => window.removeEventListener('learningTracker_identity_updated', handleIdentityUpdated);
  }, []);

  // Timer State derived directly from Identity & Settings
  const weekly = identityState?.timeReality;
  const day = new Date().getDay();
  const weekendHours = day === 6 ? weekly?.saturdayHours : day === 0 ? weekly?.sundayHours : null;
  // A weekend budget may span several blocks. Never launch the whole day as one timer.
  const availableBlockMinutes = weekendHours == null ? weekly?.weekdayMinutes :
    Math.min(Math.max(5, Math.round(weekendHours * 60)), settings?.pomodoroWorkDuration || 25);
  const defaultDurationMinutes = availableBlockMinutes || settings?.pomodoroWorkDuration || 25;
  const [timeLeft, setTimeLeft] = useState(defaultDurationMinutes * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const endTimeRef = useRef(null);
  const sessionStartTimeRef = useRef(null);
  const elapsedMsRef = useRef(0);
  const timerIntervalRef = useRef(null);

  // Keep timer synced with updated identity settings when not running
  useEffect(() => {
    if (!isTimerRunning) {
      setTimeLeft(defaultDurationMinutes * 60);
    }
  }, [defaultDurationMinutes, isTimerRunning]);

  // Reflection Modal Form
  const [reflectionNotes, setReflectionNotes] = useState('');
  const [reflectionDifficulty, setReflectionDifficulty] = useState('medium');
  const [reflectionMinutes, setReflectionMinutes] = useState(defaultDurationMinutes);

  // Postpone Form
  const [postponeDate, setPostponeDate] = useState('');

  // Handle Escape key dismissal for dialog states
  useEffect(() => {
    if (workflowState !== 'reflection' && workflowState !== 'postpone') return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setWorkflowState('idle');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [workflowState]);

  // Helper to extract task details from learning plan entry
  const findTaskDetailsFromLearningPlan = useCallback(
    (learningTask, subjectsArray) => {
      if (!learningTask || !Array.isArray(subjectsArray)) return null;

      const subject = subjectsArray.find(s => s.id === learningTask.subjectId);
      const phase = subject?.phases?.find(p => p.id === learningTask.phaseId);
      const task = phase?.tasks?.find(t => t.id === learningTask.taskId);

      if (!subject || !phase || !task) return null;

      if (learningTask.subtaskId) {
        const subtask = task.subtasks?.find(s => s.id === learningTask.subtaskId);
        if (!subtask || subtask.completed) return null;

        return {
          id: subtask.id,
          name: subtask.name,
          subjectId: subject.id,
          subjectName: subject.name,
          phaseId: phase.id,
          phaseName: phase.name,
          taskId: task.id,
          taskName: task.name,
          subtaskId: subtask.id,
          time: task.time || defaultDurationMinutes,
          difficulty: task.difficulty || 'medium',
          learningUnits: task.learningUnits || [],
          doingTasks: task.doingTasks || [],
          whyItMatters: task.whyItMatters || null,
          depth: task.depth || null,
          practicalFailureModes: task.practicalFailureModes || [],
          highLeverageConcepts: task.highLeverageConcepts || [],
          consequences: task.consequences || [],
          evidenceExpected: task.evidenceExpected || null,
          learningMode: task.learningMode || null,
          adaptationRules: subject.adaptationRules || [],
          learningPlanEntryId: learningTask.id,
          isLearningPlanTask: true
        };
      }

      if (!task.subtasks?.length && !task.completed) {
        return {
          id: task.id,
          name: task.name,
          subjectId: subject.id,
          subjectName: subject.name,
          phaseId: phase.id,
          phaseName: phase.name,
          taskId: task.id,
          taskName: task.name,
          subtaskId: null,
          time: task.time || defaultDurationMinutes,
          difficulty: task.difficulty || 'medium',
          learningUnits: task.learningUnits || [],
          doingTasks: task.doingTasks || [],
          whyItMatters: task.whyItMatters || null,
          depth: task.depth || null,
          practicalFailureModes: task.practicalFailureModes || [],
          highLeverageConcepts: task.highLeverageConcepts || [],
          consequences: task.consequences || [],
          evidenceExpected: task.evidenceExpected || null,
          learningMode: task.learningMode || null,
          adaptationRules: subject.adaptationRules || [],
          learningPlanEntryId: learningTask.id,
          isLearningPlanTask: true
        };
      }

      return null;
    },
    [defaultDurationMinutes]
  );

  const today = getLocalDateKey();
  const topics = useMemo(() => learningStages(subjects, sessions, taskCompletions, settings, selectedSubjectId, today),
    [subjects, sessions, taskCompletions, settings, selectedSubjectId, today]);
  const queue = useMemo(() => reviewQueue(topics), [topics]);
  const currentTopic = nextTask && topics.find(t => t.key === topicKey(nextTask));
  const guided = Boolean(settings?.guidedPractice);
  const previousDeferrals = selectedTask && (learningPlan || []).find(e => topicKey(e) === topicKey(selectedTask))?.deferrals;
  const [showHelp, setShowHelp] = useState(false);
  const tomorrow = addDaysToDateKey(today, 1);
  const validPostpone = /^\d{4}-\d{2}-\d{2}$/.test(postponeDate) &&
    postponeDate >= tomorrow && Boolean(parseLocalDateKey(postponeDate));
  const scheduled = useMemo(() => (learningPlan || [])
    .filter(entry => parseLocalDateKey(entry.scheduledDate) && (!selectedSubjectId || entry.subjectId === selectedSubjectId))
    .sort((a, b) => String(a.scheduledDate).localeCompare(String(b.scheduledDate)))
    .map(entry => ({ entry, task: findTaskDetailsFromLearningPlan(entry, subjects) }))
    .filter(item => item.task), [learningPlan, selectedSubjectId, findTaskDetailsFromLearningPlan, subjects]);

  // Synchronize next task
  useEffect(() => {
    // 1. Check if canonical currentLearningContext is selected for active domain (or globally)
    if (
      currentLearningContext &&
      (!selectedSubjectId || currentLearningContext.subjectId === selectedSubjectId) &&
      subjects?.length > 0
    ) {
      const subject = subjects.find(s => s.id === currentLearningContext.subjectId);
      const phase = subject?.phases?.find(p => p.id === currentLearningContext.phaseId);
      const task = phase?.tasks?.find(t => t.id === currentLearningContext.taskId);
      if (task) {
        if (currentLearningContext.subtaskId) {
          const subtask = task.subtasks?.find(s => s.id === currentLearningContext.subtaskId || s.name === currentLearningContext.subtaskId);
          if (subtask && !subtask.completed) {
            setNextTask({
              id: subtask.id || subtask.name,
              subtaskId: subtask.id || subtask.name,
              name: subtask.name,
              subjectId: subject.id,
              subjectName: subject.name,
              phaseId: phase.id,
              phaseName: phase.name,
              taskId: task.id,
              taskName: task.name,
              conceptId: subtask.conceptId || task.conceptId || null,
              visualId: subtask.visualId || task.visualId || null,
              learningVisual: subtask.learningVisual || task.learningVisual || null,
              time: defaultDurationMinutes || task.time || 25,
              difficulty: task.difficulty || 'medium',
              learningUnits: task.learningUnits || [],
              doingTasks: task.doingTasks || [],
              whyItMatters: task.whyItMatters || null,
              depth: task.depth || null,
              practicalFailureModes: task.practicalFailureModes || [],
              highLeverageConcepts: task.highLeverageConcepts || [],
              consequences: task.consequences || [],
              evidenceExpected: task.evidenceExpected || null,
              learningMode: task.learningMode || null,
              adaptationRules: subject.adaptationRules || [],
              isLearningPlanTask: false
            });
            return;
          }
        } else if (!task.completed) {
          setNextTask({
            id: task.id,
            name: task.name,
            subjectId: subject.id,
            subjectName: subject.name,
            phaseId: phase.id,
            phaseName: phase.name,
            taskId: task.id,
            taskName: task.name,
            subtaskId: null,
            conceptId: task.conceptId || null,
            visualId: task.visualId || null,
            learningVisual: task.learningVisual || null,
            time: defaultDurationMinutes || task.time || 25,
            difficulty: task.difficulty || 'medium',
            learningUnits: task.learningUnits || [],
            doingTasks: task.doingTasks || [],
            whyItMatters: task.whyItMatters || null,
            depth: task.depth || null,
            practicalFailureModes: task.practicalFailureModes || [],
            highLeverageConcepts: task.highLeverageConcepts || [],
            consequences: task.consequences || [],
            evidenceExpected: task.evidenceExpected || null,
            learningMode: task.learningMode || null,
            adaptationRules: subject.adaptationRules || [],
            isLearningPlanTask: false
          });
          return;
        }
      }
      // If completed or removed within this subject, clear canonical context so it gracefully falls back
      selectLearningContext(null);
    }

    const due = scheduled.find(({ entry }) => entry.scheduledDate <= today);
    if (due) {
      setNextTask(due.task);
      return;
    }

    const skip = (subjectId, phaseId, taskId, subtaskId) => scheduled.some(({ entry }) =>
      entry.subjectId === subjectId && entry.phaseId === phaseId &&
      entry.taskId === taskId && (entry.subtaskId || null) === subtaskId);
    const task = selectedSubjectId ? getNextSubtaskForSubject(selectedSubjectId, skip) : getNextSubtask(skip);
    if (task) {
      setNextTask({
        ...task,
        time: task.time || defaultDurationMinutes,
        isLearningPlanTask: false
      });
    } else {
      setNextTask(null);
    }
  }, [scheduled, today, subjects, getNextSubtask, getNextSubtaskForSubject, selectedSubjectId, learningPlan, findTaskDetailsFromLearningPlan, defaultDurationMinutes, currentLearningContext, selectLearningContext]);

  // Unification Pass #19: Global Why Trace (Task -> Capability -> Trajectory)
  const whyTrace = useMemo(() => {
    return resolveTaskWhyTrace(nextTask);
  }, [nextTask]);

  // Mission Context Detection for Part 4 Daily Experience
  const hasDailyMissionContext = useMemo(() => {
    if (!nextTask) return false;
    return Boolean(
      (nextTask.learningUnits && nextTask.learningUnits.length > 0) ||
      (nextTask.doingTasks && nextTask.doingTasks.length > 0) ||
      nextTask.evidenceExpected ||
      (nextTask.practicalFailureModes && nextTask.practicalFailureModes.length > 0) ||
      (nextTask.consequences && nextTask.consequences.length > 0)
    );
  }, [nextTask]);

  // Active Subject & Phase
  const activeSubject = useMemo(() => {
    if (!subjects || !subjects.length) return null;
    if (selectedSubjectId) {
      return subjects.find(s => s.id === selectedSubjectId) || subjects[0];
    }
    if (nextTask?.subjectId) {
      return subjects.find(s => s.id === nextTask.subjectId) || subjects[0];
    }
    return subjects[0];
  }, [subjects, selectedSubjectId, nextTask]);

  const activePhase = useMemo(() => {
    if (!activeSubject?.phases?.length) return null;
    if (nextTask?.phaseId) {
      return activeSubject.phases.find(p => p.id === nextTask.phaseId) || activeSubject.phases[0];
    }
    return activeSubject.phases[0];
  }, [activeSubject, nextTask]);

  // Data-Driven Visual Object Resolution
  const resolvedVisual = useMemo(() => {
    if (!nextTask) return { type: 'none' };
    return resolveLearningVisual(nextTask, nextTask, activeSubject);
  }, [nextTask, activeSubject]);

  // Concrete Proof Criteria Resolution
  const proofCriteria = useMemo(() => {
    if (!nextTask) return [];
    return resolveProofCriteria(nextTask, nextTask, activeSubject);
  }, [nextTask, activeSubject]);

  // Natural Challenge Prompt
  const challengePrompt = useMemo(() => {
    if (!nextTask) return '';
    return resolveChallengePrompt(nextTask, nextTask);
  }, [nextTask]);

  // Guided Path Frames
  const guidedFrames = useMemo(() => {
    if (!activePhase?.tasks) return [];
    const frames = [];

    activePhase.tasks.forEach((task) => {
      if (task.subtasks && task.subtasks.length > 0) {
        task.subtasks.forEach((subtask) => {
          frames.push({
            id: subtask.id,
            name: subtask.name,
            taskName: task.name,
            completed: Boolean(subtask.completed),
            isCurrent: nextTask && (nextTask.subtaskId === subtask.id || nextTask.id === subtask.id),
            raw: {
              subjectId: activeSubject.id,
              subjectName: activeSubject.name,
              phaseId: activePhase.id,
              phaseName: activePhase.name,
              taskId: task.id,
              taskName: task.name,
              subtaskId: subtask.id,
              name: subtask.name,
              time: task.time || defaultDurationMinutes
            }
          });
        });
      } else {
        const completed = isTaskCompleted(task);
        frames.push({
          id: task.id,
          name: task.name,
          taskName: task.name,
          completed,
          isCurrent: nextTask && nextTask.taskId === task.id,
          raw: {
            subjectId: activeSubject.id,
            subjectName: activeSubject.name,
            phaseId: activePhase.id,
            phaseName: activePhase.name,
            taskId: task.id,
            taskName: task.name,
            subtaskId: null,
            name: task.name,
            time: task.time || defaultDurationMinutes
          }
        });
      }
    });

    return frames;
  }, [activePhase, activeSubject, nextTask, isTaskCompleted, defaultDurationMinutes]);

  // Latest evidence record (calibrated to selected domain or global)
  const relevantSessions = useMemo(() => {
    if (!sessions || sessions.length === 0) return [];
    return selectedSubjectId
      ? sessions.filter(s => s.subjectId === selectedSubjectId)
      : sessions;
  }, [sessions, selectedSubjectId]);

  const latestProof = useMemo(() => {
    if (!relevantSessions || relevantSessions.length === 0) return null;
    const sorted = [...relevantSessions].reverse();
    return sorted.find(s => s.notes && s.notes.trim().length > 0) || sorted[0];
  }, [relevantSessions]);

  // Wall-Clock Accurate Timer Tick
  const tickTimer = useCallback(() => {
    if (!endTimeRef.current) return;
    const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
    setTimeLeft(remaining);

    if (remaining <= 0) {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      setIsTimerRunning(false);
      endTimeRef.current = null;
      const totalElapsedMs = elapsedMsRef.current + (sessionStartTimeRef.current ? Date.now() - sessionStartTimeRef.current : 0);
      const minutesSpent = Math.max(1, Math.round(totalElapsedMs / 60000));
      setReflectionMinutes(minutesSpent);
      setWorkflowState('reflection');
    }
  }, []);

  // Start Focus
  const handleStartFocus = (taskToLaunch = nextTask, minutes) => {
    if (!taskToLaunch) return;
    const taskMinutes = minutes || defaultDurationMinutes || taskToLaunch.time || 25;
    const launchPayload = {
      ...taskToLaunch,
      resumePoint: topics.find(t => t.key === topicKey(taskToLaunch))?.resumePoint,
      time: taskMinutes
    };
    if (selectLearningContext && taskToLaunch.subjectId && taskToLaunch.taskId) {
      selectLearningContext({
        id: taskToLaunch.subtaskId || taskToLaunch.taskId,
        taskId: taskToLaunch.taskId,
        subtaskId: taskToLaunch.subtaskId || null,
        name: taskToLaunch.name,
        taskName: taskToLaunch.taskName || taskToLaunch.name,
        subjectId: taskToLaunch.subjectId,
        subjectName: taskToLaunch.subjectName,
        phaseId: taskToLaunch.phaseId,
        phaseName: taskToLaunch.phaseName
      });
    }
    if (startFocusSession) {
      startFocusSession(launchPayload, taskMinutes);
      return;
    }
    setSelectedTask(launchPayload);
    setTimeLeft(taskMinutes * 60);
    elapsedMsRef.current = 0;
    sessionStartTimeRef.current = Date.now();
    endTimeRef.current = Date.now() + taskMinutes * 60 * 1000;
    setIsTimerRunning(true);
    setWorkflowState('focus');

    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = setInterval(tickTimer, 250);
  };

  // Pause Focus
  const handlePauseFocus = () => {
    if (!isTimerRunning) return;
    if (endTimeRef.current) {
      const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setTimeLeft(remaining);
    }
    if (sessionStartTimeRef.current) {
      elapsedMsRef.current += Date.now() - sessionStartTimeRef.current;
      sessionStartTimeRef.current = null;
    }
    endTimeRef.current = null;
    setIsTimerRunning(false);
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
  };

  // Resume Focus
  const handleResumeFocus = () => {
    if (isTimerRunning) return;
    const targetSeconds = timeLeft > 0 ? timeLeft : defaultDurationMinutes * 60;
    sessionStartTimeRef.current = Date.now();
    endTimeRef.current = Date.now() + targetSeconds * 1000;
    setIsTimerRunning(true);

    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = setInterval(tickTimer, 250);
  };

  // Open Reflection Modal
  const handleOpenReflection = (task = selectedTask || nextTask) => {
    setSelectedTask(task);
    setReflectionNotes('');
    setReflectionDifficulty('medium');
    handlePauseFocus();
    const totalElapsedMs = elapsedMsRef.current + (sessionStartTimeRef.current ? Date.now() - sessionStartTimeRef.current : 0);
    const calculatedMins = Math.floor(totalElapsedMs / 60000) || '';
    setReflectionMinutes(workflowState === 'focus' ? calculatedMins : '');
    setWorkflowState('reflection');
  };

  // Commit Reflection & Evidence
  const handleCommitEvidence = () => {
    if (!selectedTask) return;

    const task = selectedTask;
    const durationNum = Number(reflectionMinutes);
    if (!Number.isFinite(durationNum) || durationNum < 1 || durationNum > 1440) return;

    let completion = null;
    const targetSubtaskId =
      task.subtaskId ||
      (task.taskId && task.id !== task.taskId ? task.id : null);

    if (targetSubtaskId) {
      completion = completeSubtask({
        subjectId: task.subjectId,
        phaseId: task.phaseId,
        taskId: task.taskId,
        subtaskId: targetSubtaskId,
        durationMinutes: durationNum,
        notes: reflectionNotes.trim() || 'Completed without notes.',
        difficulty: reflectionDifficulty
      });
    } else {
      completion = completeTask({
        subjectId: task.subjectId,
        phaseId: task.phaseId,
        taskId: task.taskId,
        durationMinutes: durationNum,
        notes: reflectionNotes.trim() || 'Completed without notes.',
        difficulty: reflectionDifficulty
      });
    }

    const session = addFocusSession({
      subjectId: task.subjectId,
      phaseId: task.phaseId,
      taskId: task.taskId,
      subtaskId: targetSubtaskId || null,
      durationMinutes: durationNum,
      type: 'task-completion',
      notes: reflectionNotes.trim() || 'Completed without notes.',
      difficulty: reflectionDifficulty
    });

    const lpEntry = task.learningPlanEntryId
      ? (learningPlan || []).find(e => e.id === task.learningPlanEntryId)
      : null;

    storeCompleteAction(
      targetSubtaskId || task.taskId,
      session?.id,
      completion?.id,
      {
        subjectId: task.subjectId,
        phaseId: task.phaseId,
        taskId: task.taskId,
        subtaskId: targetSubtaskId,
        taskDetails: task,
        learningPlanEntry: lpEntry
      }
    );

    if (task.learningPlanEntryId) {
      setLearningPlan(prev =>
        (prev || []).filter(entry => entry.id !== task.learningPlanEntryId)
      );
    }

    setWorkflowState('idle');
    setSelectedTask(null);
    setReflectionNotes('');
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setIsTimerRunning(false);

  };

  // Direct / Quick Finish Take (Retains original fast-completion capability without forcing timer modal)
  const handleQuickComplete = (taskToComplete = nextTask) => {
    if (!taskToComplete) return;

    const targetSubtaskId =
      taskToComplete.subtaskId ||
      (taskToComplete.taskId && taskToComplete.id !== taskToComplete.taskId ? taskToComplete.id : null);

    let completion = null;
    if (targetSubtaskId) {
      completion = completeSubtask({
        subjectId: taskToComplete.subjectId,
        phaseId: taskToComplete.phaseId,
        taskId: taskToComplete.taskId,
        subtaskId: targetSubtaskId,
        durationMinutes: 0,
        notes: 'Self-reported completion outside the timer.'
      });
    } else {
      completion = completeTask({
        subjectId: taskToComplete.subjectId,
        phaseId: taskToComplete.phaseId,
        taskId: taskToComplete.taskId,
        durationMinutes: 0,
        notes: 'Completed milestone from dashboard.',
        difficulty: 'medium'
      });
    }

    // A manual check-off records completion without inventing study time.
    if (!completion) return;

    const lpEntry = taskToComplete.learningPlanEntryId
      ? (learningPlan || []).find(e => e.id === taskToComplete.learningPlanEntryId)
      : null;

    storeCompleteAction(
      targetSubtaskId || taskToComplete.taskId,
      null,
      completion?.id,
      {
        subjectId: taskToComplete.subjectId,
        phaseId: taskToComplete.phaseId,
        taskId: taskToComplete.taskId,
        subtaskId: targetSubtaskId,
        taskDetails: taskToComplete,
        learningPlanEntry: lpEntry
      }
    );

    if (taskToComplete.learningPlanEntryId) {
      setLearningPlan(prev =>
        (prev || []).filter(entry => entry.id !== taskToComplete.learningPlanEntryId)
      );
    }

  };

  // Dedicated Undo Handler that immediately resurrects the undone subtask as nextTask
  const handleUndo = () => {
    const actionToUndo = lastAction;
    undoLastAction();
    if (actionToUndo?.partial || actionToUndo?.practiceOnly || actionToUndo?.review) return;
    if (actionToUndo?.taskDetails) {
      const restoredSubtaskId =
        actionToUndo.subtaskId ||
        actionToUndo.taskDetails.subtaskId ||
        (actionToUndo.taskDetails.taskId && actionToUndo.taskDetails.id !== actionToUndo.taskDetails.taskId
          ? actionToUndo.taskDetails.id
          : null);
      setNextTask({
        ...actionToUndo.taskDetails,
        id: restoredSubtaskId || actionToUndo.taskDetails.id,
        subtaskId: restoredSubtaskId,
        completed: false,
        time: actionToUndo.taskDetails.time || defaultDurationMinutes,
        isLearningPlanTask: Boolean(actionToUndo.learningPlanEntry)
      });

    }
  };

  // Toggle path step directly from Guided Path cards
  const handleTogglePathStep = (frame) => {
    if (!frame?.raw) return;
    const targetSubtaskId =
      frame.raw.subtaskId ||
      (frame.raw.taskId && frame.raw.id !== frame.raw.taskId ? frame.raw.id : null);

    if (frame.completed) {
      if (
        lastAction &&
        (lastAction.subtaskId === targetSubtaskId ||
          lastAction.subtaskId === frame.raw.taskId ||
          lastAction.subtaskId === frame.name)
      ) {
        handleUndo();
      } else {
        if (targetSubtaskId) {
          toggleSubtask(frame.raw.subjectId, frame.raw.phaseId, frame.raw.taskId, targetSubtaskId);
        } else {
          toggleTaskCompletion(frame.raw.subjectId, frame.raw.phaseId, frame.raw.taskId);
        }
        setNextTask({
          ...frame.raw,
          id: targetSubtaskId || frame.raw.taskId,
          subtaskId: targetSubtaskId,
          completed: false,
          time: frame.raw.time || defaultDurationMinutes,
          isLearningPlanTask: false
        });
      }
    } else {
      handleQuickComplete(frame.raw);
    }
  };

  // Postpone handlers
  const handleOpenPostpone = (task = nextTask) => {
    setSelectedTask(task);
    setShowHelp(false);
    setPostponeDate(addDaysToDateKey(getLocalDateKey(), 1));
    setWorkflowState('postpone');
  };

  const handleConfirmPostpone = () => {
    if (!selectedTask || !validPostpone) return;

    const newLearningPlanEntry = {
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      subjectId: selectedTask.subjectId,
      phaseId: selectedTask.phaseId,
      taskId: selectedTask.taskId,
      subtaskId: selectedTask.subtaskId || null,
      scheduledDate: postponeDate
    };

    setLearningPlan(prev => {
      const matches = e => e.subjectId === selectedTask.subjectId &&
        e.phaseId === selectedTask.phaseId && e.taskId === selectedTask.taskId &&
        (e.subtaskId || null) === (selectedTask.subtaskId || null);
      const existing = (prev || []).find(matches);
      return [...(prev || []).filter(e => !matches(e)), {
        ...newLearningPlanEntry, ...existing, scheduledDate: postponeDate,
        deferrals: (Number(existing?.deferrals) || 0) + 1
      }];
    });

    setWorkflowState('idle');
    setSelectedTask(null);
    selectLearningContext?.(null);
    setPostponeDate('');

  };

  // Switch active task to frame clicked on path
  const handleSelectFrame = (frame) => {
    if (!frame?.raw) return;
    setNextTask({
      id: frame.raw.subtaskId || frame.raw.taskId,
      name: frame.name,
      taskName: frame.taskName,
      subjectId: frame.raw.subjectId,
      subjectName: frame.raw.subjectName,
      phaseId: frame.raw.phaseId,
      phaseName: frame.raw.phaseName,
      taskId: frame.raw.taskId,
      subtaskId: frame.raw.subtaskId,
      time: frame.raw.time || defaultDurationMinutes,
      difficulty: 'medium',
      isLearningPlanTask: false
    });
    if (selectLearningContext) {
      selectLearningContext({
        id: frame.raw.subtaskId || frame.raw.taskId,
        taskId: frame.raw.taskId,
        subtaskId: frame.raw.subtaskId,
        name: frame.name,
        taskName: frame.taskName,
        subjectId: frame.raw.subjectId,
        subjectName: frame.raw.subjectName,
        phaseId: frame.raw.phaseId,
        phaseName: frame.raw.phaseName
      });
    }
  };

  // Format MM:SS
  const formatTimeStr = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Load Curated Pathway
  const handleLoadCurated = (curated) => {
    if (!curated?.subjects) return;
    const success = importRoadmap(curated);
    if (success && curated.subjects[0]) {
      setSelectedSubjectId(null);
      if (curated.id === 'electronics-embedded') {
        updateTrajectoryDestination({
          primaryRole: 'Embedded Systems Internship',
          role: 'Embedded Systems Internship',
          statement: 'I want to build real embedded systems and be ready for internship interviews.',
          mode: 'career'
        });
      } else if (curated.name) {
        updateTrajectoryDestination({
          primaryRole: `${curated.name} Specialist`,
          role: `${curated.name} Specialist`,
          statement: `Develop capability across ${curated.name}.`,
          mode: 'career'
        });
      }
    }
  };

  // =========================================================================
  // RENDER: FOCUS STATION (Tactile, Concentrated, Punchy)
  // =========================================================================
  if (workflowState === 'focus' && selectedTask) {
    const totalSecs = (selectedTask.time || 25) * 60;
    const progressPercent = Math.max(0, 100 - (timeLeft / totalSecs) * 100);

    return (
      <div className="min-h-[75vh] flex flex-col justify-between py-10 max-w-xl mx-auto text-center anim-pop">
        {/* Top Breadcrumb */}
        <div className="flex items-center justify-center gap-2 font-bold text-xs uppercase tracking-wider text-electric-600 dark:text-electric-400 bg-electric-50 dark:bg-electric-950/60 px-4 py-1.5 rounded-full border border-electric-200 dark:border-electric-900 w-fit mx-auto">
          <span>⚡ {selectedTask.subjectName}</span>
          <span>·</span>
          <span>{selectedTask.phaseName}</span>
        </div>

        {/* Central Focus Orb & Clock */}
        <div className="my-10 space-y-6">
          <div className="relative w-64 h-64 mx-auto rounded-full bg-white dark:bg-slate-900 border-8 border-electric-500 shadow-2xl flex flex-col items-center justify-center">
            <span className="font-mono text-5xl font-black text-slate-900 dark:text-white tracking-tight">
              {formatTimeStr(timeLeft)}
            </span>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
              {isTimerRunning ? 'Concentration Active' : 'Session Paused'}
            </span>
            <div className="w-36 h-2 bg-slate-100 dark:bg-slate-800 rounded-full mt-4 overflow-hidden">
              <div
                className="h-full bg-electric-600 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <h2 className="font-display font-black text-2xl sm:text-3xl text-slate-900 dark:text-white max-w-md mx-auto leading-snug">
            "{selectedTask.subtaskId ? selectedTask.name : selectedTask.name}"
          </h2>

          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Focus deeply on first principles. Close secondary tabs and distraction sources.
          </p>
        </div>

        {/* Tactile Controls */}
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={isTimerRunning ? handlePauseFocus : handleResumeFocus}
            className="btn-tactile-ghost px-6 py-3 text-sm"
          >
            {isTimerRunning ? '⏸️ PAUSE' : '▶️ RESUME'}
          </button>

          <button
            onClick={() => handleOpenReflection(selectedTask)}
            className="btn-tactile-emerald px-8 py-3 text-sm flex items-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>COMPLETE TAKE</span>
          </button>

          <button
            onClick={() => {
              handlePauseFocus();
              setWorkflowState('idle');
            }}
            className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors px-3 py-2"
          >
            Abandon
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: REFLECTION DIALOG
  // =========================================================================
  if (workflowState === 'reflection' && selectedTask) {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 anim-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reflection-dialog-title"
      >
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl border-4 border-emerald-500">
          <div className="text-center space-y-1">
            <span className="text-3xl" aria-hidden="true">🎉</span>
            <h3 id="reflection-dialog-title" className="font-display font-black text-2xl text-slate-900 dark:text-white">
              Log completed work
            </h3>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {reflectionMinutes ? reflectionMinutes + ' minutes studied' : 'Enter your actual study time'}
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="reflection-notes-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                What can you explain or do from memory?
              </label>
              <textarea
                id="reflection-notes-input"
                value={reflectionNotes}
                onChange={(e) => setReflectionNotes(e.target.value)}
                placeholder="Describe one result or an example you can reproduce."
                rows={3}
                className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-2xl p-3 text-sm font-sans focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="reflection-time-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Time (Minutes)
                </label>
                <input
                  id="reflection-time-input"
                  type="number"
                  min="1"
                  value={reflectionMinutes}
                  onChange={(e) => setReflectionMinutes(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="reflection-difficulty-select" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Difficulty
                </label>
                <select
                  id="reflection-difficulty-select"
                  value={reflectionDifficulty}
                  onChange={(e) => setReflectionDifficulty(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:border-emerald-500"
                >
                  <option value="easy">Smooth Recall</option>
                  <option value="medium">Moderate Effort</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>

            <div className="pt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setWorkflowState('idle')}
                className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                Discard
              </button>

              <button
                type="button"
                disabled={!(Number(reflectionMinutes) >= 1 && Number(reflectionMinutes) <= 1440)}
                onClick={handleCommitEvidence}
                className="btn-tactile-emerald px-6 py-2.5 text-sm"
              >
                Save and mark complete
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: POSTPONE DIALOG
  // =========================================================================
  if (workflowState === 'postpone' && selectedTask) {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 anim-pop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="postpone-dialog-title"
      >
        <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl p-6 space-y-4 shadow-2xl border-2 border-slate-200 dark:border-slate-800">
          <h3 id="postpone-dialog-title" className="font-display font-black text-xl text-slate-900 dark:text-white">
            Reschedule Milestone
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pick a new date for "{selectedTask.name}".
          </p>

          {previousDeferrals > 0 && <div className="space-y-2 text-sm">
            <p>You moved this task before. Would a smaller step help?</p>
            <div className="flex flex-wrap gap-3">
              <button className="font-semibold underline" onClick={() => {
                setWorkflowState('idle');
                handleStartFocus({ ...selectedTask, smallStep: true }, 5);
              }}>Try one example for 5 min</button>
              <button className="font-semibold underline" onClick={() => setShowHelp(!showHelp)}>I need help</button>
            </div>
            {showHelp && <GuidedPractice topic={selectedTask} criterion={proofCriteria?.[0]} />}
            <p>Or choose another day.</p>
          </div>}

          <label htmlFor="postpone-date-input" className="sr-only">
            Reschedule Date
          </label>
          <input
            id="postpone-date-input"
            type="date"
            value={postponeDate}
            min={tomorrow}
            onChange={(e) => setPostponeDate(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
          />

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setWorkflowState('idle')}
              className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!validPostpone}
              onClick={handleConfirmPostpone}
              className="btn-tactile-electric px-5 py-2 text-xs"
            >
              Confirm Reschedule
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasVisual = resolvedVisual && resolvedVisual.type !== 'none';

  // =========================================================================
  // RENDER: MAIN DASHBOARD V4 — TRUTHFUL, COLORFUL & ALIVE
  // =========================================================================
  return (
    <div className="space-y-6 py-2">

      {/* ── COMPLETION REWARD BANNER ── */}
      {lastAction && (!selectedSubjectId || !lastAction.taskDetails?.subjectId || lastAction.taskDetails.subjectId === selectedSubjectId) && (
        <div className="glass-panel-warm-interactive bg-emerald-950/40 border border-emerald-400/40 rounded-2xl p-4 flex items-center justify-between shadow-xl anim-pop backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center font-bold text-xl shadow-[0_0_15px_rgba(16,185,129,0.4)] border border-emerald-300/40">
              🎉
            </div>
            <div>
              <div className="font-display font-bold text-sm text-white">
                {lastAction.practiceOnly ? 'Practice saved' : lastAction.partial ? 'Partial session saved' : lastAction.review ? 'Review saved' : lastAction.taskDetails?.name
                  ? `Milestone Completed: “${lastAction.taskDetails.name}”`
                  : 'Study session saved.'}
              </div>
              <div className="text-xs font-medium text-emerald-300">
                {lastAction.partial || lastAction.practiceOnly ? 'Your task remains open.' : lastAction.review ? 'Recall recorded separately from task completion.' : 'Saved to your learning history.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              className="btn-tactile-coral px-4 py-2 text-xs flex items-center gap-1.5 shadow-sm rounded-full"
              title={lastAction.practiceOnly ? 'Undo practice' : lastAction.review ? 'Undo review' : lastAction.partial ? 'Undo partial session' : 'Undo this completion and restore milestone'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              id="dismiss-completion-banner-btn"
              onClick={() => {
                if (clearLastAction) clearLastAction();
                else if (storeCompleteAction) storeCompleteAction(null);
              }}
              className="p-1.5 rounded-xl text-emerald-200 hover:bg-white/10 transition-colors cursor-pointer"
              title="Dismiss notification"
              aria-label="Dismiss completion notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <RecallPanel queue={queue} onStart={startFocusSession} />
      {scheduled[0]?.entry.scheduledDate < today && nextTask && topicKey(nextTask) !== topicKey(scheduled[0].entry) && (
        <button className="text-sm underline" onClick={() => handleStartFocus(scheduled[0].task, 5)}>
          Also overdue: {scheduled[0].task.name} (start 5 min)
        </button>
      )}
      {nextTask ? (
        <div className="space-y-8">

          <section aria-labelledby="study-title" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 dark:bg-slate-900 dark:border-slate-700">
            <div className={hasVisual ? "grid lg:grid-cols-5 gap-6 items-center" : ""}>
              <div className="lg:col-span-3 min-w-0 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-300">
                  <span>Today's focus</span>
                  {nextTask.subjectName && <span className="border-l border-current pl-2">{nextTask.subjectName}</span>}
                </div>
                <h1 id="study-title" className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white break-words">
                  {nextTask.name || nextTask.taskName}
                </h1>
                {nextTask.subtaskId && nextTask.taskName !== nextTask.name && (
                  <p className="text-sm text-slate-500 dark:text-slate-300">{nextTask.taskName}</p>
                )}
                <p className="max-w-2xl leading-relaxed text-slate-700 dark:text-slate-200">{challengePrompt}</p>
                {currentTopic?.resumePoint && <p className="text-sm break-words"><strong>Pick up here</strong> {currentTopic.resumePoint}</p>}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={guided} onChange={e => updateSettings({ guidedPractice: e.target.checked })} />
                  Guide me through one example
                </label>
                {guided && <GuidedPractice key={topicKey(nextTask)} topic={nextTask} criterion={proofCriteria?.[0]} />}
                <div className="flex flex-wrap gap-3 pt-2">
                  <button onClick={() => handleStartFocus(nextTask)}
                    className="flex grow sm:grow-0 justify-center gap-2 items-center rounded-xl bg-teal-700 hover:bg-teal-800 px-5 py-3 font-semibold text-white">
                    <Play aria-hidden="true" className="w-4 h-4 fill-current" />
                    Start {defaultDurationMinutes || nextTask.time} min session
                  </button>
                  {defaultDurationMinutes !== 5 && <button onClick={() => handleStartFocus(nextTask, 5)}
                    className="flex grow sm:grow-0 justify-center items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 font-semibold text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Clock aria-hidden="true" className="w-4 h-4" />
                    Start with 5 min
                  </button>}
                  <StudyChoices key={topicKey(nextTask)} planned={defaultDurationMinutes} onStart={mins => handleStartFocus(nextTask, mins)} />
                </div>
                <div className="flex flex-wrap gap-x-6 text-sm text-slate-600 dark:text-slate-300">
                  <button className="py-2 hover:underline" onClick={() => handleOpenReflection(nextTask)}>Log completed work</button>
                  <button className="py-2 hover:underline" onClick={() => handleOpenPostpone(nextTask)}>Reschedule</button>
                </div>
              </div>
              {hasVisual && (
                <div className="lg:col-span-2 min-w-0">
                  <LearningVisual visual={resolvedVisual} taskName={nextTask.taskName || ''} conceptName={nextTask.name || ''} />
                </div>
              )}
            </div>
            <div className="mt-5 space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4">
                  {/* Proof Criteria (Conditional & Authentic) */}
                  {proofCriteria && proofCriteria.length > 0 && (
                    <div className="pt-1">
                      <button
                        aria-expanded={showCriteria}
                        onClick={() => setShowCriteria(!showCriteria)}
                        className="text-xs font-bold text-electric-600 dark:text-electric-400 hover:underline flex items-center gap-1"
                      >
                        <span>{showCriteria ? 'Hide checklist ▴' : 'Check your understanding ▾'}</span>
                      </button>

                      {showCriteria && (
                        <div className="mt-3 p-4 glass-panel-warm-interactive rounded-2xl text-xs font-medium text-slate-800 dark:text-slate-200 space-y-2 anim-pop">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-electric-600" />
                            Try without notes
                          </div>
                          {proofCriteria.map((criterion, idx) => (
                            <div key={idx} className="flex items-start gap-2">
                              <span className="text-emerald-500 font-bold shrink-0">✓</span>
                              <span>{criterion}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Global Why Trace (Prompt #19) */}
                  {whyTrace && (
                    <div className="pt-1">
                      <button
                        type="button"
                        aria-expanded={showWhy}
                        onClick={() => setShowWhy(!showWhy)}
                        className="text-xs font-mono font-bold text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1.5"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>{showWhy ? 'Hide Trajectory Context ▴' : `Why this matters for ${whyTrace.targetRole} ▾`}</span>
                      </button>

                      {showWhy && (
                        <div className="mt-2.5 p-3.5 glass-panel-warm-interactive rounded-2xl border border-violet-500/30 text-xs font-sans space-y-1.5 anim-pop">
                          <div className="flex items-center justify-between font-mono font-bold text-[11px] text-violet-800 dark:text-violet-300">
                            <span>CAPABILITY: {whyTrace.capabilityName}</span>
                            <span className="opacity-75">{whyTrace.clusterName}</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 text-xs leading-relaxed">
                            "{whyTrace.whyItMatters}"
                          </p>
                          <div className="pt-1 text-[10px] font-mono text-slate-400">
                            Targeting: <strong>{whyTrace.targetRole}</strong> · {whyTrace.targetTimeline}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Daily Mission Brief (Part 4: Understand · Apply · Produce · Verify · Recover · Connect) */}
                  {hasDailyMissionContext && (
                    <div className="pt-1">
                      <button
                        type="button"
                        aria-expanded={showMissionBrief}
                        onClick={() => setShowMissionBrief(!showMissionBrief)}
                        className="text-xs font-mono font-bold text-electric-600 dark:text-electric-400 hover:underline flex items-center gap-1.5"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>{showMissionBrief ? 'Hide study guide ▴' : 'Study guide ▾'}</span>
                      </button>

                      {showMissionBrief && (
                        <div className="mt-2.5 p-4 glass-panel-warm-interactive rounded-2xl text-xs space-y-3 anim-pop border border-white/12">
                          <div className="font-mono font-bold text-[11px] uppercase tracking-wider text-slate-500 pb-1 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                            <span>Mission Execution Structure</span>
                            <span className="text-[10px] text-electric-600 dark:text-electric-400 font-bold">Progressive Components</span>
                          </div>

                          {/* 1. UNDERSTAND */}
                          {nextTask.learningUnits && nextTask.learningUnits.length > 0 && (
                            <div className="space-y-1">
                              <span className="font-mono font-bold text-[10px] uppercase text-electric-600 dark:text-electric-400 block">
                                1. Understand (Learning Units)
                              </span>
                              <div className="space-y-1.5 pl-2.5 border-l-2 border-electric-300 dark:border-electric-700">
                                {nextTask.learningUnits.map((lu, idx) => (
                                  <div key={idx} className="text-slate-800 dark:text-slate-200">
                                    <span className="font-bold">• {lu.name || lu.title}</span>
                                    {lu.depth && <span className="ml-1.5 text-[10px] font-mono opacity-75">[{lu.depth}]</span>}
                                    {lu.whyItMatters && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{lu.whyItMatters}</p>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* 2 & 3. APPLY / PRACTICE */}
                          {((nextTask.doingTasks && nextTask.doingTasks.length > 0) || nextTask.learningMode) && (
                            <div className="space-y-1">
                              <span className="font-mono font-bold text-[10px] uppercase text-emerald-600 dark:text-emerald-400 block">
                                2 & 3. Apply & Practice (Activity Mode)
                              </span>
                              <div className="pl-2.5 border-l-2 border-emerald-300 dark:border-emerald-700 space-y-1">
                                {nextTask.doingTasks && nextTask.doingTasks.length > 0 ? (
                                  nextTask.doingTasks.map((dt, idx) => (
                                    <div key={idx} className="text-slate-800 dark:text-slate-200">
                                      <span className="font-bold">• {dt.name || dt.title}</span>
                                      {dt.mode && <span className="ml-1.5 px-1.5 py-0.2 rounded font-mono text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold uppercase">{dt.mode}</span>}
                                    </div>
                                  ))
                                ) : (
                                  <div className="text-slate-800 dark:text-slate-200">
                                    <span>Cognitive Mode: <strong>{nextTask.learningMode}</strong></span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* 4. PRODUCE */}
                          <div className="space-y-1">
                            <span className="font-mono font-bold text-[10px] uppercase text-coral-600 dark:text-coral-400 block">
                              4. Produce (Target Task)
                            </span>
                            <div className="pl-2.5 border-l-2 border-coral-300 dark:border-coral-700 text-slate-800 dark:text-slate-200 font-bold">
                              {nextTask.subtaskId ? nextTask.name : (nextTask.taskName || nextTask.name)}
                            </div>
                          </div>

                          {/* 5. VERIFY YOUR WORK */}
                          {nextTask.evidenceExpected && (
                            <div className="space-y-1">
                              <span className="font-mono font-bold text-[10px] uppercase text-blue-600 dark:text-blue-400 block">
                                5. Verify Your Work (Expected Evidence)
                              </span>
                              <div className="pl-2.5 border-l-2 border-blue-300 dark:border-blue-700 text-slate-700 dark:text-slate-300">
                                {nextTask.evidenceExpected}
                              </div>
                            </div>
                          )}

                          {/* 6. RECOVER */}
                          {((nextTask.practicalFailureModes && nextTask.practicalFailureModes.length > 0) || (nextTask.adaptationRules && nextTask.adaptationRules.length > 0)) && (
                            <div className="space-y-1">
                              <span className="font-mono font-bold text-[10px] uppercase text-amber-600 dark:text-amber-400 block">
                                6. Recover (Failure Mode & Resilience)
                              </span>
                              <div className="pl-2.5 border-l-2 border-amber-300 dark:border-amber-700 text-slate-700 dark:text-slate-300">
                                {nextTask.practicalFailureModes && nextTask.practicalFailureModes.length > 0 ? (
                                  <div>
                                    <span className="font-medium">Watch for: </span>
                                    <span>{nextTask.practicalFailureModes[0]}</span>
                                  </div>
                                ) : (
                                  <div>
                                    <span>Adaptive guidance: {nextTask.adaptationRules[0]?.action || 'Revisit governing intuition'}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* 7. CONNECTION */}
                          {(nextTask.whyItMatters || (nextTask.consequences && nextTask.consequences.length > 0)) && (
                            <div className="space-y-1">
                              <span className="font-mono font-bold text-[10px] uppercase text-violet-600 dark:text-violet-400 block">
                                7. Connection (Why This Matters & Unlocks Next)
                              </span>
                              <div className="pl-2.5 border-l-2 border-violet-300 dark:border-violet-700 text-slate-700 dark:text-slate-300 space-y-0.5">
                                {nextTask.whyItMatters && <p>{nextTask.whyItMatters}</p>}
                                {nextTask.consequences && nextTask.consequences.length > 0 && (
                                  <p className="text-[11px] font-mono text-violet-700 dark:text-violet-300">
                                    Unlocks downstream: {nextTask.consequences.join(', ')}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cross-Screen Open in Context Strip (Prompt #20) */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Related material
                    </span>
                    <OpenInContextLinks
                      item={{
                        ...nextTask,
                        taskId: nextTask.taskId || nextTask.id,
                        name: nextTask.name || nextTask.taskName
                      }}
                      showNow={false}
                      compact={true}
                    />
                  </div>

            </div>
          </section>

          <VisualGuidedPath
            frames={guidedFrames}
            activeFrameId={nextTask.id}
            onSelectFrame={handleSelectFrame}
            onToggleStep={handleTogglePathStep}
            phaseName={activePhase?.name}
            subjectName={activeSubject?.name}
          />

          {/* ══════════════════════════════════════════════════════════════
             3. RECENT PROVEN EVIDENCE ARCHIVE
             ══════════════════════════════════════════════════════════════ */}
          {latestProof && (
            <div className="tile-tactile p-6 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center font-bold text-xl shadow-[0_4px_16px_rgba(245,158,11,0.4)] shrink-0">
                  <Trophy className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Recent Reflection
                    </span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{latestProof.date || 'Recent'}</span>
                  </div>
                  <h4 className="font-display font-bold text-base text-slate-900 dark:text-white mt-0.5">
                    “{latestProof.notes || (latestProof.partial ? 'Partial session without notes.' : 'Completed without notes.')}”
                  </h4>
                </div>
              </div>

              <div className="font-bold text-xs glass-pill-warm px-4 py-2 rounded-xl border border-white/15 shadow-xs shrink-0 text-slate-700 dark:text-slate-200">
                {relevantSessions.length} {selectedSubjectId ? `Sessions in ${activeSubject?.name || 'Domain'}` : 'sessions'}
              </div>
            </div>
          )}

        </div>
      ) : scheduled.length ? (
        <section className="tile-tactile p-8 text-center space-y-4">
          <h2 className="text-xl font-bold">Next up on {scheduled[0].entry.scheduledDate}</h2>
          <p>{scheduled[0].task.name}</p>
          <button className="btn-tactile-electric px-5 py-3" onClick={() => handleStartFocus(scheduled[0].task, 5)}>
            Start 5 minutes now
          </button>
        </section>
      ) : (
        /* Empty / Concluded State */
        <div className="tile-tactile p-8 text-center max-w-xl mx-auto space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-emerald-500 text-white flex items-center justify-center text-3xl mx-auto shadow-lg">
            🎉
          </div>
          <h2 className="font-display font-black text-2xl text-slate-900 dark:text-white">
            {queue.length ? "Activities finished. Review is still open." : subjects && subjects.length > 0 ? "All tasks complete" : "Welcome to Learning Tracker"}
          </h2>
          {/* Custom Track Generator CTA */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4 text-left">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <Compass className="w-4 h-4 text-electric-600 dark:text-electric-400" />
                <span>Build or Import Custom Study Roadmap</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Choose a topic and add the first task you want to practice.
              </p>
            </div>
            <button
              type="button"
              id="dashboard-ai-generator-btn"
              onClick={() => navigate('/roadmap')}
              className="btn-tactile-electric px-4 py-2.5 text-xs sm:text-sm font-bold shrink-0 flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <Compass className="w-4 h-4 text-white" />
              <span>Open roadmap</span>
            </button>
          </div>

          <div className="space-y-3 pt-2 text-left">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Or choose a starting point
            </div>
            {CURATED_ROADMAPS.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4 hover:border-electric-500 transition-colors"
              >
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{c.name}</h4>
                  <p className="text-xs text-slate-500">{c.tagline}</p>
                </div>
                <button
                  onClick={() => handleLoadCurated(c)}
                  className="btn-tactile-electric px-4 py-2 text-xs shrink-0"
                >
                  Start Path ➔
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {adaptiveState?.recommendations?.filter(r => r.surface === 'NOW' && (!selectedSubjectId || !r.subjectId || r.subjectId === selectedSubjectId)).map(rec => (
        <AdaptiveInterventionCard
          key={rec.id}
          recommendation={rec}
          onAccept={acceptRecommendation}
          onReject={rejectRecommendation}
          onRevert={revertRecommendation}
        />
      ))}

    </div>
  );
};

export default DashboardTasks;
