import { SEED, BLANK, POSITIONS, MILESTONES, PROGRAMME_WEEKS, dose } from './data.js';
import { state, save, active, asDone, timingOf, stepOf, LIMITS, exportText, importText, resetNumbers } from './store.js';
import { compile, demo } from './plan.js';
import { today, addDays, mondayOf, nice, parse, isDate, daysBetween } from './dates.js';
import { streak, journey, earned, monthGrid } from './streak.js';
import { still, mount, hasDiagram } from './diagrams.js';
import { ics, TIMES, fileFor } from './reminder.js';
import * as audio from './audio.js';
import { begin, running, current } from './run.js';
import { $, esc, icon, flame, ring, bandTag, note, mins, plural, exLine, toast, painPad, PAIN_QUESTION } from './ui.js';

const screen = $('#screen'), tabs = $('#tabs'), sheet = $('#sheet');
const HOME = new URL('./', document.baseURI).href;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let tab = 'home';

// The programme start date is personal, so it is not in the public code: it arrives once, in the part
// of the link after "#", which stays on the device and is never sent to the server.
const fromLink = new URLSearchParams(location.hash.slice(1)).get('start');
if (!state.settings.programmeStart && isDate(fromLink)) { state.settings.programmeStart = fromLink; save(); }

const TABS = [['home', 'Home', 'home'], ['exercises', 'Exercises', 'list'], ['history', 'History', 'chart'], ['settings', 'Settings', 'gear']];

function render(top = false) {
  tabs.innerHTML = TABS.map(([id, label, i]) => `<button data-tab="${id}"${tab === id ? ' aria-current="page"' : ''}>${icon(i)}${label}</button>`).join('');
  const y = scrollY;
  screen.innerHTML = { home, exercises, history, settings }[tab]();
  if (tab === 'history') wireChart();
  scrollTo(0, top ? 0 : y);
}
tabs.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]');
  if (t) { audio.haptic(); tab = t.dataset.tab; render(true); }
});

// ---------------------------------------------------------------- home
const total = speed => compile(active().map(e => asDone(e, speed)), timingOf(speed), audio.dur).total;
const speeds = times => `<div class="seg" role="group" aria-label="Session length">${[['quick', 'Quick'], ['full', 'Full']].map(([v, l]) => `<button data-act="speed" data-v="${v}" aria-pressed="${state.settings.speed === v}">${l}${times ? `<span class="num">${mins(total(v))}</span>` : ''}</button>`).join('')}</div>`;

function resumable() {
  const p = state.progress;
  if (!p || Date.now() - p.startedAt > 12 * 36e5) return null;
  const i = active().findIndex(e => e.id === p.exId);
  return i < 0 ? null : { ...p, i, ex: active()[i] };
}

