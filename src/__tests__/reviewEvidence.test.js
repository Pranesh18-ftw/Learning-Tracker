import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useRoadmap, RoadmapProvider } from '../context/RoadmapContext';
import FocusSpace from '../components/FocusSpace';
import { resolveBeforeAndAfter } from '../utils/growthEvidenceResolver';
import { practicePrompt, RecallPanel } from '../components/StudyChoices';
import { learningStages, reviewQueue } from '../utils/learningStages';
import { getDueRevisionTopics } from '../services/revisionReminderService';
import { gradeCheck, practiceQuestion } from '../utils/practiceChecks';
import { getOutbox, reconcileRemoteEvents, reconcileRemoteRevocations } from '../services/syncEngine';
import { getOrCreateAccount } from '../services/accountIdentityService';
import { mockServerBroker } from '../testing/mockSyncServerBroker';
import { registerTestSyncTransport, clearTestSyncTransport } from '../services/syncTransport';
import { safeStorageSet, safeStorageGet } from '../utils/storage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const practiceQuestions = [8,10,12].map((answer, i) => ({
  id: 'q' + i, prompt: 'Save 20% off ' + (answer * 5), example: '20% of 70 is 14.',
  explanation: 'You save ' + answer, answer
}));
const topic = { practiceQuestions, id: 't', name: 'Percent discounts', taskId: 't', subjectId: 's', phaseId: 'p', subtaskId: null };
const roadmap = [{ id: 's', name: 'Shopping', phases: [{ id: 'p', name: 'Prices', tasks: [topic] }] }];
const entry = { ...topic, id: 'plan', scheduledDate: '2026-10-01' };
const check = (variant, response) => ({ id: 'percent-v1', variant, response });
const session = (id, endedAt, answer, data = {}) => ({ ...topic, id, sessionId: id,
  durationMinutes: 2, endedAt, explainWithoutNotes: answer, ...data });
let root, ctx, host;
const topics = () => learningStages(ctx.roadmap, ctx.sessions, ctx.taskCompletions, ctx.settings, null, '2025-10-04');
function Harness() {
  ctx = useRoadmap();
  return ctx.focusSession ? <FocusSpace session={ctx.focusSession}
    onCommitEvidence={ctx.commitFocusSession} onCheck={ctx.submitPracticeCheck} /> :
    <RecallPanel queue={reviewQueue(topics())} onStart={ctx.startFocusSession} showAll />;
}
function reload() {
  if (root) act(() => root.unmount());
  root = createRoot(host);
  act(() => root.render(<RoadmapProvider><Harness /></RoadmapProvider>));
}
beforeEach(() => {
  localStorage.clear();
  mockServerBroker.reset();
  host = document.createElement('div');
  document.body.appendChild(host);
  safeStorageSet('roadmap', roadmap);
  safeStorageSet('learningPlan', [entry]);
  reload();
});
afterEach(() => {
  act(() => root.unmount());
  root = null;
  host.remove();
  clearTestSyncTransport();
  localStorage.clear();
});
function reflect(time) {
  act(() => ctx.setFocusSession(prev => ({ ...prev, status: 'reflection', elapsedMs: 90000, finishedAt: Date.parse(time) })));
}
function answer(value) {
  const input = host.querySelector('[aria-label="Practice question"] input');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => host.querySelector('[aria-label="Practice question"] button').click());
}

test('checked miss stays visible after completion and reload, clears on a new check and comes back on undo', () => {
  act(() => ctx.startFocusSession({ ...topic, learningPlanEntryId: entry.id }, 5));
  reflect('2025-10-01T09:00:00Z');
  answer('32');
  expect(host.textContent).toContain('You save 8');
  reload();
  expect(host.textContent).toContain('You save 8');
  const click = label => act(() => Array.from(host.querySelectorAll('button')).find(b => b.textContent.includes(label)).click());
  act(() => host.querySelector('input[type="checkbox"]').click());
  click('Confidently');
  expect(host.textContent).toContain('Review stays open in Today and Plan');
  click('SAVE AND FINISH ACTIVITY');
  expect(ctx.learningPlan).toEqual([]);
  reload();
  expect(host.textContent).toContain('Activity finished');
  expect(topics()[0].checkRetry).toBe(true);
  act(() => host.querySelector('button').click());
  reflect('2025-10-02T09:00:00Z');
  act(() => ctx.commitFocusSession({ explainWithoutNotes: 'yes' }));
  expect(topics()[0].checkRetry).toBe(true);
  act(() => host.querySelector('button').click());
  reflect('2025-10-03T09:00:00Z');
  expect(ctx.focusSession.task.nextVariant).toBe(1);
  answer('10');
  expect(host.textContent).toContain('Correct.');
  click('Confidently');
  click('SAVE REVIEW');
  expect(topics()[0]).toMatchObject({ completed: true, needsRetry: false, checkedAgain: false });
  expect(ctx.taskCompletions).toHaveLength(1);
  expect(reviewQueue(topics())).toEqual([]);
  act(() => ctx.undoLastAction());
  reload();
  expect(topics()[0]).toMatchObject({ completed: true, checkRetry: true });
});

