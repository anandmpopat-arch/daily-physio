// All sound goes through here. Every cue is a short clip packed in audio/sounds.bin, so timing,
// loudness and offline use do not depend on the phone's own speech engine. That engine is only used
// for the names of exercises you add yourself.
//
// iPhone rules this file deals with:
//  - sound may only start after a tap            -> unlock() runs inside the Start tap
//  - the silent switch mutes web sound           -> audio session set to "playback"
//  - the audio engine can stall after a call,
//    Siri or a trip to another app               -> watchdog() restarts it, rebuilds it, then falls
//                                                   back to plain <audio> players

import { state } from './store.js';

let index = {}, pack = null, loading = null;
const buffers = new Map();
let ctx = null, out = null, live = new Set(), timers = new Set();
let players = [], keepAlive = null, mode = 'web', lastTime = -1, stuck = 0;

export const log = []; // what was played and when; read by the test script
export const audioState = () => ({ mode, state: ctx?.state, time: ctx?.currentTime });

export const dur = k => index[k]?.[2] ?? (.4 + k.length * .075);
export const hasClip = k => k in index;

export function load() {
  loading ??= (async () => {
    [index, pack] = await Promise.all([
      fetch('audio/sounds.json').then(r => r.json()),
      fetch('audio/sounds.bin').then(r => r.arrayBuffer()),
    ]);
  })().catch(e => { loading = null; throw e; });
  return loading;
}

const bytes = k => pack.slice(index[k][0], index[k][0] + index[k][1]);

/** Decode ahead of time. An offline context may do this without a tap. */
export async function prepare(keys = Object.keys(index)) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline || !pack) return;
  const dec = new Offline(1, 1, 44100);
  await Promise.all(keys.filter(k => k in index && !buffers.has(k)).map(k =>
    new Promise(done => dec.decodeAudioData(bytes(k), b => { buffers.set(k, b); done(); }, () => done()))));
}

function silence(seconds) {
  const n = 8000 * seconds, v = new DataView(new ArrayBuffer(44 + n));
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
}

function buildContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) { mode = 'element'; return; }
  try { ctx?.close(); } catch { /* already closed */ }
  ctx = new Ctx({ latencyHint: 'playback' });
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = .002; limiter.release.value = .08;
  out = ctx.createGain();
  out.connect(limiter).connect(ctx.destination);
  ctx.resume?.()?.catch(() => {});
  const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(out); s.start();
  lastTime = -1; stuck = 0;
}

/** Must be called directly inside a tap. A fresh engine per session avoids stale ones. */
export function unlock({ speech = false } = {}) {
  mode = 'web';
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
  buildContext();
  const quiet = silence(1);
  if (!players.length) players = [new Audio(), new Audio()];
  for (const p of players) { p.src = quiet; p.play().catch(() => {}); }
  if (!keepAlive) { keepAlive = new Audio(silence(10)); keepAlive.loop = true; }
  keepAlive.play().catch(() => {});
  if (speech && window.speechSynthesis) {
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
  }
}

/** Hand the speaker back to other apps. */
export function release() {
  stopAll();
  keepAlive?.pause();
  const old = ctx; ctx = null;
  setTimeout(() => old?.close?.().catch?.(() => {}), 50);
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* not supported */ }
}

const allowed = k => k[0] === '~' ? state.settings.sounds : state.settings.voice !== 'off';

/** Play clip k after delay seconds; alt is a tone that stands in when the voice is off. */
export function play(k, delay = 0, alt) {
  if (!allowed(k)) { if (alt && k[0] !== '~') play(alt, delay); return; }
  delay = Math.max(0, delay);
  log.push({ at: performance.now() + delay * 1000, k, mode });
  if (log.length > 4000) log.splice(0, 1000);
  if (!(k in index)) { if (k[0] !== '~') speak(k, delay); return; }
  if (mode === 'web' && ctx && buffers.has(k)) {
    const s = ctx.createBufferSource();
    s.buffer = buffers.get(k); s.connect(out);
    s.start(ctx.currentTime + delay);
    live.add(s); s.onended = () => live.delete(s);
    return;
  }
  later(delay, () => {
    const p = players[k[0] === '~' ? 0 : 1];
    if (!p) return;
    p.src = URL.createObjectURL(new Blob([bytes(k)], { type: 'audio/mpeg' }));
    p.onended = () => URL.revokeObjectURL(p.src);
    p.play().catch(() => {});
  });
}

function later(delay, fn) {
  const id = setTimeout(() => { timers.delete(id); fn(); }, delay * 1000);
  timers.add(id);
}

function speak(text, delay) {
  if (!window.speechSynthesis) return;
  later(delay, () => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB'; u.rate = .95;
    speechSynthesis.speak(u);
  });
}

export function stopAll() {
  for (const s of live) { try { s.stop(); } catch { /* not started */ } }
  live.clear();
  for (const t of timers) clearTimeout(t);
  timers.clear();
  for (const p of players) p.pause();
  window.speechSynthesis?.cancel();
}

/** Call about twice a second while a session is running and visible. */
export function watchdog() {
  if (keepAlive?.paused) keepAlive.play().catch(() => {});
  if (mode !== 'web' || !ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (ctx.currentTime !== lastTime) { lastTime = ctx.currentTime; stuck = 0; return; }
  stuck++;
  if (stuck === 4) ctx.suspend().then(() => ctx?.resume()).catch(() => {});
  if (stuck === 8) { buildContext(); stuck = 8; lastTime = ctx?.currentTime; } // keep counting: a new engine may be just as stuck
  if (stuck === 12) mode = 'element';
}

// Vibration: Android has an API; recent iPhones give a small tap when a switch control is toggled.
let toggle = null;
export function haptic(ms = 12, automatic = false) {
  if (!state.settings.haptics) return;
  if (navigator.vibrate) { navigator.vibrate(ms); return; }
  if (automatic) return; // iPhones only allow it as part of a tap
  if (!toggle) {
    toggle = document.createElement('label');
    toggle.setAttribute('aria-hidden', 'true');
    toggle.style.cssText = 'position:fixed;left:-99px;opacity:0;pointer-events:none';
    toggle.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(toggle);
  }
  toggle.click();
}