function home() {
  const s = streak(state.sessions), list = active(), now = today();
  const n = state.sessions.filter(x => x.date === now).length, goal = state.settings.goal;
  const back = resumable();
  const hour = new Date().getHours();
  const bands = list.filter(e => e.band);
  const j = journey(state.settings.programmeStart);
  const got = earned(s.total);
  const monday = mondayOf(now);

  const start = `<button class="start" data-act="start"${list.length ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>Start</button>`;
  const hero = `<section class="card hero"><div class="row between"><div>
      <h2>${s.doneToday ? 'Done for today' : n ? 'One more to go' : "Today's session"}</h2>
      <p class="meta">${list.length ? plural(list.length, 'exercise') : 'No exercises are switched on'}</p>
      ${bands.length ? `<p style="margin-top:8px"><span class="tag band">BAND</span> <span class="small">Have it within reach</span></p>` : ''}</div>
      ${ring(Math.min(1, n / goal), `<span>${s.doneToday ? icon('check') : `${n}/${goal}`}</span>`)}</div>
    ${list.length ? speeds(true) : ''}
    ${back ? `<button class="start" data-act="resume">Resume</button><p class="meta" style="text-align:center">You stopped at ${esc(back.ex.name)} (${back.i + 1} of ${list.length})</p><button class="again" data-act="start">Start from the beginning</button>`
      : s.doneToday ? '<button class="again" data-act="start">Do another session</button>' : start}</section>`;

  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map(d => {
    const cls = (s.done.has(d) ? 'done' : '') + (d === now ? ' today' : '');
    const inside = s.done.has(d) ? icon('check') : s.shielded.has(d) ? `<span class="shield">${icon('shield')}</span>` : parse(d).getDate();
    return `<div>${nice(d, { weekday: 'narrow' })}<i class="${cls}">${inside}</i></div>`;
  }).join('');
  const streakCard = `<section class="card"><div class="row">${flame(s.current > 0)}<div class="grow"><div class="streak-n num">${s.current}</div><div class="soft">day streak</div></div>
      <div class="small soft" style="text-align:right;max-width:150px"><span class="shield">${icon('shield')}</span><br>${s.shieldReady ? 'Streak shield ready' : 'Shield used. New one Monday'}</div></div>
    <div class="week">${week}</div><p class="soft small" style="margin-top:12px">One missed day a week never breaks your streak.</p></section>`;

  const journeyCard = `<section class="card"><h2>12-week journey</h2>${j ? `<div class="row between"><b>${j.state === 'before' ? `Starts ${nice(state.settings.programmeStart)}` : j.state === 'after' ? `${PROGRAMME_WEEKS} weeks complete` : `Week ${j.week} of ${PROGRAMME_WEEKS}`}</b><span class="soft small">Review ${nice(j.review)}</span></div>
      <div class="bar" role="progressbar" aria-label="Programme progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(j.fraction * 100)}"><i style="width:${j.fraction * 100}%"></i></div>
      <p class="soft small">${j.state === 'during' ? (j.daysToReview ? `${plural(j.daysToReview, 'day')} to your review` : 'Your review is today') : j.state === 'after' ? 'Time for your review' : ''}</p>`
    : `<label class="field">When did your programme start?<input type="date" data-act="programme"></label>`}</section>`;

  const badges = `<section class="card"><h2>Badges</h2><div class="badges">${MILESTONES.map(m => `<div class="badge${got.includes(m) ? ' got' : ''}"><b>${m}</b>days</div>`).join('')}</div>
    <p class="soft small" style="margin-top:12px">${s.total >= 84 ? 'You have earned every badge.' : `${plural(MILESTONES.find(m => m > s.total) - s.total, 'more day')} to your next badge. Badges count completed days and are never lost.`}</p></section>`;

  const plan = `<section class="card"><h2>Today's exercises</h2><div class="list">${list.map((e, i) => `<button data-act="open" data-id="${esc(e.id)}">${exLine(asDone(e), i)}</button>`).join('')}</div></section>`;

  const install = ios && !installed ? `<section class="card"><h3>Put this on your Home Screen</h3><p class="soft" style="margin-top:6px">Tap Share ${icon('share').replace('class="i"', 'class="i" style="width:20px;height:20px;vertical-align:-4px"')}, then <b>Add to Home Screen</b>, and always open it from that icon. The icon keeps its own history, separate from Safari.</p></section>` : '';

  return `<header class="head"><p class="soft">${nice(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}</h1></header>
    <div class="cols stack"><div class="stack">${install}${hero}${streakCard}</div><div class="stack">${journeyCard}${badges}${plan}</div></div>`;
}

// ---------------------------------------------------------------- exercises
const card = (e, i) => `<button class="card ex-card${e.on ? '' : ' off'}" data-act="open" data-id="${esc(e.id)}"><div class="pic">${hasDiagram(e.id) ? still(asDone(e)) : '<div class="blank">No diagram</div>'}</div>
  <div class="row between"><span class="name" style="font-size:19px">${i === null ? '' : `${i + 1}. `}${esc(e.name)}</span>${bandTag(e)}</div><span class="soft small">${esc(e.position)} · ${esc(dose(asDone(e)))}</span></button>`;

function exercises() {
  const on = active(), off = state.exercises.filter(e => !e.on);
  return `<header class="head"><h1>Exercises</h1><p class="soft">Tap one to see the movement.</p></header><div class="grid">${on.map(card).join('')}</div>
    ${off.length ? `<h2 class="section">Switched off</h2><div class="grid">${off.map(e => card(e, null)).join('')}</div>` : ''}`;
}

