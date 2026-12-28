// Line-figure diagrams, one consistent style, drawn from joints and angles so limbs keep their length.
// Each is drawn with one leg nearest the viewer ("native" side). The other leg is the mirror image,
// which is also what you would really see. The moving leg is always the accent colour.

const W = 320, H = 200;
const r = n => Math.round(n * 10) / 10;
const at = (o, len, deg) => [o[0] + len * Math.cos(deg * Math.PI / 180), o[1] - len * Math.sin(deg * Math.PI / 180)];
const line = (...pts) => 'M' + pts.map(p => `${r(p[0])} ${r(p[1])}`).join('L');
const mix = (a, b, p) => a + (b - a) * p;
const P = (cls, d) => `<path class="${cls}" d="${d}"/>`;
const dot = (c, rad, cls) => `<circle class="${cls}" cx="${r(c[0])}" cy="${r(c[1])}" r="${rad}"/>`;

/** Middle joint of a two-part limb from a to b; bend = +1 or -1 picks the side it bends to. */
function joint(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - .01);
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy);
  return [a[0] + ux * k - uy * h * bend, a[1] + uy * k + ux * h * bend];
}

/** Curved arrow round centre c, from angle a to angle b. */
function arc(c, rad, a, b, both) {
  const s = at(c, rad, a), e = at(c, rad, b), sweep = b > a ? 0 : 1, turn = b > a ? 1 : -1;
  const head = (p, ang, dir) => line(at(p, 9, ang - 90 * dir + 28), p, at(p, 9, ang - 90 * dir - 28));
  return P('d-arrow', `M${r(s[0])} ${r(s[1])}A${rad} ${rad} 0 0 ${sweep} ${r(e[0])} ${r(e[1])}`)
    + P('d-arrow', head(e, b, turn)) + (both ? P('d-arrow', head(s, a, -turn)) : '');
}
function arrow(a, b) {
  const deg = Math.atan2(a[1] - b[1], b[0] - a[0]) * 180 / Math.PI;
  return P('d-arrow', line(a, b)) + P('d-arrow', line(at(b, 9, deg + 152), b, at(b, 9, deg - 152)));
}

const bed = (y = 149) => `<rect class="d-bed" x="8" y="${y}" width="304" height="18" rx="7"/>`;
const floor = `<path class="d-floor" d="M14 178H306"/>`;
const eyesFront = (c, up) => { // face towards the viewer; up = direction of the top of the head
  const e = at(c, 3, up);
  return dot(at(e, 4.5, up + 90), 1.7, 'd-eye') + dot(at(e, 4.5, up - 90), 1.7, 'd-eye')
    + P('d-mouth', `M${line(at(at(c, 6.5, up + 180), 3.5, up + 90)).slice(1)}Q${line(at(c, 9.5, up + 180)).slice(1)} ${line(at(at(c, 6.5, up + 180), 3.5, up - 90)).slice(1)}`);
};
const headSide = (c, rad, nose) => dot(c, rad, 'd-head') + P('d-nose', line(at(c, rad - 1, nose - 14), at(c, rad + 5, nose - 2), at(c, rad - 1, nose + 12)));

// ---- lying on the back, seen from the side ----
const HIP = [140, 142];
const backBody = bed() + headSide([37, 133], 14, 78) + P('d-body', line([57, 141], HIP))
  + P('d-case', line([68, 139], [94, 144], [121, 141])) + P('d-arm', line([68, 139], [94, 144], [121, 141]));
const backLeg = a => { const k = at(HIP, 64, a), n = at(HIP, 128, a); return line(HIP, k, n, at(n, 23, a + 82)); };

// ---- lying on the stomach, seen from the side ----
const stomachBody = bed() + headSide([36, 128], 14, 215) + P('d-body', line([60, 139], HIP))
  + P('d-arm', line([66, 139], [44, 145], [16, 145]));
const stomachLeg = (hip, knee, foot) => { const k = at(HIP, 64, hip), n = at(k, 64, hip + knee); return line(HIP, k, n, at(n, 22, hip + knee - foot)); };

