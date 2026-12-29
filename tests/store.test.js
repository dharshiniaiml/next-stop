import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { memoryDb } from '../js/db.js';

test('create, move, undo and redo keep the same record', async () => {
  const db = memoryDb(), store = createStore(db);
  const { id, saved } = store.create({ company: 'Kaveri', role: 'Analyst' });
  await saved;
  await store.move(id, 'test');
  assert.equal(store.get(id).stage, 'test');
  assert.equal(store.get(id).history[0].text, 'Moved to Online test');
  store.undo();
  assert.equal(store.get(id).stage, 'saved');
  store.redo();
  assert.equal(store.get(id).stage, 'test');
});

test('undo after delete restores tasks and notes', async () => {
  const store = createStore(memoryDb());
  const { id } = store.create({ company: 'A', role: 'B', notes: 'Bring ID card' });
  store.addTask(id, 'Revise SQL');
  store.remove([id]);
  assert.equal(store.get(id), null);
  store.undo();
  assert.equal(store.get(id).notes, 'Bring ID card');
  assert.equal(store.get(id).tasks.length, 1);
});

test('bad input changes nothing', () => {
  const store = createStore(memoryDb());
  assert.equal(store.create({ company: '' }).ok, false);
  assert.equal(store.list().length, 0);
});

test('a failed save rolls the screen back and reports it', async () => {
  const db = memoryDb(); let reported = null;
  const store = createStore(db, { onError: change => { reported = change.label; } });
  const { id, saved } = store.create({ company: 'A', role: 'B' });
  await saved;
  db.put = async () => { throw new Error('storage full'); };
  assert.equal(await store.move(id, 'offer'), false);
  assert.equal(store.get(id).stage, 'saved');
  assert.match(reported, /Offer/);
});

test('saved drives load again, and deleted ones are cleared', async () => {
  const db = memoryDb(), first = createStore(db);
  const a = first.create({ company: 'A', role: 'R' }), b = first.create({ company: 'B', role: 'R' });
  await a.saved; await b.saved; await first.remove([b.id]);
  const second = createStore(db);
  await second.load();
  assert.deepEqual(second.list().map(d => d.company), ['A']);
  assert.equal((await db.all()).length, 1);
});

test('closing a drive remembers how far it got', async () => {
  const store = createStore(memoryDb());
  const { id } = store.create({ company: 'A', role: 'B' });
  store.move(id, 'technical'); store.move(id, 'closed');
  assert.equal(store.get(id).reached, 'technical');
});

test('undo keeps the last 50 changes', () => {
  const store = createStore(memoryDb());
  for (let i = 0; i < 60; i++) store.create({ company: `C${i}`, role: 'R' });
  let n = 0; while (store.undo()) n++;
  assert.equal(n, 50);
});
