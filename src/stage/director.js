// Runs gsap timelines on the stage's own clock. Every timeline is paused for
// gsap and moved by tick(dt), which gives: pause when hidden, no catch-up jump
// after a slow frame, and frame-exact captures.
import gsap from 'gsap';

export class Director {
  channels = new Map();

  /** Start a timeline on a named channel, replacing (and settling) what was there. */
  play(name, build) {
    this.stop(name);
    const tl = gsap.timeline({ paused: true });
    let resolve;
    const done = new Promise((r) => { resolve = r; });
    const ch = { tl, t: 0, resolve };
    this.channels.set(name, ch);
    build(tl);
    tl.time(0, false);
    return done;
  }

  /** Values stay where they are; the promise resolves with 'interrupted'. */
  stop(name) {
    const ch = this.channels.get(name);
    if (!ch) return;
    this.channels.delete(name);
    ch.tl.kill();
    ch.resolve('interrupted');
  }

  busy(name) { return name ? this.channels.has(name) : this.channels.size > 0; }

  tick(dt) {
    for (const [name, ch] of [...this.channels]) {
      if (this.channels.get(name) !== ch) continue; // replaced by a callback
      ch.t += dt;
      const end = ch.tl.duration();
      ch.tl.time(Math.min(ch.t, end), false);
      if (ch.t >= end && this.channels.get(name) === ch) {
        this.channels.delete(name);
        ch.tl.kill();
        ch.resolve('settled');
      }
    }
  }

  clear() { for (const n of [...this.channels.keys()]) this.stop(n); }
}
