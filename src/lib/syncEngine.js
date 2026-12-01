import { normalizeMission, normalizeMissions } from './missions.js';
import { normalizeProfile } from './profile.js';

/**
 * Firestore persistence for a signed-in student.
 *
 * Layout:
 *   users/{uid}                      → { profile, email, updatedAt }
 *   users/{uid}/missions/{missionId} → one mission record per document
 *
 * Per-mission documents keep sync incremental, so a change made on a phone
 * reaches the laptop as a small delta instead of a whole-list rewrite.
 *
 * The Firestore SDK is imported dynamically: this module is only reached from
 * code paths that already require a signed-in account.
 */

const firestore = () => import('firebase/firestore');

/** Firestore rejects `undefined`; store only the mission's own fields. */
function missionPayload(mission) {
  const { id, ...rest } = mission;
  return rest;
}

function missionFromDoc(snapshot) {
  return normalizeMission({ ...snapshot.data(), id: snapshot.id });
}

function collectionFor(db, uid) {
  return ['users', uid, 'missions'];
}

export async function fetchCloudProfile(db, uid) {
  const { doc, getDoc } = await firestore();
  const snapshot = await getDoc(doc(db, 'users', uid));
  if (!snapshot.exists()) return null;
  const data = snapshot.data() ?? {};
  return normalizeProfile(data.profile ?? data);
}

export async function saveCloudProfile(db, uid, profile, email = '') {
  const { doc, setDoc } = await firestore();
  await setDoc(
    doc(db, 'users', uid),
    { profile, email, updatedAt: new Date().toISOString() },
    { merge: true },
  );
}

/** Upload a batch of missions (first-login migration, or a bulk paste). */
export async function pushCloudMissions(db, uid, missions = []) {
  const list = Array.isArray(missions) ? missions : [];
  if (list.length === 0) return;
  const { doc, writeBatch } = await firestore();

  // Firestore batches cap at 500 operations; chunk so a demo-sized import
  // cannot fail halfway.
  for (let index = 0; index < list.length; index += 400) {
    const batch = writeBatch(db);
    for (const mission of list.slice(index, index + 400)) {
      batch.set(doc(db, ...collectionFor(db, uid), mission.id), missionPayload(mission));
    }
    await batch.commit();
  }
}

/** Apply one local change set: upsert changed missions, delete removed ones. */
export async function syncMissionChanges(db, uid, upserts = [], removedIds = []) {
  const writes = Array.isArray(upserts) ? upserts : [];
  const removals = Array.isArray(removedIds) ? removedIds : [];
  if (writes.length === 0 && removals.length === 0) return;
  const { doc, writeBatch } = await firestore();

  const batch = writeBatch(db);
  for (const mission of writes) {
    batch.set(doc(db, ...collectionFor(db, uid), mission.id), missionPayload(mission));
  }
  for (const id of removals) {
    batch.delete(doc(db, ...collectionFor(db, uid), id));
  }
  await batch.commit();
}

/**
 * Live mission feed. Resolves to the unsubscribe function.
 * Every device signed into the account sees the same list within a second or two.
 */
export async function subscribeCloudMissions(db, uid, onMissions, onError) {
  const { collection, onSnapshot } = await firestore();
  return onSnapshot(
    collection(db, 'users', uid, 'missions'),
    (snapshot) => {
      const { missions } = normalizeMissions(snapshot.docs.map(missionFromDoc));
      onMissions(missions);
    },
    (error) => {
      if (typeof onError === 'function') onError(error);
    },
  );
}

/** Remove every cloud mission and the profile document for this account. */
export async function deleteCloudData(db, uid) {
  const { collection, deleteDoc, doc, getDocs, writeBatch } = await firestore();
  const snapshot = await getDocs(collection(db, 'users', uid, 'missions'));
  if (!snapshot.empty) {
    const batch = writeBatch(db);
    for (const record of snapshot.docs) batch.delete(record.ref);
    await batch.commit();
  }
  await deleteDoc(doc(db, 'users', uid));
}
