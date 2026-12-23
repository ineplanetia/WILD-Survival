export type Cue =
  | 'hover' | 'click' | 'start' | 'swing' | 'wood' | 'stone' | 'pickup' | 'eat'
  | 'build' | 'craft' | 'jump' | 'step' | 'splash' | 'hurt' | 'hit' | 'kill'
  | 'howl' | 'dawn' | 'death' | 'error' | 'heal' | 'scream' | 'whisper'
  | 'bow' | 'fireball' | 'ice' | 'horn' | 'roar' | 'magic' | 'quest';
type Theme = 'menu' | 'day' | 'night' | 'boss' | 'pause';

export type Settings = {
  music: number;
  sound: number;
  muted: boolean;
  sensitivity: number;
  detail: 'low' | 'normal' | 'high';
  touch: boolean;
  scares: boolean;
  playerName: string;
};

export function loadSettings(): Settings {
  const defaults: Settings = { music: 56, sound: 78, muted: false, sensitivity: 100, detail: 'normal',
    touch: navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches, scares: true, playerName: 'Странник' };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('wildfall:settings') || '{}') }; }
  catch { return defaults; }
}

const freq = (n: number) => 440 * 2 ** ((n - 69) / 12);
// Heroic menu melody (D major): uplifting brass/chiptune fanfare with soaring lead.
const MENU_MELODY = [74, 76, 78, 81, 78, 76, 74, 0, 73, 74, 76, 78, 76, 74, 71, 0,
  67, 71, 74, 79, 78, 76, 74, 0, 76, 74, 73, 71, 73, 74, 76, 0,
  78, 81, 86, 85, 83, 81, 78, 0, 76, 78, 81, 86, 83, 81, 79, 0,
  74, 76, 78, 81, 83, 81, 79, 0, 76, 74, 73, 74, 0, 0, 0, 0];
// Night soundtrack: haunting A-minor waltz / adventure theme.
const NIGHT_MELODY = [69, 0, 72, 71, 69, 64, 0, 65, 64, 60, 0, 64, 67, 0, 71, 69, 0, 64,
  65, 0, 69, 68, 67, 64, 0, 62, 64, 65, 0, 69, 67, 0, 0, 0, 0];
const BOSS_SEQ = [50, 50, 62, 50, 55, 50, 57, 56, 50, 50, 62, 50, 60, 59, 57, 55];
const CHORDS = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]];
const NIGHT_CHORDS = [[45, 52, 57, 60], [41, 48, 53, 57], [38, 45, 50, 53], [40, 47, 52, 56]];

// Synthesized locally: main-menu heroic theme, eerie night theme and boss battle track.
// Daytime gameplay intentionally has NO background music — only nature ambience!
class Soundtrack {
  private ctx?: AudioContext;
  private music!: GainNode;
  private sfx!: GainNode;
  private ambience!: GainNode;
  private buffer!: AudioBuffer;
  private settings?: Settings;
  private beat = 0;
  private next = 0;
  private theme: Theme = 'menu';
  fire = false;

