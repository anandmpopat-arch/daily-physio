// Local calendar days as "YYYY-MM-DD" strings, so nothing shifts with time zones.
const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const mondayOf = s => addDays(s, -((parse(s).getDay() + 6) % 7));
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parse(s)) && iso(parse(s)) === s;
export const nice = (s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => parse(s).toLocaleDateString('en-GB', opts);
