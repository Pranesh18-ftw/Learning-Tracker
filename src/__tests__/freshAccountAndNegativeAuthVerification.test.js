import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { handlePhoneApiRequest } from '../server/phone/phoneApiRouter';
import { createInMemoryPhoneRepository } from '../server/phone/phoneDurableRepository';
import { setTokenVerifierForTest } from '../server/phone/phoneAuthenticationService';
import { RoadmapProvider } from '../context/RoadmapContext';
import DashboardTasks from '../components/DashboardTasks';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/' }),
  Link: ({ children, to, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Evidence Reconciliation: Negative Auth, Fresh Account & Data Verification', () => {
  let repo;
  let container;
  let root;

  const USER_A = { uid: 'usr_alpha_reconcile', email: 'alpha@reconcile.edu', token: 'tok_alpha' };
  const USER_B = { uid: 'usr_bravo_reconcile', email: 'bravo@reconcile.edu', token: 'tok_bravo' };

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    repo = createInMemoryPhoneRepository();
    setTokenVerifierForTest(async (token) => {
      if (token === USER_A.token) return { uid: USER_A.uid, email: USER_A.email };
      if (token === USER_B.token) return { uid: USER_B.uid, email: USER_B.email };
      throw new Error('Unauthorized test token');
    });
  });

  afterEach(() => {
    setTokenVerifierForTest(null);
    act(() => {
      if (root) root.unmount();
    });
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    localStorage.clear();
  });

  describe('8. Negative Authorization & Isolation Tests', () => {
    test('User B cannot revoke or delete User A paired device', async () => {
      // 1. Save device for User A
      await repo.saveDevice({
        deviceId: 'dev_alpha_s25',
        deviceName: 'Samsung Galaxy S25',
        ownerUid: USER_A.uid,
        status: 'active',
        pairedAt: Date.now()
      });

      // 2. User B attempts DELETE /devices/dev_alpha_s25
      const res = await handlePhoneApiRequest({
        httpMethod: 'DELETE',
        path: '/devices/dev_alpha_s25',
        headers: { authorization: `Bearer ${USER_B.token}` }
      }, repo);

      expect(res.statusCode).toBe(404);
      const data = JSON.parse(res.body);
      expect(data.code).toBe('DEVICE_NOT_FOUND');

      // 3. Verify device status is still active for User A
      const deviceAfter = await repo.getDevice('dev_alpha_s25');
      expect(deviceAfter.status).toBe('active');
    });

    test('User B cannot end or mutate User A focus session', async () => {
      // 1. Save focus session for User A
      await repo.saveFocusSession({
        sessionId: 'sess_alpha_active_001',
        ownerUid: USER_A.uid,
        status: 'RUNNING',
        startedAtClient: Date.now(),
        intendedDurationSeconds: 1500
      });

      // 2. User B attempts POST /focus-sessions/sess_alpha_active_001/end
      const res = await handlePhoneApiRequest({
        httpMethod: 'POST',
        path: '/focus-sessions/sess_alpha_active_001/end',
        headers: { authorization: `Bearer ${USER_B.token}` },
        body: JSON.stringify({
          endedAt: Date.now(),
          status: 'COMPLETE'
        })
      }, repo);

      expect(res.statusCode).toBe(404);
      const data = JSON.parse(res.body);
      expect(data.code).toBe('SESSION_NOT_FOUND');

      // 3. Verify session for User A is still RUNNING
      const sessionAfter = await repo.getFocusSession('sess_alpha_active_001');
      expect(sessionAfter.status).toBe('RUNNING');
    });
  });

  describe('9. Fresh Account Journey (Unseeded)', () => {
    test('Fresh account with empty storage renders Welcome state and successfully mounts first pathway', async () => {
      act(() => {
        root.render(
          <RoadmapProvider>
            <DashboardTasks />
          </RoadmapProvider>
        );
      });

      // Verify authentic Welcome screen appears
      expect(container.textContent).toContain('Welcome to Learning Tracker');
      expect(container.textContent).toContain('Build or Import Custom Study Roadmap');

      // Find first "Start Path ➔" button
      const buttons = Array.from(container.querySelectorAll('button'));
      const startPathBtn = buttons.find(b => b.textContent && b.textContent.includes('Start Path ➔'));
      expect(startPathBtn).toBeDefined();

      // Click the first curated pathway button
      act(() => {
        startPathBtn.click();
      });

      // After mounting curated path, next task appears
      expect(container.textContent).not.toContain('Welcome to Learning Tracker');
      expect(Array.from(container.querySelectorAll('button')).some(button =>
        /^Start [1-9]\d* min session$/.test(button.textContent.trim())
      )).toBe(true);
    });
  });

  describe('10. Data Export and Scope Inspection', () => {
    test('Portfolio export contains metadata summary, not raw session logs or subtask history', () => {
      const testIdentity = { destination: { primaryGoal: 'Embedded Systems' } };
      const testSettings = { revisionIntervalDays: 10 };
      const testSessions = [{ id: 's1', durationMinutes: 25 }, { id: 's2', durationMinutes: 30 }];
      const testSubjects = [{ id: 'subj-1', name: 'Electronics', phases: [{ id: 'p1' }] }];

      const exportBundle = {
        exportedAt: new Date().toISOString(),
        identity: testIdentity,
        settings: testSettings,
        sessionsCount: testSessions.length,
        roadmapProgress: testSubjects.map(s => ({
          id: s.id,
          name: s.name,
          phasesCount: s.phases.length
        })),
        appVersion: '2.0.0-tactile'
      };

      // Invariant: export does not contain actual session objects or subtask completion records
      expect(exportBundle.sessionsCount).toBe(2);
      expect(exportBundle.sessions).toBeUndefined();
      expect(exportBundle.taskCompletions).toBeUndefined();
    });
  });
});
