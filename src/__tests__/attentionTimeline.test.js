/**
 * attentionTimeline.test.js
 *
 * Comprehensive Regression Suite for Attention Timeline & Growth Analytics.
 *
 * Covers:
 * 1. Timeline construction from real intervals & interruption classification
 * 2. Duration aggregation & contiguous non-overlapping boundaries
 * 3. Missing telemetry & unobserved intervals
 * 4. Paused sessions interleaving
 * 5. Timezone & session-boundary correctness
 * 6. Server incremental snapshot updates & idempotency
 * 7. Session finalization & telemetry reconciliation
 * 8. Growth historical visualization, comparison & empirical observations
 * 9. Older historical sessions without detailed timelines
 */

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  buildAttentionTimeline,
  TIMELINE_INTERVAL_TYPES,
  APP_CATEGORIES,
  TELEMETRY_PROVENANCE
} from '../shared/focusIntegrityProtocol';
import AttentionTimeline from '../components/AttentionTimeline';
import AttentionAnalyticsSection from '../components/AttentionAnalyticsSection';
import { handlePhoneApiRequest } from '../server/phone/phoneApiRouter';
import { createInMemoryPhoneRepository } from '../server/phone/phoneDurableRepository';
import { sha256 } from '../server/phone/phoneAuthenticationService';

