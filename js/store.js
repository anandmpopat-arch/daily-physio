import { SEED, BLANK, DEFAULT_SETTINGS, POSITIONS } from './data.js';
import { isDate } from './dates.js';

const KEY = 'daily-physio';
const TEXT_FIELDS = ['position', 'name', 'instruction', 'note', 'kind', 'side', 'turnOver', 'roll', 'seed'];

const clamp = (v, lo, hi, dflt, step = 1) => { const n = Math.round(Number(v) / step) * step; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
export const stepOf = key => key === 'pace' ? .5 : 1;

export const LIMITS = {
  reps: [1, 50], rounds: [1, 10], hold: { hold: [1, 30], stretch: [5, 300], reps: [1, 300] },
  goal: [1, 5],
  timing: { pace: [2, 12], holdRest: [2, 20], switchLegs: [3, 60], turnOver: [4, 60], readySame: [6, 60], readyChange: [6, 90], band: [3, 60], sideChange: [3, 60] },
};

function cleanExercise(e) {
  const seed = SEED.find(s => s.id === e.id);
  const out = { ...BLANK, ...seed };
  for (const k of Object.keys(BLANK)) if (e[k] !== undefined && typeof e[k] === typeof BLANK[k]) out[k] = e[k];
  // the wording of the built-in exercises always comes from the app, so corrections reach old installs
  if (seed) for (const k of TEXT_FIELDS) out[k] = seed[k]; else out.seed = false;
  if (!['reps', 'hold', 'stretch'].includes(out.kind)) out.kind = 'reps';
  if (!POSITIONS.includes(out.position)) out.position = POSITIONS[0];
  if (!['leg', 'foot', 'arm', 'side'].includes(out.side)) out.side = 'leg';
  out.name = out.name.slice(0, 60) || 'Exercise';
  out.instruction = out.instruction.slice(0, 400);
  out.note = out.note.slice(0, 400);
  out.reps = clamp(out.reps, ...LIMITS.reps, 10);
  out.rounds = clamp(out.rounds, ...LIMITS.rounds, 1);
  out.quickRounds = clamp(out.quickRounds, ...LIMITS.rounds, 10);
  out.hold = clamp(out.hold, ...LIMITS.hold[out.kind], 5);
  return out;
}

function clean(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const set = s.settings || {};
  const settings = { ...DEFAULT_SETTINGS, timing: { ...DEFAULT_SETTINGS.timing }, quick: { ...DEFAULT_SETTINGS.quick } };
  if (['quick', 'full'].includes(set.speed)) settings.speed = set.speed;
  // the first version only knew voice on (true) or off (false)
  if (['brief', 'full', 'off'].includes(set.voice)) settings.voice = set.voice; else if (set.voice === false) settings.voice = 'off';
  for (const k of ['sounds', 'haptics']) if (typeof set[k] === 'boolean') settings[k] = set[k];
  settings.goal = clamp(set.goal ?? 1, ...LIMITS.goal, 1);
  if (isDate(set.programmeStart)) settings.programmeStart = set.programmeStart;
  if (/^([01]\d|2[0-3]):(00|15|30|45)$/.test(set.reminder)) settings.reminder = set.reminder;
  for (const which of ['timing', 'quick']) for (const [k, [lo, hi]] of Object.entries(LIMITS.timing)) settings[which][k] = clamp(set[which]?.[k] ?? settings[which][k], lo, hi, settings[which][k], stepOf(k));

  const seen = new Set();
  const exercises = (Array.isArray(s.exercises) ? s.exercises : [])
    .filter(e => e && typeof e.id === 'string' && !seen.has(e.id) && seen.add(e.id)).map(cleanExercise);
  for (const e of SEED) if (!seen.has(e.id)) exercises.push({ ...e });

  const ids = new Set();
  const sessions = (Array.isArray(s.sessions) ? s.sessions : [])
    .filter(x => x && isDate(x.date) && typeof x.id === 'string' && !ids.has(x.id) && ids.add(x.id))
    .map(x => ({
      id: x.id, date: x.date, finishedAt: Number(x.finishedAt) || 0, seconds: clamp(x.seconds, 0, 86400, 0), goal: clamp(x.goal, 1, 5, 1),
      pain: x.pain === null || x.pain === undefined ? null : clamp(x.pain, 0, 10, null),
      hurt: (Array.isArray(x.hurt) ? x.hurt : []).filter(n => typeof n === 'string').map(n => n.slice(0, 60)),
      skipped: (Array.isArray(x.skipped) ? x.skipped : []).filter(n => typeof n === 'string').map(n => n.slice(0, 60)),
    }))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.finishedAt - b.finishedAt);

  const p = s.progress;
  const progress = p && isDate(p.date) && typeof p.exId === 'string' ? { date: p.date, startedAt: Number(p.startedAt) || Date.now(), exId: p.exId, log: p.log || {}, active: Number(p.active) || 0 } : null;
  return { v: 1, settings, exercises, sessions, progress };
}

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

export const state = clean(read());

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export const active = () => state.exercises.filter(e => e.on);

/** The timings of a quick or full session, plus how much is spoken. */
export const timingOf = (speed = state.settings.speed) => ({ ...state.settings[speed === 'quick' ? 'quick' : 'timing'], voice: state.settings.voice });

/** The exercise as it is done in a quick or full session. */
export function asDone(e, speed = state.settings.speed) {
  if (speed !== 'quick') return e;
  const both = e.perSide && e.quickBoth;
  return { ...e, rounds: Math.min(e.rounds, e.quickRounds), ...(both && { perSide: false, both }) };
}

export function exportText() {
  const { progress, ...rest } = state;
  return JSON.stringify({ app: 'daily-physio', exportedAt: new Date().toISOString(), ...rest }, null, 1);
}

/** Adds the sessions in the file to the ones here, and takes the file's settings and exercise list. */
export function importText(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('That file is not a Daily Physio backup.'); }
  if (!raw || raw.app !== 'daily-physio' || !Array.isArray(raw.sessions)) throw new Error('That file is not a Daily Physio backup.');
  const before = state.sessions.length;
  const merged = clean({ ...raw, sessions: [...state.sessions, ...raw.sessions] });
  // keep a pain score that only one of the two copies has
  for (const s of merged.sessions) if (s.pain === null) s.pain = clean({ sessions: raw.sessions.filter(x => x?.id === s.id) }).sessions[0]?.pain ?? null;
  Object.assign(state, merged, { progress: state.progress });
  save();
  return state.sessions.length - before;
}

export function resetNumbers() {
  state.settings.timing = { ...DEFAULT_SETTINGS.timing };
  state.settings.quick = { ...DEFAULT_SETTINGS.quick };
  save();
}