let anim = 0;
function openExercise(id) {
  const found = state.exercises.find(v => v.id === id);
  if (!found) return;
  const e = asDone(found);
  let side = 'R';
  openSheet(e.name, `<div class="row" style="flex-wrap:wrap;gap:8px"><span class="tag plain">${esc(e.position)}</span><span class="tag plain">${esc(dose(e))}</span>${bandTag(e)}</div>
    ${hasDiagram(e.id) ? `<div class="card"><div class="pic" data-pic></div></div>
    ${e.perSide ? `<div class="seg" role="group" aria-label="Side shown"><button data-side="R" aria-pressed="true">Right ${e.side}</button><button data-side="L" aria-pressed="false">Left ${e.side}</button></div>` : ''}
    <div class="pair" data-pair></div>` : '<div class="blank">No diagram for this exercise</div>'}
    <p class="instr">${esc(e.instruction)}</p>${note(e.note)}
    <button class="btn wide" data-act="edit" data-id="${esc(e.id)}">Change reps, band and more</button>`);
  if (!hasDiagram(e.id)) return;
  const show = () => {
    const pic = mount($('[data-pic]', sheet), e, side), t0 = performance.now();
    $('[data-pair]', sheet).innerHTML = `<div>${still(e, { side, p: 0, ghost: false })}Start</div><div>${still(e, { side, p: 1, ghost: false })}End</div>`;
    cancelAnimationFrame(anim);
    const loop = now => {
      if (!sheet.open || !$('[data-pic]', sheet)) return;
      const t = (now - t0) / 1000;
      pic.set(demo(e, t, timingOf()));
      anim = requestAnimationFrame(loop);
    };
    anim = requestAnimationFrame(loop);
  };
  show();
  sheet.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => {
    side = b.dataset.side;
    sheet.querySelectorAll('[data-side]').forEach(o => o.setAttribute('aria-pressed', o === b));
    show();
  }));
}

