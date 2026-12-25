import { authenticateWebRequest } from '../../src/server/phone/phoneAuthenticationService.js';
import { getFirebaseAdminFirestore } from '../../src/server/phone/firebaseAdminApp.js';
import { validSnapshot } from '../../src/shared/learningSnapshot.js';

function reply(statusCode, data) {
  return { statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(data) };
}

export async function handler(event) {
  const auth = await authenticateWebRequest(event.headers?.authorization || event.headers?.Authorization);
  if (!auth.authenticated) return reply(auth.statusCode || 401, { error: 'Sign in again to sync.' });
  try {
    const db = getFirebaseAdminFirestore();
    const ref = db.collection('learning_backups').doc(auth.uid);
    if (event.httpMethod === 'DELETE') {
      if (!auth.authTime || Date.now() - auth.authTime * 1000 > 300000) return reply(401, { error: 'Sign in again.' });
      for (const name of ['phone_pairing_challenges', 'phone_devices', 'phone_device_credentials',
        'phone_focus_sessions', 'phone_telemetry_summaries', 'phone_focus_timelines']) {
        const query = db.collection(name).where('ownerUid', '==', auth.uid).limit(400);
        let page;
        do {
          page = await query.get();
          if (!page.empty) {
            const batch = db.batch();
            page.docs.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
          }
        } while (page.size === 400);
      }
      await ref.delete();
      return reply(200, { deleted: true });
    }
    if (event.httpMethod !== 'POST') return reply(405, {});
    if (Buffer.byteLength(event.body || '') > 900000) return reply(413, { error: 'Learning history exceeds the sync limit. Export locally.' });
    let payload;
    try {
      payload = JSON.parse(event.body);
    } catch {
      return reply(400, { error: 'Invalid JSON.' });
    }
    const { revision, snapshot } = payload || {};
    if (!Number.isSafeInteger(revision) || revision < 0 || (snapshot !== null && !validSnapshot(snapshot))) return reply(400, {});
    return await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data();
      const version = current?.revision || 0;
      if (snapshot === null) {
        return reply(200, { revision: version, snapshot: current && JSON.parse(current.content) });
      }
      const content = JSON.stringify(snapshot);
      if (current?.content === content) return reply(200, { revision: version });
      if (revision !== version) return reply(409, { error: 'Both copies changed. Export your work before resolving this conflict. Neither copy was overwritten.' });
      tx.set(ref, { revision: version + 1, content, updatedAt: Date.now() });
      return reply(200, { revision: version + 1 });
    });
  } catch {
    return reply(503, { error: 'Cloud sync unavailable. Your local copy is unchanged.' });
  }
}
