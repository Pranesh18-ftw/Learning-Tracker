import { practiceFields } from '../../utils/practiceChecks';

// Keys are matched at one depth at a time. Never scan arbitrary nested data
// (a source ledger or a quiz may also contain "topics" or "items").
const key = name => name.toLowerCase().replace(/[\s_-]/g, '');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const valid = item => record(item) || (typeof item === 'string' && item.trim());
const fields = obj => new Map(Object.entries(record(obj) ? obj : {}).map(([k,v]) => [key(k), v]));
const first = (map, names, test) => {
  for (const name of names) {
    const value = map.get(key(name));
    if (test(value)) return value;
  }
};
const label = (map, names) => first(map, names, v => typeof v === 'string' && v.trim())?.trim();
const list = (map, names) => first(map, names, v => Array.isArray(v) && v.length) || [];
const roots = ['subjects', 'courses', 'disciplines'];
const topics = ['learningArcs', 'phases', 'topics', 'arcs', 'stages', 'milestones', 'levels', 'parts', 'weeks', 'chapters', 'units', 'sections', 'tracks', 'modules'];
const subtopics = ['modules', 'subtopics', 'lessons', 'tasks', 'units', 'topics', 'sessions', 'drills', 'recipes', 'exercises', 'practices', 'challenges', 'assignments', 'theorems', 'investigations', 'skills', 'concepts'];
export const actionKeys = ['subtasks', 'tasks', 'steps', 'items', 'actions', 'procedures', 'checklists', 'drills', 'activities', 'takes', 'exercises', 'assignments', 'practiceTasks', 'practiceActivities', 'actionItems'];
const wrappers = ['curriculum', 'roadmap', 'studyPlan', 'learningPlan', 'plan', 'course', 'subject'];
const subjectLabels = ['subjectName', 'subjectTitle', 'subject', 'courseName', 'courseTitle', 'course', 'field', 'discipline', 'name', 'title', 'label'];
const topicLabels = ['name', 'title', 'topicName', 'topicTitle', 'topic', 'arcName', 'learningArc', 'phaseName', 'stageName', 'trackName', 'chapter', 'unit', 'module', 'section', 'label'];
const subtopicLabels = ['name', 'title', 'subtopicName', 'subtopicTitle', 'subtopic', 'moduleName', 'moduleTitle', 'module', 'lessonName', 'lessonTitle', 'lesson', 'unitName', 'topic', 'taskName', 'concept', 'skill', 'label', 'task', 'action', 'objective', 'description'];
const taskLabels = ['name', 'title', 'taskName', 'taskTitle', 'task', 'action', 'instruction', 'activity', 'step', 'exercise', 'label', 'description', 'objective', 'text', 'deliverable'];

// Explicit columns are also used by assistants returning a flat JSON array.
const columns = [
  ['subject', 'subjectName', 'course', 'courseName', 'discipline'],
  ['topic', 'topicName', 'chapter', 'phase', 'learningArc'],
  ['subtopic', 'subtopicName', 'module', 'lesson', 'skill'],
  ['task', 'taskName', 'activity', 'exercise', 'action', 'subtask']
];

function groupRows(rows) {
  const subjects = [];
  const groups = new Map();
  for (const row of rows) {
    const map = fields(row);
    const path = columns.map(names => label(map, names));
    if (!path.every(Boolean)) return null;
    let children = subjects;
    for (const [index, property] of ['topics', 'subtopics', 'tasks'].entries()) {
      const id = JSON.stringify(path.slice(0, index + 1));
      if (!groups.has(id)) {
        const group = { name: path[index], [property]: [] };
        groups.set(id, group);
        children.push(group);
      }
      children = groups.get(id)[property];
    }
    children.push({ ...row, name: path[3] });
  }
  return subjects.length ? subjects : null;
}

function readPlanTable(text) {
  const rows = [];
  let header;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.includes('|')) { header = null; continue; }
    const values = line.replace(/^\||\|$/g, '').split('|').map(s => s.replace(/\*\*/g, '').trim());
    if (!header) {
      const names = values.map(key);
      if (columns.every(options => options.some(k => names.includes(key(k))))) header = names;
    } else if (!values.every(s => /^:?-+:?$/.test(s))) {
      if (values.length !== header.length) return null;
      rows.push(Object.fromEntries(header.map((k, i) => [k, values[i]])));
    }
  }
  return groupRows(rows);
}

function unwrap(value) {
  const map = fields(value);
  if (list(map, [...roots, ...topics]).length) return value;
  const inner = first(map, wrappers, record);
  if (inner) return { ...value, ...inner };
  const array = list(map, wrappers);
  return array.length ? { ...value, [list(fields(array[0]), topics).length ? 'subjects' : 'topics']: array } : value;
}

export function hasPlanTree(value) {
  if (Array.isArray(value)) return value.some(v => list(fields(v), [...topics, ...subtopics]).length);
  return !!list(fields(unwrap(value)), [...roots, ...topics]).length;
}

function questionFields(item) {
  const map = fields(item);
  const choices = map.get('choices') ?? map.get('options');
  const answer = map.get('answer') ?? map.get('correctanswer');
  let answerIndex = map.get('answerindex') ?? map.get('correctanswerindex');
  // Never guess a letter, a one-based index, or a numeric string.
  if (Array.isArray(choices) && answer != null) {
    const index = typeof answer === 'string' ? choices.indexOf(answer) : -1;
    if (index < 0 || (answerIndex != null && index !== answerIndex)) return null;
    answerIndex = index;
  }
  return {
    id: label(map, ['id', 'questionId']),
    prompt: label(map, ['prompt', 'question', 'questionText']),
    example: label(map, ['example', 'workedExample']),
    explanation: label(map, ['explanation', 'rationale', 'feedback']),
    choices, answerIndex, answer
  };
}