test('discarding the timer keeps a submitted curriculum answer without adding time', () => {
  act(() => ctx.startFocusSession(topic, 5));
  reflect('2025-10-04T10:00:00Z');
  answer('32');
  act(() => ctx.abandonFocusSession());
  reload();
  expect(ctx.sessions).toHaveLength(1);
  expect(ctx.sessions[0]).toMatchObject({ type: 'quick', durationMinutes: 0, activityFinished: false });
  expect(reviewQueue(learningStages(ctx.roadmap, ctx.sessions, [], {}))).toMatchObject([{ checkRetry: true }]);
  expect(ctx.taskCompletions).toHaveLength(0);
});

test('a Plan session checks the selected subtask and never attaches its retry to its parent or sibling', () => {
  safeStorageSet('roadmap', [{ ...roadmap[0], phases: [{ id: 'p', tasks: [{
    id: 't', name: 'Prices', subtasks: [{ id: 'a', name: 'Percent discounts', practiceQuestions }, { id: 'b', name: 'Add taxes' }]
  }] }] }]);
  reload();
  act(() => ctx.startFocusSession({ ...topic, name: 'Prices', subtaskId: 'a' }, 5));
  reflect('2025-10-01T10:00:00Z');
  answer('32');
  act(() => ctx.commitFocusSession({ explainWithoutNotes: 'yes', activityFinished: true }));
  reload();
  expect(reviewQueue(topics())).toMatchObject([{ subtaskId: 'a', completed: true, checkRetry: true }]);
  expect(topics().find(t => t.subtaskId === 'b').stage).toBe('Not started');
});

test('the sync transport preserves reviews in a mounted profile, including partial, duplicate, late and revoked records', async () => {
  registerTestSyncTransport(mockServerBroker);
  const accountId = getOrCreateAccount().accountId;
  const earlier = session('a','2025-10-01T10:00:00Z','no', { activityFinished: true, resumePoint: 'Try again' });
  const later = session('b','2025-10-01T10:03:00Z','yes',{ type: 'review' });
  const push = async data => {
    await mockServerBroker.sync({ accountId, deviceId: 'other', lastSyncCursor: 0, mutations: [{
      mutationId: data.id, operation: 'APPEND_EVENT', entityType: 'FOCUS_SESSION', payload: { ...data, eventId: data.id }
    }] });
    await act(async () => { expect((await ctx.triggerSync()).success).toBe(true); });
  };
  await push(earlier);
  expect(topics()[0]).toMatchObject({ needsRetry: true, resumePoint: 'Try again' });
  await push(session('short','2025-10-01T10:02:00Z','yes',{ partial: true, durationMinutes: 0.5 }));
  expect(topics()[0].needsRetry).toBe(true);
  await push(later);
  act(() => reconcileRemoteEvents([later, earlier, session('older','2025-09-30T11:00:00Z','no')]));
  expect(ctx.sessions).toHaveLength(4);
  expect(ctx.sessions.find(s => s.id === 'b').type).toBe('review');
  reload();
  expect(topics()[0].needsRetry).toBe(false);
  expect(reviewQueue(topics())).toEqual([]);
  act(() => reconcileRemoteRevocations([{ targetEventId: 'b' }]));
  act(() => reconcileRemoteEvents([later]));
  expect(topics()[0].needsRetry).toBe(true);
  expect(safeStorageGet('sessions').some(s => s.id === 'b')).toBe(false);
});

test('a completed activity with a partial rating is still on the review list after local and remote restoration', () => {
  act(() => ctx.startFocusSession({ ...topic, learningPlanEntryId: 'plan' }, 5));
  reflect('2025-10-04T10:00:00Z');
  act(() => ctx.commitFocusSession({ explainWithoutNotes: 'partly', activityFinished: true }));
  const events = getOutbox().filter(m => m.operation === 'APPEND_EVENT').map(m => m.payload);
  reload();
  expect(topics()[0]).toMatchObject({ completed: true, needsRetry: true });
  safeStorageSet('roadmap', roadmap);
  safeStorageSet('sessions', []);
  safeStorageSet('learningTracker_taskCompletions', []);
  act(() => reconcileRemoteEvents(events.reverse()));
  expect(topics()[0]).toMatchObject({ completed: true, needsRetry: true });
  act(() => host.querySelector('button').click());
  reflect('2025-10-04T11:00:00Z');
  act(() => ctx.commitFocusSession({ explainWithoutNotes: 'yes' }));
  reload();
  expect(topics()[0]).toMatchObject({ completed: true, needsRetry: false });
  expect(reviewQueue(topics())).toEqual([]);
  expect(host.textContent).not.toContain('Activity finished');
});

