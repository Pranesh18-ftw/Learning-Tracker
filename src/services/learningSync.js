import { learningKeys, validSnapshot } from '../shared/learningSnapshot';
import { safeStorageGet, safeStorageSet, safeStorageInspect, STORAGE_STATUS } from '../utils/storage';
import { profileKey, isProfileActive } from '../utils/profileStorage';

const checkpoint = 'learningTracker_cloudCheckpoint';
const endpoint = '/.netlify/functions/learning';

function readSnapshot() {
  const data = {};
  for (const key of learningKeys) {
    const item = safeStorageInspect(key);
    if (item.status === STORAGE_STATUS.MISSING) data[key] = [];
    else if (item.status === STORAGE_STATUS.SUCCESS) data[key] = safeStorageGet(key);
    else throw new Error('Check local storage before syncing.');
  }
  data.sessions = data.sessions.map(({ companionTelemetry, ...study }) => study);
  if (!validSnapshot(data)) throw new Error('Local records need review before syncing.');
  return data;
}

async function fingerprint(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.');
}

export async function requestLearningSync(user, method, payload) {
  if (!user || !isProfileActive(user.uid)) throw new Error('Sign in again.');
  const response = await fetch(endpoint, {
    method, headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json' },
    body: payload && JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Cloud sync failed. Please retry.');
  return result;
}

export async function syncLearning(user) {
  const local = readSnapshot();
  const hash = await fingerprint(local);
  const previous = safeStorageGet(checkpoint, {});
  const changed = previous.hash ? previous.hash !== hash : learningKeys.some(key => local[key].length);
  const { snapshot, revision } = await requestLearningSync(user, 'POST', {
    revision: previous.revision || 0, snapshot: changed ? local : null
  });
  if (!Number.isSafeInteger(revision)) throw new Error('Cloud sync unavailable.');
  if (snapshot && previous.revision !== revision) {
    if (!validSnapshot(snapshot)) throw new Error('Cloud records need review.');
    const nextHash = await fingerprint(snapshot);
    const existing = new Map(safeStorageGet('sessions', []).map(s => [s.id, s.companionTelemetry]));
    if (JSON.stringify(readSnapshot()) !== JSON.stringify(local)) throw new Error('Local edits detected. Sync again.');
    const original = new Map();
    try {
      for (const key of learningKeys) {
        const name = profileKey(key);
        original.set(name, localStorage.getItem(name));
        const records = key === 'sessions' ? snapshot.sessions.map(s => ({
          ...s, companionTelemetry: existing.get(s.id) || null
        })) : snapshot[key];
        localStorage.setItem(name, JSON.stringify(records));
      }
      if (!safeStorageSet(checkpoint, { revision, hash: nextHash }).ok) throw new Error();
    } catch {
      for (const [name, value] of Array.from(original).reverse()) {
        if (value === null) localStorage.removeItem(name);
        else localStorage.setItem(name, value);
      }
      throw new Error('Insufficient browser storage to restore this copy.');
    }
    return { restored: true };
  }
  if (!safeStorageSet(checkpoint, { revision, hash }).ok) throw new Error('Cannot save sync status.');
  return { restored: false };
}
