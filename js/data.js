// Seed data. Only the 5-count hold on "Knee tightening" is confirmed; every other number is a
// placeholder and can be changed in Settings.

export const POSITIONS = [
  'On your back', 'On your side', 'On your stomach',
  'Sitting on the edge of the bed', 'Seated', 'Standing', 'Sitting on the floor',
];

export const BLANK = {
  id: '', name: '', position: 'On your back', instruction: '', note: '',
  kind: 'reps',        // reps | hold (short counted holds) | stretch (long timed holds)
  reps: 10, rounds: 1, hold: 5, perSide: true,
  side: 'leg',         // the word spoken after right / left
  turnOver: false,     // changing legs means turning over
  roll: false,         // a timed exercise that keeps moving instead of holding still
  band: false,
  bandAsk: false,      // not confirmed yet: show "Band? Ask physio" while the band is off
  quickRounds: 10,     // most rounds in a quick session
  quickBoth: false,    // quick session: both legs at the same time
  on: true,
};

const CALF_NOTE = 'Kneecap pointing straight ahead. Foot at its natural angle. Heel down. Arch held up so the foot does not roll inwards.';

const ex = (id, position, name, instruction, more = {}) => ({ ...BLANK, id, position, name, instruction, seed: true, ...more });

export const SEED = [
  ex('ankle-pumps', 'On your back', 'Ankle pumps', 'Move the foot up and down at the ankle.', { quickBoth: true }),
  ex('knee-tightening', 'On your back', 'Knee tightening', 'Tighten the knee, hold for 5 counts, then relax.',
    { kind: 'hold', hold: 5, quickBoth: true, note: 'Leg straight; tighten the front of the thigh so the back of the knee presses down.' }),
  ex('straight-leg-raise', 'On your back', 'Straight leg raise', 'Keep the leg straight. Raise it up, then lower it down.', { band: true }),
  ex('leg-out-side', 'On your back', 'Leg out to the side', 'Keep the leg straight. Take it straight outwards, then bring it back.', { bandAsk: true }),
  ex('side-leg-raise', 'On your side', 'Side leg raise', 'Raise the leg straight up, then lower it down.', { bandAsk: true, turnOver: true }),
  ex('stomach-leg-raise', 'On your stomach', 'Leg raise', 'Raise the leg straight up, then lower it down.', { bandAsk: true }),
  ex('knee-bend', 'On your stomach', 'Knee bend', 'Bend the leg, then make it straight again.'),
  ex('knee-straightening', 'Sitting on the edge of the bed', 'Knee straightening', 'Raise the leg until it is straight, then lower it down.'),
  ex('calf-stretch', 'Standing', 'Calf stretch', 'Stretch the calf with the knee straight.',
    { kind: 'stretch', rounds: 3, quickRounds: 2, hold: 30, note: CALF_NOTE }),
  ex('plantar-stretch', 'Seated', 'Plantar fascia stretch', 'Pull the toes back by hand.',
    { kind: 'stretch', rounds: 2, hold: 20, side: 'foot', note: 'Stop if it brings on the familiar pain under the ball of the foot.' }),
  ex('calf-stretch-bent', 'Standing', 'Bent-knee calf stretch', 'Stretch the calf with the knee bent.',
    { kind: 'stretch', rounds: 3, quickRounds: 2, hold: 30, note: CALF_NOTE, on: false }),
  ex('one-leg-balance', 'Standing', 'One-leg balance', 'Firm floor, cushioned shoes with insoles, one fingertip on a counter, toes long.',
    { kind: 'stretch', rounds: 3, quickRounds: 2, hold: 20, note: 'Stop with forefoot pain.', on: false }),
  // stays last, also when the exercises above are switched on
  ex('calf-foam-rolling', 'Sitting on the floor', 'Calf foam rolling', 'Roll the calf slowly back and forth on the foam roller.',
    { kind: 'stretch', rounds: 1, hold: 60, roll: true }),
];

export const DEFAULT_SETTINGS = {
  goal: 1,
  programmeStart: null,   // set on the device, never in this repository
  speed: 'quick',         // quick | full
  voice: 'brief',         // brief (exercise, band, 3-2-1) | full (every rep and instruction too) | off
  sounds: true, haptics: true,
  reminder: '07:00',
  timing: {          // full session
    pace: 4,         // seconds per rep
    holdRest: 3,     // rest between counted holds
    switchLegs: 5,
    turnOver: 10,
    readySame: 10,   // get ready, same position
    readyChange: 15, // get ready, new position
    band: 10,        // extra when the band goes on or comes off
    sideChange: 5,   // stretches, between sides
  },
  quick: {           // quick session
    pace: 2.5, holdRest: 2, switchLegs: 4, turnOver: 8, readySame: 7, readyChange: 10, band: 8, sideChange: 4,
  },
};

export const PROGRAMME_WEEKS = 12;
export const MILESTONES = [3, 7, 14, 30, 50, 84];

const PAIR = { leg: 'legs', foot: 'feet', arm: 'arms', side: 'sides' };
export const bothSides = e => `Both ${PAIR[e.side]}`;

/** "10 reps each leg, 5-count hold" */
export function dose(e) {
  const each = e.perSide ? ` each ${e.side}` : e.both ? `, both ${PAIR[e.side]} together` : '';
  const sets = e.rounds > 1 ? `${e.rounds} × ` : '';
  if (e.kind === 'stretch') {
    const m = e.hold / 60;
    return `${sets}${Number.isInteger(m) ? `${m} minute${m === 1 ? '' : 's'}` : `${e.hold} seconds`}${each}`;
  }
  const reps = `${sets}${e.reps} rep${e.reps === 1 ? '' : 's'}${each}`;
  return e.kind === 'hold' ? `${reps}, ${e.hold}-count hold` : reps;
}
