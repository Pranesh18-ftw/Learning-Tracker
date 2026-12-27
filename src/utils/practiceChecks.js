// Only the selected curriculum step supplies new questions. Never interpret
// imported text as a program, a regular expression or an HTML fragment.
const clean = (value, max = 650) => typeof value === 'string' && value.trim().length <= max ? value.trim() : '';

export function practiceFields(step) {
  const practiceQuestions = [];
  const seen = new Set();
  const raw = Array.isArray(step?.practiceQuestions) ? step.practiceQuestions : [];
  for (const item of raw.slice(0, 12)) {
    const prompt = clean(item?.prompt);
    const explanation = clean(item?.explanation);
    const example = clean(item?.example);
    const id = clean(item?.id, 80);
    const key = prompt.toLowerCase().replace(/\s+/g, ' ');
    if (!id || !prompt || !explanation || seen.has(key) || practiceQuestions.some(q => q.id === id)) continue;
    const question = { id, prompt, example, explanation };
    if (Array.isArray(item.choices)) {
      if (item.choices.length < 2 || item.choices.length > 6 || !Number.isInteger(item.answerIndex) ||
          item.answerIndex < 0 || item.answerIndex >= item.choices.length) continue;
      const choices = item.choices.map(choice => clean(choice, 250));
      if (choices.includes('') || new Set(choices.map(c => c.toLowerCase())).size !== choices.length) continue;
      question.choices = choices;
      question.answerIndex = item.answerIndex;
    } else if (item.choices == null && item.answerIndex == null && Number.isFinite(item.answer)) {
      question.answer = item.answer;
    } else continue;
    seen.add(key);
    practiceQuestions.push(question);
  }
  return { practiceQuestions, practiceRubric: clean(step?.practiceRubric, 900) };
}

export function practiceQuestion(topic, variant = 0) {
  if (!Number.isSafeInteger(variant) || variant < 0) return null;
  const { practiceQuestions } = practiceFields(topic);
  if (!practiceQuestions.length) return null;
  const q = practiceQuestions[variant % practiceQuestions.length];
  return { ...q, id: 'plan/' + q.id, variant, answer: q.choices ? q.answerIndex : q.answer };
}

// Read-only compatibility with answers saved by the former eight generators.
// These never select a question for a new session.
function historicalResult({ id, variant: n, response }) {
  if (n > 10000) return null;
  const answers = {
    'ohm-v1': n + 3, 'diode-v1': Number(n % 3 !== 0), 'rc-v1': (n + 3) * 4,
    'percent-v1': (n + 4) * 2, 'area-v1': 5 * (n + 3), 'average-v1': n + 5,
    'equation-v1': n + 2, 'index-v1': [n + 8, n + 1, n + 7, n + 3][(n + 2) % 4]
  };
  if (!Object.hasOwn(answers, id) || (id === 'diode-v1' && ![0, 1].includes(response))) return null;
  return { id, variant: n, prompt: id + '/' + n, correct: response === answers[id], historical: true };
}

export function gradeCheck(topic, attempt) {
  if (!Number.isSafeInteger(attempt?.variant) || attempt.variant < 0 || typeof attempt.id !== 'string' ||
      !Number.isFinite(attempt.response)) return null;
  if (!attempt.id.startsWith('plan/')) return historicalResult(attempt);
  const q = practiceQuestion(topic, attempt.variant);
  if (!q || q.id !== attempt.id) return null;
  const value = attempt.response;
  if (q.choices && (!Number.isInteger(value) || value < 0 || value >= q.choices.length)) return null;
  return { ...q, correct: value === q.answer };
}

export function isQuickAttempt(topic, record) {
  return record?.type === 'quick' && (Boolean(gradeCheck(topic, record.check)) ||
    (!practiceQuestion(topic) && typeof record.notes === 'string' && Boolean(record.notes.trim()) &&
      ['yes', 'partly', 'no'].includes(record.explainWithoutNotes)));
}
