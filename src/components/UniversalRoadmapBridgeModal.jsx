/**
 * UniversalRoadmapBridgeModal.jsx
 *
 * Universal AI Roadmap Bridge v2: Research-First Intelligence + Flexible Ingestion UI.
 *
 * Features:
 * - Lightweight learner context collection (goal, destination, level, purpose, time).
 * - 12-Phase Universal Deep Research Charter generator with one-click copy.
 * - Multi-format ingestion: Canonical JSON, Alternate JSON, Markdown, Research Reports, Mixed.
 * - Real-time format detection & extraction confidence reporting.
 * - Conversion / repair prompt generator fallback for unstructured inputs.
 * - Detailed preview (Arcs, Modules, Subtasks, Projects, Frontier, Sources).
 * - Epistemic truthfulness notice: "Imported as PLAN only."
 * - Existing roadmap protection: Replace vs Append vs Cancel.
 * - Accessible dialog semantics, keyboard navigation, responsive mobile-to-desktop layout.
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  Upload,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Compass,
  BookOpen,
  ShieldAlert
} from 'lucide-react';
import {
  LEARNER_LEVELS,
  LEARNER_LEVEL_LABELS,
  LEARNER_PURPOSES,
  LEARNER_PURPOSE_LABELS,
  LEARNER_STYLES,
  LEARNER_STYLE_LABELS,
  STUDY_RHYTHMS,
  STUDY_RHYTHM_LABELS,
  THEORY_PRACTICE_RATIOS,
  THEORY_PRACTICE_LABELS,
  createLearnerContext
} from '../services/roadmapBridge/learnerContextModel';
import {
  generateDeepResearchCharter,
  generatePlannerPrompt,
  RESEARCH_CHARTER_ENGINE_LABELS,
  generateConversionPrompt,
  RESEARCH_CHARTER_ENGINES
} from '../services/roadmapBridge/researchCharter';
import {
  normalizeRoadmapInput
} from '../services/roadmapBridge/roadmapNormalizer';
import {
  CONFIDENCE_LEVELS,
  SAMPLE_AI_RESEARCH_ANSWER_MARKDOWN,
  SAMPLE_CANONICAL_V2_DATA
} from '../services/roadmapBridge/canonicalExchangeModel';
import { useDialogA11y } from '../utils/a11y';

const STEPS = {
  INTENT: 1,
  INPUT: 2,
  CONFIDENCE_AND_PREVIEW: 3,
  IMPORT_CONFIRM: 4
};

const GOAL_PRESETS = [
  {
    label: '⚡ Embedded Systems & Firmware',
    goal: 'Embedded Systems & Bare-Metal Firmware Engineering',
    destination: 'Firmware Engineer / Hardware-Software Integration Specialist',
    targetDeliverables: 'Custom RTOS kernel, CAN & SPI driver stack, Low-power sensor hub firmware',
    preferredStack: 'C, C++, ARM Cortex-M, FreeRTOS, STM32Cube',
    learningStyle: 'HANDS_ON',
    purpose: 'CAREER',
    currentLevel: 'BEGINNER',
    targetHorizon: '4-6 months',
    weeklyHours: 14,
    studyRhythm: 'DAILY_STANDARD',
    theoryVsPractice: 'PRACTICE_HEAVY',
    mustIncludeTopics: 'DMA controllers, Nested interrupt handling, Ring buffers, Memory-mapped registers',
    priorKnowledge: 'Basic C programming, fundamental circuits',
    constraints: 'Standard laptop, inexpensive STM32 or ESP32 development board'
  },
  {
    label: '🧠 ML & Frontier AI Systems',
    goal: 'Deep Learning & Modern AI Systems Architecture',
    destination: 'AI Research Engineer / ML Infrastructure Builder',
    targetDeliverables: 'Transformer architecture from scratch, CUDA matrix multiplication kernel, Quantized inference engine',
    preferredStack: 'Python, PyTorch, C++, CUDA, Triton',
    learningStyle: 'BALANCED',
    purpose: 'CAREER',
    currentLevel: 'INTERMEDIATE',
    targetHorizon: '6 months',
    weeklyHours: 15,
    studyRhythm: 'DAILY_STANDARD',
    theoryVsPractice: 'BALANCED',
    mustIncludeTopics: 'Backpropagation calculus, Multi-head attention, KV caching, Mixed precision & INT8/FP8 quantization',
    priorKnowledge: 'Linear algebra, multivariable calculus, Python fluency',
    constraints: 'Single GPU workstation or cloud GPU access (Google Colab / RunPod)'
  },
  {
    label: '🦀 Systems & Distributed Engines (Rust)',
    goal: 'Systems Programming & Distributed Engines with Rust',
    destination: 'Distributed Systems & Infrastructure Engineer',
    targetDeliverables: 'Distributed Raft consensus KV database, Async thread-pool engine, High-throughput network server',
    preferredStack: 'Rust, Tokio, Linux eBPF',
    learningStyle: 'HANDS_ON',
    purpose: 'CAREER',
    currentLevel: 'BEGINNER',
    targetHorizon: '4-6 months',
    weeklyHours: 12,
    studyRhythm: 'DAILY_STANDARD',
    theoryVsPractice: 'PRACTICE_HEAVY',
    mustIncludeTopics: 'Ownership & pin mechanics, Raft consensus protocol, Write-ahead logging (WAL), Lock-free concurrency',
    priorKnowledge: 'General programming experience in any language',
    constraints: 'Standard development workstation'
  },
  {
    label: '🌐 Scalable Full-Stack Architecture',
    goal: 'Modern Scalable Full-Stack Engineering',
    destination: 'Senior Full-Stack Engineer / Technical Lead',
    targetDeliverables: 'Production SaaS platform with multi-tenant auth, real-time collaboration engine, and CI/CD pipeline',
    preferredStack: 'TypeScript, React, Node.js / Go, PostgreSQL, Docker',
    learningStyle: 'BALANCED',
    purpose: 'CAREER',
    currentLevel: 'BEGINNER',
    targetHorizon: '3-5 months',
    weeklyHours: 12,
    studyRhythm: 'DAILY_STANDARD',
    theoryVsPractice: 'PRACTICE_HEAVY',
    mustIncludeTopics: 'Relational data modeling & indexing, WebSockets, Distributed session auth, Idempotency & distributed transactions',
    priorKnowledge: 'Basic web concepts, HTML/CSS/JS fundamentals',
    constraints: 'Standard laptop/PC'
  },
  {
    label: '🎸 Acoustic Guitar Mastery & Fretboard Craft',
    goal: 'Acoustic Guitar Craft, Fingerstyle Technique & Fretboard Fluency',
    destination: 'Fluent Acoustic Guitarist & Fingerstyle Arranger',
    targetDeliverables: 'Clean fingerstyle performance of 3 multi-voice arrangements, Fretboard interval navigation map, Percussive acoustic repertoire',
    preferredStack: 'Steel-string acoustic guitar, Metronome, Voice memo recorder',
    learningStyle: 'HANDS_ON',
    purpose: 'CRAFT',
    currentLevel: 'BEGINNER',
    targetHorizon: '3-6 months',
    weeklyHours: 8,
    studyRhythm: 'DAILY_MICRO',
    theoryVsPractice: 'PRACTICE_HEAVY',
    mustIncludeTopics: 'Thumb-independence alternation, CAGED fretboard visualization, Barre chord pressure economy, Travis picking, Sensory muscle memory',
    priorKnowledge: 'None required (beginner friendly)',
    constraints: 'Standard acoustic guitar, no expensive gear required'
  },
  {
    label: '🌌 Topological Quantum Computing & Anyonic Braid Physics',
    goal: 'Non-Abelian Anyons, Chern-Simons Field Theory & Topological Quantum Memory',
    destination: 'Theoretical Quantum Information Physicist / Topological Qubit Researcher',
    targetDeliverables: 'Anyon braid group unitary gate simulator, Kitaev toric code error threshold numerical model, Fractional quantum Hall wavefunctions derivation',
    preferredStack: 'Python (Qiskit, QuTiP), Julia, LaTeX, Mathematica',
    learningStyle: 'THEORY_FIRST',
    purpose: 'RESEARCH',
    currentLevel: 'ADVANCED',
    targetHorizon: '6-12 months',
    weeklyHours: 18,
    studyRhythm: 'WEEKEND_DEEP_DIVE',
    theoryVsPractice: 'THEORY_HEAVY',
    mustIncludeTopics: 'Fibonacci anyons and modular tensor categories, Chern-Simons topological quantum field theory, Majorana zero modes in semiconductor-superconductor nanowires, Fault-tolerant topological braid gate synthesis',
    priorKnowledge: 'Graduate quantum mechanics, Lie algebras, differential geometry and topology',
    constraints: 'High-performance compute workstation for tensor network simulations'
  },
  {
    label: '🎨 Systematic Creativity & Cognitive Innovation',
    goal: 'Creativity, TRIZ & Lateral Problem Formulation',
    destination: 'Creative Strategist / Systematic Innovation Specialist',
    targetDeliverables: 'TRIZ contradiction elimination engine, Morphological parameter matrix, Relational analogy framework',
    preferredStack: 'Cognitive models, First-principles abstraction, Multi-agent dialectical synthesis',
    learningStyle: 'BALANCED',
    purpose: 'CRAFT',
    currentLevel: 'BEGINNER',
    targetHorizon: '3-6 months',
    weeklyHours: 10,
    studyRhythm: 'DAILY_STANDARD',
    theoryVsPractice: 'BALANCED',
    mustIncludeTopics: 'Zwicky morphological search, Gentner structure mapping, TRIZ contradiction elimination, Consensual assessment technique',
    priorKnowledge: 'None required (all disciplines welcome)',
    constraints: 'Notebook or standard laptop'
  },
  {
    label: '🧠 Cognitive Psychology & Behavioral Science',
    goal: 'Cognitive Psychology, Heuristics & Decision Architecture',
    destination: 'Behavioral Scientist / Cognitive Ergonomics Practitioner',
    targetDeliverables: 'Cognitive bias mitigation protocol, Choice architecture intervention audit, Experimental behavioral trial design',
    preferredStack: 'Empirical experimentation, Statistical analysis, Observational behavioral mapping',
    learningStyle: 'BALANCED',
    purpose: 'ACADEMIC',
    currentLevel: 'BEGINNER',
    targetHorizon: '3-6 months',
    weeklyHours: 10,
    studyRhythm: 'DAILY_STANDARD',
    theoryVsPractice: 'BALANCED',
    mustIncludeTopics: 'Dual-process theory (System 1/2), Working memory capacity, Heuristics and biases, Mental models and boundary conditions',
    priorKnowledge: 'None required',
    constraints: 'Standard laptop'
  }
];

const UniversalRoadmapBridgeModal = ({
  isOpen,
  onClose,
  onImport,
  existingRoadmapCount = 0,
  initialStep = STEPS.INTENT
}) => {
  const containerRef = useRef(null);

  // Modal Step State
  const [currentStep, setCurrentStep] = useState(initialStep || STEPS.INTENT);

  // Step 1: Learner Context State
  const [goal, setGoal] = useState('');
  const [destination, setDestination] = useState('');
  const [targetDeliverables, setTargetDeliverables] = useState('');
  const [currentLevel, setCurrentLevel] = useState(LEARNER_LEVELS.BEGINNER);
  const [purpose, setPurpose] = useState(LEARNER_PURPOSES.CAREER);
  const [learningStyle, setLearningStyle] = useState(LEARNER_STYLES.BALANCED);
  const [preferredStack, setPreferredStack] = useState('');
  const [targetHorizon, setTargetHorizon] = useState('3-6 months');
  const [studyRhythm, setStudyRhythm] = useState(STUDY_RHYTHMS.DAILY_STANDARD);
  const [theoryVsPractice, setTheoryVsPractice] = useState(THEORY_PRACTICE_RATIOS.BALANCED);
  const [mustIncludeTopics, setMustIncludeTopics] = useState('');
  const [weeklyHours, setWeeklyHours] = useState(10);
  const [constraints, setConstraints] = useState('');
  const [priorKnowledge, setPriorKnowledge] = useState('');
  const [language, setLanguage] = useState('');
  const [includeResearch, setIncludeResearch] = useState(false);
  const [showAdvancedContext, setShowAdvancedContext] = useState(false);

  // Step 2: Ingestion Input State
  const [rawInputText, setRawInputText] = useState('');
  const [copiedCharter, setCopiedCharter] = useState(false);
  const [copiedConversionPrompt, setCopiedConversionPrompt] = useState(false);
  const [previewTab, setPreviewTab] = useState('plan'); // 'plan' | 'research' | 'projects'

  // Step 4: Import Mode State
  const [importMode, setImportMode] = useState('append'); // 'append' | 'replace'
  const [importError, setImportError] = useState(null);

  // The provider choice changes the copied text. No API call is made.
  const [selectedEngine, setSelectedEngine] = useState(RESEARCH_CHARTER_ENGINES.UNIVERSAL_V3);

  // Dialog Accessibility (Focus trap, Escape key)
  useDialogA11y({
    isOpen,
    onClose,
    containerRef
  });

  // Reset or initialize on open
  useEffect(() => {
    if (isOpen) {
      setCurrentStep(initialStep || STEPS.INTENT);
      setImportError(null);
    }
  }, [isOpen, initialStep]);

  // Current Learner Context Object
  const learnerContext = useMemo(() => {
    return createLearnerContext({
      goal,
      language,
      destination,
      targetDeliverables,
      currentLevel,
      purpose,
      learningStyle,
      preferredStack,
      targetHorizon,
      studyRhythm,
      theoryVsPractice,
      mustIncludeTopics,
      weeklyHours,
      constraints,
      priorKnowledge
    });
  }, [
    goal,
    language,
    destination,
    targetDeliverables,
    currentLevel,
    purpose,
    learningStyle,
    preferredStack,
    targetHorizon,
    studyRhythm,
    theoryVsPractice,
    mustIncludeTopics,
    weeklyHours,
    constraints,
    priorKnowledge
  ]);

  // Generated Deep Research Charter
  const generatedCharter = useMemo(() => {
    const brief = {
      ...learnerContext,
      weeklyHours: Number(weeklyHours) > 0 ? Number(weeklyHours) : undefined,
      targetHorizon: targetHorizon.trim()
    };
    return (includeResearch ? generateDeepResearchCharter : generatePlannerPrompt)(brief, selectedEngine);
  }, [learnerContext, selectedEngine, includeResearch, weeklyHours, targetHorizon]);

  useEffect(() => { setCopiedCharter(false); }, [generatedCharter]);

  // Live Normalization Analysis
  const normalizationReport = useMemo(() => {
    if (!rawInputText.trim()) return null;
    return normalizeRoadmapInput(rawInputText, learnerContext);
  }, [rawInputText, learnerContext]);

  // Generated Conversion / Repair Prompt (if needed)
  const conversionPrompt = useMemo(() => {
    if (!normalizationReport) return '';
    return generateConversionPrompt(rawInputText, normalizationReport, learnerContext);
  }, [rawInputText, normalizationReport, learnerContext]);

  // Auto-sync extracted goal & destination from parsed input if fields were blank
  useEffect(() => {
    if (normalizationReport?.canonicalRoadmap?.[0]) {
      const primarySubject = normalizationReport.canonicalRoadmap[0];
      const extractedGoal =
        primarySubject.learnerContext?.primaryLearningGoal ||
        primarySubject.learnerContext?.goal ||
        (primarySubject.name && primarySubject.name !== 'Custom Learning Track' && primarySubject.name !== 'Imported Learning Pathway' ? primarySubject.name : '');
      const extractedDest =
        primarySubject.learnerContext?.targetDestination ||
        primarySubject.learnerContext?.destination ||
        '';

      if (typeof extractedGoal === 'string' && extractedGoal && !goal) {
        setGoal(extractedGoal);
      }
      if (typeof extractedDest === 'string' && extractedDest && !destination) {
        setDestination(extractedDest);
      }
    }
  }, [normalizationReport, goal, destination]);

  const [copyError, setCopyError] = useState('');
  async function copyPrompt(text, setCopied) {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      try {
        containerRef.current.appendChild(textarea);
        textarea.select();
        if (!document.execCommand('copy')) throw new Error('Copy failed');
      } catch {
        setCopyError('Copy was blocked. Select the full prompt below and copy it manually.');
        return;
      } finally {
        textarea.remove();
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  // Load Demonstration Sample
  const handleLoadSample = (mode = 'markdown') => {
    if (mode === 'json') {
      setRawInputText(JSON.stringify(SAMPLE_CANONICAL_V2_DATA, null, 2));
    } else {
      setRawInputText(SAMPLE_AI_RESEARCH_ANSWER_MARKDOWN);
    }
    setGoal('Applied Quantum Computing');
    setDestination('Quantum Algorithm Developer');
    setTargetDeliverables('Qiskit quantum circuit simulator, Shor and Grover algorithm implementations');
    setPreferredStack('Python, Qiskit, Cirq, NumPy');
    setLearningStyle(LEARNER_STYLES.BALANCED);
    setCurrentLevel(LEARNER_LEVELS.INTERMEDIATE);
    setPurpose(LEARNER_PURPOSES.RESEARCH);
    setTargetHorizon('3-6 months');
    setWeeklyHours(12);
    setStudyRhythm(STUDY_RHYTHMS.DAILY_STANDARD);
    setTheoryVsPractice(THEORY_PRACTICE_RATIOS.BALANCED);
    setMustIncludeTopics('Bloch sphere, Quantum entanglement, Quantum teleportation protocol');
    setCurrentStep(STEPS.INPUT);
  };

  // Apply Quick Goal Preset
  const handleApplyPreset = (preset) => {
    setGoal(preset.goal || '');
    setDestination(preset.destination || '');
    setTargetDeliverables(preset.targetDeliverables || '');
    setPreferredStack(preset.preferredStack || '');
    setLearningStyle(preset.learningStyle || LEARNER_STYLES.BALANCED);
    setPurpose(preset.purpose || LEARNER_PURPOSES.CAREER);
    setCurrentLevel(preset.currentLevel || LEARNER_LEVELS.BEGINNER);
    setTargetHorizon(preset.targetHorizon || '3-6 months');
    setWeeklyHours(preset.weeklyHours || 10);
    setStudyRhythm(preset.studyRhythm || STUDY_RHYTHMS.DAILY_STANDARD);
    setTheoryVsPractice(preset.theoryVsPractice || THEORY_PRACTICE_RATIOS.BALANCED);
    setMustIncludeTopics(preset.mustIncludeTopics || '');
    setPriorKnowledge(preset.priorKnowledge || '');
    setConstraints(preset.constraints || '');
  };

  // Execute Import
  const handleConfirmImport = (selectedMode) => {
    if (!normalizationReport?.canonicalRoadmap) return;
    const modeToUse = selectedMode || importMode;
    setImportError(null);
    if (onImport) {
      const res = onImport(normalizationReport.canonicalRoadmap, { mode: modeToUse });
      if (res === false) {
        setImportError('Failed to import roadmap. Please verify the track structure.');
        return;
      }
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="universal-roadmap-bridge-title"
    >
      <div
        ref={containerRef}
        className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto"
      >

        {/* ── HEADER ── */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-electric-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  Universal Bridge v2.3
                </span>
                <span className="text-xs font-medium text-slate-500">Structured Study Plan & Curriculum Importer</span>
              </div>
              <h2 id="universal-roadmap-bridge-title" className="font-display font-black text-lg sm:text-xl text-slate-900 dark:text-white">
                Universal AI Roadmap Bridge
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── STEP PROGRESS BAR ── */}
        <div className="px-6 py-3.5 bg-slate-100/60 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
          <button
            type="button"
            onClick={() => setCurrentStep(STEPS.INTENT)}
            className={`flex items-center gap-2 transition-colors cursor-pointer ${currentStep === STEPS.INTENT ? 'text-electric-600 dark:text-electric-400 font-extrabold' : 'text-slate-500 font-semibold'}`}
          >
            <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs bg-electric-600 text-white font-bold">1</span>
            <span className="text-xs sm:text-sm">Learner Intent & Charter</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700 font-bold">➔</span>
          <button
            type="button"
            onClick={() => setCurrentStep(STEPS.INPUT)}
            className={`flex items-center gap-2 transition-colors cursor-pointer ${currentStep === STEPS.INPUT ? 'text-electric-600 dark:text-electric-400 font-extrabold' : 'text-slate-500 font-semibold'}`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${currentStep >= STEPS.INPUT ? 'bg-electric-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600'}`}>2</span>
            <span className="text-xs sm:text-sm">Paste Syllabus / Notes</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700 font-bold">➔</span>
          <button
            type="button"
            onClick={() => normalizationReport && setCurrentStep(STEPS.CONFIDENCE_AND_PREVIEW)}
            disabled={!normalizationReport}
            className={`flex items-center gap-2 transition-colors ${currentStep === STEPS.CONFIDENCE_AND_PREVIEW ? 'text-electric-600 dark:text-electric-400 font-extrabold' : 'text-slate-500 font-semibold disabled:opacity-50'} ${normalizationReport ? 'cursor-pointer' : ''}`}
          >
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${currentStep >= STEPS.CONFIDENCE_AND_PREVIEW ? 'bg-electric-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600'}`}>3</span>
            <span className="text-xs sm:text-sm">Review & Import</span>
          </button>
        </div>

        {/* ── MODAL BODY CONTENT ── */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 1: DEFINE INTENT & RESEARCH CHARTER                    */}
          {/* ══════════════════════════════════════════════════════════ */}
          {currentStep === STEPS.INTENT && (
            <div className="space-y-6">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 text-sm text-slate-800 dark:text-slate-200 space-y-1.5">
                <p className="font-bold flex items-center gap-2 text-slate-900 dark:text-white text-sm sm:text-base">
                  <BookOpen className="w-4 h-4 text-electric-600 dark:text-electric-400 shrink-0" />
                  <span>Structured Curriculum & Study Plan Specification</span>
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Describe what you want to do on your own. Check the suggested level and schedule, then copy your prompt to the assistant you use. Leave out private details.
                </p>
              </div>

              <div className="rounded-xl p-3 text-sm bg-slate-100 dark:bg-slate-800">
                <strong>Subject → Topic → Subtopic → Task</strong>
                <p className="mt-1 text-xs">The subject is your field. A topic groups related skills. A subtopic is one skill. A task is something you can do and check.</p>
                <p className="mt-1 text-xs">For example, Photography → Exposure → Shutter speed → Compare two photos of a moving object.</p>
              </div>

              {/* ── QUICK GOAL PRESETS ── */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Optional starting points
                  </span>
                  <span className="text-xs text-electric-600 dark:text-electric-400 font-bold">
                    Choose one to fill the form
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {GOAL_PRESETS.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleApplyPreset(p)}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-electric-500 dark:hover:border-electric-500 text-left transition-all cursor-pointer shadow-xs hover:shadow-sm group"
                    >
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-electric-600 dark:group-hover:text-electric-400 transition-colors">
                        {p.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">
                        {p.targetDeliverables.slice(0, 50)}...
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* ── ROW 1: CORE GOAL & OUTCOME ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="learner-goal-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    What do you want to learn? <span className="text-coral-500">*</span>
                  </label>
                  <input
                    id="learner-goal-input"
                    type="text"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="e.g. Applied Quantum Computing, Compilers, Robotics..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-dest-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    What should you be able to do on your own?
                  </label>
                  <input
                    id="learner-dest-input"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="e.g. Quantum Algorithm Developer, Ready for Internship..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  />
                </div>
              </div>

              {/* ── ROW 2: DELIVERABLES & TECH STACK ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="learner-deliverables-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    What would show you’ve learned it?
                  </label>
                  <input
                    id="learner-deliverables-input"
                    type="text"
                    value={targetDeliverables}
                    onChange={(e) => setTargetDeliverables(e.target.value)}
                    placeholder="e.g. Custom RTOS kernel, CUDA matrix engine, production compiler..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-stack-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Preferred Tech Stack & Toolchain (Languages, hardware, frameworks)
                  </label>
                  <input
                    id="learner-stack-input"
                    type="text"
                    value={preferredStack}
                    onChange={(e) => setPreferredStack(e.target.value)}
                    placeholder="e.g. C/C++, FreeRTOS, STM32 or Python, PyTorch, CUDA or Rust, Tokio..."
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  />
                </div>
              </div>

              {/* ── ROW 3: PEDAGOGY & FOCUS RATIO ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="learner-style-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Pedagogical Learning Style
                  </label>
                  <select
                    id="learner-style-select"
                    value={learningStyle}
                    onChange={(e) => setLearningStyle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  >
                    {Object.keys(LEARNER_STYLES).map((stl) => (
                      <option key={stl} value={stl}>{LEARNER_STYLE_LABELS[stl]}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-ratio-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Theory vs. Practice Balance Ratio
                  </label>
                  <select
                    id="learner-ratio-select"
                    value={theoryVsPractice}
                    onChange={(e) => setTheoryVsPractice(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  >
                    {Object.keys(THEORY_PRACTICE_RATIOS).map((rt) => (
                      <option key={rt} value={rt}>{THEORY_PRACTICE_LABELS[rt]}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* ── ROW 4: TIME HORIZON, WEEKLY HOURS & RHYTHM ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="learner-level-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Current Level
                  </label>
                  <select
                    id="learner-level-select"
                    value={currentLevel}
                    onChange={(e) => setCurrentLevel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  >
                    {Object.keys(LEARNER_LEVELS).map((lvl) => (
                      <option key={lvl} value={lvl}>{LEARNER_LEVEL_LABELS[lvl]}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-purpose-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Learning Purpose
                  </label>
                  <select
                    id="learner-purpose-select"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  >
                    {Object.keys(LEARNER_PURPOSES).map((purp) => (
                      <option key={purp} value={purp}>{LEARNER_PURPOSE_LABELS[purp]}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-horizon-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Target Horizon
                  </label>
                  <input
                    id="learner-horizon-input"
                    type="text"
                    value={targetHorizon}
                    onChange={(e) => setTargetHorizon(e.target.value)}
                    placeholder="e.g. 3-6 months"
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-hours-input" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Weekly Hours
                  </label>
                  <input
                    id="learner-hours-input"
                    type="number"
                    min="1"
                    max="80"
                    value={weeklyHours}
                    onChange={(e) => setWeeklyHours(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="learner-rhythm-select" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Study Rhythm
                  </label>
                  <select
                    id="learner-rhythm-select"
                    value={studyRhythm}
                    onChange={(e) => setStudyRhythm(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-electric-500"
                  >
                    {Object.keys(STUDY_RHYTHMS).map((rhy) => (
                      <option key={rhy} value={rhy}>{STUDY_RHYTHM_LABELS[rhy]}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* ── EXPANDABLE ADVANCED / CUSTOM REQUIREMENTS ── */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedContext(!showAdvancedContext)}
                  className="text-xs font-bold text-electric-600 dark:text-electric-400 flex items-center gap-1 hover:underline"
                >
                  <span>{showAdvancedContext ? '▼ Hide' : '▶ Show'} Advanced Topic & Constraint Customization</span>
                </button>

                {showAdvancedContext && (
                  <div className="mt-3 space-y-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <div className="space-y-1.5">
                      <label htmlFor="learner-must-include-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Mandatory Topics To Include (Specific concepts you must cover)
                      </label>
                      <input
                        id="learner-must-include-input"
                        type="text"
                        value={mustIncludeTopics}
                        onChange={(e) => setMustIncludeTopics(e.target.value)}
                        placeholder="e.g. DMA transfers, Interrupt nesting, Memory allocators, Ring buffers..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="learner-constraints-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          Constraints & Resources (Hardware, Tools, OS, Budget)
                        </label>
                        <input
                          id="learner-constraints-input"
                          type="text"
                          value={constraints}
                          onChange={(e) => setConstraints(e.target.value)}
                          placeholder="e.g. Linux laptop, no GPU, no hardware lab..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="learner-prior-input" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          Prior Knowledge & Existing Foundations
                        </label>
                        <input
                          id="learner-prior-input"
                          type="text"
                          value={priorKnowledge}
                          onChange={(e) => setPriorKnowledge(e.target.value)}
                          placeholder="e.g. Python basics, calculus, circuits..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── AI ENGINE / PROMPT PROFILE SELECTOR ── */}
              <label className="block text-xs font-bold">
                Preferred language and reading level
                <input value={language} onChange={e => setLanguage(e.target.value)}
                  placeholder="e.g. Simple Tamil with technical terms in English"
                  className="block mt-1.5 w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-bold">Target AI Engine &amp; Prompt Profile</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {Object.entries(RESEARCH_CHARTER_ENGINE_LABELS).map(([engine, label]) => (
                    <button type="button" key={engine} aria-pressed={selectedEngine === engine}
                      onClick={() => { setSelectedEngine(engine); setCopiedCharter(false); }}
                      className={`p-3 text-left rounded-xl border-2 transition-colors ${selectedEngine === engine
                        ? 'border-electric-500 bg-electric-50 dark:bg-electric-950/50'
                        : 'border-slate-200 dark:border-slate-700'}`}>
                      <span className="block text-sm font-bold">{label}</span>
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {engine === RESEARCH_CHARTER_ENGINES.CLAUDE ? 'Separates instructions, learner details and examples with tags.'
                          : engine === RESEARCH_CHARTER_ENGINES.GEMINI_COMPACT ? 'Puts constraints first and the final request last.'
                          : 'For ChatGPT, Grok and other chat assistants.'}
                      </span>
                    </button>
                  ))}
                </div>
                {selectedEngine !== RESEARCH_CHARTER_ENGINES.CLAUDE && (
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={includeResearch} onChange={e => setIncludeResearch(e.target.checked)} />
                    Include a detailed research report with sources alongside the plan
                  </label>
                )}
              </fieldset>

              {/* Prompt Copy Card */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3.5 shadow-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-slate-300" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      {RESEARCH_CHARTER_ENGINE_LABELS[selectedEngine]} prompt
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyPrompt(generatedCharter, setCopiedCharter)}
                    className="btn-tactile-electric px-3.5 py-1.5 text-xs flex items-center gap-1.5 bg-electric-500 hover:bg-electric-400 cursor-pointer"
                  >
                    {copiedCharter ? <Check className="w-3.5 h-3.5 text-white" /> : <Copy className="w-3.5 h-3.5 text-white" />}
                    <span>{copiedCharter ? 'Copied Prompt!' : 'Copy prompt'}</span>
                  </button>
                </div>

                {copyError && <p role="alert">{copyError}</p>}
                <div tabIndex={0} className="p-3.5 rounded-xl bg-slate-950 font-mono text-xs text-slate-300 max-h-36 overflow-y-auto whitespace-pre-wrap break-words select-all border border-slate-800 leading-relaxed">
                  {generatedCharter}
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Paste this prompt into your assistant. Answer any follow-up questions there. Copy the complete JSON from its final reply into Step 2, including the answer keys.
                </p>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 2: PASTE AI OUTPUT                                   */}
          {/* ══════════════════════════════════════════════════════════ */}
          {currentStep === STEPS.INPUT && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Paste the Course Outline, Syllabus, or Roadmap
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    Paste the complete reply or just its JSON. You can also paste a labelled outline. Check the names and tasks in the preview before importing.
                  </p>
                </div>

                {/* Demo Loaders */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-400">Sample Demo:</span>
                  <button
                    type="button"
                    onClick={() => handleLoadSample('markdown')}
                    className="px-2.5 py-1 text-xs font-bold text-electric-600 dark:text-electric-400 bg-electric-50 dark:bg-electric-950/60 rounded-lg hover:underline"
                    title="SAMPLE ONLY — NEVER IMPORT THIS DATA"
                  >
                    Markdown Sample
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadSample('json')}
                    className="px-2.5 py-1 text-xs font-bold text-electric-600 dark:text-electric-400 bg-electric-50 dark:bg-electric-950/60 rounded-lg hover:underline"
                    title="SAMPLE ONLY — NEVER IMPORT THIS DATA"
                  >
                    JSON Sample
                  </button>
                </div>
              </div>

              {/* Big Flexible Input Textarea */}
              <div className="relative">
                <textarea
                  id="paste-ai-roadmap-textarea"
                  value={rawInputText}
                  onChange={(e) => setRawInputText(e.target.value)}
                  placeholder={`Paste output from Claude, ChatGPT, Gemini, or DeepSeek here...

Examples:
Subject: Photography
Topic: Exposure
Subtopic: Shutter speed
- [ ] Compare two photos of a moving object`}
                  className="w-full h-64 p-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-electric-500 shadow-inner"
                />

                {/* Live Format Badge */}
                {normalizationReport && (
                  <div className="absolute right-3 bottom-3 flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-900 text-slate-100 border border-slate-700 shadow-xs">
                      Format: {normalizationReport.format}
                    </span>
                  </div>
                )}
              </div>

              {/* Sample Only Warning Notice if sample loaded */}
              {rawInputText.includes('SAMPLE ONLY') && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>SAMPLE ONLY — Demonstrates schema capabilities; do not use as personal progress.</span>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 3: CONFIDENCE MATRIX & PREVIEW                       */}
          {/* ══════════════════════════════════════════════════════════ */}
          {currentStep === STEPS.CONFIDENCE_AND_PREVIEW && normalizationReport && (
            <div className="space-y-6">

              {/* Extraction Confidence Matrix */}
              <details>
              <summary className="cursor-pointer font-semibold text-sm">View format and research details</summary>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Extraction Confidence & Section Coverage
                  </h4>
                  <span className="text-xs font-bold text-slate-500">
                    Format: {normalizationReport.format}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  {Object.entries(normalizationReport.confidence).map(([section, level]) => {
                    const isDetected = level === CONFIDENCE_LEVELS.DETECTED;
                    const isPartial = level === CONFIDENCE_LEVELS.PARTIALLY_DETECTED;
                    return (
                      <div
                        key={section}
                        className={`p-2 rounded-xl border flex items-center gap-2 font-bold ${
                          isDetected
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : (isPartial
                                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400')
                        }`}
                      >
                        {isDetected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        {isPartial && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                        {!isDetected && !isPartial && <span className="text-[10px]">✕</span>}
                        <span className="truncate capitalize">{section.replace(/([A-Z])/g, ' $1')}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Research Depth & Provenance Gate (v2.3) */}
              {normalizationReport.researchQuality && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Structural Research Coverage Gate
                      </h4>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        normalizationReport.researchQuality.rating === 'STRONG'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700'
                          : normalizationReport.researchQuality.rating === 'ADEQUATE'
                          ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200 border border-blue-300 dark:border-blue-700'
                          : normalizationReport.researchQuality.rating === 'LIMITED'
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        Research Coverage: {normalizationReport.researchQuality.rating}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500">
                      {normalizationReport.summaryMetrics?.layersDetectedCount || 0} of 6 Evidence Layers Detected
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    Structural coverage assessed from schema depth. Citations and claims are attributed as provided by external AI; they are not independently fact-verified.
                  </p>

                  {/* 6 Evidence Layers Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 text-[11px]">
                    {[
                      { key: 'FOUNDATIONS', label: 'A: Foundations' },
                      { key: 'FIELD_DEVELOPMENT', label: 'B: Development' },
                      { key: 'CURRENT_PRACTICE', label: 'C: Practice' },
                      { key: 'CURRENT_RESEARCH', label: 'D: Research' },
                      { key: 'EMERGING_FUTURE', label: 'E: Emerging' },
                      { key: 'FIELD_SURVIVAL', label: 'F: Durability' }
                    ].map(layer => {
                      const active = normalizationReport.researchQuality.layersDetected?.[layer.key];
                      return (
                        <div
                          key={layer.key}
                          className={`p-1.5 rounded-lg border text-center font-bold truncate ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                              : 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          <span>{active ? '✓ ' : '✕ '}{layer.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Source Categories Breakdown */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 font-bold">Source Types:</span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      Primary Research: {normalizationReport.researchQuality.sourceCategories?.primaryResearch || 0}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      Reviews & Surveys: {normalizationReport.researchQuality.sourceCategories?.reviews || 0}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      Official Standards/Docs: {normalizationReport.researchQuality.sourceCategories?.officialOrStandards || 0}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      Other: {normalizationReport.researchQuality.sourceCategories?.other || 0}
                    </span>
                  </div>
                </div>
              )}

              </details>
              {normalizationReport.errors.map(message => <p key={message} role="alert">{message}</p>)}
              {normalizationReport.warnings.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-900 dark:text-amber-200 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Check before importing</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-2 font-semibold text-amber-800 dark:text-amber-300">
                    {normalizationReport.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* If normalization cannot extract actionable tasks: Show Conversion Prompt Fallback */}
              {normalizationReport.needsConversion && (
                <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3 shadow-lg">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-amber-400">
                        Reformat this reply
                      </h4>
                      <p className="text-xs text-slate-300">
                        Copy the repair prompt into your assistant. Paste its corrected JSON here and check the four levels again.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyPrompt(conversionPrompt, setCopiedConversionPrompt)}
                      className="btn-tactile-electric px-3.5 py-2 text-xs flex items-center gap-1.5 shrink-0 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                    >
                      {copiedConversionPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedConversionPrompt ? 'Copied Prompt!' : 'Copy Conversion Prompt'}</span>
                    </button>
                  </div>
                  {copyError && <p role="alert">{copyError}</p>}
                  <div tabIndex={0} className="p-3 rounded-xl bg-slate-950 font-mono text-[11px] text-slate-300 max-h-28 overflow-y-auto whitespace-pre-wrap break-words select-all border border-slate-800">
                    {conversionPrompt}
                  </div>
                </div>
              )}

              {/* Preview Metrics & Summary */}
              {normalizationReport.canImportDirectly && (
                <div className="space-y-4">
                  {/* Summary Metric Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-xl bg-electric-100 dark:bg-electric-950 text-electric-700 dark:text-electric-300 font-bold text-xs">
                      Subjects · {normalizationReport.summaryMetrics.subjectCount}
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs">
                      Topics · {normalizationReport.summaryMetrics.arcCount}
                    </span>
                    <span className="px-3 py-1 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold text-xs">
                      Subtopics · {normalizationReport.summaryMetrics.moduleCount}
                    </span>
                    {normalizationReport.summaryMetrics.learningUnitCount > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 font-bold text-xs">
                        Concepts · {normalizationReport.summaryMetrics.learningUnitCount}
                      </span>
                    )}
                    {normalizationReport.summaryMetrics.doingTaskCount > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-bold text-xs">
                        Practice groups · {normalizationReport.summaryMetrics.doingTaskCount}
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-bold text-xs">
                      Tasks · {normalizationReport.summaryMetrics.subtaskCount}
                    </span>
                    <p className="w-full text-sm text-slate-700 dark:text-slate-200">
                      {normalizationReport.summaryMetrics.practiceCount || 0} practice questions · {normalizationReport.summaryMetrics.rubricCount || 0} steps with self-review criteria.
                      {' '}Astra uses the imported answer keys. Check them against your sources.
                      {normalizationReport.summaryMetrics.uncoveredCount > 0 &&
                        ` ${normalizationReport.summaryMetrics.uncoveredCount} steps have no usable questions or criteria. You can use your own notes or request the full practice JSON before importing.`}
                    </p>
                    {normalizationReport.summaryMetrics.projectCount > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-xs">
                        {normalizationReport.summaryMetrics.projectCount} Projects
                      </span>
                    )}
                    {normalizationReport.summaryMetrics.competencyCount > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                        {normalizationReport.summaryMetrics.competencyCount} Competencies
                      </span>
                    )}
                    {normalizationReport.summaryMetrics.sourceCount > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold text-xs">
                        {normalizationReport.summaryMetrics.sourceCount} Sources Listed
                      </span>
                    )}
                    {normalizationReport.summaryMetrics.claimCount > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold text-xs">
                        {normalizationReport.summaryMetrics.claimCount} Claims Attributed
                      </span>
                    )}
                    {normalizationReport.summaryMetrics.researchQualityRating && (
                      <span className="px-3 py-1 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 font-bold text-xs">
                        Coverage: {normalizationReport.summaryMetrics.researchQualityRating}
                      </span>
                    )}
                  </div>

                  {/* Epistemic Truthfulness Notice */}
                  <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs font-bold flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Imported as PLAN only. No completion, evidence, verification or mastery has been created.</span>
                  </div>

                  {/* Tabs: Plan vs Research vs Projects */}
                  <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-4 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('plan')}
                      className={`pb-2 transition-colors ${previewTab === 'plan' ? 'border-b-2 border-electric-600 text-electric-600 dark:text-electric-400' : 'text-slate-500'}`}
                    >
                      Plan by subject
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('research')}
                      className={`pb-2 transition-colors ${previewTab === 'research' ? 'border-b-2 border-electric-600 text-electric-600 dark:text-electric-400' : 'text-slate-500'}`}
                    >
                      Research Dossier ({normalizationReport.summaryMetrics.sourceCount} Sources)
                    </button>
                    {normalizationReport.summaryMetrics.projectCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPreviewTab('projects')}
                        className={`pb-2 transition-colors ${previewTab === 'projects' ? 'border-b-2 border-electric-600 text-electric-600 dark:text-electric-400' : 'text-slate-500'}`}
                      >
                        Projects & Specializations
                      </button>
                    )}
                  </div>

                  {/* Tab 1: Roadmap Structure */}
                  {previewTab === 'plan' && (
                    <div className="max-h-60 overflow-y-auto space-y-3 pr-2">
                      {normalizationReport.canonicalRoadmap.map((subj) => (
                        <div key={subj.id} className="space-y-2">
                          <h5 className="font-bold text-xs text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                            Subject · {subj.name}
                          </h5>
                          {(subj.phases || []).map((phase, pIdx) => (
                            <div key={phase.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                              <span className="font-bold text-xs text-electric-700 dark:text-electric-300">
                                Topic {pIdx + 1} · {phase.name}
                              </span>
                              <div className="pl-3 border-l-2 border-slate-200 dark:border-slate-700 space-y-1.5">
                                {(phase.tasks || []).map((task) => (
                                  <div key={task.id} className="text-xs space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">Subtopic · {task.name}</span>
                                      {task.learningUnits?.length > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                                          Concepts · {task.learningUnits.length}
                                        </span>
                                      )}
                                      {task.doingTasks?.length > 0 && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                          Practice groups · {task.doingTasks.length}
                                        </span>
                                      )}
                                      {task.subtasks?.length > 0 && (
                                        <span className="text-slate-500 text-[11px]">({task.subtasks.length} tasks)</span>
                                      )}
                                    </div>
                                    {!task.subtasks?.length && <p>No separate tasks found. This subtopic is a single activity.</p>}
                                    {(task.subtasks?.length ? task.subtasks : [task]).map((step, index) =>
                                      (step.practiceQuestions?.length || step.practiceRubric) ? (
                                        <details key={step.id} className="p-2 break-words">
                                          <summary className="cursor-pointer">{task.subtasks?.length ? `Task ${index + 1} · ${step.name}` : 'Practice'} · {step.practiceQuestions?.length || 0} questions</summary>
                                          <p>{step.practiceRubric}</p>
                                          {step.practiceQuestions?.map(q => <div className="my-2" key={q.id}>
                                            <strong>{q.prompt}</strong>
                                            <p>Answer key · {q.choices ? q.choices[q.answerIndex] : q.answer}</p>
                                            <p>{q.explanation}</p>
                                          </div>)}
                                        </details>
                                      ) : task.subtasks?.length ? <p key={step.id} className="pl-2 break-words">Task {index + 1} · {step.name}</p> : null)}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tab 2: Research Dossier (v2.3) */}
                  {previewTab === 'research' && (() => {
                    const fi = normalizationReport.canonicalRoadmap[0]?.fieldIntelligence || {};
                    return (
                      <div className="max-h-72 overflow-y-auto space-y-3.5 text-xs pr-2">
                        {/* Field Definition */}
                        {fi.fieldDefinition && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1">
                            <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">Field Definition:</span>
                            <p className="text-slate-600 dark:text-slate-300">
                              {fi.fieldDefinition}
                            </p>
                          </div>
                        )}

                        {/* Claims Traceability Ledger */}
                        {fi.claims?.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                                Claim & Source Evidence Traceability ({fi.claims.length}):
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {fi.claims.map((cl, idx) => (
                                <div key={cl.id || idx} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      {cl.claim}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {cl.sourceId && (
                                        <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                          {cl.sourceId}
                                        </span>
                                      )}
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        cl.confidence === 'HIGH'
                                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
                                          : cl.confidence === 'UNCERTAIN'
                                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200'
                                          : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200'
                                      }`}>
                                        {cl.confidence || 'MEDIUM'}
                                      </span>
                                    </div>
                                  </div>
                                  {(cl.whySourceMatters || cl.sourceType || cl.publicationYear) && (
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                                      {cl.sourceType && <span>Type: {cl.sourceType}</span>}
                                      {cl.publicationYear && <span>Year: {cl.publicationYear}</span>}
                                      {cl.whySourceMatters && <span>· {cl.whySourceMatters}</span>}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* What the Standard Roadmap Would Miss (Gap Analysis) */}
                        {fi.whatStandardRoadmapWouldMiss?.length > 0 && (
                          <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2">
                            <span className="font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider text-[11px]">
                              What The Standard Roadmap Would Miss ({fi.whatStandardRoadmapWouldMiss.length}):
                            </span>
                            <div className="space-y-1.5">
                              {fi.whatStandardRoadmapWouldMiss.map((gap, idx) => (
                                <div key={idx} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/40 space-y-1">
                                  <div className="font-bold text-slate-800 dark:text-slate-200">
                                    {gap.area || 'Gap Area'}
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                                    {gap.commonlyOmitted && (
                                      <div><span className="font-semibold text-rose-600 dark:text-rose-400">Commonly Omitted:</span> {gap.commonlyOmitted}</div>
                                    )}
                                    {gap.highLeverage && (
                                      <div><span className="font-semibold text-emerald-600 dark:text-emerald-400">High Leverage:</span> {gap.highLeverage}</div>
                                    )}
                                    {gap.bridgeConcept && (
                                      <div><span className="font-semibold text-indigo-600 dark:text-indigo-400">Bridge Concept:</span> {gap.bridgeConcept}</div>
                                    )}
                                    {gap.realWorldFailure && (
                                      <div><span className="font-semibold text-amber-600 dark:text-amber-400">Failure Mode:</span> {gap.realWorldFailure}</div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Research Finding -> Roadmap Consequence Influences */}
                        {fi.roadmapInfluences?.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                            <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                              Roadmap Influence Test (Finding → Consequence):
                            </span>
                            <div className="space-y-1">
                              {fi.roadmapInfluences.map((inf, idx) => (
                                <div key={idx} className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] flex items-start gap-2">
                                  <span className="font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">Finding:</span>
                                  <span className="text-slate-700 dark:text-slate-300">{inf.finding}</span>
                                  <span className="text-slate-400">→</span>
                                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">Consequence:</span>
                                  <span className="text-slate-700 dark:text-slate-300">{inf.consequence}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Durability Map */}
                        {fi.durabilityMap?.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                            <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                              Durability & Field Survival Map:
                            </span>
                            <div className="space-y-1">
                              {fi.durabilityMap.map((dur, idx) => (
                                <div key={idx} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] space-y-0.5">
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="font-bold text-slate-800 dark:text-slate-200">
                                      {dur.capability || dur.skill || dur.knowledge || 'Skill'}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      {dur.classification}
                                    </span>
                                  </div>
                                  {dur.why && (
                                    <p className="text-slate-500 dark:text-slate-400">{dur.why}</p>
                                  )}
                                  {dur.recommendedDepth && (
                                    <div className="text-[10px] text-electric-600 dark:text-electric-400 font-semibold">
                                      Recommended Depth: {dur.recommendedDepth}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Research Frontier */}
                        {fi.researchFrontier?.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                            <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">Research Frontier:</span>
                            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
                              {fi.researchFrontier.map((rf, idx) => (
                                <li key={idx}>
                                  {typeof rf === 'string' ? rf : rf.area || JSON.stringify(rf)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Comprehensive Source Ledger */}
                        {fi.sourceLedger?.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
                                Source Ledger ({fi.sourceLedger.length}):
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {fi.sourceLedger.map((src, idx) => (
                                <div key={src.id || idx} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="font-bold text-slate-800 dark:text-slate-200">
                                      {src.id && <span className="font-mono text-electric-600 mr-1">[{src.id}]</span>}
                                      <span>{src.title || src.citation}</span>
                                    </div>
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0">
                                      {src.verificationStatus || src.status || 'SOURCE_VERIFIED'}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400 text-[10px]">
                                    {src.type && <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{src.type}</span>}
                                    {src.year && <span>Year: {src.year}</span>}
                                    {src.recency && <span>Horizon: {src.recency}</span>}
                                    {src.authors?.length > 0 && <span>Authors: {Array.isArray(src.authors) ? src.authors.join(', ') : src.authors}</span>}
                                    {src.identifier && <span className="font-mono">ID: {src.identifier}</span>}
                                    {src.url && (
                                      <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-electric-500 hover:underline">
                                        Link ↗
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Research Scope & Limitations Honesty */}
                        {(fi.researchScope || fi.researchLimitations?.length > 0 || fi.coverageGaps?.length > 0) && (
                          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1 text-slate-600 dark:text-slate-400">
                            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10px]">Research Honesty & Scope:</span>
                            {fi.researchScope && <p><span className="font-semibold">Scope:</span> {fi.researchScope}</p>}
                            {fi.researchLimitations?.length > 0 && (
                              <p><span className="font-semibold">Limitations:</span> {Array.isArray(fi.researchLimitations) ? fi.researchLimitations.join('; ') : fi.researchLimitations}</p>
                            )}
                            {fi.coverageGaps?.length > 0 && (
                              <p><span className="font-semibold">Coverage Gaps:</span> {Array.isArray(fi.coverageGaps) ? fi.coverageGaps.join('; ') : fi.coverageGaps}</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Tab 3: Projects & Specializations */}
                  {previewTab === 'projects' && (
                    <div className="max-h-60 overflow-y-auto space-y-3 text-xs pr-2">
                      {(normalizationReport.canonicalRoadmap[0]?.projects || []).map((proj) => (
                        <div key={proj.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">{proj.name}</span>
                            {proj.scaffoldingLevel && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800">
                                {proj.scaffoldingLevel}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">{proj.description}</p>
                          {proj.failureModes?.length > 0 && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-300">
                              <span className="font-semibold">Failure modes: </span>
                              {proj.failureModes.join(', ')}
                            </div>
                          )}
                        </div>
                      ))}

                      {normalizationReport.canonicalRoadmap[0]?.adaptationRules?.rules?.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
                          <span className="font-bold text-purple-700 dark:text-purple-300">Adaptation & Remediation Rules:</span>
                          <div className="space-y-1">
                            {normalizationReport.canonicalRoadmap[0].adaptationRules.rules.map((rule, idx) => (
                              <div key={idx} className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
                                <span className="font-bold text-slate-800 dark:text-slate-200">[{rule.weaknessType}] </span>
                                <span className="text-slate-600 dark:text-slate-300">{rule.action}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {importError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════ */}
          {/* STEP 4: EXISTING ROADMAP PROTECTION CONFIRMATION          */}
          {/* ══════════════════════════════════════════════════════════ */}
          {currentStep === STEPS.IMPORT_CONFIRM && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-900 dark:text-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                  <span>Existing Roadmap Detected ({existingRoadmapCount} tracks)</span>
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  You already have active roadmaps in your learning tracker. Choose how you want to handle the new track:
                </p>
              </div>

              {normalizationReport?.canonicalRoadmap?.[0] && (
                <div className="p-3.5 bg-slate-100/80 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="text-electric-600 dark:text-electric-400 font-black">Subjects</span>
                    <span>{normalizationReport.canonicalRoadmap.map(s => s.name).join(', ')}</span>
                  </div>
                  <div className="text-slate-500 font-mono text-[11px]">
                    {normalizationReport.summaryMetrics.arcCount || 0} topics · {normalizationReport.summaryMetrics.moduleCount || 0} subtopics · {normalizationReport.summaryMetrics.subtaskCount || 0} tasks
                  </div>
                </div>
              )}

              {importError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('append');
                    handleConfirmImport('append');
                  }}
                  className="p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-electric-500 bg-white dark:bg-slate-800 text-left space-y-2 transition-all group"
                >
                  <div className="w-8 h-8 rounded-xl bg-electric-100 dark:bg-electric-950 text-electric-600 dark:text-electric-400 flex items-center justify-center font-bold">
                    +
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-electric-600">
                    Add as New Subject Track (Recommended)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Preserves your existing roadmap and adds this track alongside it. Switch between them anytime.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setImportMode('replace');
                    handleConfirmImport('replace');
                  }}
                  className="p-5 rounded-2xl border-2 border-coral-200 dark:border-coral-800/60 hover:border-coral-500 bg-coral-50/30 dark:bg-coral-950/20 text-left space-y-2 transition-all group"
                >
                  <div className="w-8 h-8 rounded-xl bg-coral-100 dark:bg-coral-950 text-coral-600 dark:text-coral-400 flex items-center justify-center font-bold">
                    ↺
                  </div>
                  <h4 className="font-bold text-sm text-coral-700 dark:text-coral-300 group-hover:text-coral-600">
                    Replace Current Roadmap
                  </h4>
                  <p className="text-xs text-slate-500">
                    Replaces your current roadmap with this new plan. Previous unarchived roadmap data will be overwritten.
                  </p>
                </button>
              </div>
            </div>
          )}

        </div>

        {/* ── FOOTER NAVIGATION ── */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
          <div>
            {currentStep > STEPS.INTENT && (
              <button
                type="button"
                onClick={() => setCurrentStep(prev => prev - 1)}
                className="btn-tactile-ghost px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Cancel
            </button>

            {currentStep === STEPS.INTENT && (
              <button
                type="button"
                onClick={() => setCurrentStep(STEPS.INPUT)}
                className="btn-tactile-electric px-5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <span>Continue to AI Output</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {currentStep === STEPS.INPUT && (
              <button
                type="button"
                onClick={() => setCurrentStep(STEPS.CONFIDENCE_AND_PREVIEW)}
                disabled={!rawInputText.trim() || !normalizationReport}
                className="btn-tactile-electric px-5 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <span>Analyze & Preview</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {currentStep === STEPS.CONFIDENCE_AND_PREVIEW && normalizationReport?.canImportDirectly && (
              <button
                type="button"
                onClick={() => {
                  if (existingRoadmapCount > 0) {
                    setCurrentStep(STEPS.IMPORT_CONFIRM);
                  } else {
                    handleConfirmImport('replace');
                  }
                }}
                className="btn-tactile-electric px-5 py-2 text-xs flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{existingRoadmapCount > 0 ? 'Proceed to Import Options' : 'Import Roadmap as Plan'}</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export { STEPS };
export default UniversalRoadmapBridgeModal;
