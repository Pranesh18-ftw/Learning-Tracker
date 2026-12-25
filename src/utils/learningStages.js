import { RECOMMENDATION_TYPES as TYPES } from '../adaptive/recommendationEngine';
import { calculateTopicRevisionStatus } from '../services/revisionReminderService';
import { getLocalDateKey } from './dateUtils';

export const topicKey = item => JSON.stringify([item.subjectId, item.phaseId, item.taskId, item.subtaskId || null]);

function groupRecords(records) {
  const index = new Map();
  for (const item of records || []) {
    if (!item?.taskId) continue;
    const key = topicKey(item);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(item);
  }
  return index;
}

// Completion is a checklist event. Recall requires actual, dated practice.
export function learningStages(roadmap, sessions, completions, settings, domain, today = getLocalDateKey()) {
  const practice = groupRecords(sessions);
  const checks = groupRecords(completions);
  const topics = [];
  for (const subject of roadmap || []) {
    if (domain && domain !== 'all' && subject.id !== domain) continue;
    for (const phase of subject.phases || []) {
      for (const task of phase.tasks || []) {
        for (const leaf of task.subtasks?.length ? task.subtasks : [task]) {
          const topic = {
            subjectId: subject.id, subjectName: subject.name || subject.title,
            phaseId: phase.id, phaseName: phase.name, taskId: task.id, taskName: task.name,
            id: leaf.id, name: leaf.name || leaf.title || task.name,
            subtaskId: leaf === task ? null : leaf.id, completed: Boolean(leaf.completed)
          };
          const key = topicKey(topic);
          const work = practice.get(key) || [];
          const attempts = work.filter(s => !s.partial && Number(s.durationMinutes || s.duration) >= 1);
          // Even a short attempt can signal a need for help. It cannot earn recall credit.
          const recalls = work.filter(s => (Number(s.durationMinutes || s.duration) > 0) &&
            (s.explainWithoutNotes !== 'yes' || (!s.partial && Number(s.durationMinutes || s.duration) >= 1)) && ['yes', 'partly', 'no'].includes(s.explainWithoutNotes) &&
            (s.date || s.startedAt || s.timestamp)).map(s => ({
            date: getLocalDateKey(s.date || s.startedAt || s.timestamp),
            time: new Date(s.endedAt || s.startedAt || s.timestamp || s.date).getTime() || 0,
            answer: s.explainWithoutNotes
          })).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);
          const days = new Set();
          for (const recall of recalls) {
            if (recall.answer === 'yes') days.add(recall.date);
            else days.clear();
          }
          const status = calculateTopicRevisionStatus({ topic, sessions: attempts,
            taskCompletions: checks.get(key) || [], settings, currentDateKey: today });
          let stage = 'Not started';
          if (work.length || topic.completed || checks.has(key)) stage = 'Learning';
          if (attempts.length) stage = 'Practiced';
          if (recalls.length) stage = 'Recall tested';
          const lastAnswer = recalls[recalls.length - 1]?.answer;
          const needsRetry = lastAnswer === 'partly' || lastAnswer === 'no';
          const latest = work.reduce((recent, current) => {
            const when = item => new Date(item?.endedAt || item?.startedAt || item?.date || 0).getTime();
            return !recent || when(current) >= when(recent) ? current : recent;
          }, null);
          if (days.size >= 2) stage = 'Recalled twice';
          if (status.isDue) stage = 'Revision due';
          if (needsRetry) stage = 'Needs another try';
          topics.push({ ...topic, key, stage, status, lastAnswer, needsRetry, recallDates: [...days],
            resumePoint: typeof latest?.resumePoint === 'string' ? latest.resumePoint : '' });
        }
      }
    }
  }
  return topics;
}

// Derive the queue from saved attempts so undo and account changes cannot leave stale reminders.
export function reviewQueue(topics) {
  return topics.filter(t => t.needsRetry || t.status.isDue)
    .sort((a,b) => Number(b.needsRetry) - Number(a.needsRetry) ||
      (b.status.daysOverdue ?? -Infinity) - (a.status.daysOverdue ?? -Infinity));
}

export function recommendationAction(type, roadmap, sessions, domain, settings, completions = []) {
  const topics = learningStages(roadmap, sessions, completions, settings, domain);
  const next = topics.find(t => !t.completed);
  const studied = topics.filter(t => t.completed || (t.stage !== 'Not started' && t.stage !== 'Learning'));
  if (type === TYPES.RECOVERY_MOMENTUM) return next ? { topic: next, minutes: 10 } : null;
  if (type === TYPES.SPACED_RETRIEVAL) {
    const target = reviewQueue(studied)[0] || studied[0];
    return target ? { topic: { ...target, reviewOnly: true }, minutes: 5 } : null;
  }
  if (type === TYPES.PREREQUISITE_SCAFFOLD) {
    const target = studied.find(t => t.lastAnswer === 'no' || t.lastAnswer === 'partly') ||
      studied[studied.length - 1] || next;
    return target ? { topic: { ...target, reviewOnly: true }, minutes: 10 } : null;
  }
  return null;
}
