import { today, addDays, daysBetween, mondayOf, parse, iso } from './dates.js';
import { MILESTONES, PROGRAMME_WEEKS } from './data.js';

/** Days on which the goal that applied at the time was met. */
export function doneDays(sessions) {
  const days = new Map();
  for (const s of sessions) {
    const d = days.get(s.date) || { n: 0, goal: Infinity };
    d.n++; d.goal = Math.min(d.goal, s.goal || 1);
    days.set(s.date, d);
  }
  return new Set([...days].filter(([, d]) => d.n >= d.goal).map(([k]) => k));
}

/**
 * Streak with one shield per calendar week (Monday to Sunday): the first missed day of a week is
 * forgiven, a second one in the same week ends the streak. Today never counts as missed.
 */
export function streak(sessions, now = today()) {
  const done = doneDays(sessions);
  const shielded = new Set();
  let current = 0, best = 0, usedWeek = null;
  const first = [...done].sort()[0];
  if (first) {
    for (let d = first; d <= now; d = addDays(d, 1)) {
      if (done.has(d)) { current++; best = Math.max(best, current); continue; }
      if (d === now || !current) continue;
      const week = mondayOf(d);
      if (usedWeek !== week) { usedWeek = week; shielded.add(d); } else current = 0;
    }
  }
  return { current, best, total: done.size, done, shielded, doneToday: done.has(now), shieldReady: usedWeek !== mondayOf(now) };
}

export const earned = total => MILESTONES.filter(m => total >= m);

/** Where we are in the 12 weeks. */
export function journey(start, now = today()) {
  if (!start) return null;
  const length = PROGRAMME_WEEKS * 7;
  const day = daysBetween(start, now);
  return {
    review: addDays(start, length - 1),
    week: Math.min(PROGRAMME_WEEKS, Math.max(1, Math.floor(day / 7) + 1)),
    fraction: Math.min(1, Math.max(0, (day + 1) / length)),
    state: day < 0 ? 'before' : day >= length ? 'after' : 'during',
    daysToReview: length - 1 - day,
  };
}

export function monthGrid(year, month) {
  const first = new Date(year, month, 1, 12);
  const lead = (first.getDay() + 6) % 7;
  const n = new Date(year, month + 1, 0).getDate();
  return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => iso(new Date(year, month, i + 1, 12)))];
}
export { parse };
