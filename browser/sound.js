// Sound: paper, tape, pen and stamp, synthesized live (filtered noise + short grains), no audio files.
// Continuous sounds follow speed (a held page goes quiet, moving it brings the rustle back);
// one-shots get a little random pitch/level so no two are identical. Starts on the first touch; mute is remembered.
const FlatlaySound = (() => {
  let ctx = null, master = null, noise = null, muted = false;
  muted = true;   // off until you turn it on
  try { muted = localStorage.getItem("flatlay.mute") !== "0"; } catch (_) {}
  const voices = {}, VOL = .85;
  const r = (a, b) => a + Math.random() * (b - a);

  function unlock() {
    if (ctx) { if (ctx.state !== "running") ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    // quiet and warm: a gentle overall level and a soft top end, like paper heard across a quiet room
    master = ctx.createGain(); master.gain.value = muted ? 0 : VOL;
    const warm = ctx.createBiquadFilter(); warm.type = "lowpass"; warm.frequency.value = 4800; warm.Q.value = .5;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = .003;
    master.connect(warm); warm.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = .97 * b + .03 * w; d[i] = w * .7 + b * 1.8; }   // white + a little brown
    noise = buf;
  }
  for (const ev of ["pointerdown", "pointerup", "touchend", "keydown"]) addEventListener(ev, unlock, { capture: true, passive: true });

  function src() { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random() * 1.8); return s; }
  // a looping noise voice whose level + colour are steered every frame
  function voice(name, type, q) {
    if (voices[name]) return voices[name];
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src().connect(f); f.connect(g); g.connect(master);
    return (voices[name] = { f, g, level: 0 });
  }
  function steer(name, type, q, level, freq, tc = .04) {
    if (!ctx) return;
    const v = voice(name, type, q), t = ctx.currentTime;
    v.g.gain.setTargetAtTime(level, t, tc); if (freq) v.f.frequency.setTargetAtTime(freq, t, tc);
    v.level = level;
  }
  // a short burst of filtered noise with an envelope
  function burst({ type = "bandpass", freq = 2000, freq2 = null, q = 1, gain = .3, attack = .006, dur = .05, delay = 0 }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (freq2) f.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05);
  }
  function tone({ freq = 110, freq2 = 60, gain = .2, dur = .1, delay = 0 }) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05);
  }
  // crinkle: tiny grains, more of them the faster the paper moves
  let lastGrain = 0;
  function grains(rate, lo, hi, gain) {
    if (!ctx || muted || rate <= 0) return;
    const now = performance.now(), dt = Math.min(50, now - lastGrain); lastGrain = now;
    let n = rate * dt / 1000; while (n > 0) { if (Math.random() < n) burst({ type: "bandpass", freq: r(lo, hi), q: .9, gain: gain * r(.3, 1), attack: .004, dur: r(.012, .03), delay: r(0, .03) }); n -= 1; }
  }

  // paper doesn't whoosh, it crackles: tiny dry clicks as the sheet flexes, clustered, never a steady hiss
  function tick(delay, lo, hi, gain) {
    burst({ type: "bandpass", freq: r(lo, hi), q: r(.7, 1.2), gain: gain * r(.35, 1), attack: .002, dur: r(.008, .022), delay });
  }
  function crackle(n, spread, lo, hi, gain) { if (!ctx || muted) return; for (let i = 0; i < n; i++) tick(Math.pow(Math.random(), 1.4) * spread, lo, hi, gain); }
  let lastFlex = 0;
  function flexTicks(rate, lo, hi, gain) {   // a stream of crackle while paper keeps bending
    if (!ctx || muted || rate <= 0) return;
    const now = performance.now(), dt = Math.min(50, now - lastFlex); lastFlex = now;
    let n = rate * dt / 1000;
    while (n > 0) { if (Math.random() < n) { const c = Math.random() < .35 ? 3 : 1; for (let i = 0; i < c; i++) tick(r(0, .025) + i * r(.004, .01), lo, hi, gain); } n -= 1; }
  }

  const api = {
    unlock,
    _graph: () => ({ ctx, master }),   // for tests: tap the output
    get muted() { return muted; },
    setMuted(m) { muted = m; try { localStorage.setItem("flatlay.mute", m ? "1" : "0"); } catch (_) {} if (master) master.gain.setTargetAtTime(m ? 0 : VOL, ctx.currentTime, .05); },
    // a page moving. speed = how fast it swings (deg/ms), flex = how fast it is bending (deg/ms).
    // Notebook paper is soft and uncoated: a low fibrous brush while it bends, a few dull ticks, never a glossy crackle
    turn(speed, board, flex = 0) {
      const k = Math.min(1, speed / .4), f = Math.min(1, flex / .12);
      if (board) { steer("paper", "lowpass", .5, k * .03, 260 + 200 * k, .06); return; }
      steer("paper", "bandpass", .9, f * .035 + k * k * .01, 650 + 450 * f, .05);   // fibres brushing as the sheet flexes
      flexTicks(3 + f * 26 + k * 6, 1000, 2400, .035);
    },
    // the page edge passing upright: a soft papery flutter
    flip(speed) {
      const k = Math.min(1, speed / .4);
      burst({ freq: r(600, 850), freq2: r(380, 480), q: .8, gain: .018 + k * .02, attack: .025, dur: .14 });
      crackle(1 + Math.round(k * 2), .05, 1100, 2200, .03);
    },
    // a corner being pulled: hand speed in page px per ms
    corner(speed) { const k = Math.min(1, speed / 1.4); steer("paper", "bandpass", .9, k * .03, 700 + 300 * k, .05); flexTicks(k * 30, 1100, 2400, .03); },
    still() { steer("paper", "bandpass", .9, 0, null, .08); },
    // lifting off: the sheet unsticks from the one below
    lift(board) {
      if (board) { burst({ type: "lowpass", freq: 380, gain: .045, attack: .02, dur: .12 }); return; }
      burst({ freq: 900, freq2: 1400, q: .8, gain: .02, attack: .02, dur: .1 }); crackle(2, .06, 1100, 2200, .03);
    },
    // landing: a soft papery pat as it settles; a muffled knock for covers
    land(board, speed = 0) {
      api.still();
      if (board) { tone({ freq: 80, freq2: 52, gain: .1, dur: .18 }); burst({ type: "lowpass", freq: 300, gain: .08, attack: .01, dur: .14 }); return; }
      const k = Math.min(1, speed / .5);
      burst({ type: "lowpass", freq: 650 + k * 250, q: .6, gain: .04 + k * .03, attack: .006, dur: .07 });
      crackle(1 + Math.round(k * 2), .04, 1000, 2000, .025);
    },
    // stickers: a faint tack as it lifts, a whisper as it comes free, a soft pat when pressed
    peel() { burst({ freq: 1900, q: 1.2, gain: .03, attack: .004, dur: .02 }); burst({ freq: 1200, freq2: 2400, q: 1, gain: .03, attack: .03, dur: .16, delay: .01 }); },
    free() { burst({ freq: 1600, freq2: 800, q: .8, gain: .035, attack: .02, dur: .12 }); },
    press() { tone({ freq: r(120, 135), freq2: 80, gain: .07, dur: .09 }); burst({ type: "lowpass", freq: 600, gain: .05, attack: .008, dur: .08 }); },
    tap() { burst({ type: "lowpass", freq: 900, gain: .05, attack: .006, dur: .04 }); },
    // tape: unrolling follows speed (px/ms); a rip on release, longer when yanked
    tape(speed) { const k = Math.min(1, speed / 1.4); steer("tape", "bandpass", 1.6, Math.pow(k, 1.4) * .07, 1300 + 900 * k, .03); grains(k * 60, 1400, 2800, .02); },
    tapeStop() { steer("tape", "bandpass", 1.6, 0, null, .04); },
    rip(yank) {
      api.tapeStop();
      const n = yank ? 6 : 3;
      for (let i = 0; i < n; i++) burst({ freq: r(1400, 2400), freq2: r(600, 1000), q: 1.1, gain: r(.03, .05), attack: .005, dur: r(.03, .06), delay: i * r(.015, .03) });
    },
    // pen: a fine, quiet scratch that follows nib speed (page px/ms)
    pen(speed) { const k = Math.min(1, speed / 1.5); steer("pen", "bandpass", .7, Math.pow(k, 1.2) * .035, 2600 + 1200 * k, .03); grains(k * 20, 2600, 3800, .01); },
    penUp() { steer("pen", "bandpass", .7, 0, null, .04); },
    stamp() { tone({ freq: 100, freq2: 58, gain: .11, dur: .12 }); burst({ type: "lowpass", freq: 380, gain: .08, attack: .01, dur: .1 }); burst({ freq: 1400, freq2: 2200, q: .8, gain: .02, attack: .03, dur: .14, delay: .1 }); },
    ink() { burst({ type: "lowpass", freq: r(320, 420), gain: .06, attack: .01, dur: .06 }); },
    // a sheet of paper or a folder sliding across the desk
    slide() { burst({ freq: 700, freq2: 1500, q: .5, gain: .035, attack: .12, dur: .42 }); },
    pick() { burst({ type: "lowpass", freq: 1200, gain: .035, attack: .006, dur: .035 }); },
  };
  return api;
})();
window.FlatlaySound = FlatlaySound;
