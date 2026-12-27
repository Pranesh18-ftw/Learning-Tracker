// Pin a tab to one storage namespace for its lifetime. Switch by remounting
// after Firebase resolves, so a previous profile cannot flush into a new one.
const registryKey = 'lt:profiles';
const claimKey = 'lt:claim';
let prefix = '';
let activeUid;
let deleting = false;

export const profileKey = key => prefix + key;
export const isProfileActive = uid => activeUid === undefined || activeUid === (uid || null);
export const isDeletingProfile = () => deleting;
export function setDeletingProfile(value) { deleting = value; }

export function requestGuestClaim(claim) {
  sessionStorage.removeItem(claimKey);
  if (claim && activeUid === null) sessionStorage.setItem(claimKey, JSON.stringify({ prefix, time: Date.now() }));
}

export function selectProfile(uid) {
  const registry = localStorage.getItem(registryKey);
  const legacy = registry ? null : JSON.parse(localStorage.getItem('learningTracker_account') || 'null');
  const oldOwner = legacy?.authProvider === 'google' ? legacy.externalAuthId || legacy.accountId.slice(4) : null;
  const profiles = JSON.parse(registry || 'null') ||
    (oldOwner ? { ['user:' + oldOwner]: '' } : { guest: '' });
  const id = uid ? 'user:' + uid : 'guest';
  const claim = JSON.parse(sessionStorage.getItem(claimKey) || 'null');
  if (uid) sessionStorage.removeItem(claimKey);
  if (uid && claim && claim.prefix === profiles.guest && Date.now() - claim.time < 600000 &&
      profiles[id] === undefined) {
    // Keep the history the learner opted into, but begin signed-in setup
    // without carrying the guest's active topic or tutorial dismissal over.
    const guest = profiles.guest;
    localStorage.setItem(guest + 'tutorialCompleted', 'false');
    localStorage.setItem(guest + 'needsTopicChoice', 'true');
    localStorage.removeItem(guest + 'selectedSubjectId');
    localStorage.removeItem(guest + 'learningTracker_currentLearningContext');
    profiles[id] = guest;
    delete profiles.guest;
  }
  if (profiles[id] === undefined) profiles[id] = 'lt:data:' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') + ':';
  if (profiles[id] !== undefined && registry !== JSON.stringify(profiles)) localStorage.setItem(registryKey, JSON.stringify(profiles));
  prefix = profiles[id];
  activeUid = uid || null;
}

export function logicalKey(key) {
  if (!key || !key.startsWith(prefix) || (!prefix && key.startsWith('lt:'))) return null;
  return key.slice(prefix.length);
}
