// The one place where drives change. Every change goes through commit():
// remember how to undo it, show it at once, save it, and roll back if saving fails.

import { checkFields, newDrive, stageName, CLOSED } from './logic.js';

const UNDO_LIMIT = 50;

export function createStore(db, { onChange = () => {}, onError = () => {}, onSaved = () => {} } = {}) {
  const drives = new Map();
  let profile = { name: '', cgpa: null, backlogs: null };
  let undoList = [], redoList = [];

  // A change is a label plus the before and after version of each record it touched.
  const apply = (change, side) => {
    for (const c of change.records) c[side] ? drives.set(c.id, c[side]) : drives.delete(c.id);
    onChange();
  };

  async function save(change, side) {
    const other = side === 'after' ? 'before' : 'after';
    try {
      const keep = change.records.filter(c => c[side]).map(c => c[side]);
      const drop = change.records.filter(c => !c[side]).map(c => c.id);
      if (keep.length) await db.put(keep);
      if (drop.length) await db.remove(drop);
      onSaved(change.records.map(c => c.id));
      return true;
    } catch (error) {
      apply(change, other);
      undoList = undoList.filter(c => c !== change);
      redoList = redoList.filter(c => c !== change);
      onError(change, error);
      return false;
    }
  }

  function commit(label, afterRecords) {
    const records = afterRecords.map(after => ({ id: after.id, before: drives.get(after.id) ?? null, after }));
    const change = { label, records };
    undoList = [...undoList, change].slice(-UNDO_LIMIT);
    redoList = [];
    apply(change, 'after');
    return save(change, 'after');
  }

  const edited = (drive, patch, note) => ({
    ...drive, ...patch, updatedAt: Date.now(),
    history: note ? [{ at: Date.now(), text: note }, ...drive.history].slice(0, 30) : drive.history,
  });

  const store = {
    list: () => [...drives.values()].filter(d => !d.deletedAt),
    get: id => { const d = drives.get(id); return d && !d.deletedAt ? d : null; },
    profile: () => profile,
    canUndo: () => undoList.length > 0,
    canRedo: () => redoList.length > 0,

    async load() {
      const all = await db.all();
      const old = all.filter(d => d.deletedAt).map(d => d.id);
      if (old.length) await db.remove(old);
      drives.clear();
      all.filter(d => !d.deletedAt).forEach(d => drives.set(d.id, d));
      profile = { ...profile, ...(await db.getMeta('profile')) };
      onChange();
    },

    /** Another tab saved these drives, so read them again. */
    async refresh(ids) {
      for (const id of ids) {
        const d = await db.get(id);
        d ? drives.set(id, d) : drives.delete(id);
      }
      profile = { ...profile, ...(await db.getMeta('profile')) };
      onChange();
    },

    create(input) {
      const { values, errors, ok } = checkFields({ company: '', role: '', ...input });
      if (!ok) return { ok, errors };
      const drive = newDrive({ ...values, history: [{ at: Date.now(), text: 'Added' }] });
      return { ok, id: drive.id, saved: commit(`Added ${drive.company}`, [drive]) };
    },

    update(id, input) {
      const drive = store.get(id);
      const { values, errors, ok } = checkFields(input);
      if (!drive || !ok) return { ok: false, errors };
      const changed = Object.keys(values).filter(k => values[k] !== drive[k]);
      if (!changed.length) return { ok, errors };
      const note = changed.includes('nextDate') && values.nextDate ? `Next date set to ${values.nextDate}` : '';
      return { ok, errors, saved: commit(`Edited ${drive.company}`, [edited(drive, values, note)]) };
    },

    move(id, stage, order) {
      const drive = store.get(id);
      if (!drive || (drive.stage === stage && order === undefined)) return;
      const patch = { stage, order: order ?? Date.now() };
      if (stage !== CLOSED.id) patch.reached = stage;
      const note = stage === drive.stage ? '' : `Moved to ${stageName(stage)}`;
      return commit(`${drive.company}: ${note || 'reordered'}`, [edited(drive, patch, note)]);
    },

    addTask(id, text) {
      const drive = store.get(id), clean = text.trim().slice(0, 200);
      if (!drive || !clean) return;
      return commit('Added a task', [edited(drive, { tasks: [...drive.tasks, { id: crypto.randomUUID(), text: clean, done: false }] })]);
    },
    toggleTask(id, taskId) {
      const drive = store.get(id);
      return commit('Changed a task', [edited(drive, { tasks: drive.tasks.map(t => t.id === taskId ? { ...t, done: !t.done } : t) })]);
    },
    removeTask(id, taskId) {
      const drive = store.get(id);
      return commit('Removed a task', [edited(drive, { tasks: drive.tasks.filter(t => t.id !== taskId) })]);
    },

    /** Deleting only marks the drive, so undo brings back the same record. */
    remove(ids, label) {
      const list = ids.map(store.get).filter(Boolean);
      if (list.length) return commit(label ?? `Deleted ${list[0].company}`, list.map(d => ({ ...d, deletedAt: Date.now() })));
    },

    addMany: (records, label) => commit(label, records),

    undo() {
      const change = undoList.pop();
      if (!change) return null;
      redoList.push(change);
      apply(change, 'before');
      save(change, 'before');
      return change.label;
    },
    redo() {
      const change = redoList.pop();
      if (!change) return null;
      undoList.push(change);
      apply(change, 'after');
      save(change, 'after');
      return change.label;
    },

    async setProfile(input) {
      const { values, errors, ok } = checkFields({ minCgpa: input.cgpa, maxBacklogs: input.backlogs });
      if (!ok) return { ok, errors: { cgpa: errors.minCgpa, backlogs: errors.maxBacklogs } };
      const before = profile;
      profile = { name: String(input.name ?? '').trim().slice(0, 60), cgpa: values.minCgpa, backlogs: values.maxBacklogs };
      onChange();
      try { await db.setMeta('profile', profile); onSaved([]); } catch (error) { profile = before; onChange(); onError({ label: 'Profile' }, error); }
      return { ok, errors: {} };
    },
  };
  return store;
}
