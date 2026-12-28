// The session screen and the finish screen.
import { state, save, active, asDone, timingOf } from './store.js';
import { Player } from './player.js';
import { look, sideName } from './plan.js';
import { mount } from './diagrams.js';
import * as audio from './audio.js';
import { keepAwake, letSleep, recheck } from './wake.js';
import { streak, earned } from './streak.js';
import { today } from './dates.js';
import { $, esc, icon, ring, setRing, flame, note, toast, painPad, PAIN_QUESTION, plural, mins } from './ui.js';

const screen = document.getElementById('session');
const fin = document.getElementById('finish');
let player = null, pic = null, picKey = '', startedAt = 0, date = '', frame = 0, onClose = () => {}, shown = {}, pausedAt = 0;

export const running = () => !!player || !fin.hidden;
export const current = () => player; // for the test script

/** Must be called directly inside a tap, so the iPhone lets sound start. */
export function begin({ resume = null, closed } = {}) {
  const list = active().map(e => asDone(e));
  if (!list.length || player) return;
  onClose = closed;
  audio.unlock({ speech: list.some(e => !audio.hasClip(e.name)) });
  keepAwake();
  const from = resume ? Math.max(0, list.findIndex(e => e.id === resume.exId)) : 0;
  startedAt = resume?.startedAt ?? Date.now();
  date = resume?.date ?? today();
  player = new Player({ exercises: list, timing: timingOf(), from, log: { ...(resume?.log ?? {}) }, onStep: step, onFinish: finish });
  player.activeSeconds = resume?.active ?? 0;
  picKey = '';
  screen.innerHTML = layout();
  screen.hidden = false;
  document.body.style.overflow = 'hidden';
  mediaKeys();
  // normally the clips are decoded long before this; never wait more than a moment for them
  const p = player;
  Promise.race([audio.load().then(() => audio.prepare()).catch(() => {}), new Promise(r => setTimeout(r, 1200))]).then(() => { if (p === player) { p.start(); draw(); } });
}

const layout = () => `<div class="play">
  <div class="p-bar"><button class="round" data-do="leave" aria-label="Leave session">${icon('x')}</button><span data-x="where"></span><span class="num" data-x="left"></span></div>
  <div class="p-band" data-x="band" hidden></div>
  <div class="p-title"><h1 data-x="name"></h1><p data-x="position"></p></div>
  <div class="p-pic" data-x="pic"></div>
  <div class="p-count">${ring(0, '<b data-x="big"></b>')}<div><div class="side" data-x="side"></div><div class="what" data-x="what"></div></div></div>
  <div class="p-text"><p class="instr" data-x="instr"></p><div data-x="note"></div></div>
  <div class="p-keys"><button data-do="back">${icon('back')}Back</button><button class="pause" data-do="pause"></button><button data-do="skip">Skip${icon('skip')}</button><button class="hurt" data-do="hurt">Skip, it hurt</button></div>
</div>`;

const x = name => $(`[data-x="${name}"]`, screen);
const put = (name, value) => { if (shown[name] !== value) { shown[name] = value; x(name).innerHTML = value; } };

function step(s) {
  shown = {};
  const n = player.exercises.length;
  const off = s.type === 'bandoff';
  const ex = s.ex;
  put('where', `Exercise ${Math.min(n, s.i + 1)} of ${n}`);
  const band = x('band');
  band.hidden = !off && !ex.band;
  band.classList.toggle('take-off', off);
  band.textContent = off ? 'BAND OFF' : 'BAND ON';
  put('name', off ? 'Take the band off' : esc(ex.name));
  put('position', off ? (ex ? `Next: ${esc(ex.name)}` : 'Then you are finished') : esc(ex.position));
  put('side', off ? '' : sideName(ex, s.side));
  put('instr', off ? '' : esc(ex.instruction));
  put('note', off ? '' : note(ex.note));
  const side = ex?.perSide ? s.side || 'R' : 'R', key = ex ? ex.id + side : 'none';
  if (key !== picKey) {
    picKey = key;
    const box = x('pic');
    pic = null;
    if (ex) pic = mount(box, ex, side);
    if (!ex || !box.innerHTML) box.innerHTML = `<div class="blank">${ex ? 'No diagram for this exercise' : 'That was the last exercise'}</div>`;
  }
  if (s.type === 'change') audio.haptic([60, 90, 60], true);
  if (s.type === 'ready') audio.haptic(140, true);
  keys();
  // remember where we are, in case the app is closed
  const at = ex ?? player.exercises[n - 1];
  state.progress = { date, startedAt, exId: at.id, log: { ...player.log }, active: Math.round(player.activeSeconds) };
  save();
}

function keys() {
  const b = $('[data-do="pause"]', screen);
  if (b) b.innerHTML = player.playing ? `${icon('pause')}Pause` : `${icon('play')}Carry on`;
}

function draw() {
  cancelAnimationFrame(frame);
  if (!player) return;
  frame = requestAnimationFrame(draw);
  const s = player.step, v = look(s, player.t, player.timing);
  pic?.set(v.p);
  const big = String(v.big);
  if (shown.big !== big) { put('big', big); x('big').classList.toggle('word', big.length > 2); }
  const rounds = s.type !== 'bandoff' && s.ex.rounds > 1 && s.round ? `<br>Set ${s.round} of ${s.ex.rounds}` : '';
  put('what', !player.playing ? 'Paused' : (s.ex?.kind === 'hold' && s.type === 'set' ? `${v.small} · ${v.rep} of ${s.ex.reps}` : v.small) + rounds);
  put('left', `${mins(player.left)} left`);
  const pr = Math.round(player.progress * 1000);
  if (shown.pr !== pr) { shown.pr = pr; setRing($('.ring', screen), pr / 1000); }
  if (!player.playing && pausedAt && Date.now() - pausedAt > 6e5) { pausedAt = 0; letSleep(); }
}

