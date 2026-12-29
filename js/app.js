// Connects the page, the store and the keyboard.

import { draw, esc } from './morph.js';
import { createStore } from './store.js';
import { openDb, memoryDb } from './db.js';
import { ALL_STAGES, STAGES, addDays, addMonths, toDay, orderBetween, checkFields, readBackup, stageName } from './logic.js';
import { listView, boardView, driveView, profileView, newDriveForm, suggestions } from './views.js';
import { dashboardView } from './dashboard.js';
import { sampleDrives, SAMPLE_VERSION } from './sample.js';
import { sectorOf } from './companies.js';

const $ = id => document.getElementById(id);
const main = $('main'), newDialog = $('new-dialog'), menu = $('menu'), help = $('help');
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

// ---------- Screen state (not saved with the drives) ----------

const params = new URLSearchParams(location.search);
const view = {
  q: params.get('q') ?? '',
  stage: ALL_STAGES.some(s => s.id === params.get('stage')) ? params.get('stage') : '',
  eligible: params.get('eligible') === '1',
  sort: ['date', 'package', 'company'].includes(params.get('sort')) ? params.get('sort') : 'date',
  reached: STAGES.some(s => s.id === params.get('reached')) ? params.get('reached') : '',
  sector: params.get('sector') ?? '',
  month: toDay().slice(0, 7), day: toDay(), whatIf: null, // dashboard only
};
// `typed` keeps a wrong value on screen, so the user can correct it.
let route = '', errors = {}, typed = {}, draft = {}, draftErrors = {}, store;

function keepFiltersInUrl() {
  const p = new URLSearchParams();
  if (view.q) p.set('q', view.q);
  if (view.stage) p.set('stage', view.stage);
  if (view.eligible) p.set('eligible', '1');
  if (view.reached) p.set('reached', view.reached);
  if (view.sector) p.set('sector', view.sector);
  if (view.sort !== 'date') p.set('sort', view.sort);
  try { history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}${location.hash}`); } catch { /* not allowed in some previews */ }
}

// ---------- Drawing ----------

let waiting = false;
function redraw() { // many changes in one moment draw once
  if (waiting || !store) return;
  waiting = true;
  queueMicrotask(() => { waiting = false; drawNow(); });
}

function drawNow() {
  const data = { drives: store.list(), profile: store.profile(), view, errors, typed, today: toDay() };
  const id = route.startsWith('drive-') ? route.slice(6) : null;
  const drive = id && store.get(id);
  draw(main, id ? driveView({ ...data, drive }) : route === 'board' ? boardView(data) : route === 'profile' ? profileView({ ...data, count: data.drives.length }) : route === 'list' ? listView(data) : dashboardView(data));
  main.removeAttribute('aria-busy');
  document.title = `${id ? drive?.company ?? 'Not found' : { list: 'Drives', board: 'Board', profile: 'Your details' }[route] ?? 'Dashboard'} | Next Stop`;
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === `#${id ? 'list' : route || 'home'}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}

let cameFrom = null;
function goToRoute() {
  const next = location.hash.slice(1), last = route;
  route = next; errors = {}; typed = {};
  main.replaceChildren(); // a new screen starts clean
  drawNow();
  scrollTo(0, 0);
  if (last.startsWith('drive-') && !next.startsWith('drive-') && cameFrom && $(cameFrom)) $(cameFrom).focus();
  else $('title')?.focus({ preventScroll: true });
}

// ---------- Messages ----------

let toastTimer;
function say(text, action) {
  $('toast-text').textContent = text;
  $('toast-undo').hidden = action !== 'undo';
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 7000);
}
function warn(text) { $('warning').textContent = text; $('warning').hidden = !text; }

// ---------- Adding a drive ----------

const DRAFT = 'next-stop-draft';
const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT)) ?? {}; } catch { return {}; } };
const keepDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* draft is a convenience only */ } };
const drawForm = () => draw($('new-form'), newDriveForm(draft, draftErrors));

function openNew(start = {}) {
  draft = { ...readDraft(), ...start }; draftErrors = {};
  $('new-form').replaceChildren(); drawForm();
  newDialog.showModal();
  $('n-company').focus();
}

// ---------- Everything a user can do, in one list ----------
// Shortcuts, the command menu and the help sheet all read from here.

