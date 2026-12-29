// The dashboard. Every number and bar is worked out from the drives, and each one can be used.

import { esc } from './morph.js';
import { STAGES, stageName, dueText, summary, funnel, whereItEnds, bySector, openAt, openTasks, monthDays } from './logic.js';
import { sign, sampleNote, nothing, money, longDay } from './views.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const bar = (share, kind = '') => `<span class="bar"><i class="${kind}" style="width:${Math.max(share * 100, share ? 1.5 : 0).toFixed(1)}%"></i></span>`;

function figures(drives, today) {
  const s = summary(drives, today);
  const box = (id, value, label, more) => `<button data-do="figure" data-figure="${id}" id="figure-${id}"><b>${value}</b><span>${label}</span><small>${more}</small></button>`;
  return `<section class="figures" aria-label="Key figures">
    ${box('active', s.active, 'Active drives', `of ${s.total} added`)}
    ${box('week', s.week, 'In the next 7 days', s.late ? `${s.late} past date to update` : 'Nothing overdue')}
    ${box('offers', s.offers, s.offers === 1 ? 'Offer' : 'Offers', s.best === null ? 'None yet' : `Best ${money(s.best)}`)}
    ${box('tasks', s.tasksLeft, 'Tasks left', `${s.tasksDone} done`)}</section>`;
}

function funnelPanel(drives) {
  const steps = funnel(drives), end = whereItEnds(drives), top = steps[0].count || 1;
  return `<section class="panel" data-key="funnel"><h2>How far your drives got</h2>
    <p>${end ? `${end.count} of ${plural(end.total, 'finished drive')} without an offer stopped at ${stageName(end.stage)}. Practise that round first.` : 'No drive has finished without an offer yet.'}</p>
    <ul class="bars">${steps.map(s => `<li data-key="${s.id}"><button data-do="reached" data-stage="${s.id}" aria-label="${s.name}: ${plural(s.count, 'drive')}. Show in list"><span>${s.name}</span>${bar(s.count / top)}<b>${s.count}</b></button></li>`).join('')}</ul></section>`;
}

function calendarPanel(drives, view, today) {
  const { days, title } = monthDays(view.month), on = day => drives.filter(d => d.nextDate === day && d.stage !== 'closed');
  const chosen = on(view.day);
  return `<section class="panel" data-key="calendar"><div class="panel-top"><h2 aria-live="polite">${title}</h2><span><button data-do="month" data-by="-1" id="month-back" aria-label="Previous month">‹</button><button data-do="today" id="month-today">Today</button><button data-do="month" data-by="1" id="month-next" aria-label="Next month">›</button></span></div>
    <div class="cal"><div class="cal-week" aria-hidden="true">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>
    <div class="cal-days" role="group" aria-label="Days. Use arrow keys to move">${days.map(day => {
      const list = on(day);
      return `<button id="day-${day}" data-do="day" data-day="${day}" tabindex="${day === view.day ? 0 : -1}" aria-pressed="${day === view.day}" class="${day.startsWith(view.month) ? '' : 'outside'}${day === today ? ' today' : ''}" aria-label="${longDay(day)}, ${list.length ? plural(list.length, 'drive') : 'no drives'}">${Number(day.slice(8))}<span>${list.slice(0, 3).map(() => '<i></i>').join('')}</span></button>`;
    }).join('')}</div></div>
    <div class="day-list"><h3>${longDay(view.day)}</h3>${chosen.length ? `<ul>${chosen.map(d => `<li><a href="#drive-${esc(d.id)}">${esc(d.company)}</a> ${esc(d.nextStep || stageName(d.stage))}</li>`).join('')}</ul>` : '<p>Nothing on this day.</p>'}<button data-do="new-on-day">Add drive on this day</button></div></section>`;
}

