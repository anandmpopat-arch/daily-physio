// Walks along the timeline from plan.js. Driven by the clock only: no step ever waits for a tap or for a sound.
import { compile } from './plan.js';
import * as audio from './audio.js';

const FROZEN = 3; // a gap this long (seconds) means the phone was locked or the app was put away

export class Player {
  constructor({ exercises, timing, from = 0, log = {}, onStep, onFinish }) {
    Object.assign(this, { exercises, timing, log, onStep, onFinish });
    this.full = compile(exercises, timing, audio.dur).total;
    this.band = false; this.position = null;
    this.playing = false; this.finished = false; this.activeSeconds = 0;
    this.build({ from, first: true });
  }

  build(opts) {
    this.steps = compile(this.exercises, this.timing, audio.dur, opts);
    this.pos = 0; this.i = 0; this.cue = 0;
    this.cues = this.steps.flatMap(s => s.cues.map(c => ({ ...c, at: s.at + c.t })));
  }

  get step() { return this.steps[this.i]; }
  get t() { return Math.max(0, this.pos - this.step.at); }
  get left() { return Math.max(0, this.steps.total - this.pos); }
  get progress() { return Math.min(1, Math.max(0, 1 - this.left / this.full)); }

  start() {
    this.playing = true; this.last = performance.now(); this.beat = 0;
    this.timer = setInterval(() => this.tick(), 80);
    this.enter();
    this.tick();
  }

  stop() { this.playing = false; clearInterval(this.timer); audio.stopAll(); }

  enter() {
    const s = this.step;
    if (s.type === 'ready') { this.position = s.ex.position; this.band = s.ex.band; }
    if (s.type === 'bandoff') this.band = false;
    this.onStep?.(s);
  }

  tick() {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (!this.playing || this.finished) return;
    if (!document.hidden && (this.beat += dt) > .5) { this.beat = 0; audio.watchdog(); }

    if (dt > FROZEN) this.rewind(this.step.at);
    else { this.pos += dt; this.activeSeconds += dt; }

    while (this.pos >= this.step.at + this.step.dur) {
      const was = this.step;
      if (this.i + 1 >= this.steps.length) { if (was.ex) this.mark(was.i, 'done'); return this.finish(); }
      this.i++;
      if (this.step.i !== was.i) this.mark(was.i, 'done');
      this.enter();
    }
    // when the page is in the background timers slow down to about one a second, so look further ahead
    const ahead = document.hidden ? 1.7 : .3;
    while (this.cue < this.cues.length && this.cues[this.cue].at < this.pos + ahead) {
      const c = this.cues[this.cue++];
      if (c.at > this.pos - 1) audio.play(c.k, c.at - this.pos, c.alt);
    }
  }

  rewind(at) {
    audio.stopAll();
    this.pos = at;
    this.cue = this.cues.findIndex(c => c.at >= at - .001);
    if (this.cue < 0) this.cue = this.cues.length;
  }

  mark(i, what) { const e = this.exercises[i]; if (e && !this.log[e.id]) this.log[e.id] = what; }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    audio.stopAll();
  }

  resume() {
    if (this.playing) return;
    // pick up from the last cue, so the current rep number or count is heard again
    const past = this.cues.filter(c => c.at <= this.pos + .05).pop();
    this.rewind(past && this.pos - past.at < 5 ? Math.max(past.at, this.step.at) : this.pos);
    this.playing = true; this.last = performance.now();
  }

  toggle() { this.playing ? this.pause() : this.resume(); }

  jump(to) {
    audio.stopAll();
    if (to >= this.exercises.length && !this.band) return this.finish();
    this.build({ from: Math.max(0, to), band: this.band, position: this.position, first: false });
    this.playing = true; this.last = performance.now();
    this.enter();
  }

  skip(hurt = false) {
    const s = this.step;
    if (s.i >= this.exercises.length) return this.finish();
    // skipping during "take the band off" moves past the exercise that was coming next
    this.log[s.ex.id] = hurt ? 'hurt' : 'skipped';
    this.jump(s.i + 1);
  }

  back() {
    const s = this.step;
    const begun = this.steps.findIndex(x => x.i === s.i);
    const justStarted = this.pos - this.steps[begun].at < 5;
    const to = Math.max(0, Math.min(s.i, this.exercises.length) - (justStarted || s.i >= this.exercises.length ? 1 : 0));
    delete this.log[this.exercises[to].id];
    this.jump(to);
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.playing = false;
    clearInterval(this.timer);
    this.pos = this.steps.total;
    this.onFinish?.();
  }
}
