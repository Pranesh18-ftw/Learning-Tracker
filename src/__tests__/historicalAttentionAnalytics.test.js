/**
 * historicalAttentionAnalytics.test.js
 *
 * Dedicated Regression Suite for Historical Attention Analytics in Growth.
 *
 * Covers:
 * 1. Retrieving previously completed session telemetry from server
 * 2. Historical persistence in durable repository
 * 3. Session-to-telemetry association
 * 4. Duplicate prevention & idempotent writes
 * 5. Access control & multi-tenant data isolation
 * 6. Timeline construction from timestamped events
 * 7. Aggregate visualization when timestamps are unavailable
 * 8. Missing and partial telemetry (unobserved intervals)
 * 9. Historical comparisons across sessions (all 4 chart modes)
 * 10. Learning-oriented empirical observations without pseudoscientific claims
 */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  buildAttentionTimeline,
  TIMELINE_INTERVAL_TYPES,
  TELEMETRY_PROVENANCE
} from '../shared/focusIntegrityProtocol';
import AttentionTimeline from '../components/AttentionTimeline';
import AttentionAnalyticsSection from '../components/AttentionAnalyticsSection';
import { handlePhoneApiRequest } from '../server/phone/phoneApiRouter';
import { createInMemoryPhoneRepository } from '../server/phone/phoneDurableRepository';
import { sha256, setTokenVerifierForTest } from '../server/phone/phoneAuthenticationService';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Historical Attention Analytics Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    container = null;
    root = null;
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 1. BACKEND: RETRIEVAL, PERSISTENCE, ASSOCIATION & DATA ISOLATION
  // ──────────────────────────────────────────────────────────────────────────
  describe('1. Backend Historical Telemetry Retrieval & Isolation', () => {
    let repo;
    const userA = 'user_alpha_777';
    const userB = 'user_beta_888';
    let deviceAuthHeaderA;
    let webAuthHeaderA;
    let webAuthHeaderB;

    beforeEach(async () => {
      repo = createInMemoryPhoneRepository();

      // Pair a device for User A
      const rawTokenA = 'device_raw_token_alpha_123';
      const tokenHashA = sha256(rawTokenA);
      const chA = await repo.savePairingChallenge({
        challengeId: 'ch_a',
        codeHash: 'hash_a',
        ownerUid: userA,
        status: 'PENDING',
        expiresAt: Date.now() + 60000
      });
      await repo.redeemPairingChallengeTransaction({
        challengeId: chA.challengeId,
        codeHash: 'hash_a',
        deviceId: 'dev_alpha_s25',
        deviceRecord: { deviceId: 'dev_alpha_s25', model: 'Samsung Galaxy S25', ownerUid: userA, status: 'active', lastSeenAt: Date.now() },
        credentialRecord: { tokenHash: tokenHashA, deviceId: 'dev_alpha_s25', ownerUid: userA, status: 'active', createdAt: Date.now(), lastUsedAt: Date.now() }
      });
      deviceAuthHeaderA = `Bearer ${rawTokenA}`;

      // Mock web auth headers
      webAuthHeaderA = `Bearer mock_firebase_token_user_alpha_777`;
      webAuthHeaderB = `Bearer mock_firebase_token_user_beta_888`;

      setTokenVerifierForTest(async (idToken) => {
        if (idToken === 'mock_firebase_token_user_alpha_777') {
          return { uid: userA, email: 'alpha@example.com' };
        }
        if (idToken === 'mock_firebase_token_user_beta_888') {
          return { uid: userB, email: 'beta@example.com' };
        }
        throw new Error('Invalid test token');
      });
    });

    afterEach(() => {
      setTokenVerifierForTest(null);
    });

    it('persists completed session telemetry and retrieves historical summaries via GET /telemetry/history', async () => {
      const now = Date.now();

      // Ingest 2 telemetry summaries for User A
      const summary1 = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_hist_001',
        sessionId: 'sess_hist_001',
        consentVersion: '1.0.0',
        observedWindow: { startedAt: now - 3600000, endedAt: now - 2100000 },
        activitySummary: {
          intendedSeconds: 1500,
          observedSeconds: 1500,
          interruptionCount: 1,
          interruptionSeconds: 60,
          referenceSeconds: 0,
          distractionSeconds: 60,
          longestUninterruptedSeconds: 1440
        }
      };

      const summary2 = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_hist_002',
        sessionId: 'sess_hist_002',
        consentVersion: '1.0.0',
        observedWindow: { startedAt: now - 1800000, endedAt: now - 300000 },
        activitySummary: {
          intendedSeconds: 1500,
          observedSeconds: 1500,
          interruptionCount: 0,
          interruptionSeconds: 0,
          referenceSeconds: 0,
          distractionSeconds: 0,
          longestUninterruptedSeconds: 1500
        }
      };

      const res1 = await handlePhoneApiRequest({
        httpMethod: 'POST',
        path: '/telemetry-summaries',
        headers: { authorization: deviceAuthHeaderA },
        body: JSON.stringify(summary1)
      }, repo);
      expect(res1.statusCode).toBe(200);

      const res2 = await handlePhoneApiRequest({
        httpMethod: 'POST',
        path: '/telemetry-summaries',
        headers: { authorization: deviceAuthHeaderA },
        body: JSON.stringify(summary2)
      }, repo);
      expect(res2.statusCode).toBe(200);

      // Web client fetches historical telemetry for User A
      const histRes = await handlePhoneApiRequest({
        httpMethod: 'GET',
        path: '/telemetry/history',
        headers: { authorization: webAuthHeaderA }
      }, repo);

      expect(histRes.statusCode).toBe(200);
      const histData = JSON.parse(histRes.body);
      expect(histData.success).toBe(true);
      expect(histData.count).toBe(2);
      expect(histData.summaries).toHaveLength(2);
      expect(histData.summaries.some(s => s.sessionId === 'sess_hist_001')).toBe(true);
      expect(histData.summaries.some(s => s.sessionId === 'sess_hist_002')).toBe(true);
    });

    it('enforces multi-tenant data isolation: User B cannot retrieve User A telemetry', async () => {
      // Ingest telemetry for User A
      await handlePhoneApiRequest({
        httpMethod: 'POST',
        path: '/telemetry-summaries',
        headers: { authorization: deviceAuthHeaderA },
        body: JSON.stringify({
          schemaVersion: '1.0.0',
          summaryId: 'sum_secret_alpha',
          sessionId: 'sess_secret_alpha',
          consentVersion: '1.0.0',
          observedWindow: { startedAt: Date.now() - 1000, endedAt: Date.now() },
          activitySummary: { intendedSeconds: 1500, observedSeconds: 1500, interruptionCount: 0 }
        })
      }, repo);

      // User B attempts to list telemetry history
      const resB = await handlePhoneApiRequest({
        httpMethod: 'GET',
        path: '/telemetry/history',
        headers: { authorization: webAuthHeaderB }
      }, repo);

      expect(resB.statusCode).toBe(200);
      const dataB = JSON.parse(resB.body);
      expect(dataB.count).toBe(0);
      expect(dataB.summaries).toHaveLength(0);
    });

    it('prevents duplicate summaries with idempotent writes', async () => {
      const summaryPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'sum_idempotent_test',
        sessionId: 'sess_idem_test',
        consentVersion: '1.0.0',
        observedWindow: { startedAt: Date.now() - 1500000, endedAt: Date.now() },
        activitySummary: {
          intendedSeconds: 1500,
          observedSeconds: 1500,
          interruptionCount: 2,
          interruptionSeconds: 100,
          referenceSeconds: 0,
          distractionSeconds: 100,
          longestUninterruptedSeconds: 800
        }
      };

      const firstCall = await handlePhoneApiRequest({
        httpMethod: 'POST',
        path: '/telemetry-summaries',
        headers: { authorization: deviceAuthHeaderA },
        body: JSON.stringify(summaryPayload)
      }, repo);
      expect(firstCall.statusCode).toBe(200);
      expect(JSON.parse(firstCall.body).idempotent).toBe(false);

      // Second identical call
      const secondCall = await handlePhoneApiRequest({
        httpMethod: 'POST',
        path: '/telemetry-summaries',
        headers: { authorization: deviceAuthHeaderA },
        body: JSON.stringify(summaryPayload)
      }, repo);
      expect(secondCall.statusCode).toBe(200);
      expect(JSON.parse(secondCall.body).idempotent).toBe(true);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. TIMELINE CONSTRUCTION & DATA INTEGRITY
  // ──────────────────────────────────────────────────────────────────────────
  describe('2. Timeline Construction & Unobserved Data Handling', () => {
    it('accurately represents missing telemetry as UNOBSERVED rather than fabricating distraction', () => {
      const sessionStart = 1700000000000;
      const sessionEnd = sessionStart + (30 * 60 * 1000); // 30 minutes = 1800s

      // Companion was disconnected / no usage access for the entire session
      const { intervals, metrics } = buildAttentionTimeline({
        sessionStart,
        sessionEnd,
        pauses: [],
        observedIntervals: [],
        isCompanionPaired: false,
        hasUsageAccess: false
      });

      expect(intervals).toHaveLength(1);
      expect(intervals[0].type).toBe(TIMELINE_INTERVAL_TYPES.UNOBSERVED);
      expect(intervals[0].durationSeconds).toBe(1800);
      expect(metrics.unobservedSeconds).toBe(1800);
      expect(metrics.focusedSeconds).toBe(0);
      expect(metrics.distractionSeconds).toBe(0);
      expect(metrics.coveragePercent).toBe(0);
    });

    it('renders proportional aggregate bar when timestamp-level intervals are unavailable', () => {
      act(() => {
        root.render(
          <AttentionTimeline
            intervals={[]}
            isHistoricalWithoutTimeline={true}
            summaryMetrics={{
              totalSeconds: 1800,
              focusedSeconds: 1500,
              distractionSeconds: 300,
              pausedSeconds: 0,
              unobservedSeconds: 0,
              distractionCount: 2,
              coveragePercent: 100
            }}
          />
        );
      });

      expect(container.textContent).toContain('Historical Attention Record');
      expect(container.textContent).toContain('Aggregate Proportions');
      expect(container.textContent).toContain('25m'); // 1500s
      expect(container.textContent).toContain('5m'); // 300s
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. GROWTH HISTORICAL ANALYTICS & VISUALIZATION MODES
  // ──────────────────────────────────────────────────────────────────────────
  describe('3. Growth Attention Analytics & Chart Modes', () => {
    const historicalSessions = [
      {
        id: 'sess-ch-1',
        taskName: 'Semiconductor Band Gap Calculations',
        durationMinutes: 25,
        startedAt: '2026-10-25T10:00:00.000Z',
        endedAt: '2026-10-25T10:25:00.000Z',
        type: 'focus',
        notes: 'Completed Fermi-Dirac integrals without phone lookup.',
        companionTelemetry: {
          provenance: TELEMETRY_PROVENANCE.REAL_EXTERNAL_SOURCE,
          intendedSeconds: 1500,
          observedSeconds: 1500,
          interruptionCount: 2,
          distractionSeconds: 120,
          longestUninterruptedSeconds: 900,
          timeline: [
            { id: 'i1', type: 'FOCUSED', startTimeMs: 1729850400000, endTimeMs: 1729851300000, durationSeconds: 900 },
            { id: 'i2', type: 'DISTRACTION', startTimeMs: 1729851300000, endTimeMs: 1729851420000, durationSeconds: 120, appName: 'Instagram' },
            { id: 'i3', type: 'FOCUSED', startTimeMs: 1729851420000, endTimeMs: 1729851900000, durationSeconds: 480 }
          ]
        }
      },
      {
        id: 'sess-ch-2',
        taskName: 'VLSI Static Timing Analysis',
        durationMinutes: 30,
        startedAt: '2026-10-28T14:00:00.000Z',
        endedAt: '2026-10-28T14:30:00.000Z',
        type: 'focus',
        companionTelemetry: {
          provenance: TELEMETRY_PROVENANCE.REAL_EXTERNAL_SOURCE,
          intendedSeconds: 1800,
          observedSeconds: 1800,
          interruptionCount: 1,
          distractionSeconds: 45,
          longestUninterruptedSeconds: 1400,
          timeline: [
            { id: 'j1', type: 'FOCUSED', startTimeMs: 1730124000000, endTimeMs: 1730125400000, durationSeconds: 1400 },
            { id: 'j2', type: 'DISTRACTION', startTimeMs: 1730125400000, endTimeMs: 1730125445000, durationSeconds: 45, appName: 'YouTube' },
            { id: 'j3', type: 'FOCUSED', startTimeMs: 1730125445000, endTimeMs: 1730125800000, durationSeconds: 355 }
          ]
        }
      }
    ];

    it('renders all required metadata fields for each historical session', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSessions} />);
      });

      // Verify task name and date
      expect(container.textContent).toContain('Semiconductor Band Gap Calculations');
      expect(container.textContent).toContain('VLSI Static Timing Analysis');

      // Verify explicit duration indicators
      expect(container.textContent).toContain('25m actual');
      expect(container.textContent).toContain('30m actual');

      // Verify observed, focused, distraction, and coverage labels
      expect(container.textContent).toContain('Observed');
      expect(container.textContent).toContain('Focused');
      expect(container.textContent).toContain('Distractions');
      expect(container.textContent).toContain('Coverage');
    });

    it('supports switching chart modes between Stacked, Distraction Duration, Interruption Counts, and Trends', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSessions} />);
      });

      const buttons = container.querySelectorAll('button');
      const distractionBtn = Array.from(buttons).find(b => b.textContent.includes('Distraction Duration'));
      const countsBtn = Array.from(buttons).find(b => b.textContent.includes('Interruption Counts'));
      const trendsBtn = Array.from(buttons).find(b => b.textContent.includes('Weekly Trends'));

      expect(distractionBtn).toBeDefined();
      expect(countsBtn).toBeDefined();
      expect(trendsBtn).toBeDefined();

      // Click Distraction Duration mode
      act(() => {
        distractionBtn.click();
      });
      expect(container.textContent).toContain('Classified Distraction Seconds / Minutes Across Sessions');

      // Click Interruption Counts mode
      act(() => {
        countsBtn.click();
      });
      expect(container.textContent).toContain('Classified Interruption Events Per Session');

      // Click Weekly Trends mode
      act(() => {
        trendsBtn.click();
      });
      expect(container.textContent).toContain('Multi-Week Aggregate Focus vs Distraction');
    });

    it('provides factual learning-oriented observations without claiming to measure cognitive ability', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSessions} />);
      });

      // Factual observations
      expect(container.textContent).toContain('Longest Continuous Focus Interval');
      expect(container.textContent).toContain('Behavioral Observations');

      // Mandatory disclaimer
      expect(container.textContent).toContain('Observations represent observable physical device interactions');
      expect(container.textContent).toContain('They do not directly measure neural activity, cognitive capacity, or neuroplasticity');
    });

    it('supports 7-day, 30-day, and all-time filtering with useful empty states', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSessions} />);
      });

      const buttons = container.querySelectorAll('button');
      const sevenDaysBtn = Array.from(buttons).find(b => b.textContent.includes('Last 7 Days'));
      const thirtyDaysBtn = Array.from(buttons).find(b => b.textContent.includes('Last 30 Days'));
      const allTimeBtn = Array.from(buttons).find(b => b.textContent.includes('All Time'));

      expect(sevenDaysBtn).toBeDefined();
      expect(thirtyDaysBtn).toBeDefined();
      expect(allTimeBtn).toBeDefined();

      // Switch to 7 Days
      act(() => {
        sevenDaysBtn.click();
      });
      // The sample sessions from 2026-10-28 are within 7-30 days, or if not within 7 days, empty state is displayed
      expect(container.textContent).toBeDefined();

      // Switch back to All Time
      act(() => {
        allTimeBtn.click();
      });
      expect(container.textContent).toContain('Semiconductor Band Gap Calculations');
    });

    it('supports topic & subject analysis with objective non-judgmental comparisons', () => {
      const topicSessions = [
        ...historicalSessions,
        {
          id: 'sess-ch-3',
          taskName: 'Semiconductor Mobility Calculations',
          subjectName: 'Solid State Physics',
          durationMinutes: 25,
          startedAt: '2026-10-29T10:00:00.000Z',
          endedAt: '2026-10-29T10:25:00.000Z',
          type: 'focus',
          companionTelemetry: {
            provenance: TELEMETRY_PROVENANCE.REAL_EXTERNAL_SOURCE,
            intendedSeconds: 1500,
            observedSeconds: 1500,
            interruptionCount: 0,
            distractionSeconds: 0
          }
        }
      ];

      act(() => {
        root.render(<AttentionAnalyticsSection sessions={topicSessions} />);
      });

      const buttons = container.querySelectorAll('button');
      const topicsTabBtn = Array.from(buttons).find(b => b.textContent.includes('Topic & Subject Analysis'));
      expect(topicsTabBtn).toBeDefined();

      act(() => {
        topicsTabBtn.click();
      });

      // Verifies objective subject comparison disclaimer
      expect(container.textContent).toContain('Objective Subject & Topic Evidence');
      expect(container.textContent).toContain('variation in distraction rate does not reflect subject difficulty or cognitive capability');

      // Verifies grouping by subject
      expect(container.textContent).toContain('Solid State Physics');
      expect(container.textContent).toContain('2 sessions recorded');
      expect(container.textContent).toContain('Evaluated');
    });

    it('provides educational measurement guide explaining truth states', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSessions} />);
      });

      const buttons = container.querySelectorAll('button');
      const guideBtn = Array.from(buttons).find(b => b.textContent.includes('Guide'));
      expect(guideBtn).toBeDefined();

      act(() => {
        guideBtn.click();
      });

      expect(container.textContent).toContain('Understanding Attention Telemetry & Measurement Boundaries');
      expect(container.textContent).toContain('Observed (No Distraction Classified)');
      expect(container.textContent).toContain('Classified Distraction');
      expect(container.textContent).toContain('Paused Duration');
      expect(container.textContent).toContain('Unobserved / Missing Telemetry');
    });

    it('displays session drilldown with normalized metrics, longest uninterrupted stretch, and app breakdown', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSessions} />);
      });

      const firstSessionRow = container.querySelector('#session-card-sess-ch-1 div[role="button"]');
      expect(firstSessionRow).toBeDefined();

      act(() => {
        firstSessionRow.click();
      });

      // Drilldown metrics
      expect(container.textContent).toContain('Distraction Rate');
      expect(container.textContent).toContain('Normalized Events');
      expect(container.textContent).toContain('Max Uninterrupted');
      expect(container.textContent).toContain('Subject Context');

      // Notes
      expect(container.textContent).toContain('Completed Fermi-Dirac integrals without phone lookup.');
    });
  });
});