// ---- magnifier ----
let uid = 0;
const lens = (c, rad, from, inner) => {
  const id = `lens${++uid}`;
  return `<path class="d-lead" d="${line(from, at(c, rad, Math.atan2(c[1] - from[1], from[0] - c[0]) * 180 / Math.PI))}"/>`
    + `<clipPath id="${id}"><circle cx="${c[0]}" cy="${c[1]}" r="${rad}"/></clipPath>`
    + `<circle class="d-lens" cx="${c[0]}" cy="${c[1]}" r="${rad}"/><g clip-path="url(#${id})">${inner}</g>`
    + `<circle class="d-rim" cx="${c[0]}" cy="${c[1]}" r="${rad}"/>`;
};

// ---- standing at a wall ----
const L = 42;
function wallPose({ heel, toeF, hip, torso, hand }) {
  const s = at(hip, 47, 90 - torso), h = at(hip, 69, 90 - torso - 2);
  const foot = a => line([a[0] - 5, a[1] + 5], [a[0] + 17, a[1] + 5]);
  const kf = joint(hip, toeF, L, L, -1), kb = joint(hip, heel, L, L, -1), el = joint(s, hand, 37, 37, 1);
  return { s, h, kb, kf, front: line(hip, kf, toeF), frontFoot: foot(toeF), back: line(hip, kb, heel), backFoot: foot(heel), torso: line(hip, s), arm: line(s, el, hand) };
}
const wall = x => `<rect class="d-bed" x="${x}" y="8" width="14" height="170" rx="4"/>`;
function wallDiagram(from, to, wx, labels) {
  const pose = p => wallPose({ ...from, hip: at(from.heel, mix(from.leg, to.leg, p), mix(from.lean, to.lean, p)), torso: mix(from.torso, to.torso, p) });
  const end = pose(1);
  return {
    native: 'R',
    still: () => floor + wall(wx),
    parts: p => {
      const q = pose(p);
      return [['d-far', q.front], ['d-far', q.frontFoot], ['d-body', q.torso], ['d-arm', q.arm], ['d-move', q.back], ['d-move', q.backFoot]];
    },
    head: p => pose(p).h, headR: 12, nose: -4,
    over: () => labels.knee(end) + arrow([from.heel[0] - 5, 146], [from.heel[0] - 5, 164]),
    labels: labels.text(end),
  };
}

