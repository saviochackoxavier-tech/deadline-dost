import { describe, expect, it } from 'vitest';
import { diffMissions, mergeMissions, missionSignature, missionsEqual } from './syncMerge.js';

function mission(id, overrides = {}) {
  return {
    id,
    title: `Mission ${id}`,
    subject: 'DBMS',
    dueDate: '2026-12-10',
    dueTime: null,
    priority: 'medium',
    type: 'assignment',
    description: '',
    notes: '',
    subtasks: [],
    completed: false,
    completedAt: null,
    completionLog: [],
    xpAwarded: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('cloud sync diffing', () => {
  it('uploads only records that are new or changed', () => {
    const before = [mission('a'), mission('b'), mission('c')];
    const after = [
      mission('a'),
      mission('b', { completed: true, completedAt: '2026-12-02T00:00:00.000Z' }),
      mission('c'),
      mission('d'),
    ];
    const { upserts, removedIds } = diffMissions(before, after);
    expect(upserts.map((item) => item.id)).toEqual(['b', 'd']);
    expect(removedIds).toEqual([]);
  });

  it('reports deleted missions by id', () => {
    const { upserts, removedIds } = diffMissions([mission('a'), mission('b')], [mission('b')]);
    expect(upserts).toEqual([]);
    expect(removedIds).toEqual(['a']);
  });

  it('ignores records that only had their key order changed', () => {
    const original = mission('a');
    const reordered = Object.fromEntries(Object.entries(original).reverse());
    expect(missionSignature(original)).toBe(missionSignature(reordered));
    expect(diffMissions([original], [reordered]).upserts).toEqual([]);
  });

  it('notices checklist and completion-log changes', () => {
    const original = mission('a');
    const ticked = mission('a', {
      subtasks: [{ id: 'step-1', label: 'Read brief', done: true }],
      completionLog: ['2026-12-02T00:00:00.000Z'],
    });
    expect(diffMissions([original], [ticked]).upserts).toHaveLength(1);
  });

  it('treats two empty lists as equal and different lengths as unequal', () => {
    expect(missionsEqual([], [])).toBe(true);
    expect(missionsEqual([mission('a')], [])).toBe(false);
    expect(missionsEqual([mission('a')], [mission('a')])).toBe(true);
  });
});

describe('first-login migration', () => {
  it('keeps cloud records and uploads guest-only ones', () => {
    const local = [mission('shared'), mission('guest-only')];
    const cloud = [mission('shared', { completed: true }), mission('desktop-only')];

    const { missions, localOnly } = mergeMissions(local, cloud);

    expect(missions.map((item) => item.id)).toEqual(['shared', 'desktop-only', 'guest-only']);
    expect(localOnly.map((item) => item.id)).toEqual(['guest-only']);
    // The cloud copy wins for an id that exists on both sides.
    expect(missions[0].completed).toBe(true);
  });

  it('uploads everything when the account is still empty', () => {
    const local = [mission('a'), mission('b')];
    const { localOnly, missions } = mergeMissions(local, []);
    expect(localOnly.map((item) => item.id)).toEqual(['a', 'b']);
    expect(missions.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('never duplicates an id and tolerates junk input', () => {
    const { missions, localOnly } = mergeMissions([mission('a'), mission('a'), null], null);
    expect(localOnly.map((item) => item.id)).toEqual(['a']);
    expect(missions.map((item) => item.id)).toEqual(['a']);
  });
});
