// Each function takes data and returns HTML text. No function here changes anything.

import { esc } from './morph.js';
import { COMPANY_NAMES, COMPANIES } from './companies.js';
import { STAGES, ALL_STAGES, CLOSED, stageName, dueText, eligibility, visibleDrives, groupByDate, nextStop } from './logic.js';

const shortDay = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); };
export const longDay = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }); };
export const money = n => (n === null ? '' : `₹${n} LPA`);
const stageOptions = selected => ALL_STAGES.map(s => `<option value="${s.id}"${s.id === selected ? ' selected' : ''}>${s.name}</option>`).join('');
const stageSelect = (d, where) => `<select class="stage-select" id="${where}-stage-${esc(d.id)}" data-change="stage" data-id="${esc(d.id)}" aria-label="Stage for ${esc(d.company)}">${stageOptions(d.stage)}</select>`;

const fitMark = (d, profile) => {
  const e = eligibility(d, profile);
  const label = { yes: 'Eligible', no: 'Not eligible', unknown: 'Check cut-off', open: '' }[e.status];
  return label ? `<span class="fit ${e.status}" title="${esc(e.text)}">${label}</span>` : '';
};

const track = d => {
  const at = STAGES.findIndex(s => s.id === (d.stage === CLOSED.id ? d.reached : d.stage));
  const label = d.stage === CLOSED.id ? `Not selected, reached ${stageName(d.reached)}` : `Stage ${at + 1} of ${STAGES.length}: ${stageName(d.stage)}`;
  return `<span class="track${d.stage === CLOSED.id ? ' ended' : ''}" role="img" aria-label="${label}">${STAGES.map((s, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('')}</span>`;
};

// ---------- Next stop sign ----------

export function sign(drives, today) {
  const d = nextStop(drives, today);
  if (!d) return `<section class="sign quiet" aria-label="Next stop"><p class="sign-what">No upcoming dates</p><p>Add a next date to a drive and it will show here.</p></section>`;
  const open = d.tasks.filter(t => !t.done).length;
  return `<section class="sign" aria-label="Next stop">
    <p class="sign-when">${dueText(d.nextDate, today)}</p>
    <p class="sign-what"><a href="#drive-${esc(d.id)}">${esc(d.nextStep || stageName(d.stage))}, ${esc(d.company)}</a></p>
    <p>${shortDay(d.nextDate)}${open ? `. ${open} ${open === 1 ? 'task' : 'tasks'} left to prepare` : ''}</p>
  </section>`;
}

// ---------- Tools above the list and board ----------

