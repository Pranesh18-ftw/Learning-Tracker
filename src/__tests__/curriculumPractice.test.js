import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { RoadmapProvider, useRoadmap } from '../context/RoadmapContext';
import DashboardTasks from '../components/DashboardTasks';
import { generateDeepResearchCharter, generateConversionPrompt } from '../services/roadmapBridge/researchCharter';
import { normalizeRoadmapInput } from '../services/roadmapBridge/roadmapNormalizer';
import { learningStages, reviewQueue } from '../utils/learningStages';
import { practiceFields, practiceQuestion, gradeCheck } from '../utils/practiceChecks';
import { resolveChallengePrompt } from '../utils/visualResolver';
import { getDueRevisionTopics } from '../services/revisionReminderService';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(), useLocation: () => ({ pathname: '/' }),
  Link: ({ children, to }) => <a href={to}>{children}</a>
}), { virtual: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const key = { id: 'q1', prompt: 'Which direction is north on a standard north-up map?',
  choices: ['Left', 'Right', 'Up'], answerIndex: 2, example: 'On this map the bottom is south.', explanation: 'North is at the top.' };
const next = { id: 'q2', prompt: 'Facing north, how many degrees clockwise to east?', answer: 90,
  explanation: 'A quarter of a full turn is 90 degrees.' };
const step = { name: 'Orient the map', practiceQuestions: [key, next], practiceRubric: 'Check your compass against the arrow.' };
const plan = { schemaVersion: '2.4', learnerContext: { goal: 'Navigation' }, learningArcs: [
  { name: 'Maps', modules: [{ name: 'Directions', doingTasks: [{ name: 'Practice', subtasks: [step] }] }] }
] };
const report = normalizeRoadmapInput('Study notes\n\n```json\n' + JSON.stringify(plan) + '\n```');
const roadmap = report.canonicalRoadmap;

test('both planners and the repair prompt ask for practice attached to the actual activity', () => {
  for (const prompt of [generateDeepResearchCharter({goal:'Navigation'}),
    generateDeepResearchCharter({goal:'Navigation'},'gemini_compact'), generateConversionPrompt('Navigation')]) {
    expect(prompt).toContain('Navigation');
    for (const word of ['practiceQuestions','practiceRubric','answerIndex','explanation']) expect(prompt).toContain(word);
  }
  expect(report.canImportDirectly).toBe(true);
  expect(report.summaryMetrics).toMatchObject({ practiceCount: 2, rubricCount: 1, uncoveredCount: 0 });
  expect(roadmap[0].phases[0].tasks[0].subtasks[0]).toMatchObject(step);
});

test('bad keys, repeated prompts, invalid options and active content cannot become executable checks', () => {
  const {practiceQuestions} = practiceFields({ practiceQuestions: [
    null, {}, { ...key, answerIndex: 3 }, { ...key, choices: ['one','ONE'] },
    { ...next, answer: 'alert(0)' }, { ...next, answer: Infinity }, key, { ...key, id: 'other' }
  ]});
  expect(practiceQuestions).toEqual([key]);
  for (const name of ['Percentiles','Nonlinear equations','Ohms law','Python loops']) {
    expect(practiceQuestion({name})).toBeNull();
  }
  expect(resolveChallengePrompt({name:'Q1 sales report'})).not.toContain('saturation');
});

test('a skipped check cannot move a prior checked review and repeated questions never earn spaced evidence', () => {
  const topic = learningStages(roadmap, [], [], {})[0];
  const work = (day, variant) => ({
    subjectId: topic.subjectId, phaseId: topic.phaseId, taskId: topic.taskId, subtaskId: topic.subtaskId,
    type: 'quick', durationMinutes: 0, firstFollowUp: true, endedAt: '2025-01-' + day + 'T12:00:00',
    check: { id: 'plan/q1', variant, response: 2 }
  });
  const sessions = [work('01', 0)];
  const run = () => learningStages(roadmap, sessions, [], {}, null, '2025-01-02');
  expect(reviewQueue(run())).toHaveLength(1);
  sessions.push({ ...work('02', 1), type:'review', durationMinutes: 5, check: null, explainWithoutNotes:'yes' });
  const firstQuizSkipped = [{ ...work('01', 0), type: 'focus', durationMinutes: 5, check: null }, sessions[1]];
  expect(reviewQueue(learningStages(roadmap, firstQuizSkipped, [], {}, null, '2025-01-02'))).toHaveLength(1);
  expect(reviewQueue(run())).toHaveLength(1);
  expect(getDueRevisionTopics({ roadmap, sessions, currentDateKey: '2025-01-02' }).totalDueCount).toBe(1);
  sessions.push(work('03', 2));
  expect(learningStages(roadmap, sessions, [], {}, null, '2025-01-03')[0].checkedAgain).toBe(false);
  expect(gradeCheck(topic, { id:'plan/q1', variant:0, response:1, correct:true }).correct).toBe(false);
});

let root, host, ctx;
function Today() {
  ctx = useRoadmap();
  return <DashboardTasks />;
}
function render() {
  if (root) act(() => root.unmount());
  root = createRoot(host);
  act(() => root.render(<RoadmapProvider><Today /></RoadmapProvider>));
}
beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  host.remove();
  localStorage.clear();
});
const click = label => act(() => Array.from(host.querySelectorAll('button')).find(b => b.textContent.includes(label)).click());
const type = (input, text) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

test('the actual Today screen grades planner data, saves the miss, and can retry without logging time', () => {
  render();
  act(() => { expect(ctx.importRoadmap(roadmap)).toBe(true); });
  expect(host.textContent).toContain(key.prompt);
  click('Left');
  expect(host.textContent).toContain(key.explanation);
  expect(ctx.sessions[0]).toMatchObject({ type:'quick', durationMinutes:0, activityFinished:false });
  render();
  expect(host.textContent).toContain(next.prompt);
  type(host.querySelector('[aria-label="Practice question"] input'), '90');
  click('Check & save');
  expect(host.textContent).toContain(next.explanation);
  expect(ctx.sessions).toHaveLength(2);
  expect(ctx.taskCompletions).toHaveLength(0);
  expect(reviewQueue(learningStages(ctx.roadmap, ctx.sessions, [], {}))).toEqual([]);
});

test('art and project work uses the imported rubric and a saved self-review', () => {
  render();
  const activity = {name: 'Draw a silhouette',practiceRubric: 'Compare the outline with your reference.'};
  act(() => { ctx.importRoadmap([{ name:'Art',phases:[{name:'Shapes',tasks:[activity]}] }]); });
  expect(host.textContent).toContain(activity.practiceRubric);
  type(host.querySelector('[aria-label="Practice without a timer"] textarea'), 'The shape is too wide');
  click('Compare my attempt');
  click('I missed a step');
  expect(ctx.sessions[0]).toMatchObject({ notes:'The shape is too wide', explainWithoutNotes:'partly', durationMinutes:0 });
  expect(reviewQueue(learningStages(ctx.roadmap, ctx.sessions, [], {}))).toMatchObject([{ needsRetry:true, checkedAgain:false }]);
});