const D = {
  'ankle-pumps': (() => {
    const c = [232, 62], rad = 55, ank = [236, 92];
    const foot = p => mix(112, 42, p);
    const big = p => line([150, 92], ank, at(ank, 46, foot(p)));
    const ankle = at(HIP, 128, 0);
    return {
      native: 'R',
      still: () => backBody + P('d-far', backLeg(0)),
      parts: p => [['d-move', line(HIP, ankle, at(ankle, 23, foot(p)))]],
      after: p => lens(c, rad, [ankle[0], 118], P('d-ghost d-big', line(ank, at(ank, 46, foot(0)))) + P('d-ghost d-big', line(ank, at(ank, 46, foot(1)))) + `<path class="d-move d-big" data-big d="${big(p)}"/>`)
        + arc(ank, 66, 104, 52, true),
      big,
    };
  })(),

  'knee-tightening': (() => {
    // close-up of the knee: the front of the thigh firms up and the gap behind the knee closes
    const c = [222, 66], rad = 58;
    const leg = p => { const y = mix(72, 84, p); return `M130 84Q184 ${r(y - 1)} 222 ${r(y)}Q260 ${r(y - 1)} 310 86`; };
    const thigh = p => `M150 ${r(mix(80, 78, p))}Q176 ${r(mix(77, 58, p))} 200 ${r(mix(76, 80, p))}`;
    return {
      native: 'R',
      still: () => backBody + P('d-far', backLeg(0)),
      parts: () => [['d-move', backLeg(0)]],
      after: p => lens(c, rad, [206, 134],
        `<rect class="d-bed" x="150" y="98" width="150" height="40"/><path class="d-move d-huge" data-big d="${leg(p)}"/><path class="d-move d-huge" data-hand d="${thigh(p)}"/>`)
        + arrow([228, 24], [228, 52]),
      big: leg, hand: thigh,
      labels: [{ x: 156, y: 36, t: 'Thigh tightens', a: 'end' }, { x: 156, y: 62, t: 'Back of knee', a: 'end' }, { x: 156, y: 77, t: 'presses down', a: 'end' }],
    };
  })(),

  'straight-leg-raise': {
    native: 'R',
    still: () => backBody + P('d-far', backLeg(0)),
    ghost: () => P('d-ghost', backLeg(45)),
    parts: p => [['d-move', backLeg(mix(0, 45, p))]],
    over: () => arc(HIP, 150, 12, 36),
  },

  'leg-out-side': (() => {
    const hip = [142, 88], leg = a => { const n = at(hip, 126, a); return line(hip, at(hip, 63, a), n, at(n, 13, a - 50)); };
    return {
      native: 'R',
      still: () => `<rect class="d-bed" x="8" y="14" width="304" height="172" rx="14"/>`
        + P('d-arm', line([68, 54], [98, 44], [128, 42])) + P('d-arm', line([68, 94], [96, 106], [122, 112]))
        + P('d-body', line([68, 54], [68, 94])) + P('d-body', line([58, 74], [142, 74])) + P('d-body', line([142, 62], [142, 87]))
        + dot([38, 74], 15, 'd-head') + eyesFront([38, 74], 180)
        + P('d-far', line([142, 62], [205, 60], [268, 58], at([268, 58], 13, 50))),
      ghost: () => P('d-ghost', leg(-34)),
      parts: p => [['d-move', leg(mix(0, -34, p))]],
      over: () => arc(hip, 148, -8, -27),
      labels: [{ x: 300, y: 34, t: 'Seen from above', a: 'end' }],
    };
  })(),

  'side-leg-raise': (() => {
    const hip = [148, 121], leg = a => { const n = at(hip, 126, a); return line(hip, at(hip, 63, a), n, at(n, 9, a - 40)); };
    return {
      native: 'L',
      still: () => bed(158) + P('d-arm', line([72, 146], [42, 151], [14, 150]))
        + P('d-far', line([148, 146], [211, 150], [274, 151], [283, 146]))
        + P('d-body', line([74, 110], [72, 146])) + P('d-body', line([62, 128], [148, 133])) + P('d-body', line([148, 121], [148, 146]))
        + dot([42, 126], 15, 'd-head') + eyesFront([42, 126], 180)
        + P('d-arm', line([74, 110], [106, 107], [136, 113])),
      ghost: () => P('d-ghost', leg(31)),
      parts: p => [['d-move', leg(mix(-6, 31, p))]],
      over: () => arc(hip, 148, 4, 24),
    };
  })(),

  'stomach-leg-raise': {
    native: 'L',
    still: () => stomachBody + P('d-far', stomachLeg(0, 0, 14)),
    ghost: () => P('d-ghost', stomachLeg(23, 0, 14)),
    parts: p => [['d-move', stomachLeg(mix(0, 23, p), 0, 14)]],
    over: () => arc(HIP, 162, 6, 19),
  },

  'knee-bend': {
    native: 'L',
    still: () => stomachBody + P('d-far', stomachLeg(0, 0, 14)),
    ghost: () => P('d-ghost', stomachLeg(0, 100, 74)),
    parts: p => [['d-move', stomachLeg(0, mix(0, 100, p), mix(14, 74, p))]],
    over: () => arc(at(HIP, 64, 0), 86, 14, 66),
  },

  'knee-straightening': (() => {
    const hip = [112, 98], knee = [178, 98];
    const leg = a => { const n = at(knee, 62, a); return line(hip, knee, n, at(n, 22, a + 88)); };
    return {
      native: 'R',
      still: () => floor + `<rect class="d-bed" x="14" y="107" width="146" height="30" rx="7"/><path class="d-floor" d="M28 137V178M146 137V178"/>`
        + P('d-far', leg(-88)) + P('d-body', line(hip, [106, 48])) + headSide([108, 26], 14, 0)
        + P('d-arm', line([106, 54], [88, 76], [82, 101])),
      ghost: () => P('d-ghost', leg(0)),
      parts: p => [['d-move', leg(mix(-88, 0, p))]],
      over: () => arc(knee, 82, -68, -16),
    };
  })(),

  'calf-stretch': wallDiagram(
    { heel: [104, 168], toeF: [170, 168], leg: 83.995, lean: 64, torso: 13, hand: [226, 58] },
    { leg: 83.995, lean: 53, torso: 17 }, 232,
    {
      knee: q => P('d-lead', line([88, 112], [q.kb[0] - 9, q.kb[1] - 3])),
      text: () => [{ x: 86, y: 108, t: 'Knee', a: 'end' }, { x: 86, y: 123, t: 'straight', a: 'end' }, { x: 86, y: 160, t: 'Heel', a: 'end' }, { x: 86, y: 175, t: 'down', a: 'end' }],
    }),

  'calf-stretch-bent': wallDiagram(
    { heel: [116, 168], toeF: [172, 168], leg: 78, lean: 79, torso: 10, hand: [206, 64] },
    { leg: 65, lean: 76, torso: 14 }, 212,
    {
      knee: q => P('d-lead', line([98, 112], [q.kb[0] - 10, q.kb[1] - 4])),
      text: () => [{ x: 96, y: 108, t: 'Knee', a: 'end' }, { x: 96, y: 123, t: 'bent', a: 'end' }, { x: 96, y: 160, t: 'Heel', a: 'end' }, { x: 96, y: 175, t: 'down', a: 'end' }],
    }),

  'plantar-stretch': (() => {
    const c = [222, 98], rad = 84;
    const base = [238, 134];
    const toes = p => line(base, at(base, 30, mix(0, 58, p)));
    const hand = p => {
      const a = mix(0, 58, p), tip = at(base, 34, a);
      const over = at(tip, 15, a + 90), under = at(at(tip, 13, a - 90), 10, a + 180), front = at(tip, 15, a);
      const wrist = at(tip, 34, a + 78);
      return `M${r(wrist[0] + 14)} ${r(wrist[1] - 60)}L${r(wrist[0])} ${r(wrist[1])}L${r(over[0])} ${r(over[1])}Q${r(front[0])} ${r(front[1])} ${r(under[0])} ${r(under[1])}`;
    };
    return {
      native: 'R',
      still: () => floor + `<rect class="d-bed" x="22" y="131" width="66" height="10" rx="4"/><path class="d-floor" d="M30 141V178M80 141V178"/>`
        + P('d-far', line([58, 122], [102, 122], [102, 168], [118, 172]))
        + P('d-body', line([58, 122], [54, 76])) + headSide([58, 56], 12, -6),
      parts: () => [['d-move', line([58, 122], [92, 100], [122, 116], [131, 103])], ['d-arm', line([55, 82], [92, 80], [130, 100])]],
      after: p => lens(c, rad, [136, 104],
        `<g transform="translate(-14 0)"><path class="d-foot" d="M178 0L178 92Q176 112 172 122Q168 142 188 143L234 143Q246 143 246 133Q244 122 232 116Q212 106 208 90L208 0Z"/>`
        + `<path class="d-ghost d-toe" d="${toes(1)}"/><path class="d-move d-toe" data-big d="${toes(p)}"/><path class="d-hand" data-hand d="${hand(p)}"/></g>`)
        + arc([base[0] - 14, base[1]], 64, 6, 40),
      big: toes, hand,
      labels: [{ x: 8, y: 22, t: 'Hand pulls the', a: 'start' }, { x: 8, y: 37, t: 'toes back', a: 'start' }],
    };
  })(),

  'calf-foam-rolling': (() => {
    // the roller rolls along the floor, so the body on top of it travels twice as far as the roller
    const R = 16, handOn = [52, 173];
    const pose = p => {
      const s = mix(-20, 20, p), hip = [116 + s, 150], roller = [216 + s / 2, 178 - R];
      const a = Math.atan2(hip[1] - (roller[1] - R - 5.5), roller[0] - hip[0]) * 180 / Math.PI;
      const ankle = at(hip, 128, a), shoulder = at(hip, 56, 108);
      return { hip, roller, spin: -s / 2 / R * 180 / Math.PI, shoulder, head: at(hip, 80, 106), ankle, toes: at(ankle, 23, a + 80), elbow: joint(shoulder, handOn, 50, 50, -1), foot: [176, 173] };
    };
    const circle = (c, rad) => `M${r(c[0] - rad)} ${r(c[1])}A${rad} ${rad} 0 1 1 ${r(c[0] + rad)} ${r(c[1])}A${rad} ${rad} 0 1 1 ${r(c[0] - rad)} ${r(c[1])}Z`;
    return {
      native: 'R',
      still: () => floor,
      parts: p => {
        const q = pose(p), spoke = d => line(at(q.roller, 10, q.spin + d), at(q.roller, 10, q.spin + d + 180));
        return [['d-far', line(q.hip, joint(q.hip, q.foot, 60, 60, -1), q.foot, [q.foot[0] + 18, q.foot[1]])],
          ['d-roller', circle(q.roller, R)], ['d-spoke', spoke(20)], ['d-spoke', spoke(110)],
          ['d-body', line(q.hip, q.shoulder)], ['d-arm', line(q.shoulder, q.elbow, handOn)], ['d-move', line(q.hip, q.ankle, q.toes)]];
      },
      head: p => pose(p).head, headR: 13, nose: -4,
      over: () => arrow([222, 96], [196, 96]) + arrow([222, 96], [250, 96]),
      labels: [{ x: 216, y: 195, t: 'Roller under the calf', a: 'middle' }],
    };
  })(),

  'one-leg-balance': (() => {
    const hip = [136, 88], ank = [136, 168];
    const lift = p => { const k = at(hip, 41, mix(-88, -72, p)), n = at(k, 41, mix(-92, -140, p)); return line(hip, k, n, at(n, 16, mix(-4, -52, p))); };
    return {
      native: 'R',
      still: () => floor + `<rect class="d-bed" x="204" y="92" width="74" height="86" rx="5"/>`
        + P('d-body', line(hip, [136, 42])) + headSide([138, 22], 12, 0),
      parts: p => [['d-far', lift(p)], ['d-move', line(hip, ank)], ['d-move', line([131, 173], [153, 173])], ['d-arm', line([136, 48], [164, 78], [202, 86])], ['d-finger', line([202, 86], [208, 89])]],
      over: () => '',
      labels: [{ x: 212, y: 74, t: 'One fingertip', a: 'start' }, { x: 116, y: 116, t: 'Stand on', a: 'end' }, { x: 116, y: 131, t: 'this leg', a: 'end' }],
    };
  })(),
};

