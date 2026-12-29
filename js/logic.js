// Rules of the app. Nothing here touches the page or storage,
// so every function can be tested by calling it with plain values.

export const STAGES = [
  { id: 'saved', name: 'Saved' },
  { id: 'applied', name: 'Applied' },
  { id: 'test', name: 'Online test' },
  { id: 'technical', name: 'Technical' },
  { id: 'hr', name: 'HR round' },
  { id: 'offer', name: 'Offer' },
];
export const CLOSED = { id: 'closed', name: 'Not selected' };
export const ALL_STAGES = [...STAGES, CLOSED];
export const stageName = id => ALL_STAGES.find(s => s.id === id)?.name ?? id;

// ---------- Dates (kept as YYYY-MM-DD text in local time) ----------

export function toDay(date = new Date()) {
  const two = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function addDays(day, count) {
  const [y, m, d] = day.split('-').map(Number);
  return toDay(new Date(y, m - 1, d + count));
}

export function daysUntil(day, today) {
  const utc = text => { const [y, m, d] = text.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((utc(day) - utc(today)) / 86400000);
}

export function dueText(day, today) {
  const n = daysUntil(day, today);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

export function isRealDay(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  return addDays(text, 0) === text; // 2027-02-31 rolls over, so it will not match
}

// ---------- Checking what the user typed ----------

const number = (label, min, max, whole = false) => raw => {
  if (raw === '' || raw === null || raw === undefined) return { value: null };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n)))
    return { error: `${label} must be a ${whole ? 'whole number' : 'number'} from ${min} to ${max}.` };
  return { value: n };
};

const text = (max, requiredMessage) => raw => {
  const value = String(raw ?? '').trim();
  if (!value && requiredMessage) return { error: requiredMessage };
  if (value.length > max) return { error: `Keep this under ${max} characters.` };
  return { value };
};

const FIELDS = {
  company: text(80, 'Enter the company name.'),
  role: text(80, 'Enter the role.'),
  location: text(80),
  sector: text(60),
  nextStep: text(80),
  notes: text(5000),
  package: number('Package', 0, 500),
  minCgpa: number('CGPA', 0, 10),
  maxBacklogs: number('Backlogs', 0, 50, true),
  nextDate: raw => {
    const value = String(raw ?? '').trim();
    return !value || isRealDay(value) ? { value } : { error: 'Enter a real date.' };
  },
  link: raw => {
    let value = String(raw ?? '').trim();
    if (!value) return { value };
    if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
    try {
      const url = new URL(value);
      if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) throw 0;
      return { value: url.href };
    } catch { return { error: 'Enter a web link, such as company.com/careers.' }; }
  },
};

/** Check only the fields present in `input`. Returns cleaned values and errors by field. */
export function checkFields(input) {
  const values = {}, errors = {};
  for (const [name, raw] of Object.entries(input)) {
    if (!FIELDS[name]) continue;
    const result = FIELDS[name](raw);
    if (result.error) errors[name] = result.error;
    else values[name] = result.value;
  }
  return { values, errors, ok: Object.keys(errors).length === 0 };
}

// ---------- Eligibility ----------

export function eligibility(drive, profile) {
  const reasons = [];
  let unknown = false;
  if (drive.minCgpa !== null) {
    if (profile.cgpa === null) unknown = true;
    else if (profile.cgpa < drive.minCgpa) reasons.push(`Needs CGPA ${drive.minCgpa}, you have ${profile.cgpa}`);
  }
  if (drive.maxBacklogs !== null) {
    if (profile.backlogs === null) unknown = true;
    else if (profile.backlogs > drive.maxBacklogs)
      reasons.push(`Allows ${drive.maxBacklogs} backlogs, you have ${profile.backlogs}`);
  }
  if (reasons.length) return { status: 'no', text: reasons.join('. ') };
  if (unknown) return { status: 'unknown', text: 'Add your CGPA and backlogs to check' };
  if (drive.minCgpa === null && drive.maxBacklogs === null) return { status: 'open', text: 'No cut-off added' };
  return { status: 'yes', text: 'You meet the cut-off' };
}

// ---------- Finding, sorting and grouping ----------

const isFinished = d => d.stage === 'offer' || d.stage === 'closed';

export function visibleDrives(drives, view, profile) {
  const words = view.q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = drives.filter(d => {
    if (d.deletedAt) return false;
    if (view.stage && d.stage !== view.stage) return false;
    if (view.reached && stageIndex(d.reached) < stageIndex(view.reached)) return false;
    if (view.sector && d.sector !== view.sector) return false;
    if (view.eligible && eligibility(d, profile).status === 'no') return false;
    const all = `${d.company} ${d.role} ${d.location} ${d.sector ?? ''} ${d.nextStep}`.toLowerCase();
    return words.every(w => all.includes(w));
  });
  const byName = (a, b) => a.company.localeCompare(b.company);
  const sorts = {
    date: (a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999') || byName(a, b),
    package: (a, b) => (b.package ?? -1) - (a.package ?? -1) || byName(a, b),
    company: byName,
  };
  return list.sort(sorts[view.sort] ?? sorts.date);
}

export function groupByDate(drives, today) {
  const groups = [
    { name: 'Date passed, update these', test: d => d.nextDate && daysUntil(d.nextDate, today) < 0 },
    { name: 'Next 7 days', test: d => d.nextDate && daysUntil(d.nextDate, today) <= 7 },
    { name: 'Later', test: d => d.nextDate },
    { name: 'No date yet', test: () => true },
  ].map(g => ({ ...g, drives: [] }));
  const offers = { name: 'Offers', drives: [] }, closed = { name: 'Not selected', drives: [] };
  for (const d of drives) {
    if (isFinished(d)) (d.stage === 'offer' ? offers : closed).drives.push(d);
    else groups.find(g => g.test(d)).drives.push(d);
  }
  return [...groups, offers, closed].filter(g => g.drives.length).map(({ name, drives }) => ({ name, drives }));
}

export function nextStop(drives, today) {
  return drives
    .filter(d => !d.deletedAt && !isFinished(d) && d.nextDate && d.nextDate >= today)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.company.localeCompare(b.company))[0] ?? null;
}

