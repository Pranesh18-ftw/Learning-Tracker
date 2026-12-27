/**
 * domainSelectorAndRoadmapResilience.test.js
 *
 * Verifies that:
 * 1. Topbar domain dropdown renders cleanly and enforces max width constraints with long domain names,
 *    preventing suppression or horizontal squishing of navigation menus.
 * 2. RoadmapPage renders safely and gracefully without throwing 'Objects are not valid as a React child'
 *    when fieldIntelligence.currentState is an object (v2.3.0 schema from AI prompt).
 * 3. RoadmapPage renders the empty state when no subjects are loaded without ReferenceError on CURATED_ROADMAPS.
 */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Topbar from '../components/Topbar';
import RoadmapPage from '../pages/RoadmapPage';
import UniversalRoadmapBridgeModal from '../components/UniversalRoadmapBridgeModal';
import { RoadmapProvider } from '../context/RoadmapContext';
import { safeStorageClear } from '../utils/storage';
import {
  generateDeepResearchCharter,
  RESEARCH_CHARTER_ENGINES
} from '../services/roadmapBridge/researchCharter';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/roadmap' }),
  Link: ({ children, to, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SUBJECT_WITH_OBJECT_FIELD_INTEL = {
  id: 'subj-creativity-ai',
  name: 'Formal study and systematic application of cognitive mechanisms',
  learnerContext: {
    primaryLearningGoal: 'Creativity',
    targetDestination: 'Creative Human',
    targetMilestoneDeliverables: 'Comprehensive practical systems & demonstrable capability',
    pedagogicalStyle: 'BALANCED',
    theoryVsPracticeRatio: 'BALANCED',
    currentCapabilityLevel: 'BEGINNER',
    targetCapabilities: ['Combinatorial reasoning', 'Cross-domain analogy']
  },
  fieldIntelligence: {
    epistemicTier: 'TIER_3_RIGOROUS_SCIENCES_AND_APPLIED_COGNITIVE_DISCIPLINE',
    fieldDefinition: 'Formal study and systematic application of cognitive mechanisms.',
    currentState: {
      overallMaturity: 'DYNAMIC_EVOLVING',
      foundationalConsensus: 'Core cognitive heuristics established in dual-process literature.',
      activeFrontiers: ['Neurocomputational creativity models', 'Synthetic lateral synthesis']
    }
  },
  phases: [
    {
      id: 'p1',
      name: 'Phase 1: Creative Foundations',
      purpose: 'Establish cognitive search breadth',
      whyThisAreaMatters: 'Foundational for non-obvious solution finding',
      capabilitiesDeveloped: [
        { name: 'Remote Association Mapping' },
        'First Principles Disassembly'
      ],
      tasks: [
        {
          id: 't1',
          name: 'Combinatorial Exploration Heuristics',
          time: 25,
          completed: false,
          whyItMatters: { reason: 'Crucial for exploring expansive parameter spaces' },
          capabilities: [
            { id: 'c1', name: 'Morphological Matrix Analysis' },
            'Bisociative Recombination'
          ],
          prerequisites: [{ id: 'p0', title: 'Basic Propositional Logic' }],
          consequences: ['Domain Heuristic Inversion'],
          subtasks: [
            { id: 'st1', name: 'Construct 5x5 morphological synthesis grid', completed: false }
          ]
        }
      ]
    }
  ]
};

describe('Topbar Domain Selector & RoadmapPage Resilience', () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    safeStorageClear();
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      if (root) root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    container = null;
    root = null;
  });

  test('Topbar domain selector truncates ultra-long subject names and maintains nav menu visibility', async () => {
    const longNameSubject = {
      id: 'subj-long-name',
      name: 'Very Long Discipline Name That Could Potentially Push Layout Offscreen And Suppress Nav Items',
      phases: []
    };

    await act(async () => {
      root.render(
        <RoadmapProvider initialSubjects={[longNameSubject]}>
          <Topbar activeTab="dashboard" setActiveTab={jest.fn()} />
        </RoadmapProvider>
      );
    });

    // Check that nav items are rendered
    const navElement = container.querySelector('nav[aria-label="Main navigation"]');
    expect(navElement).toBeTruthy();
    expect(container.querySelector('#dashboard-nav-item')).toBeTruthy();
    expect(container.querySelector('#roadmap-nav-item')).toBeTruthy();
    expect(container.querySelector('#learning-plan-nav-item')).toBeTruthy();

    // Check desktop select has truncation classes
    const select = container.querySelector('select[aria-label="Select learning domain"]');
    expect(select).toBeTruthy();
    expect(select.className).toContain('truncate');
    expect(select.className).toContain('max-w-[');

    // Option text should be truncated
    const option = select.querySelector('option[value="subj-long-name"]');
    expect(option).toBeTruthy();
    expect(option.textContent.endsWith('…')).toBe(true);
    expect(option.textContent.length).toBeLessThanOrEqual(23);
  });

  test('RoadmapPage renders subject with object fieldIntelligence.currentState without crashing', async () => {
    let caughtError = null;

    try {
      await act(async () => {
        root.render(
          <RoadmapProvider initialSubjects={[SUBJECT_WITH_OBJECT_FIELD_INTEL]}>
            <RoadmapPage />
          </RoadmapProvider>
        );
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeNull();

    // Verify headline and subheadline rendered cleanly
    expect(container.textContent).toContain('Creative Human');
    expect(container.textContent).toContain('Core cognitive heuristics established in dual-process literature.');
    expect(container.textContent).toContain('Combinatorial Exploration Heuristics');
  });

  test('RoadmapPage renders empty state with an explicit add action when no subjects loaded', async () => {
    let caughtError = null;

    try {
      await act(async () => {
        root.render(
          <RoadmapProvider initialSubjects={[]}>
            <RoadmapPage />
          </RoadmapProvider>
        );
      });
    } catch (err) {
      caughtError = err;
    }

    expect(caughtError).toBeNull();
    expect(container.textContent).toContain('Your list is empty');
    expect(container.textContent).toContain('Add a topic');
  });

  test('generateDeepResearchCharter adapts topic and context into Universal v3.0 and Gemini Compact profiles', () => {
    const learnerInput = {
      goal: 'Neurocomputational Creativity',
      destination: 'Cognitive Systems Architect',
      targetDeliverables: 'Biomimetic neural search engine',
      learningStyle: 'FIRST_PRINCIPLES',
      preferredStack: 'Python, PyTorch, Jax',
      theoryVsPractice: 'BALANCED',
      mustIncludeTopics: 'Dual-process cognition, Attractor networks',
      currentLevel: 'INTERMEDIATE',
      purpose: 'CAREER',
      targetHorizon: '6 months',
      weeklyHours: 15,
      studyRhythm: 'DAILY_DEEP',
      priorKnowledge: 'Linear algebra, cognitive neuroscience',
      constraints: 'Single GPU machine'
    };

    // 1. Universal v3.0
    const universalPrompt = generateDeepResearchCharter(learnerInput, RESEARCH_CHARTER_ENGINES.UNIVERSAL_V3);
    expect(universalPrompt).toContain('UNIVERSAL DEEP RESEARCH CHARTER v3.0');
    expect(universalPrompt).toContain('Primary Learning Goal: Neurocomputational Creativity');
    expect(universalPrompt).toContain('Target Destination / Career Outcome: Cognitive Systems Architect');
    expect(universalPrompt).toContain('Target Milestone Deliverables: Biomimetic neural search engine');
    expect(universalPrompt).toContain('Dual-process cognition, Attractor networks');
    expect(universalPrompt).toContain('OUTPUT CONTRACT — TWO PAYLOADS, ONE SOURCE OF TRUTH');

    // 2. Gemini Compact Profile
    const geminiPrompt = generateDeepResearchCharter(learnerInput, RESEARCH_CHARTER_ENGINES.GEMINI_COMPACT);
    expect(geminiPrompt).toContain('GEMINI DEEP RESEARCH | COMPACT PROFILE');
    expect(geminiPrompt).toContain('Primary Learning Goal: Neurocomputational Creativity');
    expect(geminiPrompt).toContain('Target Destination / Career Outcome: Cognitive Systems Architect');
    expect(geminiPrompt).toContain('Target Milestone Deliverables: Biomimetic neural search engine');
    expect(geminiPrompt).toContain('SIX DISTINCT EVIDENCE LAYERS');
    expect(geminiPrompt).toContain('OUTPUT 2: one valid app JSON');
  });

  test('copies three learner prompts, previews all four levels and imports even tasks without quizzes', async () => {
    const importPlan = jest.fn(() => true);
    await act(async () => {
      root.render(
        <RoadmapProvider initialSubjects={[]}>
          <UniversalRoadmapBridgeModal
            isOpen={true}
            initialStep={1}
            onClose={jest.fn()}
            onImport={importPlan}
          />
        </RoadmapProvider>
      );
    });

    expect(container.textContent).toContain('Target AI Engine & Prompt Profile');
    const buttons = () => Array.from(container.querySelectorAll('button'));
    const click = async text => act(async () => {
      buttons().find(b => b.textContent.includes(text)).click();
    });
    const type = async (element, value) => act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      await type(container.querySelector('#learner-goal-input'), 'Learn ocean navigation');
      await type(container.querySelector('input[placeholder*="Tamil"]'), 'Tamil');
      for (const [label, marker] of [['Universal', '# Learner brief'], ['Claude', '<learner_context>'], ['Gemini', '# Actual learner brief']]) {
        await click(label);
        expect(container.querySelector('[aria-pressed="true"]').textContent).toContain(label);
        await click('Copy prompt');
        const prompt = writeText.mock.calls[writeText.mock.calls.length - 1][0];
        for (const value of [marker, 'Learn ocean navigation', 'Tamil', 'practiceRubric']) expect(prompt).toContain(value);
      }
      await click('Continue to AI Output');
      await type(container.querySelector('textarea'), JSON.stringify({ subject: 'Sailing', topics: [
        { topic: 'Navigation', sub_topics: [{ lesson: 'Bearings', tasks: ['Plot a course', 'Compare bearings'] }] }
      ] }));
      await click('Analyze & Preview');
      for (const text of ['Subject · Sailing', 'Topic 1 · Navigation', 'Subtopic · Bearings', 'Task 1 · Plot a course', 'Task 2 · Compare bearings']) {
        expect(container.textContent).toContain(text);
      }
      await click('Import Roadmap as Plan');
      expect(importPlan.mock.calls[0][0][0].phases[0].tasks[0].subtasks.map(s => s.name)).toEqual(['Plot a course', 'Compare bearings']);
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else delete navigator.clipboard;
    }
  });
});