test('a missed answer reopens a previously spaced result across progress views', () => {
  const events = [
    session('a','2025-10-01T10:00:00Z','yes',{ check: check(0, 8) }),
    session('b','2025-10-02T10:00:00Z','yes',{ check: check(1, 10) })
  ];
  const growth = () => resolveBeforeAndAfter(roadmap, [], events, 'all').items[0];
  expect(growth().nowStatus).toBe('proven');
  events.push(session('c','2025-10-03T10:00:00Z','yes',{ check: check(2, 11) }));
  expect(growth().nowStatus).toBe('practiced');
  expect(reviewQueue(learningStages(roadmap, events, [], {}))).toMatchObject([{ needsRetry: true, checkedAgain: false }]);
});

test('unsupported subjects offer a self-check and prompts adapt without assigning a grade', () => {
  const writing = { ...topic, practiceQuestions: [], name: 'Write a short story' };
  expect(practicePrompt(writing, 'simple')).toContain('Draw one step');
  expect(practicePrompt(writing, 'applied')).toContain('work or in a project');
  safeStorageSet('roadmap', [{ id: 's', phases: [{ id: 'p', tasks: [writing] }] }]);
  reload();
  act(() => ctx.startFocusSession(writing, 5));
  reflect('2025-10-04T10:00:00Z');
  expect(host.textContent).toContain('no automatic answer check');
  expect(host.querySelector('[aria-label="Practice question"]')).toBeNull();
  act(() => ctx.commitFocusSession({ explainWithoutNotes: 'yes' }));
  expect(topics()[0].stage).toBe('Self-reported recall');
});

test('two distinct correct examples need 24 hours of separation', () => {
  const stage = events => learningStages(roadmap, events, [], {}, null, '2025-10-04')[0];
  const a = session('a','2025-10-01T23:59:00Z','yes',{ check: check(0, 8) });
  const b = session('b','2025-10-02T00:01:00Z','yes',{ check: check(1, 10) });
  const c = session('c','2025-10-03T00:01:00Z','yes',{ check: check(2, 12) });
  expect(stage([a,b]).checkedAgain).toBe(false);
  expect(stage([a,{ ...c, check: a.check }]).checkedAgain).toBe(false);
  expect(stage([c,b,a]).checkedAgain).toBe(true);
  expect(stage([{ ...a, check: { ...a.check, answeredAt: '2025-10-02T12:00:00Z' } },c]).checkedAgain).toBe(false);
  expect(stage([a, { ...c, endedAt: undefined, date: '2025-10-03' }]).checkedAgain).toBe(false);
  expect(stage([a, { ...c, check: { id: 'percent-v1', response: 8 } }]).checkedAgain).toBe(false);
  expect(stage([a,{ ...c, check: { ...check(2, 9), correct: true } }]).checkRetry).toBe(true);
});
test('the reminder and the plan agree on manual reviews, even when the session crosses midnight', () => {
  const settings = { revisionOverrides: { t: { manualNextDate: '2025-10-03' } } };
  const sessions = [session('a', '2025-10-01T10:00:00', 'yes'),
    session('b', '2025-10-03T00:01:00', 'yes', { date: '2025-10-02', type: 'review', partial: true })];
  const count = () => getDueRevisionTopics({ roadmap, sessions, settings, currentDateKey: '2025-10-04' }).totalDueCount;
  const queue = () => reviewQueue(learningStages(roadmap, sessions, [], settings, null, '2025-10-04'));
  expect(count()).toBe(1);
  expect(queue()).toHaveLength(1);
  sessions[1].partial = false;
  expect(count()).toBe(1);
  expect(queue()).toHaveLength(1);
  sessions[1].check = { id: 'plan/q0', variant: 0, response: 8 };
  expect(count()).toBe(0);
  expect(queue()).toEqual([]);
});

test.each([['Ohm’s law',3],['P-N junction',0],['RC time constant',12],['Percent',8],
  ['Rectangle area',15],['Arithmetic mean',5],['Linear equations',2],['Python list indexing',7]])(
  'reads historical answers without assigning questions by title for %s', (name, expected) => {
    expect(practiceQuestion({ name })).toBeNull();
    const ids = { 'Ohm’s law': 'ohm', 'P-N junction': 'diode', 'RC time constant': 'rc', Percent: 'percent',
      'Rectangle area': 'area', 'Arithmetic mean': 'average', 'Linear equations': 'equation', 'Python list indexing': 'index' };
    const result = response => gradeCheck({ name }, { id: ids[name] + '-v1', variant: 0, response });
    expect(result(expected)).toMatchObject({ correct: true, historical: true });
    expect(result(expected ? 0 : 1).correct).toBe(false);
  });