  unlock() {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.music = ctx.createGain();
      this.sfx = ctx.createGain();
      this.ambience = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      this.music.connect(limiter); this.sfx.connect(limiter); this.ambience.connect(limiter);
      limiter.connect(ctx.destination);
      this.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      if (this.settings) this.apply(this.settings);
      this.next = ctx.currentTime + 0.1;
      window.setInterval(() => this.schedule(), 80);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  visibility(hidden: boolean) {
    if (!this.ctx) return;
    void (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  apply(settings: Settings) {
    this.settings = settings;
    if (!this.ctx) return;
    const muted = settings.muted;
    this.music.gain.setTargetAtTime(muted ? 0 : settings.music * 0.0105, this.ctx.currentTime, 0.03);
    this.sfx.gain.setTargetAtTime(muted ? 0 : settings.sound * 0.009, this.ctx.currentTime, 0.02);
    this.ambience.gain.setTargetAtTime(muted ? 0 : settings.sound * 0.0045, this.ctx.currentTime, 0.1);
  }

  switch(theme: Theme) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.beat = 0;
    this.next = (this.ctx?.currentTime || 0) + 0.06;
  }

  private tone(hz: number, end: number, duration: number, volume: number,
    type: OscillatorType = 'sine', delay = 0, bus: 'music' | 'sfx' | 'ambience' = 'sfx', attack = 0.009) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, end), t + duration);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(volume, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp).connect(bus === 'music' ? this.music : bus === 'ambience' ? this.ambience : this.sfx);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  private noise(hz: number, duration: number, volume: number, delay = 0, bus: 'sfx' | 'ambience' = 'sfx', filterType: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = hz;
    filter.Q.value = 0.8;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(volume, t + Math.min(0.06, duration * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(amp).connect(bus === 'ambience' ? this.ambience : this.sfx);
    src.start(t, Math.random() * (1 - Math.min(1, duration)));
    src.stop(t + duration);
  }

  private schedule() {
    const ctx = this.ctx!;
    if (ctx.state !== 'running' || this.settings?.muted) return;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime;
    if (this.next > ctx.currentTime + 0.22) return;
    const delay = this.next - ctx.currentTime;
    const b = this.beat++;
    const theme = this.theme;

    if (theme === 'menu' || theme === 'pause') {
      const step = 0.26;
      this.next += step;
      if (this.settings?.music) {
        const chord = CHORDS[Math.floor(b / 8) % 4];
        if (b % 8 === 0) {
          chord.forEach((note, i) => {
            this.tone(freq(note), freq(note) * 1.003, step * 11, 0.08, 'triangle', delay + 0.08 * i, 'music', 0.55);
            this.tone(freq(note + 12), freq(note + 12), step * 10, 0.04, 'sawtooth', delay + 0.08 * i, 'music', 0.8);
          });
        }
        const n = MENU_MELODY[b % MENU_MELODY.length];
        if (n) {
          this.tone(freq(n), freq(n), 0.62, 0.13, 'triangle', delay, 'music', 0.018);
          this.tone(freq(n) * 2, freq(n) * 2, 0.4, 0.025, 'sine', delay, 'music');
        }
        if (b % 2 === 0) this.tone(freq(chord[0] - 12), freq(chord[0] - 12), 0.3, 0.14, 'sine', delay, 'music', 0.02);
      }
      this.nature(true, delay);
      return;
    }

    if (theme === 'night' || theme === 'boss') {
      const step = theme === 'boss' ? 0.21 : 0.52;
      this.next += step;
      if (this.settings?.music) {
        if (theme === 'night') {
          const chord = NIGHT_CHORDS[Math.floor(b / 9) % 4];
          if (b % 9 === 0) chord.forEach((n, i) => this.tone(freq(n), freq(n), step * 10, 0.075, 'sine', delay + i * 0.12, 'music', 0.9));
          const n = NIGHT_MELODY[b % NIGHT_MELODY.length];
          if (n) { this.tone(freq(n), freq(n), 1.5, 0.12, 'triangle', delay, 'music', 0.03); this.tone(freq(n) * 2, freq(n) * 2, 1.2, 0.035, 'sine', delay + 0.04, 'music'); }
          if (b % 4 === 0) this.tone(70, 36, 0.55, 0.2, 'sine', delay, 'music');
        } else {
          const n = BOSS_SEQ[b % BOSS_SEQ.length];
          this.tone(freq(n), freq(n), 0.2, 0.14, 'sawtooth', delay, 'music', 0.01);
          if (b % 2 === 0) this.tone(85, 32, 0.3, 0.34, 'sine', delay, 'music');
          if (b % 4 === 2) this.noise(1400, 0.15, 0.09, delay, 'sfx');
          if (b % 16 === 0) [57, 60, 64, 69].forEach(n2 => this.tone(freq(n2), freq(n2), 1.5, 0.06, 'sawtooth', delay, 'music', 0.2));
        }
      }
      if (theme === 'night' && b % 9 === 3) this.nature(false, delay);
      this.fire && this.crackle(delay);
      return;
    }

    // theme === 'day': NO background music at all! Only nature ambience and sound effects.
    this.next += 0.45;
    this.nature(false, delay);
    this.fire && this.crackle(delay);
  }

  private crackle(delay: number) {
    this.noise(1500 + Math.random() * 1200, 0.05, 0.04, delay + Math.random() * 0.2, 'sfx');
  }

  private nature(menu: boolean, delay: number) {
    this.natureTimer++;
    if (this.natureTimer % 3 === 0) {
      // Soft wind in the pines on the ambience bus (never music).
      this.noise(240 + Math.random() * 140, 1.3, menu ? 0.5 : 0.8, delay, 'ambience', 'lowpass');
    }
    if (!this.fire && !menu && Math.random() < 0.11) {
      const f = 1750 + Math.random() * 850;
      this.tone(f, f * 1.3, 0.13, 0.018, 'sine', delay, 'ambience');
      this.tone(f * 1.2, f * 0.95, 0.18, 0.016, 'sine', delay + 0.14, 'ambience');
    }
  }
  private natureTimer = 0;

  play(cue: Cue) {
    if (!this.ctx || this.settings?.muted || !this.settings?.sound) return;
    const t = this.tone.bind(this);
    const n = this.noise.bind(this);
    const phrase = (notes: number[], spacing: number) => notes.forEach((note, i) =>
      t(freq(note), freq(note), 0.56, 0.14, 'triangle', spacing * i));
    switch (cue) {
      case 'hover': t(520, 630, 0.08, 0.045, 'triangle'); break;
      case 'click': t(360, 195, 0.14, 0.17, 'triangle'); n(820, 0.06, 0.08); break;
      case 'start': phrase([55, 62, 67, 71, 74, 79], 0.08); break;
      case 'swing': n(710, 0.23, 0.23); break;
      case 'wood': t(210 + Math.random() * 25, 74, 0.21, 0.35, 'triangle'); n(1040, 0.16, 0.45); break;
      case 'stone': n(2700, 0.15, 0.27); t(1130, 810, 0.24, 0.12); t(1720, 1530, 0.22, 0.06); break;
      case 'pickup': phrase([76, 83], 0.07); break;
      case 'eat': n(1800, 0.13, 0.19); n(980, 0.18, 0.26, 0.1); t(280, 520, 0.27, 0.095, 'triangle', 0.14); break;
      case 'build': t(125, 48, 0.35, 0.4); n(400, 0.35, 0.4); phrase([62, 69], 0.15); break;
      case 'craft': phrase([67, 71, 74, 79], 0.08); break;
      case 'jump': n(330, 0.3, 0.25); break;
      case 'step': n(280, 0.18, 0.21); n(1040, 0.11, 0.06); break;
      case 'splash': n(1260, 0.44, 0.26); t(280, 610, 0.13, 0.06); break;
      case 'hurt': t(146, 40, 0.27, 0.24, 'sawtooth'); n(380, 0.25, 0.45); break;
      case 'hit': n(690, 0.19, 0.42); t(138, 53, 0.19, 0.42, 'triangle'); break;
      case 'kill': t(270, 43, 0.45, 0.16, 'triangle'); phrase([64, 71], 0.09); break;
      case 'howl': t(236, 490, 1.2, 0.17, 'triangle', 0, 'sfx', 0.58); t(366, 186, 2, 0.14, 'sine', 0.38, 'sfx', 0.38); break;
      case 'dawn': phrase([60, 67, 72, 76, 79, 84], 0.14); break;
      case 'death': phrase([64, 59, 55, 52, 47, 40], 0.23); break;
      case 'error': t(180, 115, 0.17, 0.14, 'triangle'); break;
      case 'heal': phrase([67, 74, 79], 0.075); break;
      case 'whisper': n(520, 1.2, 0.16); t(92, 56, 1.8, 0.17, 'sawtooth', 0, 'sfx', 0.7); break;
      case 'scream': n(2400, 0.62, 0.75); t(1250, 480, 0.62, 0.34, 'sawtooth'); t(960, 310, 0.75, 0.26, 'square', 0.04); break;
      case 'bow': n(1800, 0.12, 0.2); t(380, 190, 0.18, 0.22, 'triangle'); t(1400, 650, 0.26, 0.06, 'sine'); break;
      case 'fireball': n(650, 0.55, 0.5, 0, 'sfx', 'lowpass'); t(220, 45, 0.5, 0.35, 'sawtooth'); phrase([48, 55, 60], 0.06); break;
      case 'ice': phrase([90, 95, 98, 102], 0.045); n(4200, 0.2, 0.2); break;
      case 'horn': t(freq(38), freq(38) * 1.02, 2.4, 0.4, 'sawtooth', 0, 'sfx', 0.35); t(freq(45), freq(45), 2.1, 0.28, 'triangle', 0.2, 'sfx', 0.4); t(freq(38), freq(38), 1.8, 0.3, 'triangle', 1.4, 'sfx', 0.2); break;
      case 'roar': n(310, 1.6, 0.55, 0, 'sfx', 'lowpass'); t(135, 38, 1.8, 0.5, 'sawtooth', 0, 'sfx', 0.2); t(210, 65, 1.4, 0.24, 'square', 0.2); break;
      case 'magic': phrase([79, 86, 90, 95], 0.06); t(1400, 2400, 0.5, 0.06, 'sine'); break;
      case 'quest': phrase([62, 69, 74, 78, 81, 86], 0.11); break;
    }
  }
}

export const audio = new Soundtrack();
