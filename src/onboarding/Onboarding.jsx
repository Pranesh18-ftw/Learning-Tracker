import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Clock, ListChecks, X } from 'lucide-react';
import { useRoadmap } from '../context/RoadmapContext';
import ProgressCheck from '../components/ProgressCheck';
import { useDialogA11y } from '../utils/a11y';

const steps = [
  { title: 'Welcome to Learning Tracker', icon: BookOpen },
  { title: 'Choose your starting path', icon: ListChecks },
  { title: 'Try a short session', icon: Clock }
];
const primary = 'flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-50';
const field = 'mt-1 block w-full rounded-xl border border-slate-300 bg-transparent px-3 py-3 text-base dark:border-slate-600 focus:ring-2 focus:ring-teal-500';

export default function Onboarding({ onComplete, onStepChange }) {
  const { showTutorial, completeTutorial, importRoadmap, tutorialStep, subjects = [] } = useRoadmap();
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const titleRef = useRef(null);
  const cardRef = useRef(null);
  const [step, setStep] = useState(tutorialStep === 2 ? 2 : 1);
  const [topic, setTopic] = useState('');
  const [task, setTask] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false);
  const isOpen = showTutorial && !closed;
  const dismiss = useCallback(() => {
    setClosed(true);
    (completeTutorial || onComplete)?.();
  }, [completeTutorial, onComplete]);
  useDialogA11y({ isOpen, onClose: dismiss, containerRef, initialFocusRef: titleRef });
  useEffect(() => {
    if (isOpen) {
      titleRef.current?.focus({ preventScroll: true });
      if (cardRef.current) cardRef.current.scrollTop = 0;
    }
  }, [step, isOpen]);
  if (!isOpen) return null;

  const go = next => {
    setError('');
    setStep(next);
    onStepChange?.(next);
  };
  const finish = path => {
    dismiss();
    navigate(path);
  };
  const valid = topic.trim() && task.trim();
  const save = () => {
    if (!valid || preview) return;
    const id = 'topic-' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const added = importRoadmap([{
      id, name: topic.trim(),
      phases: [{
        id: id + '-phase', name: 'Practice',
        tasks: [{ id: id + '-task', name: task.trim(), completed: false, subtasks: [] }]
      }]
    }]);
    if (added) finish('/');
    else setError('Could not add this topic. Your draft is still here. Try again.');
  };
  const { title } = steps[step - 1];

  return createPortal(
    <div ref={containerRef} id="onboarding-overlay-container" role="dialog" aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-6">
      <div ref={cardRef} className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-white text-slate-900 dark:bg-slate-900 dark:text-white p-5 sm:p-8 shadow-2xl pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between text-sm font-semibold">
          <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300">
            Quick guide · Step {step} of {steps.length}
          </div>
          <button type="button" onClick={dismiss} aria-label="Close onboarding" className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} /></button>
        </div>
        <div aria-hidden="true" className="relative flex justify-between mt-2 mb-5">
          <div className="absolute top-5 h-0.5 inset-x-5 bg-slate-200 dark:bg-slate-700">
            <div className="h-full origin-left bg-teal-600 transition-transform duration-300"
              style={{ transform: 'scaleX(' + (step - 1) / (steps.length - 1) + ')' }} />
          </div>
          {steps.map(({ icon: Icon, title: label }, index) => (
            <span key={label} className={'relative grid place-items-center rounded-full w-10 h-10 transition-colors ' +
              (index < step ? 'bg-teal-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300')}>
              {index + 1 < step ? <ProgressCheck /> : <Icon size={19} />}
            </span>
          ))}
        </div>
        <h2 tabIndex={-1} ref={titleRef} id="onboarding-modal-title" className="text-2xl font-bold tracking-tight outline-none mb-3">{title}</h2>
        {step === 1 && (
          <div className="space-y-5" id="onboarding-step-welcome">
            <p>Start with one thing you want to learn. You can follow the guide without adding anything.</p>
            <ol className="space-y-4 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-sm leading-relaxed">
              <li><strong>1. Pick a topic.</strong> Give yourself one task you can try today.</li>
              <li><strong>2. Practice.</strong> Try one step on Today without a timer, or choose Start Focus for a longer session.</li>
              <li><strong>3. Check your memory.</strong> Put your notes away and explain one idea. Save where you want to pick up next time.</li>
            </ol>
            <button id="onboarding-setup-path-btn" className={primary} onClick={() => go(2)}>Set up your path <ArrowRight size={18} /></button>
          </div>
        )}
        {step === 2 && (
          <div id="onboarding-step-path-setup" className="space-y-4">
            <p className="text-sm">Choose any subject, including Creativity, Psychology, Arts or science. Nothing is added until you save.</p>
            <form className="space-y-4" onSubmit={event => {
              event.preventDefault();
              if (valid) { setPreview(false); go(3); }
            }}>
              <label className="block text-sm font-semibold">What do you want to learn?
                <input className={field} required maxLength={90} value={topic} onChange={e => setTopic(e.target.value)} placeholder="Name your topic" />
              </label>
              <label className="block text-sm font-semibold">What will you try first?
                <input className={field} required maxLength={180} value={task} onChange={e => setTask(e.target.value)} placeholder="Describe one small action" />
              </label>
              <button className={primary} disabled={!valid}>Preview my task <ArrowRight size={18} /></button>
            </form>
            <div className="flex flex-col gap-3 text-sm font-semibold text-teal-700 dark:text-teal-300">
              <button onClick={() => { setPreview(true); go(3); }}>See how practice works without adding a topic</button>
              <button id="onboarding-build-with-ai-btn" onClick={() => finish('/roadmap?import=1')}>Open Curriculum Planner</button>
              <p className="font-normal text-slate-600 dark:text-slate-300">For questions tailored to your goal, copy the planner prompt into your study assistant and import its JSON response.</p>
              {subjects.length > 0 && <button onClick={() => finish('/')}>Go to my saved topics</button>}
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-4">
            {!preview && <div className="rounded-2xl p-4 bg-teal-50 text-teal-950 dark:bg-teal-950 dark:text-teal-100 break-words">
              <p className="text-sm">{topic.trim()}</p>
              <p className="font-semibold text-lg">{task.trim()}</p>
            </div>}
            <p>On <strong>Today</strong>, write one step from memory. Choose <strong>Compare my attempt</strong>, check your notes and rate what you remembered. Imported questions use the curriculum’s answer key.</p>
            <p>For a timed session, choose five minutes and press <strong>Start Focus</strong>. Use <strong>Finish and reflect</strong> to save a rating and a note for next time.</p>
            <p><strong>Save practice</strong> keeps the task open. After a minute, you can also check <strong>I finished this activity</strong> to mark it done.</p>
            {error && <p role="alert" className="text-red-600 dark:text-red-300">{error}</p>}
            <button className={primary} onClick={preview ? dismiss : save}>{preview ? 'Finish guide' : 'Save topic and go to Today'}</button>
          </div>
        )}
        <div className="flex items-center justify-between mt-4 gap-2 text-sm text-slate-600 dark:text-slate-300">
          {step > 1 && <button className="flex items-center gap-1 py-2" onClick={() => go(step - 1)}><ArrowLeft size={16} /> Back</button>}
          <button id="onboarding-dismiss-btn" className="py-2 mx-auto underline underline-offset-4" onClick={dismiss}>
            {topic || task ? 'Close without saving' : 'Skip guide'}
          </button>
        </div>
      </div>
    </div>, document.body
  );
}
