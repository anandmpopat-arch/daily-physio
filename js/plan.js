// Turns the exercise list and the timings into one flat timeline: steps, each with a length and
// the sounds to play at exact moments. The player only walks along it, so nothing ever waits for a tap.
//
// A cue is { t, k, alt }: at second t play clip k. Keys starting with "~" are tones, the rest are
// spoken. alt is the tone used instead when the voice is off.
//
// timing.voice sets how much is said. "full" speaks every rep, count and instruction. Otherwise only the
// exercise, a new position, the band and 3-2-1 are spoken, and tones do the rest.

import { bothSides } from './data.js';

const GAP = .16;

export function compile(exercises, timing, dur, { from = 0, band = false, position = null, first = true } = {}) {
  const steps = [];
  let prev = position;

  for (let i = from; i < exercises.length; i++) {
    const ex = exercises[i];
    let chime = !(first && i === from);
    if (band && !ex.band) { steps.push(bandOff(ex, i, timing, dur, chime)); band = false; chime = null; }
    steps.push(ready(ex, i, timing, dur, { chime, changed: ex.position !== prev, bandWasOn: band }));
    band = ex.band; prev = ex.position;
    sets(steps, ex, i, timing, dur);
  }
  if (band) steps.push(bandOff(null, exercises.length, timing, dur, false));

  let at = 0;
  for (const s of steps) { s.at = at; at += s.dur; s.cues.sort((a, b) => a.t - b.t); }
  steps.total = at;
  return steps;
}

export const sideName = (ex, side) => side ? `${side === 'R' ? 'Right' : 'Left'} ${ex.side}` : ex.both ? bothSides(ex) : '';
const full = timing => timing.voice === 'full';

function speaker(dur, t = 0) {
  const cues = [];
  return {
    cues,
    get t() { return t; },
    tone(k, advance) { cues.push({ t, k }); t += advance; },
    say(k, gap = GAP, alt) { cues.push({ t, k, alt }); t += dur(k) + gap; },
  };
}

/** 3, 2, 1 with beeps, then the start tone, filling the last four seconds. */
function countdown(cues, total) {
  for (const n of [3, 2, 1]) {
    cues.push({ t: total - 1 - n, k: '~beep' }, { t: total - 1 - n + .17, k: String(n) });
  }
  cues.push({ t: total - 1, k: '~start' });
}

function bandOff(ex, i, timing, dur, chime) {
  const s = speaker(dur);
  if (chime) s.tone('~next', 1.1);
  s.say('Take the band off', .5, '~down');
  const total = Math.max(timing.band, Math.ceil(s.t));
  if (full(timing) && total - s.t > 4) s.cues.push({ t: s.t + 1.8, k: 'Take the band off' });
  return { type: 'bandoff', ex, i, side: null, dur: total, cues: s.cues };
}

function ready(ex, i, timing, dur, { chime, changed, bandWasOn }) {
  const s = speaker(dur), all = full(timing);
  // chime: true = next exercise, false = very first one, null = the band-off step has already chimed
  if (chime) s.tone('~next', 1.05);
  else if (all && chime === false) s.say("Let's begin", .35);
  s.say(ex.name);
  if (all || changed) s.say(ex.position);
  const bandWord = ex.band ? (bandWasOn ? 'Keep the band on' : 'Put the band on') : 'No band';
  const goesOn = ex.band && !bandWasOn;
  if (all || goesOn) s.say(bandWord, GAP, ex.band ? '~up' : undefined);
  if (ex.both) s.say(bothSides(ex));
  else if (all && ex.perSide) s.say(`Right ${ex.side} first`);

  const wanted = (changed ? timing.readyChange : timing.readySame) + (goesOn ? timing.band : 0);
  const total = Math.max(wanted, Math.ceil(s.t + 4 - GAP));
  if (all && goesOn && total - 4 - s.t > 5) s.cues.push({ t: s.t + 3, k: bandWord, alt: '~up' });
  countdown(s.cues, total);
  return { type: 'ready', ex, i, side: ex.perSide ? 'R' : null, dur: total, cues: s.cues, goesOn, changed };
}

function change(ex, i, timing, dur, side, round) {
  const s = speaker(dur);
  const stretch = ex.kind === 'stretch';
  if (stretch) s.tone('~end', .85);
  else s.tone('~switch', .55);
  if (!full(timing)) { /* the tone says it all */ } else if (side) {
    s.say(stretch ? 'Change sides' : 'Switch legs');
    if (ex.turnOver) s.say('Turn over');
    s.say(sideName(ex, side));
  } else s.say('Next set');
  const wanted = ex.turnOver && side ? timing.turnOver : stretch ? timing.sideChange : timing.switchLegs;
  const total = Math.max(wanted, Math.ceil(s.t - GAP + 1));
  if (total - 4 >= s.t) countdown(s.cues, total);
  else s.cues.push({ t: total - 1, k: '~start' });
  return { type: 'change', ex, i, side, round, dur: total, cues: s.cues, turnOver: ex.turnOver && !!side };
}

