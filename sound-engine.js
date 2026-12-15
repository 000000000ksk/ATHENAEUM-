/**
 * @file sound-engine.js
 * @role 意匠別・手続き音響エンジン v20.3（物理モデリング寄りのWeb Audio触覚音＆書斎アンビエンス）
 * @provides window.ATH_SOUND
 * @depends (standalone, zero external audio assets)
 */
(function () {
  "use strict";

  const LS_KEY = "athenaeum_sound_v20";
  const DEFAULT_CFG = { sfx: true, ambience: false, volume: 0.45 };

  function loadCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      if (raw && typeof raw === "object") {
        return {
          sfx: raw.sfx !== false,
          ambience: Boolean(raw.ambience),
          volume: Math.max(0.08, Math.min(1.0, Number(raw.volume) || DEFAULT_CFG.volume))
        };
      }
    } catch {}
    return { ...DEFAULT_CFG };
  }

  const CFG = loadCfg();
  function saveCfg() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(CFG)); } catch {}
  }

  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let ambGain = null;
  let reverbSend = null;
  let noiseBuf = null;
  let whiteBuf = null;
  let ambNodes = [];
  let ambTimers = [];
  let activeAmbProfile = "";
  let lastStyleSeen = "";

  const STYLE_PROFILE_MAP = {
    "laterano": { id: "cathedral", label: "聖堂の残響" },
    "sagrada-gaudi": { id: "cathedral", label: "聖堂と光彩の残響" },
    "aegir-iberia": { id: "abyss", label: "深海ソナー・潮音" },
    "boreal-sami": { id: "tundra", label: "氷原の風・霜晶" },
    "kjerag": { id: "tundra", label: "雪山の風・聖鐘" },
    "leithanien": { id: "strings", label: "遠いチェロの残響" },
    "siracusa-carnival": { id: "strings", label: "夜劇場の弦楽残響" },
    "lone-trail": { id: "orbital", label: "軌道テレメトリ空間" },
    "sf-edition": { id: "orbital", label: "観測船の静寂" },
    "swiss-grid": { id: "orbital", label: "精密製図室の静寂" }
  };

  function getStyleProfile(styleName) {
    const st = styleName || document.body?.dataset?.style || "classical";
    return STYLE_PROFILE_MAP[st] || { id: "study", label: "静謐な書斎（深夜の雨音）" };
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === "suspended") {
        try { ctx.resume(); } catch {}
      }
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = CFG.volume;
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = CFG.sfx ? 0.90 : 0;
      sfxGain.connect(masterGain);

      ambGain = ctx.createGain();
      ambGain.gain.value = 0.0001;
      ambGain.connect(masterGain);

      // Lightweight algorithmic stone-hall reverb bus (2 diffused cross-tapped delays)
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.55;
      const d1 = ctx.createDelay(1.0); d1.delayTime.value = 0.173;
      const d2 = ctx.createDelay(1.0); d2.delayTime.value = 0.289;
      const lp1 = ctx.createBiquadFilter(); lp1.type = "lowpass"; lp1.frequency.value = 1850;
      const lp2 = ctx.createBiquadFilter(); lp2.type = "lowpass"; lp2.frequency.value = 1450;
      const fb1 = ctx.createGain(); fb1.gain.value = 0.44;
      const fb2 = ctx.createGain(); fb2.gain.value = 0.40;
      const wetOut = ctx.createGain(); wetOut.gain.value = 0.52;

      reverbSend.connect(d1);
      reverbSend.connect(d2);
      d1.connect(lp1).connect(fb1).connect(d2);
      d2.connect(lp2).connect(fb2).connect(d1);
      lp1.connect(wetOut);
      lp2.connect(wetOut);
      wetOut.connect(masterGain);

      // 3-second warm pink noise buffer + crisp white noise buffer
      const len = ctx.sampleRate * 3;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      whiteBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      const wdata = whiteBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        if (i < wdata.length) wdata[i] = white * 0.4;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
        b6 = white * 0.115926;
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function updateGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    masterGain.gain.setTargetAtTime(CFG.volume, now, 0.035);
    sfxGain.gain.setTargetAtTime(CFG.sfx ? 0.90 : 0.0001, now, 0.03);
  }

  // =========================================================================
  // 1. TACTILE MICRO-FOLEY SYNTHESIZERS (Authentic Physical Materials)
  // =========================================================================

  // Cotton rag paper page turn: soft thumb lift + smooth sheet glide
  function playPageTurn() {
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    const s1 = c.createBufferSource();
    s1.buffer = noiseBuf;
    const bp1 = c.createBiquadFilter();
    bp1.type = "bandpass"; bp1.Q.value = 1.4;
    bp1.frequency.setValueAtTime(620 * jitter, now);
    const g1 = c.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.14, now + 0.014);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    s1.connect(bp1).connect(g1).connect(sfxGain);
    s1.start(now, Math.random() * 1.5, 0.06);

    const t2 = now + 0.028;
    const s2 = c.createBufferSource();
    s2.buffer = noiseBuf;
    const bp2 = c.createBiquadFilter();
    bp2.type = "bandpass"; bp2.Q.value = 1.75;
    bp2.frequency.setValueAtTime(1050 * jitter, t2);
    bp2.frequency.exponentialRampToValueAtTime(2550 * jitter, t2 + 0.068);
    bp2.frequency.exponentialRampToValueAtTime(1180 * jitter, t2 + 0.14);
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, t2);
    g2.gain.linearRampToValueAtTime(0.34, t2 + 0.026);
    g2.gain.exponentialRampToValueAtTime(0.065, t2 + 0.088);
    g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.155);
    s2.connect(bp2).connect(g2).connect(sfxGain);
    s2.start(t2, Math.random() * 1.5, 0.17);
  }

  // Heavy antique brass vernier / Leica mechanical detent click (DRY, ZERO POP)
  function playBrassClick(opts = {}) {
    const c = ensureContext();
    if (!c || !whiteBuf) return;
    const now = c.currentTime;
    const mul = (opts.pitch || 1) * (0.97 + Math.random() * 0.06);

    // 1. Crisp 10ms mechanical impulse transient
    const imp = c.createBufferSource();
    imp.buffer = whiteBuf;
    const hp = c.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = 3400 * mul;
    hp.Q.value = 1.8;
    const ig = c.createGain();
    ig.gain.setValueAtTime(0.38, now);
    ig.gain.exponentialRampToValueAtTime(0.0001, now + 0.011);
    imp.connect(hp).connect(ig).connect(sfxGain);
    imp.start(now, Math.random() * 0.5, 0.015);

    // 2. Weighty mechanical detent body (short damped knock)
    const body = c.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(340 * mul, now);
    body.frequency.exponentialRampToValueAtTime(165 * mul, now + 0.014);
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.20, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
    body.connect(bg).connect(sfxGain);
    body.start(now);
    body.stop(now + 0.02);

    // 3. Inharmonic brass-plate micro-ring (fixed frequencies, ultra-tight decay)
    const modes = [
      { f: 1420 * mul, a: 0.082, d: 0.028 },
      { f: 2890 * mul, a: 0.058, d: 0.022 },
      { f: 4610 * mul, a: 0.018, d: 0.013 }
    ];
    modes.forEach(m => {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.value = m.f;
      const g = c.createGain();
      g.gain.setValueAtTime(m.a, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + m.d);
      o.connect(g).connect(sfxGain);
      o.start(now);
      o.stop(now + m.d + 0.005);
    });
  }

  // Warm wax seal press on solid oak desk
  function playWaxSeal() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(102, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(g).connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);

    if (noiseBuf) {
      const n = c.createBufferSource();
      n.buffer = noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 390; bp.Q.value = 1.2;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.16, now + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      n.connect(bp).connect(ng).connect(sfxGain);
      n.start(now, Math.random(), 0.09);
    }
  }

  // Astrolabe crystal/celesta harmonic pin tap (altitude-tuned)
  function playPinTap(opts = {}) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const alt = Math.max(0, Math.min(2500, Number(opts.alt) || 600));
    const scale = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
    const idx = Math.min(scale.length - 1, Math.floor((alt / 2500) * scale.length));
    const f0 = scale[idx] * (0.996 + Math.random() * 0.008);

    [
      { mult: 1.0,   a: 0.095, d: 0.34 },
      { mult: 2.0,   a: 0.025, d: 0.18 },
      { mult: 2.756, a: 0.014, d: 0.11 }
    ].forEach(p => {
      const osc = c.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f0 * p.mult;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.a, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
      osc.connect(g);
      g.connect(sfxGain);
      if (p.mult === 1.0 && reverbSend) g.connect(reverbSend);
      osc.start(now);
      osc.stop(now + p.d + 0.02);
    });
  }

  // Golden constellation shimmer arpeggio with hall echo
  function playConstellation(opts = {}) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const notes = opts.on === false ? [783.99, 587.33, 440.0] : [440.0, 659.25, 880.0];
    notes.forEach((f, i) => {
      const t = now + i * 0.062;
      const osc = c.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.062, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      osc.connect(g);
      g.connect(sfxGain);
      if (reverbSend) g.connect(reverbSend);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  // Subtle architectural resonance chord on style change
  function playStyleSwitch(opts = {}) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const prof = getStyleProfile(opts.style);
    const chords = {
      cathedral: [261.63, 392.00, 523.25],
      abyss:     [146.83, 220.00, 293.66],
      tundra:    [329.63, 493.88, 659.25],
      strings:   [130.81, 196.00, 311.13],
      orbital:   [220.00, 329.63, 440.00],
      study:     [246.94, 369.99, 493.88]
    };
    const freqs = chords[prof.id] || chords.study;
    freqs.forEach((f, i) => {
      const t = now + i * 0.045;
      const osc = c.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
      osc.connect(g);
      g.connect(sfxGain);
      if (reverbSend) g.connect(reverbSend);
      osc.start(t);
      osc.stop(t + 0.66);
    });
  }

  function play(type, opts) {
    if (!CFG.sfx) return;
    if (type === "page") playPageTurn();
    else if (type === "brass") playBrassClick(opts);
    else if (type === "seal") playWaxSeal();
    else if (type === "pin") playPinTap(opts);
    else if (type === "constellation") playConstellation(opts);
    else if (type === "style") playStyleSwitch(opts);
  }

  // =========================================================================
  // 2. STYLE-MATCHED PROCEDURAL AMBIENCE ENGINE (Refined Acoustic Models)
  // =========================================================================
  function stopAmbienceImmediate() {
    ambTimers.forEach(id => clearInterval(id));
    ambTimers = [];
    ambNodes.forEach(n => {
      try { if (typeof n.stop === "function") n.stop(); } catch {}
      try { n.disconnect(); } catch {}
    });
    ambNodes = [];
    activeAmbProfile = "";
  }

  function stopAmbience() {
    if (!ctx || !ambGain) { stopAmbienceImmediate(); return; }
    const now = ctx.currentTime;
    ambGain.gain.cancelScheduledValues(now);
    ambGain.gain.setValueAtTime(Math.max(0.0001, ambGain.gain.value), now);
    ambGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    setTimeout(() => {
      if (!CFG.ambience) stopAmbienceImmediate();
    }, 480);
  }

  function startAmbience(forceStyle) {
    if (!CFG.ambience) return;
    const c = ensureContext();
    if (!c) return;
    const prof = getStyleProfile(forceStyle);
    if (activeAmbProfile === prof.id && ambNodes.length > 0) return;

    stopAmbienceImmediate();
    activeAmbProfile = prof.id;
    const now = c.currentTime;

    const addLoopNoise = (filterType, freq, q, gainVal, lfoRate, lfoDepth, sendRev = false) => {
      if (!noiseBuf) return;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = c.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.value = freq;
      flt.Q.value = q;
      const g = c.createGain();
      g.gain.value = gainVal;
      src.connect(flt).connect(g).connect(ambGain);
      if (sendRev && reverbSend) g.connect(reverbSend);
      src.start(now, Math.random() * 1.5);
      ambNodes.push(src, flt, g);
      if (lfoRate && lfoDepth) {
        const lfo = c.createOscillator();
        lfo.frequency.value = lfoRate;
        const lg = c.createGain();
        lg.gain.value = lfoDepth;
        lfo.connect(lg).connect(flt.frequency);
        lfo.start(now);
        ambNodes.push(lfo, lg);
      }
    };

    const addDrone = (wave, freq, gainVal, lpFreq, lfoRate, sendRev = false) => {
      const osc = c.createOscillator();
      osc.type = wave;
      osc.frequency.value = freq;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lpFreq;
      const g = c.createGain();
      g.gain.value = gainVal;
      osc.connect(lp).connect(g).connect(ambGain);
      if (sendRev && reverbSend) g.connect(reverbSend);
      osc.start(now);
      ambNodes.push(osc, lp, g);
      if (lfoRate) {
        const lfo = c.createOscillator();
        lfo.frequency.value = lfoRate;
        const lg = c.createGain();
        lg.gain.value = gainVal * 0.28;
        lfo.connect(lg).connect(g.gain);
        lfo.start(now);
        ambNodes.push(lfo, lg);
      }
    };

    if (prof.id === "strings") {
      // Velvet Distant Solo Cello (6-harmonic PeriodicWave in warm cello register, zero buzz)
      const real = new Float32Array([0, 0, 0, 0, 0, 0, 0]);
      const imag = new Float32Array([0, 1.0, 0.58, 0.30, 0.13, 0.05, 0.015]);
      const celloWave = c.createPeriodicWave(real, imag, { disableNormalization: false });

      const playSoloCello = (freqHz, durSec, peakGain) => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.setPeriodicWave(celloWave);
        osc.frequency.value = freqHz;

        const vib = ctx.createOscillator();
        vib.frequency.value = 4.4;
        const vibG = ctx.createGain();
        vibG.gain.value = freqHz * 0.0032;
        vib.connect(vibG).connect(osc.frequency);

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 480;
        lp.Q.value = 0.65;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peakGain, t + durSec * 0.32);
        env.gain.setValueAtTime(peakGain * 0.85, t + durSec * 0.62);
        env.gain.exponentialRampToValueAtTime(0.0001, t + durSec);

        osc.connect(lp).connect(env).connect(ambGain);
        if (reverbSend) env.connect(reverbSend);
        osc.start(t); vib.start(t);
        osc.stop(t + durSec + 0.1); vib.stop(t + durSec + 0.1);
      };

      addDrone("sine", 98.00, 0.045, 220, 0.06, true);
      const melody = [130.81, 155.56, 196.00, 174.61, 146.83, 130.81, 116.54, 130.81];
      let mIdx = 0;
      playSoloCello(130.81, 5.8, 0.105);
      ambTimers.push(setInterval(() => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        playSoloCello(melody[mIdx++ % melody.length], 6.0, 0.095);
      }, 6200));

    } else if (prof.id === "study") {
      // Quiet Midnight Library: warm muffled rain outside glass + gentle raindrops (audible, zero harsh static)
      addLoopNoise("lowpass", 420, 0.55, 0.14, 0.05, 65);
      const drop = () => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        o.type = "sine";
        const f = 640 + Math.random() * 440;
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.03);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.024, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
        o.connect(g).connect(ambGain);
        if (reverbSend) g.connect(reverbSend);
        o.start(t); o.stop(t + 0.05);
      };
      setTimeout(drop, 450);
      ambTimers.push(setInterval(() => { if (Math.random() < 0.65) drop(); }, 1150));

    } else if (prof.id === "cathedral") {
      // Cathedral Loft: warm open fifth (G3 + D4) + stone air + resonant distant bell
      addLoopNoise("lowpass", 320, 0.6, 0.08, 0.05, 45);
      addDrone("triangle", 196.00, 0.052, 340, 0.07, true);
      addDrone("sine", 293.66, 0.036, 440, 0.10, true);
      const chime = () => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;
        const f = [587.33, 783.99, 880.00][Math.floor(Math.random() * 3)];
        const o = ctx.createOscillator();
        o.type = "sine"; o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.035, t + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        o.connect(g).connect(ambGain);
        if (reverbSend) g.connect(reverbSend);
        o.start(t); o.stop(t + 2.8);
      };
      setTimeout(chime, 450);
      ambTimers.push(setInterval(chime, 6200));

    } else if (prof.id === "abyss") {
      // Deep Ocean Swell + Speaker-Audible Hull Resonance + Multi-Echo Abyssal Sonar
      addLoopNoise("lowpass", 250, 1.1, 0.24, 0.06, 65);
      addDrone("sine", 110.0, 0.055, 220, 0.05);
      addDrone("sine", 164.81, 0.025, 260, 0.08);
      const pingSonar = () => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;
        [0, 0.58, 1.24].forEach((delay, idx) => {
          const o = ctx.createOscillator();
          o.type = "sine"; o.frequency.value = 640;
          const lp = ctx.createBiquadFilter();
          lp.type = "lowpass"; lp.frequency.value = 1600 - idx * 420;
          const g = ctx.createGain();
          const a = idx === 0 ? 0.062 : (idx === 1 ? 0.024 : 0.009);
          g.gain.setValueAtTime(0.0001, t + delay);
          g.gain.linearRampToValueAtTime(a, t + delay + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.25);
          o.connect(lp).connect(g).connect(ambGain);
          o.start(t + delay); o.stop(t + delay + 1.35);
        });
      };
      setTimeout(pingSonar, 320);
      ambTimers.push(setInterval(pingSonar, 6800));

    } else if (prof.id === "tundra") {
      // High-Altitude Snow Wind (clearly audible dual breathing gusts) + distant alpine bell
      addLoopNoise("bandpass", 420, 1.8, 0.26, 0.073, 150, true);
      addLoopNoise("bandpass", 820, 2.4, 0.11, 0.119, 210, true);
      const bell = () => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;
        const f = Math.random() < 0.5 ? 880 : 1046.5;
        const o = ctx.createOscillator();
        o.type = "sine"; o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.026, t + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
        o.connect(g).connect(ambGain);
        if (reverbSend) g.connect(reverbSend);
        o.start(t); o.stop(t + 2.3);
      };
      setTimeout(bell, 550);
      ambTimers.push(setInterval(() => { if (Math.random() < 0.7) bell(); }, 7400));

    } else {
      // Orbital Telemetry Cabin: serene air circulation + audible D3/A3 cabin hum + subtle telemetry blip
      addLoopNoise("bandpass", 340, 1.3, 0.16, 0.05, 55);
      addDrone("sine", 146.83, 0.055, 280, 0.06);
      addDrone("sine", 220.00, 0.032, 340, 0.09);
      const blip = () => {
        if (!CFG.ambience || !ctx || ctx.state !== "running") return;
        const t = ctx.currentTime;
        [0, 0.16].forEach((delay, idx) => {
          const o = ctx.createOscillator();
          o.type = "sine"; o.frequency.value = idx === 0 ? 1046.5 : 1318.5;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t + delay);
          g.gain.linearRampToValueAtTime(0.026, t + delay + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.14);
          o.connect(g).connect(ambGain);
          if (reverbSend) g.connect(reverbSend);
          o.start(t + delay); o.stop(t + delay + 0.16);
        });
      };
      setTimeout(blip, 450);
      ambTimers.push(setInterval(blip, 5400));
    }

    ambGain.gain.cancelScheduledValues(now);
    ambGain.gain.setValueAtTime(Math.max(0.0001, ambGain.gain.value), now);
    ambGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    setTimeout(() => {
      if (!CFG.ambience) stopAmbienceImmediate();
    }, 480);
  }

  // =========================================================================
  // 3. TOPBAR SOUND BUTTON & POPOVER UI
  // =========================================================================
  let btnEl = null;
  let popEl = null;

  function syncUi() {
    const prof = getStyleProfile();
    if (btnEl) {
      const anyOn = CFG.sfx || CFG.ambience;
      btnEl.textContent = CFG.ambience ? "♫ 音響" : (CFG.sfx ? "♪ 音響" : "♪ 消音");
      btnEl.classList.toggle("is-sound-on", anyOn);
      btnEl.classList.toggle("is-amb-on", CFG.ambience);
      btnEl.setAttribute("aria-pressed", anyOn ? "true" : "false");
    }
    if (popEl) {
      const sfxChk = popEl.querySelector("[data-snd='sfx']");
      const ambChk = popEl.querySelector("[data-snd='amb']");
      const volEl  = popEl.querySelector("[data-snd='vol']");
      const volPct = popEl.querySelector("[data-snd-pct]");
      const profEl = popEl.querySelector("[data-snd-prof]");
      if (sfxChk) sfxChk.checked = CFG.sfx;
      if (ambChk) ambChk.checked = CFG.ambience;
      if (volEl) volEl.value = String(CFG.volume);
      if (volPct) volPct.textContent = `${Math.round(CFG.volume * 100)}%`;
      if (profEl) profEl.textContent = prof.label;
    }
  }

  function mountUi() {
    const quietBtn = document.getElementById("btnTopQuiet");
    if (!quietBtn || document.getElementById("btnTopSound")) return;

    btnEl = document.createElement("button");
    btnEl.type = "button";
    btnEl.id = "btnTopSound";
    btnEl.className = "util-btn";
    btnEl.title = "書斎アンビエンス・触覚音の設定";
    quietBtn.insertAdjacentElement("afterend", btnEl);

    popEl = document.createElement("div");
    popEl.id = "soundPopover";
    popEl.className = "sound-popover ath-archival-panel";
    popEl.setAttribute("role", "dialog");
    popEl.setAttribute("aria-label", "書斎音響設定");
    // Self-contained archival fallback styling so popover NEVER dangles unstyled at page bottom
    popEl.style.cssText =
      "display:none;position:fixed;z-index:1600;width:278px;max-width:calc(100vw - 20px);" +
      "padding:13px 15px;background:var(--folio,#faf7f0);color:var(--ink,#23201b);" +
      "border:1px solid var(--rule-strong,#bfb5a2);box-shadow:0 12px 32px rgba(0,0,0,0.22);" +
      "border-radius:3px;font-family:var(--font-ui,serif);font-size:12px;line-height:1.5;";
    popEl.innerHTML = `
      <div class="sp-head" style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding-bottom:8px;margin-bottom:8px;border-bottom:1px solid var(--rule,#dcd4c6);">
        <strong style="font-size:12px;letter-spacing:0.06em;">書斎音響・触覚音</strong>
        <span class="sp-prof" data-snd-prof style="font-size:10.5px;color:var(--gold,#a87c32);font-weight:600;">静謐な書斎</span>
      </div>
      <label class="sp-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;cursor:pointer;">
        <span>触覚音（紙擦れ・真鍮・蝋印）</span>
        <input type="checkbox" data-snd="sfx">
      </label>
      <label class="sp-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;cursor:pointer;">
        <span>意匠別・書斎アンビエンス</span>
        <input type="checkbox" data-snd="amb">
      </label>
      <label class="sp-vol" style="display:flex;flex-direction:column;gap:5px;margin-top:6px;padding-top:8px;border-top:1px solid var(--rule,#dcd4c6);">
        <span style="display:flex;justify-content:space-between;color:var(--ink-soft,#5c564c);font-size:11px;">
          <span>音量バランス</span><strong class="numeral" data-snd-pct style="color:var(--ink,#23201b);">45%</strong>
        </span>
        <input type="range" data-snd="vol" min="0.08" max="1" step="0.02">
      </label>
      <div class="sp-demos" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:10px;">
        <button type="button" data-snd-demo="page">紙擦れ</button>
        <button type="button" data-snd-demo="brass">真鍮</button>
        <button type="button" data-snd-demo="seal">蝋印</button>
      </div>
    `;
    document.body.appendChild(popEl);

    const setPopOpen = (open) => {
      popEl.classList.toggle("open", open);
      popEl.style.display = open ? "block" : "none";
      if (open) {
        const r = btnEl.getBoundingClientRect();
        const popW = Math.min(278, window.innerWidth - 20);
        const top = Math.min(window.innerHeight - 230, Math.max(10, Math.round(r.bottom + 8)));
        const left = Math.max(10, Math.min(window.innerWidth - popW - 10, Math.round(r.left)));
        popEl.style.top = `${top}px`;
        popEl.style.left = `${left}px`;
        popEl.style.right = "auto";
        syncUi();
      }
    };

    btnEl.addEventListener("click", e => {
      e.stopPropagation();
      const willOpen = !popEl.classList.contains("open");
      setPopOpen(willOpen);
      play("brass", { pitch: willOpen ? 1.05 : 0.94 });
    });

    popEl.addEventListener("click", e => {
      e.stopPropagation();
      const demo = e.target.closest("[data-snd-demo]")?.dataset.sndDemo;
      if (demo) {
        const prev = CFG.sfx;
        CFG.sfx = true;
        play(demo, { on: true });
        CFG.sfx = prev;
      }
    });

    popEl.querySelector("[data-snd='sfx']")?.addEventListener("change", e => {
      CFG.sfx = e.target.checked;
      saveCfg();
      updateGains();
      syncUi();
      if (CFG.sfx) play("brass", { pitch: 1.06 });
    });

    popEl.querySelector("[data-snd='amb']")?.addEventListener("change", e => {
      CFG.ambience = e.target.checked;
      saveCfg();
      if (CFG.ambience) startAmbience();
      else stopAmbience();
      syncUi();
    });

    popEl.querySelector("[data-snd='vol']")?.addEventListener("input", e => {
      CFG.volume = Math.max(0.08, Math.min(1, Number(e.target.value) || 0.45));
      saveCfg();
      updateGains();
      syncUi();
    });

    document.addEventListener("click", e => {
      if (popEl?.classList.contains("open") && !popEl.contains(e.target) && e.target !== btnEl) {
        setPopOpen(false);
      }
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && popEl?.classList.contains("open")) setPopOpen(false);
    });

    syncUi();
  }

  // =========================================================================
  // 4. UNIVERSAL TACTILE DELEGATION (ALL buttons, tabs, cards, inputs) & STYLE OBSERVER
  // =========================================================================
  function bindGlobalHooks() {
    let lastSoundTs = 0;
    // CAPTURE phase ensures 100% of clicks fire BEFORE any stopPropagation() or innerHTML rebuild!
    document.addEventListener("click", e => {
      if (!CFG.sfx) return;
      const now = performance.now();
      if (now - lastSoundTs < 42) return;
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest("#soundPopover") || t.closest("#btnTopSound")) return;
      if (t.closest("[data-map-work]")) return;

      const interactive = t.closest(
        "button, a, [role='button'], [role='tab'], summary, label[for], " +
        ".tab-chip, .util-btn, .btn, .nav-btn, .nav-item, .bottom-nav button, " +
        ".style-card, .theme-chip, .work-item, .work-row, .q-card, .q-chip, .shelf-card, [data-room], [data-tab], [data-qid], [data-style], [data-theme]"
      );
      if (!interactive) return;
      lastSoundTs = now;

      if (interactive.matches(
        "#btnPrevWork, #btnNextWork, [data-loupe-folio], [data-loupe-study], #btnOpenScriptorium, #btnRandomWork, " +
        ".nav-btn, .nav-item, [data-room], [data-tab], .work-item, .work-row, .q-card, .q-chip, [data-qid], .shelf-card"
      )) {
        play("page");
      } else if (interactive.matches(
        "#btnPinWork, #btnSaveNote, #btnAddQuote, [data-status], #btnTopQuiet, [data-pin], [data-save]"
      )) {
        play("seal");
      } else {
        play("brass");
      }
    }, { capture: true, passive: true });

    document.addEventListener("change", e => {
      if (!CFG.sfx) return;
      const t = e.target;
      if (!t || !t.closest || t.closest("#soundPopover")) return;
      if (t.matches("input[type='checkbox'], input[type='radio']")) play("seal");
      else if (t.matches("select")) play("brass", { pitch: 1.05 });
    }, { capture: true, passive: true });

    const observeStyle = () => {
      if (!document.body) return;
      lastStyleSeen = document.body.dataset.style || "";
      const mo = new MutationObserver(() => {
        const cur = document.body.dataset.style || "";
        if (cur && cur !== lastStyleSeen) {
          lastStyleSeen = cur;
          syncUi();
          if (CFG.ambience) startAmbience(cur);
          if (CFG.sfx && ctx) play("style", { style: cur });
        }
      });
      mo.observe(document.body, { attributes: true, attributeFilter: ["data-style"] });
    };
    observeStyle();
  }

  window.ATH_SOUND = {
    play,
    getConfig: () => ({ ...CFG }),
    getProfile: getStyleProfile,
    setVolume(v) {
      CFG.volume = Math.max(0.08, Math.min(1.0, Number(v) || 0.45));
      saveCfg();
      updateGains();
      syncUi();
    },
    switchAmbience(styleName) {
      CFG.ambience = true;
      saveCfg();
      activeAmbProfile = "";
      startAmbience(styleName);
      syncUi();
    },
    setAmbience(on) {
      CFG.ambience = Boolean(on);
      saveCfg();
      if (CFG.ambience) startAmbience(); else stopAmbience();
      syncUi();
    },
    setSfx(on) {
      CFG.sfx = Boolean(on);
      saveCfg();
      updateGains();
      syncUi();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { mountUi(); bindGlobalHooks(); });
  } else {
    mountUi();
    bindGlobalHooks();
  }
})();
