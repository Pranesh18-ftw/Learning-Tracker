import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { RoadmapProvider, useRoadmap } from '../context/RoadmapContext';
import { learningStages, recommendationAction } from '../utils/learningStages';
import { RECOMMENDATION_TYPES as types, isRejectionActive } from '../adaptive';
import { getDueRevisionTopics } from '../services/revisionReminderService';
import { safeStorageSet } from '../utils/storage';
import { focusMinutes } from '../hooks/useFocusTimer';
import AdaptiveInterventionCard from '../components/AdaptiveInterventionCard';
import MasteryView from '../components/MasteryView';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const ids = { subjectId: 's', phaseId: 'p', taskId: 't', subtaskId: 'x' };
const subject = id => ({ id, name: id, phases: [{ id: 'p', name: 'Phase', tasks: [
  { id: 't', name: 'Circuits', subtasks: [{ id: 'x', name: 'Bias' }, { id: 'y', name: 'Voltage' }] }
] }] });
const roadmap = [subject('s'), subject('other')];
const attempt = (date, answer = 'yes') => ({ ...ids, id: date, date, durationMinutes: 5, explainWithoutNotes: answer });
const a = attempt('2026-10-01');
const b = attempt('2026-10-02');
const stage = (sessions, day = '2026-10-03') => learningStages(roadmap, sessions, [], {}, 's', day)[0].stage;

test('partial, practice, recall and repeated recall require distinct evidence', () => {
  expect(stage([])).toBe('Not started');
  expect(stage([{ ...a, partial: true }])).toBe('Learning');
  expect(stage([{ ...a, explainWithoutNotes: null }])).toBe('Practiced');
  expect(stage([a, { ...a, id: 'same-day' }])).toBe('Self-reported recall');
  expect(stage([b, a])).toBe('Self-reported recall');
  expect(stage([a, b, attempt('2026-10-03', 'partly')])).toBe('Needs another try');
  expect(stage([a, b], '2026-10-12')).toBe('Revision due');
  expect(stage([a, b, attempt('2026-10-12')], '2026-10-13')).toBe('Self-reported recall');
});

test('identical IDs in separate subjects and sibling tasks cannot share recall', () => {
  const data = learningStages(roadmap, [a, b], [], {}, 'all', '2026-10-03');
  expect(data.map(t => t.stage)).toEqual(['Self-reported recall', 'Not started', 'Not started', 'Not started']);
  const due = getDueRevisionTopics({ subjects: roadmap, sessions: [a, b], currentDateKey: '2026-10-13' });
  expect(due.dueTopics).toHaveLength(1);
  expect(due.mostOverdueTopic).toMatchObject(ids);
});

test('recommendations choose an actual scoped task or offer no action', () => {
  expect(recommendationAction(types.SPACED_RETRIEVAL, roadmap, [a], 'other', {})).toBeNull();
  expect(recommendationAction(types.SPACED_RETRIEVAL, roadmap, [a], 's', {})).toMatchObject({ minutes: 5, topic: { ...ids, reviewOnly: true } });
  expect(recommendationAction(types.PREREQUISITE_SCAFFOLD, roadmap, [a], 's', {})).toMatchObject({ minutes: 10, topic: { ...ids, reviewOnly: true } });
  expect(recommendationAction(types.RECOVERY_MOMENTUM, roadmap, [], 's', {}).topic).toMatchObject(ids);
});

describe('real provider and controls', () => {
  let root, host, ctx;
  function Capture() { ctx = useRoadmap(); return null; }
  function mount() {
    act(() => root.render(<RoadmapProvider><Capture /></RoadmapProvider>));
  }
  beforeEach(() => {
    localStorage.clear();
    safeStorageSet('roadmap', roadmap);
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); localStorage.clear(); });

  test('an accepted duration overrides the daily budget and can be reverted after reload', () => {
    mount();
    act(() => ctx.updateSettings({ pomodoroWorkDuration: 42 }));
    act(() => ctx.acceptRecommendation('timer', { type: types.SESSION_DURATION, suggestedValue: 30 }));
    expect(focusMinutes(ctx.settings, 55)).toBe(30);
    act(() => root.unmount());
    root = createRoot(host);
    mount();
    expect(ctx.adaptiveState.recommendations.find(r => r.id === 'timer').isAccepted).toBe(true);
    act(() => ctx.revertRecommendation('timer'));
    expect(ctx.settings.pomodoroWorkDuration).toBe(42);
    expect(ctx.settings.durationTrial).toBeNull();
    expect(focusMinutes(ctx.settings, 55)).toBe(55);
  });

  test('revert preserves a subsequent manual change', () => {
    mount();
    act(() => ctx.acceptRecommendation('timer', { type: types.SESSION_DURATION, suggestedValue: 30 }));
    act(() => ctx.updateSettings({ pomodoroWorkDuration: 45 }));
    act(() => ctx.revertRecommendation('timer'));
    expect(ctx.settings.pomodoroWorkDuration).toBe(45);
  });

  test('review logs real recall without consuming a scheduled item or checking off a task', () => {
    mount();
    const plan = [{ ...ids, id: 'scheduled', scheduledDate: '2026-11-01' }];
    act(() => ctx.setLearningPlan(plan));
    act(() => ctx.acceptRecommendation('scaffold', { type: types.PREREQUISITE_SCAFFOLD }));
    expect(ctx.focusSession.targetMinutes).toBe(10);
    expect(ctx.focusSession.task.reviewOnly).toBe(true);
    act(() => ctx.abandonFocusSession());
    expect(ctx.sessions).toHaveLength(0);
    act(() => ctx.startFocusSession({ ...ids, id: 'x', reviewOnly: true, learningPlanEntryId: 'scheduled' }, 5));
    act(() => ctx.beginFocusRunning());
    const clock = jest.spyOn(Date, 'now').mockReturnValue(ctx.focusSession.sessionEndTime);
    try { act(() => ctx.openReflectionSession()); } finally { clock.mockRestore(); }
    act(() => ctx.commitFocusSession({ explainWithoutNotes: 'yes' }));
    expect(ctx.sessions[0]).toMatchObject({ type: 'review', durationMinutes: 5 });
    expect(ctx.taskCompletions).toHaveLength(0);
    expect(ctx.learningPlan).toEqual(plan);
    act(() => ctx.undoLastAction());
    expect(ctx.sessions).toHaveLength(0);
    expect(ctx.learningPlan).toEqual(plan);
  });

  test('rejecting a recommendation suppresses the actual hypothesis', () => {
    mount();
    const rec = { type: types.SPACED_RETRIEVAL, id: 'rec', hypothesisKey: 'spaced_retrieval_due', actions: { rejectLabel: 'Later' } };
    act(() => root.render(<AdaptiveInterventionCard recommendation={rec} onReject={ctx.rejectRecommendation} />));
    act(() => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Later').click());
    expect(isRejectionActive('spaced_retrieval_due')).toBe(true);
  });

  test('mastery review starts the exact topic with a five-minute timer', () => {
    const start = jest.fn();
    act(() => root.render(<MasteryView roadmap={roadmap} sessions={[a]} domain="s" startFocusSession={start} />));
    expect(host.querySelectorAll('button')).toHaveLength(1);
    act(() => host.querySelector('button').click());
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ ...ids, reviewOnly: true }), 5);
  });
});