const mod = isMac ? '⌘' : 'Ctrl';
const actions = [
  { id: 'menu', name: 'Open command menu', keys: `${mod} K`, run: () => openMenu(), hidden: true },
  { id: 'new', name: 'Add drive', keys: 'C', run: () => openNew() },
  { id: 'search', name: 'Search drives', keys: '/', run: () => { if (!$('search')) { location.hash = 'list'; setTimeout(() => $('search')?.focus()); } else $('search').focus(); } },
  { id: 'home', name: 'Go to dashboard', keys: '1', run: () => { location.hash = 'home'; } },
  { id: 'list', name: 'Go to list', keys: '2', run: () => { location.hash = 'list'; } },
  { id: 'board', name: 'Go to board', keys: '3', run: () => { location.hash = 'board'; } },
  { id: 'profile', name: 'Go to your details', keys: '4', run: () => { location.hash = 'profile'; } },
  { id: 'next', name: 'Next drive', keys: 'J', run: () => step(1), hidden: true },
  { id: 'previous', name: 'Previous drive', keys: 'K', run: () => step(-1), hidden: true },
  { id: 'change-stage', name: 'Change stage of the focused drive', keys: 'S', run: focusStage, hidden: true },
  { id: 'undo', name: 'Undo', keys: `${mod} Z`, run: () => { const l = store.undo(); say(l ? `Undid: ${l}` : 'Nothing to undo'); } },
  { id: 'redo', name: 'Redo', keys: `${mod} Shift Z`, run: () => { const l = store.redo(); say(l ? `Redid: ${l}` : 'Nothing to redo'); } },
  { id: 'export', name: 'Download backup', run: exportBackup },
  { id: 'help', name: 'Keyboard shortcuts', keys: '?', run: () => help.showModal() },
];
const run = id => actions.find(a => a.id === id).run();

function pickDay(day) { view.day = day; view.month = day.slice(0, 7); drawNow(); $(`day-${day}`)?.focus(); }
const noFilters = { q: '', stage: '', eligible: false, reached: '', sector: '' };
function showList(filters) { Object.assign(view, noFilters, filters); keepFiltersInUrl(); location.hash = 'list'; }

function step(by) {
  const rows = [...document.querySelectorAll('[data-row]')];
  if (!rows.length) return;
  const at = rows.findIndex(r => r.parentElement.contains(document.activeElement));
  const next = rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + by))];
  next.focus(); next.scrollIntoView({ block: 'nearest' });
}
function focusStage() {
  const box = document.activeElement?.closest('.row, .card');
  (box ? box.querySelector('.stage-select') : document.querySelector('.line .now button'))?.focus();
}

document.addEventListener('keydown', event => {
  if (!store || event.isComposing) return;
  const key = event.key.toLowerCase(), command = event.ctrlKey || event.metaKey;
  if (command && key === 'k') { event.preventDefault(); if (!document.querySelector('dialog[open]')) openMenu(); return; }
  const day = event.target.dataset?.day, move = { arrowleft: -1, arrowright: 1, arrowup: -7, arrowdown: 7 }[key];
  if (day && move) { event.preventDefault(); return pickDay(addDays(day, move)); }
  const typing = event.target.matches('input:not([type=checkbox]), textarea, select');
  if (typing || document.querySelector('dialog[open]')) return; // the browser's own undo works in fields
  if (command && key === 'z') { event.preventDefault(); return run(event.shiftKey ? 'redo' : 'undo'); }
  if (command || event.altKey) return;
  const id = { c: 'new', '/': 'search', 1: 'home', 2: 'list', 3: 'board', 4: 'profile', j: 'next', k: 'previous', arrowdown: 'next', arrowup: 'previous', s: 'change-stage', '?': 'help' }[key];
  if (id && (!key.startsWith('arrow') || event.target.closest('.row, .card'))) { event.preventDefault(); run(id); }
});

// ---------- Command menu ----------

let choices = [], chosen = 0;
function openMenu() { $('menu-input').value = ''; chosen = 0; drawMenu(); menu.showModal(); $('menu-input').focus(); }
function drawMenu() {
  const q = $('menu-input').value.toLowerCase().trim();
  choices = [
    ...actions.filter(a => !a.hidden && a.name.toLowerCase().includes(q)),
    ...store.list().filter(d => `${d.company} ${d.role}`.toLowerCase().includes(q)).slice(0, 8)
      .map(d => ({ name: `${d.company}, ${d.role}`, keys: stageName(d.stage), run: () => { location.hash = `drive-${d.id}`; } })),
  ];
  chosen = Math.max(0, Math.min(chosen, choices.length - 1));
  draw($('menu-list'), choices.map((c, i) => `<li role="option" id="choice-${i}" data-choice="${i}" aria-selected="${i === chosen}">${esc(c.name)}<span>${esc(c.keys ?? '')}</span></li>`).join(''));
  $('menu-none').hidden = choices.length > 0;
  choices.length ? $('menu-input').setAttribute('aria-activedescendant', `choice-${chosen}`) : $('menu-input').removeAttribute('aria-activedescendant');
  $(`choice-${chosen}`)?.scrollIntoView({ block: 'nearest' });
}
function choose(i) { const c = choices[i]; if (c) { menu.close(); c.run(); } }
$('menu-input').addEventListener('input', () => { chosen = 0; drawMenu(); });
$('menu-input').addEventListener('keydown', event => {
  if (event.key === 'ArrowDown') chosen += 1; else if (event.key === 'ArrowUp') chosen -= 1;
  else { if (event.key === 'Enter') { event.preventDefault(); choose(chosen); } return; }
  event.preventDefault(); drawMenu();
});
$('menu-list').addEventListener('click', event => { const c = event.target.closest('[data-choice]'); if (c) choose(Number(c.dataset.choice)); });

