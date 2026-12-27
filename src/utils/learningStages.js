import { RECOMMENDATION_TYPES as TYPES } from '../adaptive/recommendationEngine';
import { calculateTopicRevisionStatus } from '../services/revisionReminderService';
import { gradeCheck, isQuickAttempt, practiceQuestion } from './practiceChecks';
import { getLocalDateKey, activityTime } from './dateUtils';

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

// Correctness and confidence have separate retry rules. A later positive
// self-report cannot erase an incorrect answer to a checked question.
export function summarizeAttempts(topic, work, today = getLocalDateKey()) {
  const records = work.map(session => ({ session, time: activityTime(session) }))
    .filter(({ time }) => Number.isFinite(time) && getLocalDateKey(time) <= today)
    .sort((a,b) => a.time - b.time || String(a.session.id || '').localeCompare(String(b.session.id || '')));
  const days = new Set();
  const seen = new Set();
  let lastAnswer, lastCheck, firstCorrect;
  let checkedAgain = false;
  let checkRetry = false;
  const hasQuestions = Boolean(practiceQuestion(topic));
  let nextVariant = 0;
  let retryTime = -Infinity;
  let missedAt = -Infinity;
  const attempts = [];
  for (const { session, time } of records) {
    if (session.id && seen.has(session.id)) continue;
    if (session.id) seen.add(session.id);
    const seconds = Number(session.durationSeconds ?? (session.durationMinutes || session.duration) * 60);
    const quick = isQuickAttempt(topic, session);
    if (!quick && !(seconds > 0 && Number.isFinite(seconds))) continue;
    const substantial = quick || (!session.partial && seconds >= 60);
    const date = getLocalDateKey(time);
    const answer = session.explainWithoutNotes;
    const check = gradeCheck(topic, session.check);
    if ((substantial || check) && (!hasQuestions || !lastCheck || check)) attempts.push({ ...session, date, partial: false });
    if (answer === 'no' || answer === 'partly') {
      days.clear();
      lastAnswer = answer;
      retryTime = time;
      checkedAgain = false;
      firstCorrect = null;
    } else if (answer === 'yes' && (substantial || check) && time > retryTime) {
      lastAnswer = answer;
      days.add(date);
      if (quick && !hasQuestions && time > missedAt) checkRetry = false;
    }
    if (!check) continue;
    const fresh = check.variant >= nextVariant;
    nextVariant = Math.max(nextVariant, check.variant + 1);
    lastCheck = { correct: check.correct, date, variant: check.variant };
    if (!check.correct) {
      missedAt = time;
      checkRetry = true;
      checkedAgain = false;
      firstCorrect = null;
    } else if (fresh && time > missedAt) {
      checkRetry = false;
      // A date alone cannot establish the elapsed time between two checks.
      const instant = session.check.answeredAt ?? session.endedAt;
      if (time <= retryTime || !instant || /^\d{4}-\d\d-\d\d$/.test(instant)) continue;
      const answeredAt = activityTime({ endedAt: instant });
      if (!Number.isFinite(answeredAt) || getLocalDateKey(answeredAt) > today) continue;
      if (!firstCorrect) firstCorrect = { answeredAt, prompt: check.prompt };
      else if (answeredAt - firstCorrect.answeredAt >= 86400000 && check.prompt !== firstCorrect.prompt) checkedAgain = true;
    }
  }
  const needsRetry = checkRetry || lastAnswer === 'partly' || lastAnswer === 'no';
  const latest = records.slice().reverse().find(({ session }) => typeof session.resumePoint === 'string')?.session;
  const lastPractice = records[records.length - 1]?.session;
  return { attempts, lastAnswer, needsRetry, checkRetry, lastCheck, nextVariant, checkedAgain,
    lastPracticeTime: records[records.length - 1]?.time,
    previousDraft: lastPractice?.type === 'quick' && !lastPractice.check ? lastPractice.notes : '',
    recallDates: [...days], resumePoint: typeof latest?.resumePoint === 'string' ? latest.resumePoint : '' };
}

export function learningStages(roadmap, sessions, completions, settings, domain, today = getLocalDateKey()) {
  const practice = groupRecords(sessions);
  const checks = groupRecords(completions);
  const topics = [];
  for (const subject of roadmap || []) {
    if (domain && domain !== 'all' && subject.id !== domain) continue;
    for (const phase of subject.phases || []) {
      for (const task of phase.tasks || []) {
        const leaves = task.subtasks?.length ? [...task.subtasks] : [task];
        // A whole-task session is distinct from any one of its children.
        const parentKey = topicKey({ subjectId: subject.id, phaseId: phase.id, taskId: task.id });
        if (task.subtasks?.length && practice.has(parentKey)) leaves.push(task);
        for (const leaf of leaves) {
          const topic = {
            subjectId: subject.id, subjectName: subject.name || subject.title,
            phaseId: phase.id, phaseName: phase.name, taskId: task.id, taskName: task.name,
            practiceQuestions: leaf.practiceQuestions, practiceRubric: leaf.practiceRubric,
            id: leaf.id, name: leaf.name || leaf.title || task.name,
            subtaskId: leaf === task ? null : leaf.id, completed: Boolean(leaf.completed)
          };
          const key = topicKey(topic);
          const work = practice.get(key) || [];
          const { attempts, ...evidence } = summarizeAttempts(topic, work, today);
          const status = calculateTopicRevisionStatus({ topic, sessions: attempts,
            taskCompletions: checks.get(key) || [], settings, currentDateKey: today });
          let stage = 'Not started';
          if (work.length || topic.completed || checks.has(key)) stage = 'Learning';
          if (attempts.length) stage = 'Practiced';
          if (evidence.lastAnswer) stage = 'Self-reported recall';
          if (evidence.lastCheck?.correct) stage = 'Correct answer recorded';
          if (evidence.checkedAgain) stage = 'Different examples correct at least 24h apart';
          if (status.isDue) stage = 'Revision due';
          if (evidence.needsRetry) stage = 'Needs another try';
          topics.push({ ...topic, key, stage, status, ...evidence });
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