export const hasDiagram = id => id in D;

const mirrorAnchor = { start: 'end', end: 'start', middle: 'middle' };

function draw(id, side, p, ghost) {
  const d = D[id], flip = (side || 'R') !== d.native;
  const head = d.head ? `<g data-head transform="translate(${d.head(p).map(r).join(' ')})">${headSide([0, 0], d.headR, d.nose)}</g>` : '';
  const labels = (d.labels || []).map(l => `<text class="d-label" x="${flip ? W - l.x : l.x}" y="${l.y}" text-anchor="${flip ? mirrorAnchor[l.a] : l.a}">${l.t}</text>`).join('');
  return `<g${flip ? ` transform="translate(${W} 0) scale(-1 1)"` : ''}>${d.still()}${ghost && d.ghost ? d.ghost() : ''}`
    + d.parts(p).map(([cls, path]) => `<path data-part class="${cls}" d="${path}"/>`).join('') + head
    + (d.after ? d.after(p) : '') + (d.over ? d.over() : '') + `</g>${labels}`;
}

/** Static picture. */
export function still(ex, { side = 'R', p = 0, ghost = true } = {}) {
  if (!hasDiagram(ex.id)) return '';
  return `<svg class="diagram" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ex.name.replace(/"/g, '')} diagram">${draw(ex.id, side, p, ghost)}</svg>`;
}

/** Animated picture: call set(p) with p from 0 (start position) to 1 (end position). */
export function mount(el, ex, side = 'R') {
  if (!hasDiagram(ex.id)) { el.innerHTML = ''; return { set() {} }; }
  el.innerHTML = still(ex, { side });
  const d = D[ex.id];
  const parts = [...el.querySelectorAll('[data-part]')];
  const big = el.querySelector('[data-big]'), hand = el.querySelector('[data-hand]'), head = el.querySelector('[data-head]');
  let last = -1;
  const set = p => {
    if (Math.abs(p - last) < .002) return;
    last = p;
    d.parts(p).forEach(([, path], i) => parts[i].setAttribute('d', path));
    big?.setAttribute('d', d.big(p));
    hand?.setAttribute('d', d.hand(p));
    head?.setAttribute('transform', `translate(${d.head(p).map(r).join(' ')})`);
  };
  set(0);
  return { set };
}
export const IDS = Object.keys(D);
