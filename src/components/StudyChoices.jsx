import React, { useState } from 'react';
import { gradeCheck, practiceQuestion } from '../utils/practiceChecks';

export function StudyChoices({ onStart, planned }) {
  const [custom, setCustom] = useState('');
  const [open, setOpen] = useState(false);
  const minutes = Number(custom);
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 180;
  const style = 'rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800';
  return <>
    {planned !== 15 && <button className={style} onClick={() => onStart(15)}>15 min</button>}
    <button className={style} aria-expanded={open} onClick={() => setOpen(!open)}>Custom</button>
    {open && <form className="w-full flex flex-wrap gap-3 items-end text-sm" onSubmit={e => {
      e.preventDefault();
      if (valid) onStart(minutes);
    }}>
      <label>Minutes available now (1-180)
        <input type="number" min="1" max="180" required value={custom} onChange={e => setCustom(e.target.value)}
          className="block mt-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-28 p-2" />
      </label>
      <button type="submit" disabled={!valid} className="p-2 rounded-lg bg-teal-700 text-white disabled:opacity-50">Start session</button>
      <p className="w-full">This changes only this session. Your daily goal stays the same.</p>
    </form>}
  </>;
}

export function practicePrompt(topic, style) {
  const name = topic.practiceName || topic.name || topic.taskName || 'this idea';
  if (style === 'simple') return `Think about “${name}”. Draw one step or say it out loud. What comes next?`;
  if (style === 'applied') return `Where would you use “${name}” at work or in a project? Change one requirement. What would you do differently and how would you check the result?`;
  return `Try “${name}” without notes. Give a different example and explain one choice you made.`;
}

export function GuidedPractice({ topic, criterion, style }) {
  const [tried, setTried] = useState(false);
  const question = practiceQuestion(topic, topic.nextVariant ?? 0);
  const example = question?.example || 'Choose a solved example from your own material. Cover the solution and try the first step.';
  const prompt = practicePrompt(topic, style);
  const check = question ? 'Compare each step with the example. A different question will appear when you finish your session.' :
    topic.practiceRubric || (typeof criterion === 'string' && criterion) || 'Compare with your source. Find one difference and try that step again.';
  return <section aria-label="Guided practice" className="rounded-2xl bg-teal-50 dark:bg-teal-950/50 p-4 text-sm leading-relaxed space-y-2">
    <p><strong>1. See an example. </strong>{example}</p>
    <p><strong>2. Try it. </strong>{prompt}</p>
    <button className="font-semibold underline underline-offset-4" aria-expanded={tried} onClick={() => setTried(!tried)}>
      {tried ? 'Hide the check' : '3. Check my attempt'}
    </button>
    {tried && <p>{check}</p>}
  </section>;
}

export function PracticeCheck({ topic, saved, onCheck, style, quick = false }) {
  const [response, setResponse] = useState('');
  const question = practiceQuestion(topic, saved?.variant ?? topic.nextVariant ?? 0);
  const result = gradeCheck(topic, saved);
  const prompt = practicePrompt(topic, style);
  if (!question || !onCheck) return <div className="rounded-xl bg-slate-800 p-4 space-y-2">
    <p>{topic.practiceRubric || prompt}</p>
    <p className="text-sm text-slate-300">Compare with your notes or ask someone to check. This topic has no automatic answer check.</p>
  </div>;
  const submit = value => onCheck({ id: question.id, variant: question.variant, response: value });
  const valid = /^-?\d+(?:\.\d+)?$/.test(response.trim()) && Number.isFinite(Number(response));
  return <section aria-label="Practice question" className="rounded-xl bg-slate-800 text-white p-4 space-y-3 break-words">
    <h3 className="font-bold">{question.variant >= topic.practiceQuestions.length ? 'Try this again' : 'Try one question'}</h3>
    <p className="whitespace-pre-wrap">{question.prompt}</p>
    {question.example && !result && <details>
      <summary className="cursor-pointer text-teal-200">Show a worked example</summary>
      <p className="mt-2 whitespace-pre-wrap">{question.example}</p>
    </details>}
    {!result && (question.choices ? <div className="grid gap-2 sm:grid-cols-2">
      {question.choices.map((label, index) => <button key={label} type="button" className="bg-teal-700 rounded-lg px-5 py-3" onClick={() => submit(index)}>{label}</button>)}
    </div> : <form onSubmit={event => { event.preventDefault(); if (valid) submit(Number(response)); }} className="flex flex-wrap gap-2">
      <label className="flex-1">Your answer
        <input inputMode="decimal" value={response} maxLength={16} placeholder="Number only"
          onChange={event => setResponse(event.target.value)} className="block w-full mt-1 rounded-lg p-2 bg-slate-950 border border-slate-500" />
      </label>
      <button className="self-end rounded-lg p-2 bg-teal-700 disabled:opacity-50" disabled={!valid}>Check &amp; save</button>
    </form>)}
    <div role="status" className="text-sm leading-relaxed">
      {result ? <>
        <strong>{result.correct ? 'Correct.' : 'Try again.'}</strong> The curriculum answer is {result.choices ? result.choices[result.answer] : result.answer}. {result.explanation}
        {style === 'applied' && <p className="mt-2">{prompt}</p>}
      </> : <p>Checked against the imported key. Submitting records your answer{quick ? ' without starting a timer.' : ' even if you discard the timer.'}</p>}
    </div>
  </section>;
}

export function RecallPanel({ queue, onStart, showAll = false }) {
  if (!queue.length) return null;
  const row = topic => <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={topic.key}>
    <div className="min-w-0 flex-1">
      <p className="text-xs">{topic.subjectName} · {topic.completed ? 'Activity finished' : 'Activity open'}</p>
      <p className="font-semibold break-words">{topic.name}</p>
      <p className="text-sm">{topic.checkRetry ? (topic.practiceQuestions?.length ? 'Check another attempt against the answer key.' :
          'The old question is unavailable. Write a new attempt on Today and compare it with your source.') :
        topic.needsRetry ? 'Your last rating suggests another try. Explain it again without notes.' : 'Scheduled review due.'}</p>
      {topic.resumePoint && <p className="text-sm break-words">{topic.resumePoint}</p>}
    </div>
    <button className="rounded-xl bg-teal-700 px-4 py-3 font-semibold text-sm text-white"
      onClick={() => onStart({ ...topic, reviewOnly: true }, 5)}>Review for 5 min</button>
  </li>;
  return <aside aria-label="Open reviews" className="rounded-2xl border border-teal-600/40 bg-white dark:bg-slate-900 p-5">
    <h2 className="font-bold text-teal-700 dark:text-teal-300">Open reviews ({queue.length})</h2>
    <ul className="divide-y divide-slate-300">{(showAll ? queue : queue.slice(0, 1)).map(row)}</ul>
    {!showAll && queue.length > 1 && <details><summary className="cursor-pointer">Show other reviews</summary>
      <ul className="divide-y divide-slate-300">{queue.slice(1).map(row)}</ul></details>}
  </aside>;
}