// ---------- Backup ----------

const backupText = () => JSON.stringify({ app: 'next-stop', version: 1, drives: store.list() }, null, 2);
function exportBackup() {
  const file = new Blob([backupText()], { type: 'application/json' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: `next-stop-${toDay()}.json` });
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function importBackup(input) {
  const file = input.files[0]; input.value = '';
  if (!file) return;
  try { const list = readBackup(await file.text()); await store.addMany(list, 'Imported backup'); say(`Imported ${list.length} drives`, 'undo'); }
  catch (error) { say(error.message); }
}

// ---------- Clicks, edits and forms ----------

const clicks = {
  stage: el => { store.move(el.dataset.id, el.dataset.stage); say(`Moved to ${stageName(el.dataset.stage)}`, 'undo'); },
  delete: el => { const { company } = store.get(el.dataset.id); store.remove([el.dataset.id]); location.hash = 'list'; say(`Deleted ${company}`, 'undo'); },
  'remove-task': el => { store.removeTask(el.dataset.id, el.dataset.task); say('Removed task', 'undo'); $('new-task').focus(); },
  'clear-filters': () => { Object.assign(view, noFilters); keepFiltersInUrl(); redraw(); $('title').focus(); },
  sample: () => store.addMany(sampleDrives(toDay()), 'Added examples'),
  'clear-sample': () => { store.remove(store.list().filter(d => d.sample).map(d => d.id), 'Cleared examples'); say('Cleared examples', 'undo'); },
  'clear-all': () => { const n = store.list().length; store.remove(store.list().map(d => d.id), 'Deleted all drives'); say(`Deleted ${n} drives`, 'undo'); },
  figure: el => ({ active: () => showList({}), week: () => { showList({}); setTimeout(() => document.querySelector('[data-key="Next 7 days"]')?.scrollIntoView(), 50); }, offers: () => showList({ stage: 'offer' }), tasks: () => { $('tasks-panel').scrollIntoView({ block: 'center' }); $('tasks-panel').focus({ preventScroll: true }); } })[el.dataset.figure](),
  reached: el => showList({ reached: el.dataset.stage }),
  sector: el => showList({ sector: el.dataset.sector }),
  month: el => { view.month = addMonths(view.month, Number(el.dataset.by)); view.day = view.month === toDay().slice(0, 7) ? toDay() : `${view.month}-01`; redraw(); },
  today: () => pickDay(toDay()),
  day: el => pickDay(el.dataset.day),
  'new-on-day': () => openNew({ nextDate: view.day }),
  'save-cgpa': async () => { const p = store.profile(); await store.setProfile({ ...p, cgpa: view.whatIf ?? 7.5 }); say('Saved your CGPA'); $('what-if')?.focus(); },
  'copy-backup': async () => { try { await navigator.clipboard.writeText(backupText()); say('Copied backup'); } catch { say('Copying is blocked here. Use Download backup.'); } },
  close: el => el.closest('dialog').close(),
};
document.addEventListener('click', event => {
  const el = event.target.closest('[data-do]');
  if (event.target.nodeName === 'DIALOG') return event.target.close(); // a click outside the box
  const link = event.target.closest('[data-row]'); if (link) cameFrom = link.id;
  if (el && store) clicks[el.dataset.do] ? clicks[el.dataset.do](el) : run(el.dataset.do);
});

const edits = {
  stage: el => { store.move(el.dataset.id, el.value); say(`Moved to ${stageName(el.value)}`, 'undo'); },
  field: el => { const r = store.update(el.dataset.id, { [el.name]: el.value }); errors = { ...errors, [el.name]: r.errors?.[el.name] }; typed = { ...typed, [el.name]: r.ok ? undefined : el.value }; redraw(); },
  task: el => store.toggleTask(el.dataset.id, el.dataset.task),
  'filter-stage': el => { view.stage = el.value; }, sort: el => { view.sort = el.value; },
  'filter-eligible': el => { view.eligible = el.checked; },
  import: importBackup,
};
main.addEventListener('change', event => { const kind = event.target.dataset.change; if (kind) { edits[kind](event.target); keepFiltersInUrl(); redraw(); } });
main.addEventListener('input', event => { if (event.target.dataset.input === 'q') { view.q = event.target.value; keepFiltersInUrl(); redraw(); } if (event.target.dataset.input === 'what-if') { view.whatIf = Number(event.target.value); redraw(); } });
main.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target, values = Object.fromEntries(new FormData(form));
  if (form.dataset.submit === 'task') { store.addTask(form.dataset.id, values.text); form.reset(); }
  if (form.dataset.submit === 'profile') { const r = await store.setProfile(values); errors = r.errors; typed = r.ok ? {} : values; redraw(); r.ok ? say('Details saved') : setTimeout(() => main.querySelector('[aria-invalid]')?.focus()); }
});

