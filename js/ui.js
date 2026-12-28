import { dose } from './data.js';

export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const paths = {
  home: '<path d="M3 11 12 4l9 7v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  chart: '<path d="M4 5h16v15H4zM4 10h16M9 3v4M15 3v4M8 15l3 2 5-4"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.3"/><circle cx="9" cy="17" r="2.3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M19 6v12L9 12zM6 6v12"/>', skip: '<path d="M5 6v12l10-6zM18 6v12"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>', play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>',
  check: '<path d="M5 12.5 10 17 19 7"/>', up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', alert: '<path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/>',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${paths[n]}</svg>`;

export const flame = lit => `<svg class="flame${lit ? '' : ' out'}" viewBox="0 0 58 68" aria-hidden="true"><defs><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a2c"/><stop offset="1" stop-color="#ff9a3c"/></linearGradient></defs>
<path fill="url(#fl)" d="M31 2c3 11 21 19 21 39a23 23 0 0 1-46 0c0-10 6-15 8-22 4 3 6 6 7 10 6-7 9-16 10-27z"/><path fill="#ffe08a" d="M30 33c2 6 9 9 9 18a10 10 0 0 1-20 0c0-7 8-9 11-18z"/></svg>`;

const C = 2 * Math.PI * 54;
export const ring = (fraction, inside, cls = '') => `<div class="ring ${cls}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="54"/><circle class="fg" cx="60" cy="60" r="54" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - fraction)}"${fraction <= 0 ? ' opacity="0"' : ''}/></svg>${inside}</div>`;
export function setRing(el, fraction) {
  const c = $('.fg', el);
  c.setAttribute('stroke-dashoffset', C * (1 - fraction));
  c.setAttribute('opacity', fraction <= 0 ? 0 : 1);
}

export const bandTag = e => e.band ? '<span class="tag band">BAND</span>' : e.bandAsk ? '<span class="tag ask">Band? Ask physio</span>' : '';
export const note = t => t ? `<div class="amber">${icon('alert')}<div>${esc(t)}</div></div>` : '';
export const mins = s => `${Math.max(1, Math.round(s / 60))} min`;
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const exLine = (e, i) => `<span class="n num">${i + 1}</span><span class="grow"><span class="name">${esc(e.name)}</span><br><span class="soft small">${esc(dose(e))}</span></span>${bandTag(e)}`;

const box = document.getElementById('toast');
let hide;
export function toast(text, ms = 3200) {
  const sheet = document.getElementById('sheet');
  (sheet.open ? sheet : document.body).append(box);
  box.textContent = text;
  box.classList.add('show');
  clearTimeout(hide);
  hide = setTimeout(() => box.classList.remove('show'), ms);
}

export const PAIN_QUESTION = 'Pain under the ball of the foot today, 0 to 10?';
export const painPad = value => `<div class="pain" role="group" aria-label="${PAIN_QUESTION}">${Array.from({ length: 11 }, (_, i) => `<button data-pain="${i}" aria-pressed="${value === i}">${i}</button>`).join('')}</div><div class="ends"><span>0 = no pain</span><span>10 = worst pain</span></div>`;