/** A position between two cards, so moving one card changes one record. */
export function orderBetween(before, after) {
  if (before === undefined && after === undefined) return 0;
  if (before === undefined) return after - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

// ---------- Records ----------

export function newDrive(values, now = Date.now(), id = crypto.randomUUID()) {
  return {
    id, company: '', role: '', location: '', sector: '', link: '', package: null, minCgpa: null, maxBacklogs: null,
    stage: 'saved', reached: 'saved', nextDate: '', nextStep: '', notes: '', tasks: [], history: [],
    order: now, sample: false, createdAt: now, updatedAt: now, deletedAt: null, ...values,
  };
}

/** Read a backup file. Throws a readable message if anything in it is wrong. */
export function readBackup(json) {
  let data;
  try { data = JSON.parse(json); } catch { throw new Error('This file is not a Next Stop backup.'); }
  if (data?.app !== 'next-stop' || !Array.isArray(data.drives)) throw new Error('This file is not a Next Stop backup.');
  return data.drives.map((raw, i) => {
    const wanted = Object.fromEntries(Object.keys(FIELDS).map(k => [k, raw?.[k] ?? '']));
    const { values, ok } = checkFields(wanted);
    if (!ok || !ALL_STAGES.some(s => s.id === raw.stage)) throw new Error(`Drive ${i + 1} in this file is damaged. Nothing was imported.`);
    const num = v => (Number.isFinite(v) ? v : Date.now());
    const list = v => (Array.isArray(v) ? v : []);
    return newDrive({
      ...values, stage: raw.stage,
      reached: STAGES.some(s => s.id === raw.reached) ? raw.reached : 'saved',
      order: num(raw.order), createdAt: num(raw.createdAt),
      tasks: list(raw.tasks).map(t => ({ id: crypto.randomUUID(), text: String(t?.text ?? '').slice(0, 200), done: !!t?.done })),
      history: list(raw.history).map(h => ({ at: num(h?.at), text: String(h?.text ?? '').slice(0, 200) })),
    }, Date.now(), /^[\w-]{1,64}$/.test(raw.id) ? raw.id : crypto.randomUUID());
  });
}

// ---------- Dashboard numbers ----------

const stageIndex = id => STAGES.findIndex(s => s.id === id);
const byDate = (a, b) => (a.nextDate || '9999').localeCompare(b.nextDate || '9999');

export function summary(drives, today) {
  const active = drives.filter(d => !isFinished(d)), offers = drives.filter(d => d.stage === 'offer');
  const dated = active.filter(d => d.nextDate), pay = offers.map(d => d.package).filter(n => n !== null);
  const tasks = active.flatMap(d => d.tasks);
  return {
    total: drives.length, active: active.length, offers: offers.length, best: pay.length ? Math.max(...pay) : null,
    week: dated.filter(d => { const n = daysUntil(d.nextDate, today); return n >= 0 && n <= 7; }).length,
    late: dated.filter(d => d.nextDate < today).length,
    tasksLeft: tasks.filter(t => !t.done).length, tasksDone: tasks.filter(t => t.done).length,
  };
}

/** How many drives got at least as far as each stage. */
export const funnel = drives => STAGES.map((s, i) => ({ ...s, count: drives.filter(d => stageIndex(d.reached) >= i).length }));

/** The round where most unsuccessful drives stopped. A tie goes to the earlier round. */
export function whereItEnds(drives) {
  const ended = drives.filter(d => d.stage === 'closed');
  if (!ended.length) return null;
  const counts = STAGES.map(s => ({ stage: s.id, count: ended.filter(d => d.reached === s.id).length }));
  return { ...counts.reduce((a, b) => (b.count > a.count ? b : a)), total: ended.length };
}

export function bySector(drives) {
  const counts = new Map();
  for (const d of drives) counts.set(d.sector ?? '', (counts.get(d.sector ?? '') ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Active drives with a package, and whether a given CGPA opens them. */
export const openAt = (drives, cgpa, profile) => drives
  .filter(d => !isFinished(d) && d.package !== null)
  .map(drive => ({ drive, ok: eligibility(drive, { ...profile, cgpa }).status !== 'no' }))
  .sort((a, b) => b.drive.package - a.drive.package || a.drive.company.localeCompare(b.drive.company));

export const openTasks = drives => drives.filter(d => !isFinished(d)).sort(byDate)
  .flatMap(drive => drive.tasks.filter(t => !t.done).map(task => ({ drive, task })));

/** Six Monday-to-Sunday weeks that cover a month given as YYYY-MM. */
export function monthDays(month) {
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1);
  const start = addDays(`${month}-01`, -((first.getDay() + 6) % 7));
  return { title: first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), days: Array.from({ length: 42 }, (_, i) => addDays(start, i)) };
}
export const addMonths = (month, by) => { const [y, m] = month.split('-').map(Number); return toDay(new Date(y, m - 1 + by, 1)).slice(0, 7); };