export function readPlanTree(input, warnings) {
  const notices = new Set();
  const data = Array.isArray(input) ? input : unwrap(input);
  const array = Array.isArray(data) ? data : list(fields(data), roots);
  const raw = groupRows(array) || array;
  const isTopicList = raw.length && Array.isArray(data) &&
    !list(fields(raw[0]), topics.filter(k => k !== 'modules')).length &&
    list(fields(raw[0]), subtopics).length &&
    !label(fields(raw[0]), ['subject', 'subjectName', 'courseName']);
  const subjects = isTopicList ? [{ topics: raw }] : raw.length ? raw : [data];

  function node(value, names, kind) {
    if (typeof value === 'string') return { name: value.trim() };
    const name = label(fields(value), names);
    if (!name && kind !== 'Subject') notices.add(kind + ' names were missing. Check numbered placeholders before importing.');
    return { ...value, name };
  }
  function practice(obj) {
    const map = fields(obj);
    const questions = list(map, ['practiceQuestions', 'questions', 'quizQuestions']);
    const result = practiceFields({
      practiceRubric: label(map, ['practiceRubric', 'rubric', 'successCriteria', 'acceptanceCriteria', 'selfCheck']),
      practiceQuestions: questions.slice(0, 12).map(questionFields)
    });
    if (questions.length !== result.practiceQuestions.length) notices.add('Some questions were skipped. Check for missing IDs, explanations, duplicate prompts or ambiguous answers.');
    return result;
  }
  function children(map, keys) {
    const array = list(map, keys);
    const items = array.filter(valid);
    if (items.length !== array.length) notices.add('Some entries had no readable content and were skipped.');
    return items;
  }
  function readSubtopic(value) {
    const obj = node(value, subtopicLabels, 'Subtopic');
    const map = fields(obj);
    const groups = children(map, ['doingTasks']);
    let steps = children(map, actionKeys);
    if (!steps.length && !groups.length && [...map.values()].some(v => Array.isArray(v) && v.length) &&
        !list(map, ['learningUnits', 'practiceQuestions', 'questions', 'prerequisites']).length) {
      notices.add('Some subtopics contain lists that could not be identified as tasks. Check the preview or rename the task list to “subtasks”.');
    }
    if (!steps.length) {
      steps = groups.flatMap(group => {
        const nested = children(fields(group), actionKeys);
        return nested.length ? nested : [group];
      });
    }
    const subtasks = steps.map(step => ({ ...node(step, taskLabels, 'Task'), ...practice(step) }));
    return { ...obj, ...practice(obj), subtasks, ...(map.has('doingtasks') ? { doingTasks: groups } : {}) };
  }
  function readTopic(value) {
    const obj = node(value, topicLabels, 'Topic');
    const tasks = children(fields(obj), subtopics).map(readSubtopic);
    if (!tasks.length) notices.add('A topic has no recognized subtopics. Check its lessons or modules before importing.');
    return { ...obj, tasks };
  }
  if (subjects.some(s => !record(s))) notices.add('Some subjects were missing their structure and were skipped.');
  const result = subjects.filter(record).map(subject => {
    const obj = node(subject, subjectLabels, 'Subject');
    if (Array.isArray(obj.projects) && obj.projects.some(p => !record(p))) {
      obj.projects = obj.projects.filter(valid).map(p => typeof p === 'string' ? { name: p } : p);
      notices.add('Some projects had incomplete details. Check the project list before importing.');
    }
    const phases = children(fields(obj), topics).map(readTopic);
    if (!phases.length && subjects.length > 1) notices.add('A subject has no recognized topics. Check its structure before importing.');
    return { ...obj, phases };
  });
  warnings.push(...notices);
  return { data, subjects: result, multi: raw.length > 0 && !isTopicList };
}

// Only intercept explicitly labelled outlines. General Markdown, research
// headings, tables and legacy checklists retain their existing parser.
export function readLabelledOutline(text) {
  if (text.includes('|')) {
    const table = readPlanTable(text);
    if (table) return table;
  }
  if (!/sub[ _-]?topic/i.test(text)) return null;
  const subjects = [];
  let subject, topic, subtopic;
  const heading = /^(subject|course|topic|chapter|sub[ _-]?topic|lesson|task|activity|exercise)(?:\s+\d+(?:\.\d+)*)?\s*[:：–—-]\s*(.+)$/i;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '');
    const item = line.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]?\]\s*)?/, '');
    const match = heading.exec(item);
    if (!match) {
      if (subtopic && item && item !== line) subtopic.tasks.push(item);
      continue;
    }
    const kind = key(match[1]);
    const name = match[2].trim();
    if (['subject', 'course'].includes(kind)) {
      subject = { name, topics: [] };
      subjects.push(subject);
      topic = subtopic = null;
    } else if (['topic', 'chapter'].includes(kind)) {
      if (!subject) return null;
      topic = { name, subtopics: [] };
      subject.topics.push(topic);
      subtopic = null;
    } else if (['subtopic', 'lesson'].includes(kind)) {
      if (!topic) return null;
      subtopic = { name, tasks: [] };
      topic.subtopics.push(subtopic);
    } else if (subtopic) subtopic.tasks.push(name);
  }
  return subjects.length && subjects.every(s => s.topics.some(t => t.subtopics.length)) ? subjects : null;
}