function toggle() {
  if (!player) return;
  player.toggle();
  pausedAt = player.playing ? 0 : Date.now();
  if (player.playing) { keepAwake(); recheck(); }
  keys();
}

screen.addEventListener('click', e => {
  const what = e.target.closest('[data-do]')?.dataset.do;
  if (!what || !player) return;
  audio.haptic();
  if (what === 'pause') toggle();
  if (what === 'back') player.back();
  if (what === 'skip') player.skip();
  if (what === 'hurt') { player.skip(true); toast('Skipped. Good call: never push through pain.'); }
  if (what === 'leave') { close(); toast('Your place is saved. You can resume from Home.'); }
  else if (player) keys();
});

function mediaKeys() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: 'Daily Physio', artist: 'Session running', artwork: [{ src: new URL('img/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }] });
    const on = (a, f) => navigator.mediaSession.setActionHandler(a, f);
    on('play', () => player && !player.playing && toggle());
    on('pause', () => player?.playing && toggle());
    on('nexttrack', () => player?.skip());
    on('previoustrack', () => player?.back());
  } catch { /* not supported */ }
}

function close() {
  player?.stop();
  player = null; pausedAt = 0;
  cancelAnimationFrame(frame);
  screen.hidden = true; screen.innerHTML = '';
  document.body.style.overflow = '';
  letSleep();
  audio.release();
  onClose();
}

function finish() {
  const names = what => player.exercises.filter(e => player.log[e.id] === what).map(e => e.name);
  const before = streak(state.sessions);
  // saved straight away: the pain score is optional and is added when it is tapped
  const session = {
    id: `${startedAt}-${Math.random().toString(36).slice(2, 8)}`, date, finishedAt: Date.now(),
    seconds: Math.round(player.activeSeconds), goal: state.settings.goal, pain: null, hurt: names('hurt'), skipped: names('skipped'),
  };
  state.sessions.push(session);
  state.progress = null;
  const saved = save();
  const after = streak(state.sessions);
  const fresh = earned(after.total).filter(m => m > before.total);

  player = null;
  cancelAnimationFrame(frame);
  screen.hidden = true; screen.innerHTML = '';
  audio.stopAll();
  audio.play('~celebrate', .05);
  if (state.settings.voice === 'full') {
    audio.play('Session complete. Well done!', 2.7);
    audio.play('Pain under the ball of the foot today, zero to ten?', 5.6);
  }
  audio.haptic([80, 60, 80, 60, 200], true);
  const quiet = setTimeout(() => { audio.release(); }, 9500);
  const sleep = setTimeout(letSleep, 60000);

  fin.innerHTML = `<div class="confetti" aria-hidden="true">${confetti()}</div><div class="fin">
    <div><h1 tabindex="-1">Well done!</h1><p class="soft">Session complete · ${mins(session.seconds)}</p></div>
    <div class="row" style="justify-content:center">${flame(after.current > 0)}<div style="text-align:left"><div class="streak-n num">${after.current}</div><div class="soft">day streak</div></div></div>
    ${fresh.length ? `<div class="card row" style="justify-content:center">${fresh.map(m => `<div class="badge got" style="width:64px"><b>${m}</b></div>`).join('')}<div style="text-align:left"><h3>New badge</h3><p class="soft">${plural(fresh.at(-1), 'day')} completed</p></div></div>` : ''}
    ${session.hurt.length ? note(`You skipped ${session.hurt.join(', ')} because it hurt. That was the right thing to do. The day still counts. Tell your physio.`) : ''}
    ${saved ? '' : note('This phone could not save the session. Free up some storage and check that Private Browsing is off.')}
    <div class="card"><h2>${PAIN_QUESTION}</h2>${painPad(null)}</div>
    <button class="btn main wide" data-done>Done</button></div>`;
  fin.hidden = false;
  fin.scrollTop = 0;
  $('h1', fin).focus({ preventScroll: true });
  fin.onclick = e => {
    const p = e.target.closest('[data-pain]');
    if (p) {
      session.pain = +p.dataset.pain; save(); audio.haptic();
      fin.querySelectorAll('[data-pain]').forEach(b => b.setAttribute('aria-pressed', b === p));
      return;
    }
    if (!e.target.closest('[data-done]')) return;
    clearTimeout(quiet); clearTimeout(sleep);
    fin.hidden = true; fin.innerHTML = '';
    document.body.style.overflow = '';
    letSleep(); audio.release(); onClose();
  };
}

function confetti() {
  const colours = ['#0f7a78', '#2fcabd', '#ff9a3c', '#ffe08a', '#7fb7e6'];
  return Array.from({ length: 60 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${colours[i % 5]};--dx:${Math.random() * 160 - 80}px;--rot:${Math.random() * 1400 - 700}deg;animation-duration:${2.6 + Math.random() * 2.6}s;animation-delay:${Math.random() * .9}s"></i>`).join('');
}