function cgpaPanel(drives, view, profile) {
  const cgpa = view.whatIf ?? profile.cgpa ?? 7.5, list = openAt(drives, cgpa, profile), yes = list.filter(x => x.ok).length;
  const top = Math.max(...list.map(x => x.drive.package), 1), saved = profile.cgpa === cgpa;
  return `<section class="panel wide" data-key="cgpa"><h2>What your CGPA opens</h2>
    <p>At CGPA ${cgpa.toFixed(1)} you can sit for ${yes} of ${plural(list.length, 'open drive')}${yes ? `, up to ${money(Math.max(...list.filter(x => x.ok).map(x => x.drive.package)))}` : ''}.</p>
    <div class="slider"><label for="what-if">Try a CGPA</label><input type="range" id="what-if" data-input="what-if" min="5" max="10" step="0.1" value="${cgpa}" aria-valuetext="CGPA ${cgpa.toFixed(1)}, ${yes} of ${list.length} drives open"><output for="what-if">${cgpa.toFixed(1)}</output>${saved ? '<span class="saved">Your CGPA</span>' : '<button data-do="save-cgpa" id="save-cgpa">Save as my CGPA</button>'}</div>
    ${list.length ? `<ul class="bars packages">${list.map(({ drive: d, ok }) => `<li data-key="${esc(d.id)}" class="${ok ? '' : 'shut'}"><a href="#drive-${esc(d.id)}"><span>${esc(d.company)}</span>${bar(d.package / top, ok ? '' : 'hollow')}<b>${money(d.package)}</b><small>${ok ? 'Open to you' : d.minCgpa !== null && cgpa < d.minCgpa ? `Needs ${d.minCgpa}` : 'Too many backlogs'}</small></a></li>`).join('')}</ul>` : '<p>Add a package to a drive to compare it here.</p>'}</section>`;
}

function tasksPanel(drives, today) {
  const list = openTasks(drives);
  return `<section class="panel" data-key="tasks" id="tasks-panel" tabindex="-1"><h2>Prepare next</h2>${list.length ? `<ul class="todo">${list.slice(0, 6).map(({ drive: d, task: t }) => `<li data-key="${esc(t.id)}"><label><input type="checkbox" id="task-${esc(t.id)}" data-change="task" data-id="${esc(d.id)}" data-task="${esc(t.id)}"><span>${esc(t.text)}<small>${esc(d.company)}${d.nextDate ? `, ${dueText(d.nextDate, today).toLowerCase()}` : ''}</small></span></label></li>`).join('')}</ul>${list.length > 6 ? `<p>${list.length - 6} more in your drives.</p>` : ''}` : '<p>No tasks left. Open a drive to add what you need to prepare.</p>'}</section>`;
}

function sectorPanel(drives) {
  const list = bySector(drives), top = list[0]?.count ?? 1;
  return `<section class="panel" data-key="sector"><h2>Where you are applying</h2><p>${plural(list.filter(s => s.name).length, 'sector')} across ${plural(drives.length, 'drive')}.</p>
    <ul class="bars">${list.map(s => `<li data-key="s-${esc(s.name)}"><button data-do="sector" data-sector="${esc(s.name)}"${s.name ? '' : ' disabled'} aria-label="${esc(s.name || 'No sector')}: ${plural(s.count, 'drive')}. Show in list"><span>${esc(s.name || 'No sector')}</span>${bar(s.count / top)}<b>${s.count}</b></button></li>`).join('')}</ul></section>`;
}

export function dashboardView({ drives, view, profile, today }) {
  const heading = `<h1 tabindex="-1" id="title">${profile.name ? `${esc(profile.name)}’s placements` : 'Dashboard'}</h1>`;
  if (!drives.length) return heading + nothing(0, view);
  return `${heading}${sampleNote(drives)}${sign(drives, today)}${figures(drives, today)}
    <div class="panels">${funnelPanel(drives)}${calendarPanel(drives, view, today)}${cgpaPanel(drives, view, profile)}${tasksPanel(drives, today)}${sectorPanel(drives)}</div>`;
}