function sets(steps, ex, i, timing, dur) {
  const sides = ex.perSide ? ['R', 'L'] : [null];
  const n = ex.rounds * sides.length;
  let k = 0;
  for (let round = 1; round <= ex.rounds; round++) {
    for (const side of sides) {
      if (k) steps.push(change(ex, i, timing, dur, side, round));
      k++;
      steps.push({ type: 'set', ex, i, side, round, ...set(ex, timing, dur, k === n) });
    }
  }
}

function set(ex, timing, dur, last) {
  const cues = [], say = (t, word, tone) => cues.push({ t, k: full(timing) ? word : tone });
  if (ex.kind === 'reps') {
    for (let r = 0; r < ex.reps; r++) say(r * timing.pace, String(r + 1), '~tick');
    return { dur: ex.reps * timing.pace, pace: timing.pace, cues };
  }
  if (ex.kind === 'hold') {
    const lead = 1, cycle = ex.hold + timing.holdRest;
    for (let r = 0; r < ex.reps; r++) {
      const t = lead + r * cycle;
      say(t - .85, 'Tighten', '~up');
      for (let c = 0; c < ex.hold; c++) say(t + c, String(c + 1), '~tick');
      say(t + ex.hold, 'Relax', '~down');
    }
    return { dur: lead + ex.reps * cycle - timing.holdRest + 1, lead, cycle, cues };
  }
  cues.push({ t: ex.hold / 2, k: '~half' });
  if (full(timing)) cues.push({ t: ex.hold / 2 + .4, k: 'Halfway' });
  if (last) cues.push({ t: ex.hold, k: '~end' });
  return { dur: ex.hold + (last ? 1 : 0), cues };
}

const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

/** One slow movement out and back over u = 0..1. */
export const swing = u => u < .42 ? ease(u / .42) : u < .55 ? 1 : 1 - ease((u - .55) / .4);

/** What to show at second t of a step: p = pose (0 start, 1 end), big = number in the ring, small = words under it. */
export function look(step, t, timing) {
  const { ex, type, dur } = step;
  const left = dur - t;
  if (type === 'bandoff') return { p: 0, big: Math.ceil(left), small: 'Take it off now' };
  if (type === 'ready' || type === 'change') {
    const big = left <= 1 ? 'Go' : left <= 4 ? Math.ceil(left - 1) : Math.ceil(left);
    // show the movement while waiting, then settle in the start position
    const u = type === 'ready' && left > 4 ? demo(ex, t, timing) : 0;
    return { p: u, big, small: type === 'ready' ? 'Get ready' : step.turnOver ? 'Turn over' : 'Change over', count: left <= 4 };
  }
  if (ex.kind === 'reps') {
    const r = Math.min(ex.reps, Math.floor(t / step.pace) + 1);
    return { p: swing((t % step.pace) / step.pace), big: r, small: `Rep ${r} of ${ex.reps}`, rep: r };
  }
  if (ex.kind === 'hold') {
    const s = t - step.lead;
    const r = Math.min(ex.reps - 1, Math.max(0, Math.floor(s / step.cycle)));
    const u = s - r * step.cycle;
    const holding = u >= 0 && u < ex.hold;
    const p = u < 0 ? ease((u + .85) / .7) : u < ex.hold ? 1 : u > step.cycle - .85 && r < ex.reps - 1 ? ease((u - step.cycle + .85) / .7) : 1 - ease((u - ex.hold) / .5);
    return { p, big: holding ? Math.floor(u) + 1 : '–', small: holding ? 'Hold' : u < 0 || (u > step.cycle - .85 && r < ex.reps - 1) ? 'Tighten' : 'Relax', rep: r + 1 };
  }
  const remain = Math.max(0, ex.hold - t);
  return { p: ex.roll ? rolling(Math.min(t, ex.hold)) : remain > 0 ? ease(t / 2) : 1 - ease((t - ex.hold) / .9), big: Math.ceil(remain), small: 'seconds left' };
}

/** Steady back-and-forth, four seconds a cycle. */
export const rolling = t => (1 - Math.cos(t * Math.PI / 2)) / 2;

export function demo(ex, t, timing) {
  if (ex.roll) return rolling(t);
  if (ex.kind === 'reps') return swing((t % timing.pace) / timing.pace);
  const cycle = 6, u = t % cycle;
  return u < 4 ? ease(u / 1.4) : 1 - ease((u - 4) / 1.2);
}
