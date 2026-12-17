// Every sound is synthesized with WebAudio: tiny, license-free, and nothing to download.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Sounds {
  constructor() { this.ctx = null; this.s = null; this.character = 'panda'; this.customBuf = null; this.customKey = ''; this.idleTimer = null; this.quietAt = 0; }

  setSettings(settings) { this.s = settings; }
  setCharacter(character) { this.character = ['gorilla', 'eagle', 'cow', 'seal'].includes(character) ? character : 'panda'; }

  ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'playback' });
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.value = this.s?.sounds?.volume ?? 0.6;
    this.keepAwake(4);
    return this.ctx;
  }

  /** A running AudioContext keeps an audio thread busy even in silence: suspend it once the
   *  last sound is over (sec: how long the sound being started may last). */
  keepAwake(sec) {
    this.quietAt = Math.max(this.quietAt, performance.now() + sec * 1000);
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {}); }, this.quietAt - performance.now() + 500);
  }

  quietNow() {
    const q = this.s?.sounds?.quietHours;
    if (!q?.enabled) return false;
    const m = (t) => { const [h, mi] = String(t).split(':').map(Number); return h * 60 + (mi || 0); };
    const d = new Date(); const now = d.getHours() * 60 + d.getMinutes(); const a = m(q.from), b = m(q.to);
    return a <= b ? now >= a && now < b : now >= a || now < b;
  }

  allowed(event, force) {
    if (force) return true;
    const s = this.s?.sounds;
    if (!s?.enabled || this.quietNow()) return false;
    return !event || s.events?.[event] !== false;
  }

  tone({ f = 440, to, dur = 0.15, type = 'sine', vol = 0.3, at = 0, attack = 0.01, vibrato = 0, vibRate = 8, filter }) {
    const c = this.ctx, t0 = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    if (vibrato) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = vibRate; lg.gain.value = vibrato; l.connect(lg).connect(o.frequency); l.start(t0); l.stop(t0 + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o.connect(g);
    if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; node = g.connect(fl); fl.connect(this.master); }
    else g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  bell(f, at = 0, vol = 0.22, dur = 0.9) {
    this.tone({ f, dur, vol, at, attack: 0.005 });
    this.tone({ f: f * 2.01, dur: dur * 0.6, vol: vol * 0.35, at, attack: 0.005 });
    this.tone({ f: f * 3.02, dur: dur * 0.35, vol: vol * 0.15, at, attack: 0.005 });
  }

  noise({ dur = 0.3, vol = 0.2, at = 0, from = 400, to = 2000, q = 1, type = 'bandpass' }) {
    const c = this.ctx, t0 = c.currentTime + at;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t0); src.stop(t0 + dur);
  }

  async loadCustom(bytes, key) {
    this.ensure();
    if (!bytes) { this.customBuf = null; return; }
    if (key === this.customKey && this.customBuf) return;
    try { this.customBuf = await this.ctx.decodeAudioData(bytes.buffer.slice(0)); this.customKey = key; } catch { this.customBuf = null; }
  }

  playBuffer(buf, rate = 1) {
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    src.connect(this.master); src.start();
    this.keepAwake(buf.duration / rate + 0.5);
  }

  /** name -> one of the synthesized sounds. event gates it against the per-event toggles. */
  play(name, { force = false } = {}) {
    const EVENT = { boop: 'click', giggle: 'click', beat: 'click', roar: 'click', flex: 'click', pound: 'click', screech: 'click', flap: 'click', moo: 'click', clap: 'click', bark: 'click', crack: 'click', fightHit: 'click', shield: 'click', milk: 'click', ko: 'click', squeak: 'pet', purr: 'pet', dizzy: 'dizzy', yawn: 'sleep', snore: 'sleep', taskDone: 'taskDone', error: 'error', approval: 'approval', reminder: 'taskDone' };
    if (!this.allowed(EVENT[name], force)) return;
    this.ensure();
    const g = this.character === 'gorilla', e = this.character === 'eagle', c = this.character === 'cow', se = this.character === 'seal';
    switch (name) {
      case 'boop': this.tone({ f: g ? 290 : e ? 780 : c ? 250 : se ? 660 : 520, to: g ? 430 : e ? 1150 : c ? 340 : se ? 960 : 780, dur: 0.11, vol: 0.28 }); break;
      case 'pop': this.tone({ f: g ? 240 : e ? 500 : c ? 210 : se ? 440 : 320, to: g ? 620 : e ? 1200 : c ? 500 : se ? 1050 : 900, dur: 0.07, vol: 0.25 }); break;
      case 'giggle':
        if (g) [0, 0.11, 0.22].forEach((at, i) => this.tone({ f: 220 + i * 55, to: 300 + i * 70, dur: 0.09, vol: 0.22, at, type: 'triangle' }));
        else if (e) [0, 0.08, 0.16].forEach((at, i) => this.tone({ f: 1180 + i * 160, to: 1520 + i * 120, dur: 0.07, vol: 0.18, at, type: 'sawtooth', filter: 2200 }));
        else if (c) [0, 0.12, 0.24].forEach((at, i) => this.tone({ f: 190 + i * 40, to: 250 + i * 45, dur: 0.1, vol: 0.2, at, type: 'triangle' }));
        else if (se) [0, 0.09, 0.18, 0.27].forEach((at, i) => this.tone({ f: 680 + (i % 2) * 210, to: 880 + (i % 2) * 180, dur: 0.07, vol: 0.19, at, type: 'triangle' }));
        else [0, 0.09, 0.18].forEach((at, i) => this.tone({ f: 720 + i * 170, to: 900 + i * 200, dur: 0.07, vol: 0.2, at, type: 'triangle' }));
        break;
      case 'moo':
        this.tone({ f: 132, to: 108, dur: 0.95, vol: 0.26, type: 'sawtooth', vibrato: 6, vibRate: 14, filter: 420, attack: 0.09 });
        this.tone({ f: 264, to: 214, dur: 0.85, vol: 0.12, at: 0.04, type: 'triangle', filter: 520 });
        break;
      case 'clap':
        [0, 0.14, 0.28, 0.42].forEach(at => this.noise({ dur: 0.06, vol: 0.24, at, from: 700, to: 2200, q: 0.9, type: 'bandpass' }));
        break;
      case 'bark':
        [0, 0.18].forEach((at, i) => this.tone({ f: 420 + i * 60, to: 620 + i * 70, dur: 0.09, vol: 0.22, at, type: 'sawtooth', filter: 1200 }));
        break;
      case 'crack':
        this.tone({ f: 115, to: 34, dur: 0.22, vol: 0.44, attack: 0.002 });
        this.noise({ dur: 0.28, vol: 0.32, from: 1600, to: 5200, q: 0.8, type: 'highpass' });
        [0.05, 0.11, 0.17].forEach((at, i) => this.tone({ f: 2400 - i * 420, to: 900, dur: 0.05, vol: 0.16, at, type: 'square', filter: 3200 }));
        break;
      case 'fightHit':
        this.tone({ f: 175, to: 48, dur: 0.14, vol: 0.38, attack: 0.003 });
        this.noise({ dur: 0.11, vol: 0.24, from: 420, to: 1800, q: 0.9, type: 'bandpass' });
        break;
      case 'shield':
        this.tone({ f: 560, to: 920, dur: 0.13, vol: 0.24, type: 'triangle', attack: 0.002 });
        this.tone({ f: 1120, to: 680, dur: 0.16, vol: 0.14, at: 0.03, type: 'sine' });
        break;
      case 'milk':
        [0, 0.16, 0.32].forEach((at, i) => {
          this.tone({ f: 280 + i * 70, to: 460 + i * 90, dur: 0.12, vol: 0.2, at, type: 'sine' });
          this.noise({ dur: 0.14, vol: 0.14, at, from: 600, to: 1900, q: 1.1, type: 'bandpass' });
        });
        break;
      case 'ko':
        this.tone({ f: 150, to: 32, dur: 0.32, vol: 0.46, attack: 0.003 });
        this.noise({ dur: 0.24, vol: 0.28, from: 320, to: 2200, q: 0.8 });
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ f, dur: 0.14, vol: 0.2, at: 0.14 + i * 0.08, type: 'triangle' }));
        break;
      case 'screech':
        this.tone({ f: 1850, to: 1180, dur: 0.58, vol: 0.2, type: 'sawtooth', vibrato: 45, vibRate: 26, filter: 2600, attack: 0.03 });
        this.tone({ f: 2250, to: 1450, dur: 0.45, vol: 0.14, at: 0.04, type: 'triangle', vibrato: 35, vibRate: 22 });
        break;
      case 'flap':
        this.noise({ dur: 0.16, vol: 0.18, from: 260, to: 720, q: 0.7, type: 'bandpass' });
        break;
      case 'beat': this.tone({ f: 96, to: 44, dur: 0.12, vol: 0.34, type: 'sine', attack: 0.004 }); break;
      case 'roar':
        this.tone({ f: 145, to: 68, dur: 0.85, vol: 0.24, type: 'sawtooth', vibrato: 10, vibRate: 24, filter: 460, attack: 0.06 });
        this.tone({ f: 210, to: 95, dur: 0.72, vol: 0.18, type: 'triangle', vibrato: 12, vibRate: 18, attack: 0.05 });
        this.noise({ dur: 0.75, vol: 0.14, from: 280, to: 950, q: 1.2, type: 'bandpass' });
        break;
      case 'pound':
        this.tone({ f: 128, to: 32, dur: 0.26, vol: 0.42, type: 'sine', attack: 0.003 });
        this.noise({ dur: 0.22, vol: 0.16, from: 180, to: 620, q: 0.9, type: 'lowpass' });
        break;
      case 'flex':
        [260, 330, 415].forEach((f, i) => this.tone({ f, to: f * 1.08, dur: 0.14, vol: 0.18, at: i * 0.08, type: 'triangle' }));
        break;
      case 'squeak':
        if (g) { this.tone({ f: 320, to: 480, dur: 0.11, vol: 0.2, type: 'triangle' }); this.tone({ f: 450, to: 340, dur: 0.12, vol: 0.16, at: 0.1, type: 'triangle' }); }
        else if (e) { this.tone({ f: 1350, to: 1750, dur: 0.1, vol: 0.16, type: 'triangle' }); this.tone({ f: 1650, to: 1200, dur: 0.11, vol: 0.13, at: 0.09, type: 'triangle' }); }
        else { this.tone({ f: 900, to: 1350, dur: 0.1, vol: 0.18 }); this.tone({ f: 1300, to: 1000, dur: 0.12, vol: 0.14, at: 0.1 }); }
        break;
      case 'purr': this.tone({ f: g ? 38 : e ? 62 : 46, dur: 0.9, vol: 0.18, type: 'sawtooth', vibrato: 6, vibRate: g ? 18 : 22, filter: g ? 260 : 380, attack: 0.15 }); break;
      case 'yawn': this.tone({ f: g ? 350 : e ? 760 : 620, to: g ? 140 : e ? 340 : 230, dur: 0.75, vol: 0.18, type: 'triangle', vibrato: 12, vibRate: 6, attack: 0.08 }); break;
      case 'snore': this.noise({ dur: 1.1, vol: 0.06, from: g ? 120 : 180, to: g ? 300 : 420, q: 2, type: 'lowpass' }); break;
      case 'dizzy': this.tone({ f: g ? 620 : e ? 1220 : 980, to: g ? 180 : e ? 420 : 260, dur: 1.0, vol: 0.18, vibrato: 50, vibRate: 11, type: 'triangle' }); break;
      case 'land': this.tone({ f: g ? 105 : e ? 180 : 140, to: g ? 42 : e ? 70 : 55, dur: 0.15, vol: g ? 0.38 : 0.35 }); break;
      case 'whoosh': this.noise({ dur: 0.35, vol: 0.12, from: 600, to: 3000, q: 0.8 }); break;
      case 'munch': [0, 0.16, 0.32].forEach(at => this.noise({ dur: 0.08, vol: 0.12, at, from: 1200, to: 2500, q: 2 })); break;
      case 'approval': this.tone({ f: 520, to: 560, dur: 0.12, vol: 0.2, type: 'triangle' }); this.tone({ f: 620, to: 820, dur: 0.18, vol: 0.2, at: 0.13, type: 'triangle' }); break;
      case 'error': this.tone({ f: 520, dur: 0.18, vol: 0.18, type: 'square', filter: 1200 }); this.tone({ f: 390, dur: 0.32, vol: 0.18, at: 0.2, type: 'square', filter: 1000 }); break;
      case 'reminder': this.bell(NOTE(88), 0); this.bell(NOTE(84), 0.25); this.bell(NOTE(88), 0.5); break;
      case 'taskDone': {
        const mode = this.s?.sounds?.taskDone || 'tada';
        if (mode === 'custom' && this.customBuf) this.playBuffer(this.customBuf);
        else if (mode === 'chime') { this.bell(NOTE(88), 0); this.bell(NOTE(93), 0.18, 0.2, 1.2); }
        else if (mode === 'bell') this.bell(NOTE(84), 0, 0.28, 1.4);
        else { [84, 88, 91].forEach((n, i) => this.tone({ f: NOTE(n), dur: 0.16, vol: 0.2, at: i * 0.09, type: 'triangle' })); this.bell(NOTE(96), 0.28, 0.22, 1.1); }
        break;
      }
      default: break;
    }
  }

  /** Cute "panda speech": one blip per syllable-ish chunk of text. Returns duration in ms. */
  babble(text, { force = false } = {}) {
    if (!this.s?.sounds?.babble && !force) return 0;
    if (!this.allowed(null, force)) return 0;
    this.ensure();
    const pitch = (this.s?.sounds?.babblePitch ?? 1) * (this.character === 'gorilla' ? 0.66 : this.character === 'eagle' ? 1.28 : this.character === 'cow' ? 0.74 : this.character === 'seal' ? 1.14 : 1);
    const chars = [...String(text).toLowerCase()].filter(ch => /[\p{L}\p{N}\s.,!?]/u.test(ch)).slice(0, 90);
    let at = 0;
    for (let i = 0; i < chars.length; i += 2) {
      const ch = chars[i];
      if (/\s/.test(ch)) { at += 0.03; continue; }
      if (/[.!?,]/.test(ch)) { at += 0.12; continue; }
      const code = ch.codePointAt(0);
      const vowel = /[aeıioöuü]/.test(ch);
      const f = (480 + (code % 9) * 38) * pitch * (vowel ? 1.12 : 1);
      this.tone({ f, to: f * (vowel ? 1.18 : 0.92), dur: vowel ? 0.075 : 0.055, vol: 0.13, at, type: 'triangle', attack: 0.006 });
      at += vowel ? 0.085 : 0.065;
    }
    return Math.round(at * 1000);
  }
}
