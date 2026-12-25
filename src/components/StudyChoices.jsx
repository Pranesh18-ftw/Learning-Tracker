import React, { useState } from 'react';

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

export function GuidedPractice({ topic, criterion }) {
  const [tried, setTried] = useState(false);
  const name = topic.name || topic.taskName;
  const diode = /p[- ]?n junction|diode/i.test(name);
  const voltage = /ohm.?s law/i.test(name);
  const example = diode ? 'A forward-biased silicon diode can conduct current from anode to cathode.' :
    voltage ? 'A 6 V source across a 3 ohm resistor gives 2 A because current equals voltage divided by resistance.' :
    'Example of explaining an idea: A raincoat keeps me dry because its outer layer stops water passing through. Notice the claim and the reason.';
  const prompt = diode ? 'What changes if you reverse the diode at a small voltage? Draw it or say your prediction.' :
    voltage ? 'Keep the same resistor. What current would 12 V produce?' :
    'Pick one idea from ?' + name + '?. Say it aloud or draw it, then give one example of where you would use it.';
  const check = diode ? 'Below breakdown, a reverse-biased diode blocks almost all current. A small leakage current can still flow.' :
    voltage ? '12 divided by 3 gives 4 A. Doubling the voltage doubled the current.' :
    (typeof criterion === 'string' && criterion) || 'Compare with your notes. Did you give an example and explain why it works? Try again with a different example.';
  return <section aria-label="Guided practice" className="rounded-2xl bg-teal-50 dark:bg-teal-950/50 p-4 text-sm leading-relaxed space-y-2">
    <p><strong>1. See an example. </strong>{example}</p>
    <p><strong>2. Try it. </strong>{prompt}</p>
    <button className="font-semibold underline underline-offset-4" aria-expanded={tried} onClick={() => setTried(!tried)}>
      {tried ? 'Hide the check' : '3. Check my attempt'}
    </button>
    {tried && <p>{check}</p>}
  </section>;
}

export function RecallPanel({ queue, onStart }) {
  const topic = queue[0];
  if (!topic) return null;
  return <aside className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-600/40 bg-white dark:bg-slate-900 p-5">
    <div className="min-w-0 flex-1">
      <h2 className="text-sm font-bold text-teal-700 dark:text-teal-300">{topic.needsRetry ? 'Try again' : 'Review due'}{queue.length > 1 && ' (1 of ' + queue.length + ')'}</h2>
      <p className="font-semibold break-words">{topic.name}</p>
      <p className="text-sm">{topic.resumePoint || 'Explain one idea from memory, then check your example.'}</p>
    </div>
    <button className="rounded-xl bg-teal-700 px-4 py-3 font-semibold text-sm text-white"
      onClick={() => onStart({ ...topic, reviewOnly: true }, 5)}>Review for 5 min</button>
  </aside>;
}
