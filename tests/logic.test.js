import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const today = '2026-12-29';
const view = { q: '', stage: '', eligible: false, sort: 'date' };
const me = { cgpa: 7.5, backlogs: 0 };
const drive = (v, id) => L.newDrive({ company: 'A', role: 'R', ...v }, 1, id);

test('dates cross month and year ends', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.daysUntil('2027-01-02', today), 4);
  assert.equal(L.dueText('2026-12-30', today), 'Tomorrow');
  assert.equal(L.dueText('2026-12-20', today), '9 days ago');
  assert.equal(L.isRealDay('2027-02-31'), false);
  assert.equal(L.isRealDay('2028-02-29'), true);
});

test('form checks explain what is wrong', () => {
  const r = L.checkFields({ company: ' ', role: 'Engineer', package: 'abc', minCgpa: '11', nextDate: '2027-02-31' });
  assert.deepEqual(Object.keys(r.errors).sort(), ['company', 'minCgpa', 'nextDate', 'package']);
  assert.equal(L.checkFields({ package: '' }).values.package, null);
  assert.equal(L.checkFields({ maxBacklogs: '1.5' }).ok, false);
});

test('only web links are accepted', () => {
  assert.equal(L.checkFields({ link: 'example.com/jobs' }).values.link, 'https://example.com/jobs');
  assert.equal(L.checkFields({ link: 'javascript:alert(1)' }).ok, false);
  assert.equal(L.checkFields({ link: 'data:text/html,x' }).ok, false);
});

test('eligibility covers yes, no, unknown and no cut-off', () => {
  assert.equal(L.eligibility(drive({ minCgpa: 7.5 }), me).status, 'yes');
  assert.equal(L.eligibility(drive({ minCgpa: 8 }), me).status, 'no');
  assert.equal(L.eligibility(drive({ maxBacklogs: 0 }), { cgpa: 9, backlogs: 1 }).status, 'no');
  assert.equal(L.eligibility(drive({ minCgpa: 8 }), { cgpa: null, backlogs: null }).status, 'unknown');
  assert.equal(L.eligibility(drive({}), me).status, 'open');
});

test('search matches every word and hides deleted drives', () => {
  const list = [drive({ company: 'Kaveri', role: 'Data analyst' }), drive({ company: 'Kaveri', role: 'Tester' }), drive({ company: 'Kaveri', role: 'Data', deletedAt: 5 })];
  assert.equal(L.visibleDrives(list, { ...view, q: 'kaveri DATA' }, me).length, 1);
  assert.equal(L.visibleDrives([drive({ minCgpa: 9 })], { ...view, eligible: true }, me).length, 0);
});

test('drives are grouped by when they need attention', () => {
  const names = L.groupByDate([
    drive({ nextDate: '2026-12-28' }), drive({ nextDate: '2027-01-05' }), drive({ nextDate: '2027-01-06' }),
    drive({}), drive({ stage: 'offer' }), drive({ stage: 'closed' }),
  ], today).map(g => g.name);
  assert.deepEqual(names, ['Date passed, update these', 'Next 7 days', 'Later', 'No date yet', 'Offers', 'Not selected']);
});

test('next stop ignores past and finished drives', () => {
  const list = [drive({ nextDate: '2026-12-28' }), drive({ nextDate: today, stage: 'closed' }), drive({ nextDate: '2027-01-02' }, 'yes')];
  assert.equal(L.nextStop(list, today).id, 'yes');
  assert.equal(L.nextStop([], today), null);
});

test('a moved card lands between its neighbours', () => {
  assert.equal(L.orderBetween(1, 2), 1.5);
  assert.equal(L.orderBetween(undefined, 2), 1);
  assert.equal(L.orderBetween(4, undefined), 5);
});

test('a backup survives a round trip and bad files are refused', () => {
  const d = drive({ nextDate: today, tasks: [{ id: 't', text: 'Revise SQL', done: true }] }, 'abc');
  const [back] = L.readBackup(JSON.stringify({ app: 'next-stop', drives: [d] }));
  assert.equal(back.id, 'abc');
  assert.equal(back.tasks[0].text, 'Revise SQL');
  assert.throws(() => L.readBackup('nope'), /not a Next Stop backup/);
  assert.throws(() => L.readBackup(JSON.stringify({ app: 'next-stop', drives: [{ company: 'X', role: 'Y', stage: 'zzz' }] })), /damaged/);
});

test('dashboard numbers come from the drives', () => {
  const list = [
    drive({ stage: 'test', reached: 'test', nextDate: '2027-01-02', package: 6, minCgpa: 8, tasks: [{ id: '1', text: 'a', done: false }] }),
    drive({ stage: 'closed', reached: 'test' }), drive({ stage: 'closed', reached: 'hr' }), drive({ stage: 'closed', reached: 'test' }),
    drive({ stage: 'offer', reached: 'offer', package: 4 }),
  ];
  assert.deepEqual(L.summary(list, today), { total: 5, active: 1, offers: 1, best: 4, week: 1, late: 0, tasksLeft: 1, tasksDone: 0 });
  assert.deepEqual(L.funnel(list).map(s => s.count), [5, 5, 5, 2, 2, 1]);
  assert.deepEqual(L.whereItEnds(list), { stage: 'test', count: 2, total: 3 });
  assert.equal(L.whereItEnds([]), null);
  assert.equal(L.openAt(list, 7.9, me)[0].ok, false);
  assert.equal(L.openAt(list, 8, me)[0].ok, true);
});

test('calendar months start on Monday and cover the whole month', () => {
  const { days } = L.monthDays('2027-02');
  assert.equal(days[0], '2027-02-01'); assert.equal(days.length, 42);
  assert.equal(L.monthDays('2027-01').days[0], '2026-12-28');
  assert.equal(L.addMonths('2026-12', 1), '2027-01');
});