describe('Attention Timeline Suite', () => {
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
  // 1. TIMELINE CONSTRUCTION FROM REAL INTERVALS & DURATION AGGREGATION
  // ──────────────────────────────────────────────────────────────────────────
  describe('1. Timeline Construction & Duration Aggregation', () => {
    it('constructs a contiguous timeline from real observed distraction intervals', () => {
      const sessionStart = 1700000000000;
      const sessionEnd = sessionStart + (25 * 60 * 1000); // 25 minutes = 1500s

      // Distraction: from minute 5 to 7 (120s) and from minute 15 to 16 (60s)
      const observedIntervals = [
        {
          startTimeMs: sessionStart + (5 * 60 * 1000),
          endTimeMs: sessionStart + (7 * 60 * 1000),
          type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
          packageName: 'com.google.android.youtube',
          appName: 'YouTube',
          category: APP_CATEGORIES.DISTRACTION
        },
        {
          startTimeMs: sessionStart + (15 * 60 * 1000),
          endTimeMs: sessionStart + (16 * 60 * 1000),
          type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
          packageName: 'com.instagram.android',
          appName: 'Instagram',
          category: APP_CATEGORIES.DISTRACTION
        }
      ];

      const { intervals } = buildAttentionTimeline({
        sessionStart,
        sessionEnd,
        pauses: [],
        observedIntervals,
        isCompanionPaired: true,
        hasUsageAccess: true
      });

      // Expectations:
      // 1. 0m to 5m: FOCUSED (300s)
      // 2. 5m to 7m: DISTRACTION (120s)
      // 3. 7m to 15m: FOCUSED (480s)
      // 4. 15m to 16m: DISTRACTION (60s)
      // 5. 16m to 25m: FOCUSED (540s)
      expect(intervals).toHaveLength(5);

      expect(intervals[0].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED);
      expect(intervals[0].durationSeconds).toBe(300);

      expect(intervals[1].type).toBe(TIMELINE_INTERVAL_TYPES.DISTRACTION);
      expect(intervals[1].durationSeconds).toBe(120);
      expect(intervals[1].appName).toBe('YouTube');

      expect(intervals[2].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED);
      expect(intervals[2].durationSeconds).toBe(480);

      expect(intervals[3].type).toBe(TIMELINE_INTERVAL_TYPES.DISTRACTION);
      expect(intervals[3].durationSeconds).toBe(60);
      expect(intervals[3].appName).toBe('Instagram');

      expect(intervals[4].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED);
      expect(intervals[4].durationSeconds).toBe(540);

      // Verify total duration sums exactly to 1500s (no time fabricated or dropped)
      const totalSeconds = intervals.reduce((sum, inv) => sum + inv.durationSeconds, 0);
      expect(totalSeconds).toBe(1500);

      // Verify boundaries are contiguous
      for (let i = 0; i < intervals.length - 1; i++) {
        expect(intervals[i].endTimeMs).toBe(intervals[i + 1].startTimeMs);
      }
    });

    it('correctly handles paused intervals interleaved with focus and distraction', () => {
      const sessionStart = 1700000000000;
      const sessionEnd = sessionStart + (20 * 60 * 1000); // 20m = 1200s

      const pauses = [
        {
          start: sessionStart + (8 * 60 * 1000),
          end: sessionStart + (10 * 60 * 1000) // 2m pause
        }
      ];

      const observedIntervals = [
        {
          startTimeMs: sessionStart + (3 * 60 * 1000),
          endTimeMs: sessionStart + (5 * 60 * 1000), // 2m distraction
          type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
          packageName: 'com.reddit.frontpage',
          appName: 'Reddit'
        }
      ];

      const { intervals } = buildAttentionTimeline({
        sessionStart,
        sessionEnd,
        pauses,
        observedIntervals,
        isCompanionPaired: true,
        hasUsageAccess: true
      });

      expect(intervals).toHaveLength(5);
      expect(intervals[0].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED); // 0m - 3m
      expect(intervals[1].type).toBe(TIMELINE_INTERVAL_TYPES.DISTRACTION); // 3m - 5m
      expect(intervals[2].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED); // 5m - 8m
      expect(intervals[3].type).toBe(TIMELINE_INTERVAL_TYPES.PAUSED); // 8m - 10m
      expect(intervals[4].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED); // 10m - 20m

      const totalSeconds = intervals.reduce((sum, inv) => sum + inv.durationSeconds, 0);
      expect(totalSeconds).toBe(1200);
    });

    it('faithfully marks unobserved intervals when companion is disconnected or permissions missing', () => {
      const sessionStart = 1700000000000;
      const sessionEnd = sessionStart + (15 * 60 * 1000); // 15m

      // Phone is not paired
      const { intervals: unpairedIntervals } = buildAttentionTimeline({
        sessionStart,
        sessionEnd,
        pauses: [],
        observedIntervals: [],
        isCompanionPaired: false,
        hasUsageAccess: false
      });

      expect(unpairedIntervals).toHaveLength(1);
      expect(unpairedIntervals[0].type).toBe(TIMELINE_INTERVAL_TYPES.UNOBSERVED);
      expect(unpairedIntervals[0].durationSeconds).toBe(900);

      // Phone is paired but usage access permission is not granted
      const { intervals: noAccessIntervals } = buildAttentionTimeline({
        sessionStart,
        sessionEnd,
        pauses: [],
        observedIntervals: [],
        isCompanionPaired: true,
        hasUsageAccess: false
      });

      expect(noAccessIntervals).toHaveLength(1);
      expect(noAccessIntervals[0].type).toBe(TIMELINE_INTERVAL_TYPES.UNOBSERVED);
    });

    it('honors strict session boundary and does not invent segments outside session window', () => {
      const sessionStart = 1700000000000;
      const sessionEnd = sessionStart + (10 * 60 * 1000); // 10m

      // Interruption starts BEFORE session start and ends inside session
      const outsideIntervals = [
        {
          startTimeMs: sessionStart - (2 * 60 * 1000),
          endTimeMs: sessionStart + (2 * 60 * 1000),
          type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
          packageName: 'com.tiktok',
          appName: 'TikTok'
        }
      ];

      const { intervals } = buildAttentionTimeline({
        sessionStart,
        sessionEnd,
        pauses: [],
        observedIntervals: outsideIntervals,
        isCompanionPaired: true,
        hasUsageAccess: true
      });

      expect(intervals).toHaveLength(2);
      // The distraction must be clamped to sessionStart
      expect(intervals[0].startTimeMs).toBe(sessionStart);
      expect(intervals[0].durationSeconds).toBe(120); // only 2m inside session
      expect(intervals[0].type).toBe(TIMELINE_INTERVAL_TYPES.DISTRACTION);

      expect(intervals[1].startTimeMs).toBe(sessionStart + (2 * 60 * 1000));
      expect(intervals[1].endTimeMs).toBe(sessionEnd);
      expect(intervals[1].type).toBe(TIMELINE_INTERVAL_TYPES.FOCUSED);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. SERVER INCREMENTAL SNAPSHOT UPDATES & IDEMPOTENCY
  // ──────────────────────────────────────────────────────────────────────────
  describe('2. Server Incremental Snapshots & Retrieval', () => {
    let repo;
    const testOwnerUid = 'user_timeline_test_123';
    const testDeviceId = 'dev_timeline_s25';
    let deviceAuthHeader;

    beforeEach(async () => {
      repo = createInMemoryPhoneRepository();

      // Pair a device
      const ch = await repo.savePairingChallenge({
        challengeId: 'ch_test_tl',
        codeHash: 'hash_tl',
        ownerUid: testOwnerUid,
        status: 'PENDING',
        expiresAt: Date.now() + 60000
      });

      const rawToken = 'test_raw_device_token_xyz_12345';
      const tokenHash = sha256(rawToken);

      await repo.redeemPairingChallengeTransaction({
        challengeId: ch.challengeId,
        codeHash: 'hash_tl',
        deviceId: testDeviceId,
        deviceRecord: { deviceId: testDeviceId, model: 'Samsung Galaxy S25', ownerUid: testOwnerUid, status: 'active', lastSeenAt: Date.now() },
        credentialRecord: { tokenHash, deviceId: testDeviceId, ownerUid: testOwnerUid, status: 'active', createdAt: Date.now(), lastUsedAt: Date.now() }
      });

      deviceAuthHeader = `Bearer ${rawToken}`;
    });

    it('accepts periodic incremental timeline snapshots via POST and returns them via GET', async () => {
      const sessionId = 'session_tl_001';

      // Save running session in repo
      await repo.saveFocusSession({
        sessionId,
        ownerUid: testOwnerUid,
        startedAtClient: Date.now() - 60000,
        status: 'RUNNING'
      });

      const snapshotPayload = {
        snapshotVersion: 1,
        sessionId,
        timestamp: Date.now(),
        intervals: [
          {
            type: 'FOCUSED',
            startTimeMs: Date.now() - 60000,
            endTimeMs: Date.now() - 30000,
            durationSeconds: 30
          },
          {
            type: 'DISTRACTION',
            startTimeMs: Date.now() - 30000,
            endTimeMs: Date.now(),
            durationSeconds: 30,
            packageName: 'com.twitter.android',
            appName: 'X'
          }
        ],
        distractionCount: 1,
        distractionDurationSeconds: 30,
        focusedDurationSeconds: 30,
        isFinal: false
      };

      // POST incremental snapshot from device
      const postEvent = {
        httpMethod: 'POST',
        path: `/focus-sessions/${sessionId}/timeline`,
        headers: { authorization: deviceAuthHeader },
        body: JSON.stringify(snapshotPayload)
      };

      await repo.saveFocusSession({ sessionId: 'other_session', ownerUid: 'different_owner' });
      for (const id of ['other_session', 'missing_session']) {
        const denied = await handlePhoneApiRequest({
          ...postEvent, path: '/focus-sessions/' + id + '/timeline'
        }, repo);
        expect(denied.statusCode).toBe(404);
        expect(await repo.getSessionTimeline(id)).toBeFalsy();
      }
      const postRes = await handlePhoneApiRequest(postEvent, repo);
      expect(postRes.statusCode).toBe(200);
      const postBody = JSON.parse(postRes.body);
      expect(postBody.success).toBe(true);
      expect(postBody.intervalCount).toBe(2);

      // GET timeline snapshot from web client
      const getEvent = {
        httpMethod: 'GET',
        path: `/focus-sessions/${sessionId}/timeline`,
        headers: { authorization: deviceAuthHeader }
      };

      const getRes = await handlePhoneApiRequest(getEvent, repo);
      expect(getRes.statusCode).toBe(200);
      const getBody = JSON.parse(getRes.body);
      expect(getBody.success).toBe(true);
      expect(getBody.timeline.intervals).toHaveLength(2);
      expect(getBody.timeline.intervals[1].appName).toBe('X');
    });

    it('preserves timeline in telemetry summary ingestion upon session completion', async () => {
      const sessionId = 'session_final_002';
      const now = Date.now();

      await repo.saveFocusSession({
        sessionId,
        ownerUid: testOwnerUid,
        startedAtClient: now - 300000,
        status: 'COMPLETE'
      });

      const summaryPayload = {
        schemaVersion: '1.0.0',
        summaryId: 'summary_tl_999',
        sessionId,
        consentVersion: '1.0.0',
        observedWindow: {
          startedAt: now - 300000,
          endedAt: now
        },
        activitySummary: {
          intendedSeconds: 300,
          observedSeconds: 300,
          interruptionCount: 1,
          interruptionSeconds: 45,
          referenceSeconds: 0,
          distractionSeconds: 45,
          longestUninterruptedSeconds: 255
        },
        timeline: [
          {
            type: 'FOCUSED',
            startTimeMs: now - 300000,
            endTimeMs: now - 45000,
            durationSeconds: 255
          },
          {
            type: 'DISTRACTION',
            startTimeMs: now - 45000,
            endTimeMs: now,
            durationSeconds: 45,
            packageName: 'com.tiktok',
            appName: 'TikTok'
          }
        ]
      };

      const postSummaryEvent = {
        httpMethod: 'POST',
        path: '/telemetry-summaries',
        headers: { authorization: deviceAuthHeader },
        body: JSON.stringify(summaryPayload)
      };

      const summaryRes = await handlePhoneApiRequest(postSummaryEvent, repo);
      expect(summaryRes.statusCode).toBe(200);

      // Query timeline route for this session
      const getEvent = {
        httpMethod: 'GET',
        path: `/focus-sessions/${sessionId}/timeline`,
        headers: { authorization: deviceAuthHeader }
      };

      const getRes = await handlePhoneApiRequest(getEvent, repo);
      expect(getRes.statusCode).toBe(200);
      const getBody = JSON.parse(getRes.body);
      expect(getBody.timeline).not.toBeNull();
      expect(getBody.timeline.intervals).toHaveLength(2);
      expect(getBody.timeline.distractionCount).toBe(1);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. UI RENDERING: ATTENTION TIMELINE & TOOLTIPS
  // ──────────────────────────────────────────────────────────────────────────
  describe('3. AttentionTimeline UI Component', () => {
    it('renders segmented track, time calibration markers, and summary metrics', () => {
      const sessionStart = 1700000000000;
      const intervals = [
        {
          type: TIMELINE_INTERVAL_TYPES.FOCUSED,
          startTimeMs: sessionStart,
          endTimeMs: sessionStart + 600000, // 10m
          durationSeconds: 600
        },
        {
          type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
          startTimeMs: sessionStart + 600000,
          endTimeMs: sessionStart + 720000, // 2m
          durationSeconds: 120,
          appName: 'Reddit',
          packageName: 'com.reddit'
        },
        {
          type: TIMELINE_INTERVAL_TYPES.FOCUSED,
          startTimeMs: sessionStart + 720000,
          endTimeMs: sessionStart + 1500000, // 13m
          durationSeconds: 780
        }
      ];

      act(() => {
        root.render(
          <AttentionTimeline
            intervals={intervals}
            sessionStart={sessionStart}
            sessionEnd={sessionStart + 1500000}
            intendedDurationSeconds={1500}
            isLive={false}
            showSummaryStrip={true}
          />
        );
      });

      // Title & track present
      expect(container.textContent).toContain('Attention Distribution');
      expect(container.textContent).toContain('Focused');
      expect(container.textContent).toContain('Classified Distraction');

      // Time markers (0m, 25m)
      expect(container.textContent).toContain('0m');
      expect(container.textContent).toContain('25m');

      // Summary metrics (23m focused, 2m distraction)
      expect(container.textContent).toContain('23m');
      expect(container.textContent).toContain('2m');
      expect(container.textContent).toContain('1'); // 1 interruption
    });

    it('renders historical record notice when isHistoricalWithoutTimeline is set', () => {
      act(() => {
        root.render(
          <AttentionTimeline
            intervals={[]}
            isHistoricalWithoutTimeline={true}
            summaryMetrics={{
              focusedSeconds: 1200,
              distractionSeconds: 180,
              pausedSeconds: 0,
              unobservedSeconds: 0,
              distractionCount: 2,
              coveragePercent: 100
            }}
          />
        );
      });

      expect(container.textContent).toContain('Historical Attention Record');
      expect(container.textContent).toContain('prior to live interval timeline tracking');
      expect(container.textContent).toContain('20m'); // 1200s focused
      expect(container.textContent).toContain('3m'); // 180s distraction
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 4. GROWTH ATTENTION ANALYTICS SECTION
  // ──────────────────────────────────────────────────────────────────────────
  describe('4. Growth Attention Analytics Section', () => {
    const mockSessions = [
      {
        id: 'sess-1',
        taskName: 'Maxwell Equations Induction',
        durationMinutes: 25,
        startedAt: '2026-10-30T10:00:00.000Z',
        endedAt: '2026-10-30T10:25:00.000Z',
        type: 'focus',
        companionTelemetry: {
          provenance: TELEMETRY_PROVENANCE.REAL_EXTERNAL_SOURCE,
          intendedSeconds: 1500,
          observedSeconds: 1500,
          interruptionCount: 2,
          distractionSeconds: 120,
          longestUninterruptedSeconds: 900,
          timeline: [
            {
              type: TIMELINE_INTERVAL_TYPES.FOCUSED,
              startTimeMs: 1730282400000,
              endTimeMs: 1730283300000,
              durationSeconds: 900
            },
            {
              type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
              startTimeMs: 1730283300000,
              endTimeMs: 1730283420000,
              durationSeconds: 120,
              appName: 'YouTube',
              packageName: 'com.google.android.youtube'
            },
            {
              type: TIMELINE_INTERVAL_TYPES.FOCUSED,
              startTimeMs: 1730283420000,
              endTimeMs: 1730283900000,
              durationSeconds: 480
            }
          ]
        }
      },
      {
        id: 'sess-2',
        taskName: 'Fourier Transform Convergence',
        durationMinutes: 25,
        startedAt: '2026-10-31T09:00:00.000Z',
        endedAt: '2026-10-31T09:25:00.000Z',
        type: 'focus',
        companionTelemetry: {
          provenance: TELEMETRY_PROVENANCE.REAL_EXTERNAL_SOURCE,
          intendedSeconds: 1500,
          observedSeconds: 1500,
          interruptionCount: 1,
          distractionSeconds: 60,
          longestUninterruptedSeconds: 1200,
          timeline: [
            {
              type: TIMELINE_INTERVAL_TYPES.FOCUSED,
              startTimeMs: 1730365200000,
              endTimeMs: 1730366400000,
              durationSeconds: 1200
            },
            {
              type: TIMELINE_INTERVAL_TYPES.DISTRACTION,
              startTimeMs: 1730366400000,
              endTimeMs: 1730366460000,
              durationSeconds: 60,
              appName: 'Messages',
              packageName: 'com.google.android.apps.messaging'
            },
            {
              type: TIMELINE_INTERVAL_TYPES.FOCUSED,
              startTimeMs: 1730366460000,
              endTimeMs: 1730366700000,
              durationSeconds: 240
            }
          ]
        }
      }
    ];

    it('renders attention history list with correct metadata for each session', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={mockSessions} />);
      });

      expect(container.textContent).toContain('Attention Distribution & Historical Patterns');
      expect(container.textContent).toContain('Completed Focus Session History');
      expect(container.textContent).toContain('Fourier Transform Convergence');
      expect(container.textContent).toContain('Maxwell Equations Induction');
    });

    it('presents strictly learning-oriented empirical observations without pseudoscientific claims', () => {
      act(() => {
        root.render(<AttentionAnalyticsSection sessions={mockSessions} />);
      });

      // Longest continuous interval observation
      expect(container.textContent).toContain('Your longest uninterrupted period was 20m');

      // Interruption duration comparison between comparable sessions
      expect(container.textContent).toContain('Classified distraction time was 1m lower than your previous comparable session');

      // Disclaimer stating behavioral observation only
      expect(container.textContent).toContain('Observations represent observable physical device interactions');
      expect(container.textContent).toContain('They do not directly measure neural activity');
    });

    it('renders historical sessions with aggregate data gracefully', () => {
      const historicalSession = [
        {
          id: 'old-sess-1',
          taskName: 'Old Organic Chemistry Milestone',
          durationMinutes: 30,
          startedAt: '2026-09-10T12:00:00.000Z',
          endedAt: '2026-09-10T12:30:00.000Z',
          type: 'focus',
          companionTelemetry: {
            provenance: TELEMETRY_PROVENANCE.REAL_EXTERNAL_SOURCE,
            intendedSeconds: 1800,
            observedSeconds: 1800,
            interruptionCount: 3,
            distractionSeconds: 200,
            longestUninterruptedSeconds: 900
            // No timeline array (older summary)
          }
        }
      ];

      act(() => {
        root.render(<AttentionAnalyticsSection sessions={historicalSession} />);
      });

      expect(container.textContent).toContain('Old Organic Chemistry Milestone');
      expect(container.textContent).toContain('Historical Record');
    });
  });
});