function openSheet(title, body) {
  sheet.innerHTML = `<div class="sheet"><header><h2 tabindex="-1">${esc(title)}</h2><button class="round" data-act="close" aria-label="Close">${icon('x')}</button></header>${body}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  $('h2', sheet).focus({ preventScroll: true });
}
sheet.addEventListener('close', () => { cancelAnimationFrame(anim); document.body.append($('#toast')); sheet.innerHTML = ''; render(); });
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

// ---------------------------------------------------------------- history
let month = null, range = 'all';

/** One point per day: the highest score given that day. */
function painDays() {
  const days = new Map();
  for (const s of state.sessions) if (s.pain !== null) days.set(s.date, Math.max(s.pain, days.get(s.date) ?? 0));
  const all = [...days].sort(([a], [b]) => a < b ? -1 : 1);
  const since = addDays(today(), -29);
  return range === '30' ? all.filter(([d]) => d >= since) : all;
}

const X0 = 28, X1 = 330, Y0 = 14, Y1 = 150;
const chartX = (d, pts) => pts.length < 2 ? (X0 + X1) / 2 : X0 + 8 + (X1 - X0 - 16) * daysBetween(pts[0][0], d) / daysBetween(pts[0][0], pts.at(-1)[0]);
const chartY = v => Y1 - (Y1 - Y0) * v / 10;

function painChart(pts) {
  if (!pts.length) return '<p class="soft">Your scores will show here once you answer the question at the end of a session.</p>';
  const xy = pts.map(([d, v]) => [chartX(d, pts), chartY(v)]);
  const last = xy.at(-1);
  const short = d => nice(d, { day: 'numeric', month: 'short' });
  return `<div class="chart" data-chart tabindex="0" role="img" aria-label="Pain score from ${nice(pts[0][0])} to ${nice(pts.at(-1)[0])}. Latest score ${pts.at(-1)[1]} out of 10."><svg viewBox="0 0 350 178">
    ${[0, 5, 10].map(v => `<path class="grid-line" d="M${X0} ${chartY(v)}H${X1}"/><text x="${X0 - 8}" y="${chartY(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <path class="series" d="M${xy.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L')}"/>
    ${pts.length <= 45 ? xy.map(p => `<circle class="pt" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join('') : `<circle class="pt" cx="${last[0]}" cy="${last[1]}" r="5"/>`}
    <text class="last" x="${last[0]}" y="${last[1] - 11 < 12 ? last[1] + 21 : last[1] - 11}" text-anchor="middle">${pts.at(-1)[1]}</text>
    <text x="${pts.length < 2 ? xy[0][0] : X0}" y="172" text-anchor="${pts.length < 2 ? 'middle' : 'start'}">${short(pts[0][0])}</text>${pts.length > 1 ? `<text x="${X1}" y="172" text-anchor="end">${short(pts.at(-1)[0])}</text>` : ''}
    <path class="cross" data-cross d="" /></svg></div>`;
}

function wireChart() {
  const el = $('[data-chart]', screen);
  if (!el) return;
  const pts = painDays();
  let i = pts.length - 1;
  const clear = () => { $('.tip', el)?.remove(); $('[data-cross]', el).setAttribute('d', ''); };
  const show = () => {
    clear();
    const px = chartX(pts[i][0], pts), w = el.clientWidth;
    $('[data-cross]', el).setAttribute('d', `M${px} ${Y0}V${Y1}`);
    const tip = document.createElement('div');
    tip.className = 'tip';
    const b = document.createElement('b');
    b.textContent = `${pts[i][1]} out of 10`;
    tip.append(b, nice(pts[i][0]));
    el.append(tip);
    tip.style.left = `${Math.min(w - 62, Math.max(62, px / 350 * w))}px`;
  };
  const near = e => {
    const px = (e.clientX - el.getBoundingClientRect().left) / el.clientWidth * 350;
    i = pts.reduce((best, p, k) => Math.abs(chartX(p[0], pts) - px) < Math.abs(chartX(pts[best][0], pts) - px) ? k : best, 0);
    show();
  };
  el.addEventListener('pointermove', near);
  el.addEventListener('pointerdown', near);
  el.addEventListener('pointerleave', clear);
  el.addEventListener('blur', clear);
  el.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); i = Math.min(pts.length - 1, Math.max(0, i + (e.key === 'ArrowLeft' ? -1 : 1))); show();
  });
}

function history() {
  const s = streak(state.sessions), now = today();
  month ??= now.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const cells = monthGrid(y, m - 1).map(d => {
    if (!d) return '<div></div>';
    const what = s.done.has(d) ? 'done' : s.shielded.has(d) ? 'shielded' : d > now ? 'future' : '';
    return `<div class="${what}${d === now ? ' today' : ''}" aria-label="${nice(d)}${what === 'done' ? ', completed' : what === 'shielded' ? ', shield used' : ''}">${parse(d).getDate()}</div>`;
  }).join('');
  const pts = painDays();
  const recent = [...state.sessions].reverse();
  const row = v => `<button data-act="pain" data-id="${esc(v.id)}"><span class="grow"><span class="name">${nice(v.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span><br><span class="soft small">${mins(v.seconds)}${v.hurt.length ? ` · Hurt: ${esc(v.hurt.join(', '))}` : ''}${v.skipped.length ? ` · Skipped: ${esc(v.skipped.join(', '))}` : ''}</span></span><span class="tag plain num">${v.pain === null ? 'Add pain' : `Pain ${v.pain}`}</span></button>`;

  return `<header class="head"><h1>History</h1></header><div class="stack">
    <div class="stats"><div class="card stat"><b class="num">${state.sessions.length}</b>total sessions</div><div class="card stat"><b class="num">${s.total}</b>days completed</div><div class="card stat"><b class="num">${s.current}</b>day streak</div><div class="card stat"><b class="num">${s.best}</b>best streak</div></div>
    <div class="cols stack"><section class="card"><div class="row between" style="margin-bottom:12px"><button class="round" data-act="month" data-by="-1" aria-label="Earlier month">${icon('left')}</button><h2>${nice(`${month}-01`, { month: 'long', year: 'numeric' })}</h2><button class="round" data-act="month" data-by="1" aria-label="Later month"${month >= now.slice(0, 7) ? ' disabled style="opacity:.3"' : ''}>${icon('right')}</button></div>
      <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}${cells}</div>
      <div class="key"><span><i style="background:var(--teal-2)"></i>Completed</span><span><i style="box-shadow:inset 0 0 0 2px var(--accent)"></i>Shield used</span></div></section>
    <div class="stack"><section class="card"><h2>Pain under the ball of the foot</h2><p class="soft small">0 = no pain, 10 = worst pain. Highest score each day.</p>
      ${state.sessions.some(v => v.pain !== null) ? `<div class="seg" role="group" aria-label="Period" style="margin-top:12px"><button data-act="range" data-v="30" aria-pressed="${range === '30'}">Last 30 days</button><button data-act="range" data-v="all" aria-pressed="${range === 'all'}">All</button></div>` : ''}
      ${range === '30' && !pts.length && state.sessions.some(v => v.pain !== null) ? '<p class="soft" style="margin-top:12px">No scores in the last 30 days.</p>' : painChart(pts)}</section>
    <section class="card"><h2>Sessions</h2>${recent.length ? `<div class="list">${recent.slice(0, showAll ? undefined : 10).map(row).join('')}</div>${recent.length > 10 && !showAll ? '<button class="link" data-act="all">Show all</button>' : ''}` : '<p class="soft">Nothing yet. Your first session will appear here.</p>'}</section></div></div></div>`;
}
let showAll = false;

function editPain(id) {
  const s = state.sessions.find(v => v.id === id);
  if (!s) return;
  openSheet(nice(s.date), `<p class="instr">${PAIN_QUESTION.replace(' today', '')}</p><div class="card">${painPad(s.pain)}</div>`);
  sheet.querySelectorAll('[data-pain]').forEach(b => b.addEventListener('click', () => { s.pain = +b.dataset.pain; save(); audio.haptic(); sheet.close(); }));
}

// ---------------------------------------------------------------- settings
const stepper = (path, value, unit = '') => `<div class="step"><button data-act="step" data-path="${path}" data-by="-1" aria-label="Less">−</button><output>${value}${unit}</output><button data-act="step" data-path="${path}" data-by="1" aria-label="More">+</button></div>`;
const toggle = (path, on, label, cls = '') => `<input type="checkbox" role="switch" class="switch ${cls}" data-act="toggle" data-path="${path}"${on ? ' checked' : ''} aria-label="${esc(label)}">`;
const line = (label, control, hint = '') => `<div class="set"><div>${label}${hint ? `<small>${hint}</small>` : ''}</div>${control}</div>`;
const clock = t => new Date(2000, 0, 1, ...t.split(':').map(Number)).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });

const SOUNDS = () => [['~beep', 'Countdown beep'], ['~start', 'Go'],
  ...(state.settings.voice === 'full' ? [['5', 'Rep count']] : [['~tick', 'Each rep, and each count of a hold'], ['~up', 'Tighten'], ['~down', 'Relax']]), ['~switch', 'Switch legs'], ['~half', 'Halfway through a stretch'], ['~end', 'Stretch finished'], ['~next', 'Next exercise'], ['~celebrate', 'Session complete']];

const VOICES = [['brief', 'Less', 'Says the exercise, the band and 3, 2, 1. Ticks and tones do the rest.'], ['full', 'More', 'Also counts every rep and says every change.'], ['off', 'Off', 'Ticks and tones only.']];

function settings() {
  const s = state.settings, t = timingOf(), quick = s.speed === 'quick', last = state.exercises.length - 1;
  const time = (k, label, hint) => line(label, stepper(`timing.${k}`, t[k], ' s'), hint);
  return `<header class="head"><h1>Settings</h1></header><div class="cols stack"><div class="stack">
    <section class="card"><h2>Exercises</h2><p class="soft small">Tap a name to change its numbers or the band. Use the arrows to change the order.</p>
      <div class="list">${state.exercises.map((e, i) => `<div style="gap:6px"><button class="grow" style="text-align:left;min-height:48px" data-act="edit" data-id="${esc(e.id)}"><span class="name">${esc(e.name)}</span><br><span class="soft small">${esc(dose(asDone(e)))}</span> ${bandTag(e)}</button>
        <div class="move"><button data-act="move" data-i="${i}" data-by="-1" aria-label="Move ${esc(e.name)} up"${i ? '' : ' disabled'}>${icon('up')}</button><button data-act="move" data-i="${i}" data-by="1" aria-label="Move ${esc(e.name)} down"${i < last ? '' : ' disabled'}>${icon('down')}</button></div>${toggle(`on:${e.id}`, e.on, `${e.name} on or off`)}</div>`).join('')}</div>
      <button class="btn wide" style="margin-top:12px" data-act="add">Add an exercise</button></section>
    </div><div class="stack">
    <section class="card"><h2>Voice and sounds</h2><h3 class="small">Voice</h3><div class="seg" role="group" aria-label="Voice" style="margin:8px 0">${VOICES.map(([v, l]) => `<button data-act="voice" data-v="${v}" aria-pressed="${s.voice === v}">${l}</button>`).join('')}</div><p class="soft small">${VOICES.find(([v]) => v === s.voice)[2]}</p>${line('Sounds', toggle('sounds', s.sounds, 'Sounds'))}${line('Vibration', toggle('haptics', s.haptics, 'Vibration'), 'Only where the device supports it')}
      <button class="btn wide" style="margin-top:8px" data-act="sounds">Hear what each sound means</button></section>
    <section class="card"><h2>Session length</h2><div style="margin:12px 0">${speeds(true)}</div><p class="soft small">${quick ? 'Quick keeps every exercise and every rep, at a faster pace with shorter breaks. A few exercises use both legs together or fewer rounds: tap an exercise to change that.' : 'Full is the slower pace, one leg at a time, with every round.'} The timings below are for the ${quick ? 'quick' : 'full'} session.</p>${time('pace', 'Pace', 'per rep')}${time('holdRest', 'Rest between holds')}${time('switchLegs', 'Switching legs')}${time('turnOver', 'Turning over')}${time('readySame', 'Get ready', 'same position')}${time('readyChange', 'Get ready', 'new position')}${time('band', 'Band on or off', 'extra time')}${time('sideChange', 'Stretches: change sides')}<button class="link" data-act="defaults">Back to the original timings</button></section>
    <section class="card"><h2>Goal and programme</h2>${line('Sessions a day', stepper('goal', s.goal))}${line('Programme start', `<input type="date" class="pick" data-act="programme" value="${s.programmeStart ?? ''}" aria-label="Programme start date">`, s.programmeStart ? `Review ${nice(journey(s.programmeStart).review)}` : '')}</section>
    <section class="card"><h2>Daily reminder</h2><p class="soft small">Adds a repeating event to your calendar, with an alert and a link to the app.</p>
      <div class="set"><label for="when">Time</label><select id="when" class="pick" data-act="time">${TIMES.map(v => `<option value="${v}"${v === s.reminder ? ' selected' : ''}>${clock(v)}</option>`).join('')}</select></div>
      <button class="btn main wide" data-act="remind">Set daily reminder</button></section>
    <section class="card"><h2>Your data</h2><p class="soft small">Everything stays on this device. Export now and then to keep a copy, or to carry your history to another device.</p>
      <div class="pair" style="margin-top:12px"><button class="btn" data-act="export">Export</button><button class="btn" data-act="import">Import</button></div><input type="file" accept=".json,application/json" data-act="file" hidden></section>
    <p class="soft small" style="text-align:center" data-version></p></div></div>`;
}

function editExercise(id) {
  const e = state.exercises.find(v => v.id === id);
  if (!e) return;
  const own = !e.seed, p = k => `ex:${e.id}:${k}`;
  const kinds = [['reps', 'Reps'], ['hold', 'Counted holds'], ['stretch', 'Timed stretch']];
  openSheet(own ? 'Edit exercise' : e.name, `
    ${own ? `<div class="card stack"><label class="field">Name<input data-field="name" value="${esc(e.name)}" maxlength="60" autocomplete="off"></label>
      <label class="field">Position<select data-field="position">${POSITIONS.map(v => `<option${v === e.position ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="field">Type<select data-field="kind">${kinds.map(([v, l]) => `<option value="${v}"${v === e.kind ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Instruction<textarea data-field="instruction" maxlength="400">${esc(e.instruction)}</textarea></label>
      <label class="field">Note (shown in amber)<textarea data-field="note" maxlength="400">${esc(e.note)}</textarea></label></div>` : ''}
    <div class="card">${e.kind === 'stretch' ? '' : line('Reps', stepper(p('reps'), e.reps))}${line('Rounds', stepper(p('rounds'), e.rounds))}${e.rounds > 1 ? line('Rounds in a quick session', stepper(p('quickRounds'), Math.min(e.rounds, e.quickRounds))) : ''}
      ${e.kind === 'reps' ? '' : line(e.kind === 'hold' ? 'Hold (counts)' : e.roll ? 'Time (seconds)' : 'Hold (seconds)', stepper(p('hold'), e.hold))}
      ${line(`Each ${e.side} separately`, toggle(p('perSide'), e.perSide, 'Each side separately'), 'Right first, then left')}
      ${e.perSide && (own || SEED.find(v => v.id === e.id).quickBoth) ? line('Both together in a quick session', toggle(p('quickBoth'), e.quickBoth, 'Both together in a quick session')) : ''}
      ${line('Uses band', toggle(p('band'), e.band, 'Uses band', 'is-band'), e.band ? 'Shown and spoken every time' : e.bandAsk ? 'Not confirmed. Ask your physio' : '')}
      ${line('Switched on', toggle(p('on'), e.on, 'Switched on'))}
      ${own ? line('Turn over between sides', toggle(p('turnOver'), e.turnOver, 'Turn over between sides')) : ''}</div>
    ${!e.band && e.bandAsk ? `<button class="btn wide" data-act="noband" data-id="${esc(e.id)}">My physio says no band</button>` : ''}
    ${own ? `<button class="btn wide" data-act="remove" data-id="${esc(e.id)}">Delete this exercise</button>` : ''}
    <button class="btn main wide" data-act="close">Done</button>`);
  sheet.dataset.edit = e.id;
}

function setPath(path, change) {
  if (path.startsWith('on:')) { const e = state.exercises.find(v => v.id === path.slice(3)); e.on = change(e.on); return; }
  if (path.startsWith('ex:')) {
    const key = path.slice(path.lastIndexOf(':') + 1), e = state.exercises.find(v => v.id === path.slice(3, path.lastIndexOf(':')));
    if (key === 'quickRounds') { e[key] = change(Math.min(e.rounds, e[key]), [1, e.rounds], 1); return; }
    const lim = key === 'hold' ? LIMITS.hold[e.kind] : LIMITS[key];
    e[key] = change(e[key], lim, key === 'hold' && e.kind === 'stretch' ? 5 : 1);
    return;
  }
  const inTiming = path.startsWith('timing.');
  const obj = inTiming ? state.settings[state.settings.speed === 'quick' ? 'quick' : 'timing'] : state.settings, key = inTiming ? path.slice(7) : path;
  obj[key] = change(obj[key], inTiming ? LIMITS.timing[key] : LIMITS[key], stepOf(key));
}

function again() { // redraw whatever is open, keeping the scroll position and focus
  if (!sheet.open) return render();
  const top = sheet.scrollTop, focus = document.activeElement?.dataset?.path, by = document.activeElement?.dataset?.by;
  editExercise(sheet.dataset.edit);
  sheet.scrollTop = top;
  if (focus) $(`[data-path="${CSS.escape(focus)}"]${by ? `[data-by="${by}"]` : ''}`, sheet)?.focus({ preventScroll: true });
}

function reminder() {
  const time = state.settings.reminder, file = new URL(fileFor(time), HOME).href;
  const direct = ios && installed ? file.replace(/^https:/, 'x-safari-https:') : file;
  openSheet('Daily reminder', `<p class="instr">Every day at ${clock(time)}</p>
    ${ios ? `<a class="btn main wide" href="${direct}">Open in Calendar</a><p class="soft">Safari opens and shows the event. Tap <b>Add to Calendar</b>, or <b>Add All</b>.</p>
      <div class="card"><h3>Nothing happened?</h3><p class="soft small" style="margin:6px 0 12px">Use a calendar subscription instead. If you see “Remove Alarms”, leave it off.</p><a class="btn wide" href="${file.replace(/^https?:/, 'webcal:')}">Subscribe in Calendar</a></div>`
    : '<button class="btn main wide" data-act="ics">Download the calendar event</button>'}
    <p class="soft small">To change the time later, delete the old event in Calendar first. When the reminder comes, open Daily Physio from its icon: links from Calendar open in Safari, which keeps a separate history.</p>`);
}

function hand(name, type, text) {
  const file = new File([text], name, { type });
  if (ios && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') toast('Sharing did not work. Please try again.'); });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function soundTest() {
  openSheet('What each sound means', `<div class="card"><div class="list">${SOUNDS().map(([k, l]) => `<button data-hear="${k}">${icon('play')}<span class="grow name">${l}</span></button>`).join('')}</div></div><p class="soft">Turn the volume up now, so you can follow with your eyes closed.</p>`);
  audio.unlock();
  sheet.querySelectorAll('[data-hear]').forEach(b => b.addEventListener('click', () => { audio.stopAll(); audio.play(b.dataset.hear, .05); }));
  sheet.addEventListener('close', () => audio.release(), { once: true });
}

// ---------------------------------------------------------------- taps
const closed = () => { render(true); maybeReload(); };
const acts = {
  start() { begin({ closed }); },
  resume() { begin({ resume: resumable(), closed }); },
  open: d => openExercise(d.id),
  edit: d => editExercise(d.id),
  close: () => sheet.close(),
  pain: d => editPain(d.id),
  range(d) { range = d.v; render(); },
  speed(d) { state.settings.speed = d.v; save(); render(); },
  voice(d) { state.settings.voice = d.v; save(); render(); },
  all() { showAll = true; render(); },
  month(d) { const [y, m] = month.split('-').map(Number), n = new Date(y, m - 1 + +d.by, 1, 12); month = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`; render(); },
  step(d) { setPath(d.path, (v, [lo, hi], by) => { const n = by === 5 ? Math.round(v / 5) * 5 : v; return Math.min(hi, Math.max(lo, n + d.by * by)); }); save(); again(); },
  move(d) { const a = state.exercises, i = +d.i, j = i + +d.by; [a[i], a[j]] = [a[j], a[i]]; save(); render(); },
  add() { const e = { ...BLANK, id: `own-${Date.now().toString(36)}`, name: 'New exercise' }; state.exercises.push(e); save(); editExercise(e.id); $('[data-field="name"]', sheet).select(); },
  remove(d) { if (!confirm('Delete this exercise? Your history is kept.')) return; state.exercises = state.exercises.filter(e => e.id !== d.id); save(); sheet.close(); },
  noband(d) { state.exercises.find(e => e.id === d.id).bandAsk = false; save(); again(); },
  defaults() { resetNumbers(); render(); toast('Timings are back to the original values.'); },
  sounds: soundTest,
  remind: reminder,
  ics: () => hand('daily-physio.ics', 'text/calendar', ics(state.settings.reminder, HOME)),
  export: () => hand(`daily-physio-${today()}.json`, 'application/json', exportText()),
  import: () => $('[data-act="file"]', screen).click(),
};
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b || running()) return;
  audio.haptic();
  acts[b.dataset.act]?.(b.dataset);
});
document.addEventListener('change', async e => {
  const el = e.target, act = el.dataset.act;
  if (act === 'toggle') { setPath(el.dataset.path, () => el.checked); save(); audio.haptic(); again(); }
  if (act === 'time') { state.settings.reminder = el.value; save(); }
  if (act === 'programme' && isDate(el.value)) { state.settings.programmeStart = el.value; save(); render(); }
  if (act === 'file' && el.files[0]) {
    try { const n = importText(await el.files[0].text()); toast(n ? `${plural(n, 'session')} added.` : 'Backup loaded. No new sessions in it.'); } catch (err) { toast(err.message, 5000); }
    render();
  }
  if (el.dataset.field) {
    const ex = state.exercises.find(v => v.id === sheet.dataset.edit), key = el.dataset.field;
    ex[key] = el.value.trim() || (key === 'name' ? 'Exercise' : '');
    if (key === 'kind') { const [lo, hi] = LIMITS.hold[ex.kind]; ex.hold = Math.min(hi, Math.max(lo, ex.kind === 'stretch' ? Math.max(ex.hold, 20) : 5)); again(); }
    save();
  }
});

// ---------------------------------------------------------------- start-up and updates
render(true);
audio.load().then(() => { if (tab === 'home' && !running()) render(); return audio.prepare(); }).catch(() => {});
navigator.storage?.persist?.().catch(() => {});

let updated = false;
/** Switch to a new version straight away, unless that would interrupt something. */
function maybeReload() { if (updated && !running() && !sheet.open) location.reload(); }
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { updated = true; maybeReload(); } });
}
let day = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  maybeReload();
  if (day !== today() && !running() && !sheet.open) { day = today(); month = null; render(); }
});

window.physio = { state, audio, current }; // read by the test script