// The board is ordered by hand, so it has no sort menu.
const tools = (view, sortable = true) => `<div class="tools${sortable ? '' : ' board-tools'}">
  <input type="search" id="search" data-input="q" value="${esc(view.q)}" placeholder="Company, role or city" aria-label="Search drives" autocomplete="off">
  <select id="filter-stage" data-change="filter-stage" aria-label="Show stage"><option value="">All stages</option>${stageOptions(view.stage)}</select>
  ${sortable ? `<select id="sort" data-change="sort" aria-label="Sort by">${[['date', 'Next date'], ['package', 'Highest package'], ['company', 'Company name']].map(([v, n]) => `<option value="${v}"${view.sort === v ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}
  <label class="check"><input type="checkbox" id="filter-eligible" data-change="filter-eligible"${view.eligible ? ' checked' : ''}> Hide not eligible</label>
${view.reached || view.sector ? `<p class="chosen">Showing drives ${[view.reached && `that reached ${stageName(view.reached)}`, view.sector && `in ${esc(view.sector)}`].filter(Boolean).join(' and ')}. <button class="link" data-do="clear-filters">Show all</button></p>` : ''}</div>`;

export const nothing = (total, view) => total
  ? `<div class="empty"><h2>No drives match</h2><p>You are filtering by ${esc([view.q && `“${view.q}”`, view.stage && stageName(view.stage), view.eligible && 'eligible only', view.reached && `reached ${stageName(view.reached)}`, view.sector].filter(Boolean).join(', '))}.</p><button data-do="clear-filters">Clear filters</button></div>`
  : `<div class="empty"><h2>Add your first drive</h2><p>Track each company from the first notice to the offer. You need only a company name and a role.</p><button class="main" data-do="new">Add drive</button> <button data-do="sample">Try with examples</button></div>`;

export const sampleNote = drives => drives.some(d => d.sample)
  ? `<p class="note"><b>Example entries.</b> The company names are real, but every date, package, cut-off and result is made up. <button class="link" data-do="clear-sample">Clear examples</button></p>` : '';

// ---------- List ----------

const row = (d, profile, today) => `<li class="row" data-key="${esc(d.id)}">
  <a class="row-name" id="row-${esc(d.id)}" href="#drive-${esc(d.id)}" data-row="${esc(d.id)}"><b>${esc(d.company)}</b><span>${esc(d.role)}</span></a>
  <span class="row-track">${track(d)}${stageSelect(d, 'row')}</span>
  <span class="row-date">${d.nextDate ? `<b class="${d.nextDate < today && !['offer', 'closed'].includes(d.stage) ? 'late' : ''}">${dueText(d.nextDate, today)}</b><span>${esc(d.nextStep || shortDay(d.nextDate))}</span>` : '<span>No date</span>'}</span>
  <span class="row-end"><b>${money(d.package)}</b>${fitMark(d, profile)}</span>
</li>`;

export function listView({ drives, view, profile, today }) {
  const found = visibleDrives(drives, view, profile);
  const groups = view.sort === 'date' ? groupByDate(found, today) : [{ name: `${found.length} ${found.length === 1 ? 'drive' : 'drives'}`, drives: found }];
  return `<h1 tabindex="-1" id="title">Placement drives</h1>${drives.length ? sampleNote(drives) + tools(view) : ''}
  ${found.length ? groups.map(g => `<section class="group" data-key="${g.name}"><h2>${g.name}</h2><ul>${g.drives.map(d => row(d, profile, today)).join('')}</ul></section>`).join('') : nothing(drives.length, view)}`;
}

// ---------- Board ----------

export function boardView({ drives, view, profile, today }) {
  const found = visibleDrives(drives, view, profile).sort((a, b) => a.order - b.order);
  const card = d => `<li class="card" draggable="true" data-key="${esc(d.id)}" data-card="${esc(d.id)}">
    <a id="card-${esc(d.id)}" href="#drive-${esc(d.id)}" data-row="${esc(d.id)}" draggable="false"><b>${esc(d.company)}</b><span>${esc(d.role)}</span></a>
    <p>${d.nextDate ? dueText(d.nextDate, today) : 'No date'}${d.package !== null ? `, ${money(d.package)}` : ''}</p>${fitMark(d, profile)}${stageSelect(d, 'card')}</li>`;
  return `<h1 tabindex="-1" id="title">Board</h1>${drives.length ? sampleNote(drives) + tools(view, false) : ''}
  ${found.length ? `<div class="board" tabindex="0" role="group" aria-label="Drives by stage">${ALL_STAGES.map(s => {
    const mine = found.filter(d => d.stage === s.id);
    return `<section class="column" data-key="${s.id}" data-stage="${s.id}"><h2>${s.name} <span>${mine.length}</span></h2><ul>${mine.map(card).join('')}</ul></section>`;
  }).join('')}</div>` : nothing(drives.length, view)}`;
}

// ---------- One drive ----------

export const field = (name, label, value, { type = 'text', error, hint, prefix = 'f', ...rest } = {}) => {
  const id = `${prefix}-${name}`, notes = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  const extra = Object.entries(rest).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  return `<div class="field" data-key="${id}-box"><label for="${id}">${label}</label>${type === 'textarea'
    ? `<textarea id="${id}" name="${name}" rows="6"${extra}>${esc(value)}</textarea>`
    : `<input type="${type}" id="${id}" name="${name}" value="${esc(value)}"${error ? ' aria-invalid="true"' : ''}${notes ? ` aria-describedby="${notes}"` : ''} autocomplete="off"${extra}>`}
    ${hint ? `<small id="${id}-hint">${hint}</small>` : ''}${error ? `<small class="error" id="${id}-error">${esc(error)}</small>` : ''}</div>`;
};

export function driveView({ drive: d, profile, errors, typed }) {
  if (!d) return `<div class="empty"><h1 tabindex="-1" id="title">Drive not found</h1><p>It may have been deleted, or the link is wrong.</p><a class="button" href="#list">Back to all drives</a></div>`;
  const e = eligibility(d, profile), done = d.tasks.filter(t => t.done).length;
  const f = (name, label, opts) => field(name, label, typed[name] ?? d[name], { 'data-change': 'field', 'data-id': d.id, error: errors[name], ...opts });
  const at = STAGES.findIndex(s => s.id === (d.stage === CLOSED.id ? d.reached : d.stage));
  return `<div class="top"><a href="#list">All drives</a><button data-do="delete" data-id="${esc(d.id)}">Delete drive</button></div>
  <h1 tabindex="-1" id="title">${esc(d.company)}</h1><p class="role">${esc(d.role)}${d.package !== null ? `, ${money(d.package)}` : ''}${d.location ? `, ${esc(d.location)}` : ''}</p>
  <ol class="line${d.stage === CLOSED.id ? ' ended' : ''}">${STAGES.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><button id="stop-${s.id}" data-do="stage" data-id="${esc(d.id)}" data-stage="${s.id}"${d.stage === s.id ? ' aria-current="step"' : ''}><i></i>${s.name}</button></li>`).join('')}</ol>
  <p class="closed">${d.stage === CLOSED.id ? `Not selected after ${stageName(d.reached)}. Choose a stage above to reopen it.` : `<button class="link" data-do="stage" data-id="${esc(d.id)}" data-stage="closed">Mark as not selected</button>`}</p>
  <div class="sheet"><div>
    <section><h2>What is next</h2><div class="pair">${f('nextStep', 'Next step', { placeholder: 'Online test' })}${f('nextDate', 'Date', { type: 'date' })}</div></section>
    <section><h2>Prepare${d.tasks.length ? ` <span>${done} of ${d.tasks.length} done</span>` : ''}</h2>
      <ul class="tasks">${d.tasks.map(t => `<li data-key="${esc(t.id)}"><label><input type="checkbox" id="task-${esc(t.id)}" data-change="task" data-id="${esc(d.id)}" data-task="${esc(t.id)}"${t.done ? ' checked' : ''}><span>${esc(t.text)}</span></label><button class="link" data-do="remove-task" data-id="${esc(d.id)}" data-task="${esc(t.id)}" aria-label="Remove ${esc(t.text)}">Remove</button></li>`).join('')}</ul>
      <form class="add-task" data-submit="task" data-id="${esc(d.id)}"><input id="new-task" name="text" maxlength="200" placeholder="Revise SQL joins" aria-label="New task" autocomplete="off"><button>Add task</button></form></section>
    <section><h2>Notes</h2>${f('notes', 'Questions asked, contacts, venue', { type: 'textarea' })}</section>
  </div><div>
    <section class="fitbox ${e.status}"><h2>${{ yes: 'You are eligible', no: 'You are not eligible', unknown: 'Eligibility not checked', open: 'No cut-off added' }[e.status]}</h2><p>${esc(e.text)}.${e.status === 'unknown' ? ' <a href="#profile">Open your details</a>' : ''}</p>
      <div class="pair">${f('minCgpa', 'Minimum CGPA', { inputmode: 'decimal' })}${f('maxBacklogs', 'Backlogs allowed', { inputmode: 'numeric' })}</div></section>
    <section><h2>Details</h2>${f('company', 'Company')}${f('role', 'Role')}<div class="pair">${f('package', 'Package in LPA', { inputmode: 'decimal' })}${f('location', 'Location')}</div>${f('sector', 'Sector', { list: 'sectors' })}${f('link', 'Link')}${d.sample ? '<p class="note">Example entry. These details are made up, not published by the company.</p>' : ''}${d.link ? `<p><a href="${esc(d.link)}" target="_blank" rel="noopener noreferrer">Open company link</a></p>` : ''}</section>
    <section><h2>History</h2><ul class="history">${d.history.map(h => `<li>${esc(h.text)} <time>${new Date(h.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time></li>`).join('')}</ul></section>
  </div></div>`;
}

// ---------- Your details ----------

export const profileView = ({ profile, errors, typed, count }) => { const p = { ...profile, ...typed }; return `<h1 tabindex="-1" id="title">Your details</h1>
  <p class="role">Used to check cut-offs. Everything stays in this browser.</p>
  <form class="narrow" data-submit="profile" novalidate>
    ${field('name', 'Name', p.name, { prefix: 'p' })}
    <div class="pair">${field('cgpa', 'CGPA', p.cgpa ?? '', { prefix: 'p', error: errors.cgpa, inputmode: 'decimal' })}${field('backlogs', 'Active backlogs', p.backlogs ?? '', { prefix: 'p', error: errors.backlogs, inputmode: 'numeric' })}</div>
    <button class="main">Save details</button></form>
  <section class="narrow"><h2>Backup</h2><p>Clearing your browser data also clears your drives. Keep a copy.</p>
    <p class="buttons"><button data-do="export">Download backup</button><button data-do="copy-backup">Copy backup</button><label class="button">Import backup<input type="file" id="import" data-change="import" accept=".json,application/json"></label>${count ? '<button data-do="clear-all">Delete all drives</button>' : ''}</p></section>`; };

export const newDriveForm = (draft, errors) => `<h2 id="new-title">Add drive</h2>
  ${field('company', 'Company', draft.company, { prefix: 'n', list: 'companies', error: errors.company })}
  ${field('role', 'Role', draft.role, { prefix: 'n', error: errors.role })}
  ${field('sector', 'Sector', draft.sector, { prefix: 'n', list: 'sectors' })}
  <div class="pair">${field('nextStep', 'Next step', draft.nextStep, { prefix: 'n', placeholder: 'Online test' })}${field('nextDate', 'Date', draft.nextDate, { prefix: 'n', type: 'date', error: errors.nextDate })}</div>
  <div class="pair">${field('package', 'Package in LPA', draft.package, { prefix: 'n', error: errors.package, inputmode: 'decimal' })}${field('minCgpa', 'Minimum CGPA', draft.minCgpa, { prefix: 'n', error: errors.minCgpa, inputmode: 'decimal' })}</div>
  <div class="buttons"><button class="main">Add drive</button><button type="button" data-do="close">Cancel</button></div>`;

export const suggestions = `<datalist id="companies">${COMPANY_NAMES.map(n => `<option value="${esc(n)}">`).join('')}</datalist><datalist id="sectors">${Object.keys(COMPANIES).map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
