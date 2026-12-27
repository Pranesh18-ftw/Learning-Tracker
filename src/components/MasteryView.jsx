import React, { useMemo, useState } from 'react';
import { learningStages } from '../utils/learningStages';

const stages = ['Needs another try', 'Revision due', 'Self-reported recall', 'Practiced', 'Learning',
  'Not started', 'Correct answer recorded', 'Different examples correct at least 24h apart'];
const answers = { yes: 'Confident', partly: 'Partial recall', no: 'Needs another try' };

export default function MasteryView({ roadmap, sessions, completions, settings, domain, startFocusSession }) {
  const [filter, setFilter] = useState('');
  const topics = useMemo(() => learningStages(roadmap, sessions, completions, settings, domain)
    .sort((a, b) => stages.indexOf(a.stage) - stages.indexOf(b.stage)),
  [roadmap, sessions, completions, settings, domain]);
  const shown = filter ? topics.filter(t => t.stage === filter) : topics;

  return (
    <section className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2 className="font-display font-black text-xl">Recall by topic</h2>
        <select aria-label="Filter by learning stage" value={filter} onChange={event => setFilter(event.target.value)}
          className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm">
          <option value="">All topics ({topics.length})</option>
          {stages.map(stage => <option key={stage} value={stage}>{stage} ({topics.filter(t => t.stage === stage).length})</option>)}
        </select>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Ratings describe what you remember. A checked answer describes one question.
        The spaced check requires correct answers on different examples at least 24 hours apart.
      </p>
      {!shown.length && <p className="text-sm">No topics in this selection.</p>}
      <ul className="divide-y divide-slate-200 dark:divide-slate-700">
        {shown.map(topic => (
          <li className="flex flex-wrap gap-3 py-3 items-center justify-between" key={topic.key}>
            <div className="min-w-0 flex-1 break-words">
              <p className="text-xs text-slate-500 dark:text-slate-400">{topic.subjectName} · {topic.phaseName}</p>
              <p className="font-bold text-sm">{topic.name}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {topic.completed ? 'Activity finished' : 'Activity open'} · {topic.stage}
                {topic.lastAnswer && ' · Your rating: ' + answers[topic.lastAnswer]}
                {topic.lastCheck && ' · Last answer: ' + (topic.lastCheck.correct ? 'correct' : 'incorrect')}
                {topic.needsRetry ? ' · Review open' : topic.status.nextDueDate && ' · Review ' + topic.status.nextDueDate}
              </p>
            </div>
            {topic.stage !== 'Not started' && (
              <button type="button" className="btn-workbench-mineral px-4 py-2 text-xs font-mono font-bold rounded-xl"
                onClick={() => startFocusSession({ ...topic, reviewOnly: true }, 5)}>Review 5 min</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
