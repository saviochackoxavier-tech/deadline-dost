/**
 * Pure helpers that decide what to upload to Firestore and how local Guest
 * Mode missions combine with an existing cloud account.
 *
 * Kept free of Firebase imports so the rules can be unit tested without a
 * project, credentials or network.
 */

// Stable, ordered field list: cloud documents come back with arbitrary key
// order, so a plain JSON.stringify would report false changes.
const SYNC_FIELDS = [
  'id',
  'title',
  'subject',
  'dueDate',
  'dueTime',
  'priority',
  'type',
  'description',
  'notes',
  'completed',
  'completedAt',
  'xpAwarded',
  'createdAt',
];

function checklistSignature(subtasks) {
  if (!Array.isArray(subtasks)) return '';
  return subtasks.map((step) => `${step?.id ?? ''}:${step?.done === true ? 1 : 0}:${step?.label ?? ''}`).join(',');
}

function logSignature(log) {
  if (!Array.isArray(log)) return '';
  return log.join(',');
}

/** One string that changes whenever anything sync-worthy changes. */
export function missionSignature(mission) {
  if (!mission || typeof mission !== 'object') return '';
  const fields = SYNC_FIELDS.map((field) => `${field}=${mission[field] ?? ''}`).join('|');
  return `${fields}|subtasks=${checklistSignature(mission.subtasks)}|log=${logSignature(mission.completionLog)}`;
}

/**
 * Compare the mission list before and after a local change.
 * Returns the records to write and the ids to delete.
 */
export function diffMissions(previous = [], next = []) {
  const previousById = new Map((Array.isArray(previous) ? previous : []).map((mission) => [mission.id, mission]));
  const nextIds = new Set((Array.isArray(next) ? next : []).map((mission) => mission.id));

  const upserts = (Array.isArray(next) ? next : []).filter((mission) => {
    const before = previousById.get(mission.id);
    return !before || missionSignature(before) !== missionSignature(mission);
  });

  const removedIds = (Array.isArray(previous) ? previous : [])
    .filter((mission) => !nextIds.has(mission.id))
    .map((mission) => mission.id);

  return { upserts, removedIds };
}

/**
 * Combine Guest Mode missions with the account's cloud missions on first
 * sign-in. The cloud copy wins for ids that exist in both (it may have been
 * edited on another device); missions that only exist locally are returned
 * separately so they can be uploaded instead of being dropped.
 */
export function mergeMissions(local = [], cloud = []) {
  const cloudList = Array.isArray(cloud) ? cloud : [];
  const cloudIds = new Set(cloudList.map((mission) => mission.id));
  const seen = new Set();

  const localOnly = (Array.isArray(local) ? local : []).filter((mission) => {
    if (!mission?.id || cloudIds.has(mission.id) || seen.has(mission.id)) return false;
    seen.add(mission.id);
    return true;
  });

  return { missions: [...cloudList, ...localOnly], localOnly };
}

/** True when two mission lists hold the same records in the same order. */
export function missionsEqual(a = [], b = []) {
  const left = Array.isArray(a) ? a : [];
  const right = Array.isArray(b) ? b : [];
  if (left.length !== right.length) return false;
  return left.every((mission, index) => missionSignature(mission) === missionSignature(right[index]));
}
