import React, { useState } from 'react';
import { practiceQuestion } from '../utils/practiceChecks';
import { PracticeCheck, practicePrompt } from './StudyChoices';

const action = 'rounded-xl px-4 py-3 font-semibold bg-teal-700 text-white disabled:opacity-50';
const field = 'block mt-2 w-full rounded-xl bg-white dark:bg-slate-950 border border-slate-400 p-3 text-base';

function Attempt({ topic, save, settings, onNext, updateSettings }) {
  const [record, setRecord] = useState(null);
  const [draft, setDraft] = useState('');
  const [compare, setCompare] = useState(false);
  const [error, setError] = useState(false);
  const [rating, setRating] = useState(null);
  const question = practiceQuestion(topic, topic.nextVariant);
  const needsRating = ['partly', 'no'].includes(topic.lastAnswer);
  const submit = values => {
    const saved = save(topic, values);
    if (!saved) return setError(true);
    setRecord(saved);
    setError(false);
  };
  return <div className="space-y-3">
    {question ? <>
      {needsRating && !record && <label className="block text-sm">
        Can you explain the method on your own now?
        <select className={field} value={rating || ''} onChange={event => setRating(event.target.value || null)}>
          <option value="">Keep my earlier rating</option>
          <option value="yes">Yes</option>
          <option value="partly">Partly</option>
          <option value="no">I still need help</option>
        </select>
      </label>}
      <PracticeCheck quick topic={topic} saved={record?.check} style={settings.practiceStyle}
        onCheck={check => submit({ check, explainWithoutNotes: rating })} />
    </> : !record && <>
      <p className="whitespace-pre-wrap">{topic.practiceRubric || practicePrompt(topic, settings.practiceStyle)}</p>
      <label className="block text-sm font-semibold">Try one step from memory. Write what you did or what stopped you.
        <textarea value={draft} className={field} rows={2} maxLength={600} readOnly={compare}
          onChange={event => setDraft(event.target.value)} />
      </label>
      {!compare ? <button className={action} disabled={!draft.trim()} onClick={() => setCompare(true)}>Compare my attempt</button> :
        <div className="space-y-3">
          {topic.previousDraft && <p className="break-words">Your previous attempt · {topic.previousDraft}</p>}
          <p>Check your attempt against {topic.practiceRubric ? 'the criteria above' : 'a worked example or your notes'}. What would you change?</p>
          <p className="text-sm">Choose your own rating to save this note. No automatic grade.</p>
          <div className="flex flex-wrap gap-2">
            {[['yes', 'I can explain it'], ['partly', 'I missed a step'], ['no', 'I need help']].map(([value, label]) =>
              <button key={value} className={action} onClick={() => submit({ notes: draft, explainWithoutNotes: value })}>{label}</button>)}
            <button className="p-2 underline" onClick={() => setCompare(false)}>Edit</button>
          </div>
        </div>}
    </>}
    {error && <p role="alert">The question changed. Refresh Today and try again.</p>}
    {record && <div className="space-y-3">
      <p role="status">{topic.needsRetry ? 'Review is open. Try the step again or come back later.' :
        topic.status.nextDueDate ? 'Next review · ' + topic.status.nextDueDate : 'Practice recorded.'} Your activity status is unchanged.</p>
      <button className={action} onClick={onNext}>{topic.needsRetry ? 'Try again' : 'Another attempt'}</button>
      {!topic.needsRetry && <label className="block text-sm">When will you practice next? (optional)
        <input className={field} maxLength={100} placeholder="After breakfast, before I check my phone"
          defaultValue={settings.practiceCue || ''} onBlur={event => updateSettings({ practiceCue: event.target.value.trim() })} />
        <span className="block mt-1">Your cue appears on Today. No notifications.</span>
      </label>}
    </div>}
  </div>;
}

export default function QuickPractice({ topics, current, queue, save, settings = {}, updateSettings }) {
  const [pinned, setPinned] = useState('');
  const [round, setRound] = useState(0);
  const recent = topics.reduce((last, item) =>
    (item.lastPracticeTime || 0) > (last?.lastPracticeTime || 0) ? item : last, null);
  const suggested = queue[0] || current || recent;
  const topic = topics.find(item => item.key === pinned) || suggested;
  if (!topic || !save) return null;
  const choose = key => { setPinned(key); setRound(v => v + 1); };
  return <section aria-label="Practice without a timer" className="rounded-3xl p-5 sm:p-6 space-y-3 bg-teal-50 dark:bg-teal-950 border border-teal-300 dark:border-teal-800 text-slate-900 dark:text-slate-100 break-words">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <span className="text-sm font-semibold text-teal-800 dark:text-teal-200">
        {topic.needsRetry ? 'Try this step again' : topic.status.isDue ? 'Due for review' : 'One small step'} · No timer
      </span>
      {suggested?.key !== topic.key && <button className="text-sm underline" onClick={() => choose('')}>Next suggestion</button>}
      {current && current.key !== topic.key && current.key !== suggested.key &&
        <button className="text-sm underline" onClick={() => choose(current.key)}>Practice today’s task</button>}
    </div>
    <h2 className="font-bold text-xl">{topic.name}</h2>
    {settings.practiceCue && <p className="text-sm">My cue · {settings.practiceCue}</p>}
    {topic.resumePoint && <p className="text-sm">Pick up here · {topic.resumePoint}</p>}
    <Attempt key={topic.key + round} topic={topic} updateSettings={updateSettings} settings={settings}
      save={(item, values) => { setPinned(item.key); return save(item, values); }}
      onNext={() => choose(topic.key)} />
  </section>;
}
