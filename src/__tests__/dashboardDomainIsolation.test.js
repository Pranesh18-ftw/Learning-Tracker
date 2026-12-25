/**
 * dashboardDomainIsolation.test.js
 *
 * Verifies that the NOW view (DashboardTasks) strictly isolates task resolution,
 * hero focus card, guided path, proof evidence, and completion banners to the
 * currently selected domain (selectedSubjectId).
 *
 * Regression test for: Switching domain from Electronics to another domain (e.g. Creativity)
 * was retaining the Electronics task because currentLearningContext was checked unconditionally.
 */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import DashboardTasks from '../components/DashboardTasks';
import { RoadmapProvider, useRoadmap } from '../context/RoadmapContext';
import { safeStorageClear } from '../utils/storage';
import { saveIdentity } from '../utils/identityRealityResolver';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/' }),
  Link: ({ children, to, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_MULTI_DOMAIN_SUBJECTS = [
  {
    id: 'subj-electronics',
    name: 'Electronics & Embedded Systems',
    phases: [
      {
        id: 'phase-circuits',
        name: 'Circuit Analysis',
        tasks: [
          {
            id: 'task-capacitors',
            name: 'Capacitors and RC Charging',
            time: 25,
            completed: false,
            subtasks: [
              { id: 'st-rc1', name: 'Derive RC time constant tau = R*C', completed: false }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'subj-creativity',
    name: 'Creativity & Lateral Thinking',
    phases: [
      {
        id: 'phase-creative-first-principles',
        name: 'Deconstruction and Recombination',
        tasks: [
          {
            id: 'task-divergent-thinking',
            name: 'First Principles Divergence',
            time: 30,
            completed: false,
            subtasks: [
              { id: 'st-div1', name: 'Generate 10 non-obvious combinatorial hypotheses', completed: false }
            ]
          }
        ]
      }
    ]
  },
  {
    id: 'subj-completed',
    name: 'Mastered Craft',
    phases: [
      {
        id: 'phase-done',
        name: 'Concluded Phase',
        tasks: [
          {
            id: 'task-done-1',
            name: 'Finished Mastery Milestone',
            time: 15,
            completed: true,
            subtasks: [
              { id: 'st-done-1', name: 'Step 1 complete', completed: true }
            ]
          }
        ]
      }
    ]
  }
];

describe('NOW View (DashboardTasks) Domain Scoping & Isolation', () => {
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
    Date.prototype.getDay.mockRestore?.();
    if (root) {
      act(() => {
        root.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    container = null;
    root = null;
  });

  test('Switching domain to Creativity immediately updates Today Focus to Creativity and NOT Electronics', async () => {
    let contextHandle = null;

    const TestHarness = () => {
      const roadmap = useRoadmap();
      contextHandle = roadmap;
      return <DashboardTasks />;
    };

    await act(async () => {
      root.render(
        <RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS}>
          <TestHarness />
        </RoadmapProvider>
      );
    });

    // Explicitly set an active context in Electronics (e.g. from user clicking Focus in NOW previously)
    await act(async () => {
      contextHandle.selectLearningContext({
        id: 'st-rc1',
        taskId: 'task-capacitors',
        subtaskId: 'st-rc1',
        name: 'Derive RC time constant tau = R*C',
        taskName: 'Capacitors and RC Charging',
        subjectId: 'subj-electronics',
        subjectName: 'Electronics & Embedded Systems',
        phaseId: 'phase-circuits',
        phaseName: 'Circuit Analysis'
      });
    });

    // In All Domains or Electronics: should show Electronics
    expect(container.textContent).toContain('Electronics & Embedded Systems');
    expect(container.textContent).toContain('Derive RC time constant tau = R*C');

    // USER SELECTS CREATIVITY DOMAIN IN TOPBAR/NOW
    await act(async () => {
      contextHandle.setSelectedSubjectId('subj-creativity');
    });

    // MUST NOT SHOW ELECTRONICS
    expect(container.textContent).not.toContain('Derive RC time constant tau = R*C');
    expect(container.textContent).not.toContain('Capacitors and RC Charging');

    // MUST SHOW CREATIVITY TASK
    expect(container.textContent).toContain('Creativity & Lateral Thinking');
    expect(container.textContent).toContain('Generate 10 non-obvious combinatorial hypotheses');
  });

  test('Selecting a completed domain shows Concluded Arc without leaking tasks from other domains', async () => {
    let contextHandle = null;

    const TestHarness = () => {
      const roadmap = useRoadmap();
      contextHandle = roadmap;
      return <DashboardTasks />;
    };

    await act(async () => {
      root.render(
        <RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS}>
          <TestHarness />
        </RoadmapProvider>
      );
    });

    // Set canonical context to Electronics
    await act(async () => {
      contextHandle.selectLearningContext({
        id: 'st-rc1',
        taskId: 'task-capacitors',
        subtaskId: 'st-rc1',
        name: 'Derive RC time constant tau = R*C',
        taskName: 'Capacitors and RC Charging',
        subjectId: 'subj-electronics',
        subjectName: 'Electronics & Embedded Systems',
        phaseId: 'phase-circuits',
        phaseName: 'Circuit Analysis'
      });
    });

    expect(container.textContent).toContain('Derive RC time constant tau = R*C');

    // Switch to completed domain
    await act(async () => {
      contextHandle.setSelectedSubjectId('subj-completed');
    });

    // Must show conclusion card, NOT Electronics tasks
    expect(container.textContent).toContain('All tasks complete');
    expect(container.textContent).not.toContain('Derive RC time constant tau = R*C');
    expect(container.textContent).not.toContain('Generate 10 non-obvious combinatorial hypotheses');
  });

  test('Completion reward banner and reflection archive are strictly filtered to selected domain', async () => {
    let contextHandle = null;

    const TestHarness = () => {
      const roadmap = useRoadmap();
      contextHandle = roadmap;
      return <DashboardTasks />;
    };

    await act(async () => {
      root.render(
        <RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS}>
          <TestHarness />
        </RoadmapProvider>
      );
    });

    // Add a completed session and lastAction for Electronics
    await act(async () => {
      contextHandle.addFocusSession({
        subjectId: 'subj-electronics',
        phaseId: 'phase-circuits',
        taskId: 'task-capacitors',
        subtaskId: 'st-rc1',
        durationMinutes: 25,
        type: 'task-completion',
        notes: 'Multimeter measurement validated RC time constant tau.',
        difficulty: 'medium'
      });

      contextHandle.storeCompleteAction('st-rc1', 1, 1, {
        subjectId: 'subj-electronics',
        taskDetails: {
          name: 'RC Time Constant Verified',
          subjectId: 'subj-electronics'
        }
      });
    });

    // In Electronics domain, the banner and reflection appear
    await act(async () => {
      contextHandle.setSelectedSubjectId('subj-electronics');
    });
    expect(container.textContent).toContain('RC Time Constant Verified');
    expect(container.textContent).toContain('Multimeter measurement validated RC time constant tau.');

    // In Creativity domain, the Electronics completion banner and reflection MUST NOT appear
    await act(async () => {
      contextHandle.setSelectedSubjectId('subj-creativity');
    });
    expect(container.textContent).not.toContain('RC Time Constant Verified');
    expect(container.textContent).not.toContain('Multimeter measurement validated RC time constant tau.');
  });

  test('an overdue step wins over roadmap order after a stale plan entry', async () => {
    let state;
    function Harness() {
      state = useRoadmap();
      return <DashboardTasks />;
    }
    const subjects = JSON.parse(JSON.stringify(SAMPLE_MULTI_DOMAIN_SUBJECTS.slice(0, 1)));
    subjects[0].phases[0].tasks[0].subtasks.push({ id: 'later', name: 'Overdue exercise' });
    await act(async () => {
      root.render(<RoadmapProvider initialSubjects={subjects}><Harness /></RoadmapProvider>);
    });
    await act(async () => {
      state.setLearningPlan(['missing', 'later'].map(subtaskId => ({
        id: 'plan-' + subtaskId, subjectId: 'subj-electronics', phaseId: 'phase-circuits',
        taskId: 'task-capacitors', subtaskId, scheduledDate: '2020-01-01'
      })));
    });
    await act(async () => {
      Array.from(container.querySelectorAll('button')).find(b => b.textContent.includes('Start with 5 min')).click();
    });
    expect(state.currentLearningContext.subtaskId).toEqual('later');
    expect(state.focusSession.targetMinutes).toBe(5);
  });

  test('a second deferral offers help, keeps one entry and does not award progress', async () => {
    let state;
    function Harness() {
      state = useRoadmap();
      return <DashboardTasks />;
    }
    await act(async () => {
      root.render(<RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS.slice(0, 1)}>
        <Harness />
      </RoadmapProvider>);
    });
    const click = label => act(async () => {
      Array.from(container.querySelectorAll('button')).find(b => b.textContent.includes(label)).click();
    });
    await click('Reschedule');
    await click('Confirm Reschedule');
    expect(state.learningPlan[0].deferrals).toBe(1);
    const first = state.learningPlan[0];
    await act(async () => state.setLearningPlan([{ ...first, scheduledDate: '2020-01-01' }]));
    await click('Reschedule');
    await click('I need help');
    expect(container.textContent).toContain('See an example');
    await click('Confirm Reschedule');
    expect(state.learningPlan).toHaveLength(1);
    expect(state.learningPlan[0]).toMatchObject({ id: first.id, deferrals: 2 });
    expect(state.taskCompletions).toHaveLength(0);
  });

  test('guided practice and a custom session leave the study budget unchanged', async () => {
    let state;
    function Harness() {
      state = useRoadmap();
      return <DashboardTasks />;
    }
    await act(async () => {
      root.render(<RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS.slice(0, 1)}>
        <Harness />
      </RoadmapProvider>);
    });
    const budget = state.settings.dailyGoalHours;
    const click = label => act(async () => {
      Array.from(container.querySelectorAll('button')).find(b => b.textContent.trim() === label).click();
    });
    await act(async () => container.querySelector('input[type=checkbox]').click());
    expect(state.settings.guidedPractice).toBe(true);
    await click('3. Check my attempt');
    expect(container.textContent).toContain('Hide the check');
    await click('Custom');
    const input = container.querySelector('input[type=number]');
    expect(container.querySelector('button[type=submit]').disabled).toBe(true);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '12');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click('Start session');
    expect(state.focusSession.targetMinutes).toBe(12);
    expect(state.settings.dailyGoalHours).toBe(budget);
  });

  test('rescheduling leaves the task pending and offers a short start', async () => {
    let state;
    function Harness() {
      state = useRoadmap();
      return <DashboardTasks />;
    }
    await act(async () => {
      root.render(<RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS.slice(0, 1)}>
        <Harness />
      </RoadmapProvider>);
    });
    const click = label => act(async () => {
      Array.from(container.querySelectorAll('button')).find(b => b.textContent.includes(label)).click();
    });
    await click('Reschedule');
    await click('Confirm Reschedule');
    expect(state.learningPlan).toHaveLength(1);
    expect(container.textContent).toContain('Next up on');
    await click('Start 5 minutes now');
    expect(state.focusSession.targetMinutes).toBe(5);
    expect(state.subjects[0].phases[0].tasks[0].subtasks[0].completed).toBe(false);
  });

  test('Changes in timing in Identity take effect immediately in NOW (DashboardTasks)', async () => {
    jest.spyOn(Date.prototype, 'getDay').mockReturnValue(3);
    // 1. Initial Identity setting: user declared 50 minutes weekday capacity
    saveIdentity({
      timeReality: {
        weekdayMinutes: 50,
        saturdayHours: 2,
        sundayHours: 1
      }
    });

    let contextHandle = null;

    const TestHarness = () => {
      const roadmap = useRoadmap();
      contextHandle = roadmap;
      return <DashboardTasks />;
    };

    await act(async () => {
      root.render(
        <RoadmapProvider initialSubjects={SAMPLE_MULTI_DOMAIN_SUBJECTS}>
          <TestHarness />
        </RoadmapProvider>
      );
    });

    // Verify NOW displays the 50 Min duration from Identity
    expect(container.querySelector('#study-title')).toBeTruthy();
    expect(container.textContent).toContain('Start 50 min session');

    // 2. User clicks "Start 50 min session" in NOW
    const startBtn = Array.from(container.querySelectorAll('button')).find(b =>
      b.textContent.includes('Start 50 min session')
    );
    expect(startBtn).toBeTruthy();

    await act(async () => {
      startBtn.click();
    });

    // 3. Focus Session launches with the exact 50 minutes from Identity
    expect(contextHandle.focusSession).toBeDefined();
    expect(contextHandle.focusSession.targetMinutes).toBe(50);
    expect(contextHandle.focusSession.timeLeftSeconds).toBe(3000);
  });
});