$('new-form').addEventListener('input', event => { draft[event.target.name] = event.target.value; if (event.target.name === 'company' && sectorOf(draft.company)) { draft.sector = sectorOf(draft.company); drawForm(); } keepDraft(); if (draftErrors[event.target.name]) { delete draftErrors[event.target.name]; drawForm(); } });
$('new-form').addEventListener('focusout', event => {
  const { name, value } = event.target;
  if (!name || !value) return; // do not complain about a field before it is used
  draftErrors[name] = checkFields({ [name]: value }).errors[name]; drawForm();
});
$('new-form').addEventListener('submit', event => {
  event.preventDefault();
  const result = store.create(draft);
  if (!result.ok) { draftErrors = result.errors; drawForm(); $('new-form').querySelector('[aria-invalid]')?.focus(); return; }
  const { company } = draft; draft = {}; keepDraft(); newDialog.close(); say(`Added ${company}`, 'undo');
});

// ---------- Dragging cards. The stage menu on each card does the same by keyboard or touch. ----------

let dragged = null;
main.addEventListener('dragstart', event => { const card = event.target.closest('[data-card]'); if (card) { dragged = card.dataset.card; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', ''); card.classList.add('lifted'); } });
main.addEventListener('dragend', () => { dragged = null; document.querySelectorAll('.lifted, .over').forEach(e => e.classList.remove('lifted', 'over')); });
main.addEventListener('dragover', event => {
  const column = event.target.closest('[data-stage].column');
  if (!dragged || !column) return;
  event.preventDefault();
  document.querySelectorAll('.over').forEach(e => e !== column && e.classList.remove('over')); column.classList.add('over');
});
main.addEventListener('drop', event => {
  const column = event.target.closest('[data-stage].column');
  if (!dragged || !column) return;
  event.preventDefault();
  const cards = [...column.querySelectorAll('[data-card]')].filter(c => c.dataset.card !== dragged);
  const below = cards.findIndex(c => { const box = c.getBoundingClientRect(); return event.clientY < box.top + box.height / 2; });
  const at = below < 0 ? cards.length : below, order = i => cards[i] && store.get(cards[i].dataset.card).order;
  store.move(dragged, column.dataset.stage, orderBetween(order(at - 1), order(at)));
  say(`Moved to ${stageName(column.dataset.stage)}`, 'undo');
});

// ---------- Start ----------

$('suggestions').innerHTML = suggestions;
draw($('help-list'), actions.filter(a => a.keys).map(a => `<div><dt>${a.name}</dt><dd>${a.keys.split(' ').map(k => `<kbd>${k}</kbd>`).join(' ')}</dd></div>`).join(''));
$('menu-key').textContent = `${mod} K`;
const showOnline = () => { $('offline').hidden = navigator.onLine; };
addEventListener('online', showOnline); addEventListener('offline', showOnline); showOnline();
addEventListener('hashchange', () => store && goToRoute());

async function start() {
  let db;
  try { db = await openDb(); } catch { db = memoryDb(); warn('This browser is blocking storage. Your drives will be lost when you close this tab.'); }
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('next-stop') : null;
  const s = createStore(db, {
    onChange: redraw,
    onSaved: ids => tabs?.postMessage(ids),
    onError: () => { warn('That change could not be saved, so it was reversed. Your browser storage may be full. Download a backup from Your details.'); },
  });
  // Replace example entries from an older version, but only if the user added nothing of their own.
  const saved = await db.all(), old = saved.length && saved.every(d => d.sample) && (await db.getMeta('sample')) !== SAMPLE_VERSION;
  if (old) { await db.remove(saved.map(d => d.id)); await db.put(sampleDrives(toDay())); }
  await db.setMeta('sample', SAMPLE_VERSION);
  await s.load();
  store = s;
  if (tabs) tabs.onmessage = event => store.refresh(event.data);
  if (!(await db.getMeta('visited'))) { // first visit: show the app in use
    await db.setMeta('visited', true);
    if (!store.list().length) store.addMany(sampleDrives(toDay()), 'Added examples');
  }
  goToRoute();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
