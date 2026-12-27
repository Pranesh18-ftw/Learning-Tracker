import { learningStages, reviewQueue } from '../utils/learningStages';

const topic = { subjectId: 'one', phaseId: 'phase', taskId: 'topic', subtaskId: null };
const roadmap = ['one','two'].map(id => ({ id, phases: [{ id: 'phase', tasks: [
  { id: 'topic', name: 'Show an example', completed: true },
  { id: 'older', name: 'Older topic' }
] }] }));
const attempt = (day, answer, other = {}) => ({ ...topic, date: day, durationMinutes: 5,
  explainWithoutNotes: answer, ...other });
const topics = sessions => learningStages(roadmap, sessions, [], {}, 'one', '2026-12-25');

test('retry takes priority, deduplicates, respects subject scope and clears on successful review', () => {
  const sessions = [
    attempt('2026-12-01', 'yes', { taskId: 'older' }),
    attempt('2026-12-21', 'partly'),
    attempt('2026-12-23', 'no', { resumePoint: 'Draw the circuit' }),
    attempt('2026-12-24', 'yes', { subjectId: 'two' })
  ];
  const before = reviewQueue(topics(sessions));
  expect(before.map(t => t.taskId)).toEqual(['topic', 'older']);
  expect(before[0].resumePoint).toBe('Draw the circuit');
  const after = reviewQueue(topics([...sessions, attempt('2026-12-25', 'yes', { type: 'review' })]));
  expect(after.map(t => t.taskId)).toEqual(['older']);
  expect(reviewQueue(topics(sessions))).toEqual(before);
});

test('a manual check or two self-reports across midnight never claim mastery', () => {
  expect(topics([])[0].stage).toBe('Learning');
  const result = topics([
    attempt('2026-12-24', 'yes', { endedAt: '2026-12-24T23:59:00' }),
    attempt('2026-12-25', 'yes', { endedAt: '2026-12-25T00:01:00' })
  ])[0];
  expect(result.stage).toBe('Self-reported recall');
  expect(result.recallDates).toEqual(['2026-12-24', '2026-12-25']);
});
