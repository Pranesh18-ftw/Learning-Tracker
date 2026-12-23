import { webcrypto } from 'crypto';
import { TextEncoder } from 'util';
import { selectProfile, requestGuestClaim } from '../utils/profileStorage';
import { safeStorageGet, safeStorageSet } from '../utils/storage';
import { enqueueMutation, executeSyncCycle, getOutbox } from '../services/syncEngine';
import { registerTestSyncTransport, clearTestSyncTransport } from '../services/syncTransport';
import { SYNC_ENTITY_TYPES, SYNC_OPERATIONS } from '../shared/accountSyncProtocol';
import { buildAttentionTimeline } from '../shared/focusIntegrityProtocol';
import { deleteFocusTelemetryHistory } from '../services/focusIntegrityService';
import { createInMemoryPhoneRepository } from '../server/phone/phoneDurableRepository';
import { setTokenVerifierForTest } from '../server/phone/phoneAuthenticationService';
import { setFirebaseAdminFirestoreForTest } from '../server/phone/firebaseAdminApp';
import { handler } from '../../netlify/functions/learning';
import { syncLearning } from '../services/learningSync';

beforeEach(() => {
  Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
  window.TextEncoder = TextEncoder;
  localStorage.clear();
  sessionStorage.clear();
  selectProfile(null);
});

afterEach(() => {
  clearTestSyncTransport();
  setTokenVerifierForTest(null);
  setFirebaseAdminFirestoreForTest(null);
});

test('guest data only migrates by consent, and switching users keeps histories separate', () => {
  safeStorageSet('sessions', [{ id: 'guest' }]);
  selectProfile('alice');
  expect(safeStorageGet('sessions')).toBeNull();
  safeStorageSet('sessions', [{ id: 'alice' }]);
  selectProfile(null);
  expect(safeStorageGet('sessions')[0].id).toBe('guest');
  requestGuestClaim(true);
  selectProfile('bob');
  expect(safeStorageGet('sessions')[0].id).toBe('guest');
  selectProfile(null);
  expect(safeStorageGet('sessions')).toBeNull();
  selectProfile('alice');
  expect(safeStorageGet('sessions')[0].id).toBe('alice');
});

test('a legacy signed-in profile stays private on first launch after upgrade', () => {
  localStorage.clear();
  localStorage.setItem('learningTracker_account', JSON.stringify({ authProvider: 'google', accountId: 'usr_alice' }));
  localStorage.setItem('notes', '[1]');
  selectProfile('bob');
  expect(safeStorageGet('notes')).toBeNull();
  selectProfile('alice');
  expect(safeStorageGet('notes')).toEqual([1]);
});

test('an in-flight acknowledgement cannot remove newly queued work', async () => {
  let finish;
  const sync = jest.fn(() => new Promise(resolve => { finish = resolve; }));
  registerTestSyncTransport({ sync });
  const add = sessionId => enqueueMutation({ entityType: SYNC_ENTITY_TYPES.FOCUS_SESSION,
    operation: SYNC_OPERATIONS.APPEND_EVENT, eventId: sessionId, payload: { sessionId, durationMinutes: 12 } });
  const a = add('one');
  const request = executeSyncCycle();
  expect(executeSyncCycle()).toBe(request);
  const b = add('two');
  finish({ success: true, acknowledgedMutationIds: [a.mutationId, b.mutationId] });
  expect((await request).success).toBe(true);
  expect(getOutbox()).toEqual([b]);
});

test('missing samples are unknown, and real pauses are excluded from coverage', () => {
  const { metrics } = buildAttentionTimeline({ sessionStart: 1000, sessionEnd: 61000,
    pauses: [{ startTime: 2000, endTime: 19000 }], hasUsageAccess: true, isCompanionPaired: true });
  expect(metrics).toMatchObject({ coveragePercent: 0, focusedSeconds: 0, pausedSeconds: 17, unobservedSeconds: 43 });
});

test('telemetry purge covers local session copies, queued uploads and owner timelines', async () => {
  const record = { id: 's', companionTelemetry: { observedSeconds: 70 } };
  safeStorageSet('sessions', [record]);
  safeStorageSet('learningTracker_syncOutbox', [{ payload: record }]);
  expect(deleteFocusTelemetryHistory().success).toBe(true);
  expect(safeStorageGet('sessions')[0].companionTelemetry).toBeNull();
  expect(getOutbox()[0].payload.companionTelemetry).toBeNull();
  const repo = createInMemoryPhoneRepository();
  for (const ownerUid of ['a', 'b']) await repo.saveSessionTimeline(ownerUid, { ownerUid });
  await repo.deleteTelemetryByOwner('a');
  expect(await repo.getSessionTimeline('a')).toBeNull();
  expect(await repo.getSessionTimeline('b')).toBeTruthy();
});

test('cloud sync restores a fresh browser and refuses conflicting writes', async () => {
  const records = new Map();
  setTokenVerifierForTest(async uid => ({ uid }));
  setFirebaseAdminFirestoreForTest({
    collection: () => ({ doc: uid => ({ uid }) }),
    runTransaction: callback => callback({
      get: ref => ({ data: () => records.get(ref.uid) }),
      set: (ref, value) => records.set(ref.uid, value)
    })
  });
  global.fetch = async (_, req) => {
    const response = await handler({ httpMethod: req.method, headers: req.headers, body: req.body });
    return { ok: response.statusCode === 200, json: async () => JSON.parse(response.body) };
  };
  expect((await handler({ headers: {} })).statusCode).toBe(401);
  expect((await handler({ httpMethod: 'DELETE', headers: { authorization: 'Bearer alice' } })).statusCode).toBe(401);
  const user = { uid: 'alice', getIdToken: async () => 'alice' };
  selectProfile('alice');
  safeStorageSet('sessions', [{ id: 's', durationMinutes: 4, companionTelemetry: { appName: 'private' } }]);
  await syncLearning(user);
  expect(records.get('alice').content).not.toContain('private');
  localStorage.clear();
  selectProfile('alice');
  expect(await syncLearning(user)).toEqual({ restored: true });
  expect(safeStorageGet('sessions')[0].durationMinutes).toBe(4);
  safeStorageSet('notes', [{ id: 'changed' }]);
  records.get('alice').revision++;
  await expect(syncLearning(user)).rejects.toThrow('Both copies changed');
  expect(safeStorageGet('notes')[0].id).toBe('changed');
});
