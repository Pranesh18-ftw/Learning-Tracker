import React from 'react';
import { ArrowRight, BookOpen, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRoadmap } from '../context/RoadmapContext';
import { CURATED_ROADMAPS } from '../data/curatedRoadmaps';

export default function TopicStart({ onImport }) {
  const { subjects = [], setSelectedSubjectId, openTutorial, importRoadmap } = useRoadmap();
  const navigate = useNavigate();
  const hasTopics = subjects.length > 0;
  return (
    <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-8 space-y-5 text-slate-900 dark:text-white">
      <BookOpen size={32} className="text-teal-700 dark:text-teal-300" aria-hidden="true" />
      <h1 className="font-bold text-2xl tracking-tight">
        {hasTopics ? 'Choose a topic to begin' : 'Welcome to Learning Tracker'}
      </h1>
      <p className="text-slate-600 dark:text-slate-300">
        {hasTopics ? 'Choose a topic to see its next task. The timer starts when you’re ready.' :
          'Your list is empty. Add a topic and one thing you want to practice.'}
      </p>
      {hasTopics && <div className="space-y-2">
        {subjects.map(subject => (
          <button key={subject.id} type="button" onClick={() => setSelectedSubjectId(subject.id)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-300 dark:border-slate-600 p-4 text-left font-semibold hover:border-teal-600">
            <span className="min-w-0 break-words">{subject.name}</span><ArrowRight size={18} className="shrink-0" />
          </button>
        ))}
      </div>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="flex gap-2 items-center rounded-xl px-4 py-3 font-semibold bg-teal-700 hover:bg-teal-800 text-white"
          onClick={() => openTutorial(2)}><Plus size={18} /> Add a topic</button>
        <button type="button" id={onImport ? 'empty-state-ai-bridge-btn' : 'dashboard-ai-generator-btn'}
          onClick={onImport || (() => navigate('/roadmap?import=1'))}
          className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-3 font-semibold">
          Build or Import Custom Study Roadmap
        </button>
      </div>
      <button className="text-sm underline underline-offset-4" onClick={() => openTutorial()}>Show the quick guide</button>
      {!hasTopics && <details className="border-t border-slate-200 dark:border-slate-700 pt-4">
        <summary className="cursor-pointer text-sm font-semibold">Browse optional example paths</summary>
        {CURATED_ROADMAPS.map(track => (
          <div key={track.id} className="mt-3 flex items-center justify-between gap-3 text-sm">
            <span>{track.name}</span>
            <button type="button" onClick={() => importRoadmap(track)} aria-label={'Start ' + track.name}
              className="shrink-0 font-semibold py-2 text-teal-700 dark:text-teal-300">Start Path ➔</button>
          </div>
        ))}
      </details>}
    </section>
  );
}
