// Keeps the screen on during a session (iOS 18.4 or later for Home Screen apps).
let lock = null, wanted = false;
async function ask() {
  if (!wanted || document.hidden || !navigator.wakeLock || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock.request('screen'); if (!wanted) { lock.release(); lock = null; } } catch { /* asked again later */ }
}
export function keepAwake() { wanted = true; ask(); }
export function letSleep() { wanted = false; lock?.release().catch(() => {}); lock = null; }
export const recheck = ask;
document.addEventListener('visibilitychange', () => { ask(); setTimeout(ask, 800); });
