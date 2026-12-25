/**
 * Web Audio API procedural sound effects for historical village simulator.
 * No external sound files needed; pure synthesized audio.
 */

class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled: boolean = true;

  // Música de fundo + ambiente (Fase 4): drone grave, melodia
  // pentatônica gerada, vento e pássaros de dia (coruja à noite).
  private ambienceStarted = false;
  private gameHour = 12;
  private musicTimer: number | null = null;
  private musicTick = 0;
  private melodyIndex = 2;
  private windNodes: {
    source: AudioBufferSourceNode;
    gain: GainNode;
    lfo: OscillatorNode;
  } | null = null;
  private droneNodes: { oscs: OscillatorNode[]; gain: GainNode } | null = null;
  // Estalo da fogueira (atmosfera): chiado grave de brasa em loop +
  // estalinhos aleatórios agendados no tick. Só soa com a fogueira
  // acesa; o volume sobe um pouco à noite, quando o resto cala.
  private campfireLit = false;
  private noiseBuffer: AudioBuffer | null = null;
  private crackleNodes: { source: AudioBufferSourceNode; gain: GainNode } | null =
    null;

  constructor() {
    // AudioContext will be initialized on first user interaction
  }

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
    // Desligar o som para a música e o vento; ligar de novo retoma
    // o ambiente se ele já tinha começado.
    if (!val) this.stopNodes();
    else if (this.ambienceStarted) this.startNodes();
  }

  /** A hora do jogo (para os pássaros cantarem só de dia). */
  public setGameHour(hour: number) {
    this.gameHour = hour;
  }

  /** A fogueira está acesa? Controla o estalo de brasa no ambiente. */
  public setCampfireLit(lit: boolean) {
    this.campfireLit = lit;
    if (this.crackleNodes && this.ctx) {
      const target = lit ? this.crackleLevel() : 0;
      this.crackleNodes.gain.gain.setTargetAtTime(
        target,
        this.ctx.currentTime,
        0.8
      );
    }
  }

  /** Nível do chiado da brasa: discreto de dia, um pouco mais à noite. */
  private crackleLevel(): number {
    const isNight = this.gameHour >= 19.5 || this.gameHour < 5.5;
    return isNight ? 0.02 : 0.011;
  }

  /** Começa a música de fundo e os sons ambiente (vento, pássaros). */
  public startAmbience() {
    if (this.ambienceStarted) return;
    this.ambienceStarted = true;
    this.startNodes();
  }

  public stopAmbience() {
    this.ambienceStarted = false;
    this.stopNodes();
  }

  private startNodes() {
    if (!this.enabled || this.musicTimer !== null) return;
    this.initCtx();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Vento: ruído em loop por um filtro grave, com um LFO lento que
    // faz o vento inchar e murchar nas árvores.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;
    this.noiseBuffer = noiseBuffer;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 350;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.04;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain);
    lfoGain.connect(windGain.gain);
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSource.start(now);
    lfo.start(now);
    this.windNodes = { source: windSource, gain: windGain, lfo };

    // Drone grave: Ré e Lá graves, desafinados de leve (brilho lento).
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.045;
    droneGain.connect(ctx.destination);
    const droneOscs = [73.42, 110.0].map((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = Math.random() * 6 - 3;
      osc.connect(droneGain);
      osc.start(now);
      return osc;
    });
    this.droneNodes = { oscs: droneOscs, gain: droneGain };

    // Brasa da fogueira: o mesmo ruído por um filtro mais fechado,
    // bem baixo. O ganho só abre com a fogueira acesa
    // (setCampfireLit); os estalinhos vêm do tick.
    const crackleSource = ctx.createBufferSource();
    crackleSource.buffer = noiseBuffer;
    crackleSource.loop = true;
    crackleSource.playbackRate.value = 0.5;
    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'lowpass';
    crackleFilter.frequency.value = 420;
    const crackleGain = ctx.createGain();
    crackleGain.gain.value = this.campfireLit ? this.crackleLevel() : 0;
    crackleSource.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(ctx.destination);
    crackleSource.start(now);
    this.crackleNodes = { source: crackleSource, gain: crackleGain };

    // Agendador: melodia pentatônica esparsa, acorde a cada ~15 s e
    // pássaros (de dia) ou coruja (à noite).
    this.musicTimer = window.setInterval(() => this.ambienceTick(), 2500);
  }

  private stopNodes() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.windNodes) {
      try {
        this.windNodes.source.stop();
        this.windNodes.lfo.stop();
      } catch {
        // Já parado.
      }
      this.windNodes = null;
    }
    if (this.droneNodes) {
      this.droneNodes.oscs.forEach((osc) => {
        try {
          osc.stop();
        } catch {
          // Já parado.
        }
      });
      this.droneNodes = null;
    }
    if (this.crackleNodes) {
      try {
        this.crackleNodes.source.stop();
      } catch {
        // Já parado.
      }
      this.crackleNodes = null;
    }
    this.noiseBuffer = null;
  }

  private ambienceTick() {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.musicTick += 1;

    // Melodia: passeio aleatório na pentatônica de Ré (D4–D5), uma
    // nota suave a cada ~2,5 s (70% das vezes, para respirar).
    if (Math.random() < 0.7) {
      const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
      this.melodyIndex = Math.max(
        0,
        Math.min(scale.length - 1, this.melodyIndex + Math.floor(Math.random() * 3) - 1)
      );
      const freq = scale[this.melodyIndex];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.9);
    }

    // Acorde suave (Ré–Fá#–Lá) a cada ~15 s.
    if (this.musicTick % 6 === 0) {
      [146.83, 185.0, 220.0].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.03, now + 1.5);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 6.1);
      });
    }

    // Pássaros de dia; coruja rara e grilos à noite.
    const isDay = this.gameHour >= 6 && this.gameHour < 19;
    if (isDay && Math.random() < 0.35) this.playBirdChirp(now);
    else if (!isDay && Math.random() < 0.06) this.playOwlHoot(now);
    const isNight = this.gameHour >= 19.5 || this.gameHour < 5.5;
    if (isNight && Math.random() < 0.55) this.playCrickets(now);

    // Estalinhos da fogueira acesa, espalhados até o próximo tick;
    // e o chiado da brasa acompanha dia/noite.
    if (this.campfireLit) {
      const pops = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < pops; i++) {
        this.playCracklePop(now + Math.random() * 2.4);
      }
      if (this.crackleNodes) {
        this.crackleNodes.gain.gain.setTargetAtTime(
          this.crackleLevel(),
          now,
          1.5
        );
      }
    }
  }

  /** Um estalinho de lenha: rajada curtíssima de ruído filtrado. */
  private playCracklePop(at: number) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.playbackRate.value = 0.7 + Math.random() * 0.9;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700 + Math.random() * 1900;
    filter.Q.value = 8;
    const gain = ctx.createGain();
    const peak = 0.015 + Math.random() * 0.03;
    gain.gain.setValueAtTime(peak, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.04 + Math.random() * 0.05);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(at, Math.random() * 1.5, 0.12);
  }

  /** Grilos da noite: trenzinho de pulsos agudos, bem baixo. */
  private playCrickets(now: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const voices = Math.random() < 0.4 ? 2 : 1;
    for (let v = 0; v < voices; v++) {
      const base = 4300 + Math.random() * 600 + v * 320;
      const pulses = 3 + Math.floor(Math.random() * 4);
      const start = now + v * 0.18 + Math.random() * 0.3;
      for (let i = 0; i < pulses; i++) {
        const t = start + i * 0.1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = base;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(v === 0 ? 0.014 : 0.008, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.06);
      }
    }
  }

  private playBirdChirp(now: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const base = 2400 + Math.random() * 1000;
    const notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (1 + Math.random() * 0.15), t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.3, t + 0.07);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  private playOwlHoot(now: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    [0, 0.35].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 280;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.05, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public playTurn() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    // Harmonic warm ancient chord (pentatonic flute / horn style)
    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440.0, 587.33]; // D4, F#4, A4, D5

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);

      gain.gain.setValueAtTime(0.001, now + idx * 0.05);
      gain.gain.linearRampToValueAtTime(0.12 / (idx + 1), now + idx * 0.05 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.6);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.65);
    });
  }

  public playHarvest() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    // Wheat swish (filtered noise burst)
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.15;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.15);
    filter.Q.value = 3;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start(now);
  }

  public playWood() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    // Wooden thud / axe impact
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.09);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playStone() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    // Stone chisel tap (high clink)
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.06);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playBuild() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    // Double construction tap
    const now = this.ctx.currentTime;
    [0, 0.08, 0.16].forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx % 2 === 0 ? 520 : 380, now + offset);

      gain.gain.setValueAtTime(0.18, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  public playTech() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    // Ancient discovery arpeggio
    const now = this.ctx.currentTime;
    const freqs = [329.63, 440.0, 554.37, 659.25, 880.0]; // E4, A4, C#5, E5, A5

    freqs.forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.07);

      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.15, now + i * 0.07 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.5);
    });
  }

  public playRecruit() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.15);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playAlert() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.25);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.3);
  }

  /**
   * O breu da primeira noite sem fogo: um zumbido grave e dissonante
   * (dois osciladores baixos desafinados) que cresce devagar e some
   * quando a escuridão cobre tudo. Dura o tempo da cinemática (~6 s).
   */
  public playDarkness() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 6;
    // Batimento dissonante: 55 Hz (Lá grave) contra 58,27 Hz.
    const freqs = [55, 58.27];
    freqs.forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 2.5);
      gain.gain.setValueAtTime(0.14, now + duration - 1.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    });
  }

  public playFanfare() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880]; // A4, C#5, E5, A5

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0.01, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.15, now + idx * 0.08 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.45);
    });
  }
  /** Clique de interface: batidinha curta de madeira, sem protagonismo. */
  public playUiClick() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.055);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /** Confirmação quente (construir, escolher, concluir): duas notas. */
  public playConfirm() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [392, 587.33].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.001, now + idx * 0.07);
      gain.gain.linearRampToValueAtTime(0.1, now + idx * 0.07 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.32);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.36);
    });
  }

  /** A primeira fogueira pega: sopro de brasa subindo e um calor grave. */
  public playCampfireLit() {
    if (!this.enabled) return;
    this.initCtx();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const bufferSize = ctx.sampleRate * 0.7;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.45);
    filter.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.16, now + 0.28);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(146.83, now + 0.12);
    gain.gain.setValueAtTime(0.001, now + 0.12);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.12);
    osc.stop(now + 1.15);
  }

}

export const audio = new SoundManager();
