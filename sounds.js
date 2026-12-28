'use strict';
// All sound is made here from oscillators and noise; there are no recordings. The capybara's voice
// follows descriptions of the real one: phrases of 5 to 7 short, low, evenly spaced clicks when it is
// content, a whine that rises at the end when it wants something, a guttural purr, and a bark like
// a cough when startled. The exact pitches are guesses.

function createSounds(audio, out = audio.destination) {
  const master = audio.createGain();
  master.gain.value = 0.8;
  const limiter = audio.createDynamicsCompressor();
  master.connect(limiter).connect(out);

  const noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

  const vary = (value, part = 0.08) => value * (1 + (Math.random() * 2 - 1) * part);
  function envelope(to, at, attack, length, level) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(to);
    return gain;
  }
  function filter(to, type, frequency, q = 1) {
    const node = audio.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(to);
    return node;
  }
  // pitches: [[seconds from the start, Hz], ...], gliding from one to the next.
  function tone(to, type, at, length, pitches) {
    const node = audio.createOscillator();
    node.type = type;
    node.frequency.setValueAtTime(pitches[0][1], at);
    for (const [t, hz] of pitches.slice(1)) node.frequency.exponentialRampToValueAtTime(hz, at + t);
    node.connect(to);
    node.start(at);
    node.stop(at + length + 0.02);
    return node;
  }
  function hiss(to, at, length) {
    const node = audio.createBufferSource();
    node.buffer = noise;
    node.loop = true;
    node.connect(to);
    node.start(at, Math.random() * 0.9);
    node.stop(at + length + 0.02);
  }

  function clicks(to, at, count, pitch, gap, level = 0.5) {
    for (let i = 0; i < count; i += 1) {
      const t = at + i * gap;
      const hz = vary(pitch, 0.03);
      const body = envelope(to, t, 0.003, 0.075, level);
      tone(body, 'sine', t, 0.075, [[0, hz * 2.6], [0.022, hz], [0.075, hz * 0.62]]);
      tone(envelope(to, t, 0.002, 0.03, level * 0.3), 'triangle', t, 0.03, [[0, hz * 5], [0.03, hz * 2]]);
    }
    return count * gap;
  }
  function eep(to, at, low, high, length, level = 0.32) {
    // Two resonances turn the plain tone into something from a throat and a nose.
    const loud = envelope(to, at, length * 0.25, length, level);
    const throat = filter(loud, 'bandpass', low * 1.6, 0.8);
    const pitches = [[0, low], [length * 0.55, low * 1.12], [length, high]];
    const voice = tone(throat, 'sawtooth', at, length, pitches);
    tone(envelope(to, at, length * 0.3, length, level * 0.55), 'sine', at, length, pitches);
    const wobble = audio.createOscillator();
    const depth = audio.createGain();
    wobble.frequency.value = 27;
    depth.gain.value = low * 0.025;
    wobble.connect(depth).connect(voice.frequency);
    wobble.start(at);
    wobble.stop(at + length);
    hiss(envelope(filter(to, 'bandpass', high * 1.5, 2), at, length * 0.4, length, level * 0.08), at, length);
  }
  function purr(to, at, length, pitch, level = 0.5) {
    const loud = envelope(to, at, length * 0.2, length, level);
    const flutter = audio.createGain();
    flutter.gain.value = 0.55;
    flutter.connect(loud);
    const wobble = audio.createOscillator();
    const depth = audio.createGain();
    wobble.type = 'triangle';
    wobble.frequency.value = vary(21);
    depth.gain.value = 0.45;
    wobble.connect(depth).connect(flutter.gain);
    wobble.start(at);
    wobble.stop(at + length);
    const throat = filter(flutter, 'lowpass', 620, 1.5);
    tone(throat, 'sawtooth', at, length, [[0, pitch], [length * 0.4, pitch * 1.18], [length, pitch * 0.85]]);
    const breath = audio.createGain();
    breath.gain.value = 0.12;
    breath.connect(throat);
    hiss(breath, at, length);
  }
  function bark(to, at) {
    const loud = envelope(to, at, 0.008, 0.17, 0.8);
    tone(filter(loud, 'lowpass', 900, 2), 'sawtooth', at, 0.17, [[0, 330], [0.04, 250], [0.17, 120]]);
    hiss(envelope(filter(to, 'bandpass', 1100, 0.8), at, 0.005, 0.11, 0.5), at, 0.11);
  }

  const makers = {
    // the capybara
    click: (to, at) => clicks(to, at, 5 + Math.floor(Math.random() * 3), vary(430), 0.135),
    happy(to, at) {                // a longer, lower phrase, then a little squeak
      const length = clicks(to, at, 7, vary(370, 0.05), 0.12, 0.6);
      eep(to, at + length + 0.06, 760, 1250, 0.16, 0.2);
    },
    whine(to, at) {
      const low = vary(680);
      eep(to, at, low, low * 1.75, 0.34);
      if (Math.random() < 0.6) eep(to, at + 0.5, low * 1.08, low * 2, 0.42);
    },
    excited(to, at) {
      const low = vary(900);
      for (let i = 0; i < 3; i += 1) eep(to, at + i * 0.17, low * (1 + i * 0.1), low * (1.7 + i * 0.2), 0.13, 0.3);
      clicks(to, at + 0.6, 4, 520, 0.09, 0.4);
    },
    purr: (to, at) => purr(to, at, vary(1.2), vary(82)),
    grunt: (to, at) => purr(to, at, 0.32, 105, 0.6),
    bark(to, at) { bark(to, at); bark(to, at + 0.26); },
    munch(to, at) {
      for (let i = 0; i < 9; i += 1) {
        const t = at + 0.15 + i * 0.32;
        hiss(envelope(filter(to, 'bandpass', vary(1500, 0.3), 1.2), t, 0.006, 0.09, 0.5), t, 0.09);
        hiss(envelope(filter(to, 'lowpass', 420), t + 0.05, 0.01, 0.1, 0.5), t + 0.05, 0.1);
      }
    },
    // things
    pop: (to, at) => tone(envelope(to, at, 0.005, 0.09, 0.25), 'sine', at, 0.09, [[0, 380], [0.09, 760]]),
    stroke: (to, at) => hiss(envelope(filter(to, 'bandpass', vary(2600, 0.2), 0.7), at, 0.07, 0.2, 0.16), at, 0.2),
    plop: (to, at) => tone(envelope(to, at, 0.006, 0.16, 0.4), 'sine', at, 0.16, [[0, 420], [0.06, 150], [0.16, 230]]),
    clunk(to, at) {
      for (const [hz, level] of [[210, 0.4], [347, 0.22], [563, 0.12]]) {
        tone(envelope(to, at, 0.003, 0.35, level), 'triangle', at, 0.35, [[0, hz], [0.35, hz * 0.97]]);
      }
      hiss(envelope(filter(to, 'lowpass', 900), at, 0.003, 0.07, 0.5), at, 0.07);
    },
    splash(to, at) {
      const wash = filter(envelope(to, at, 0.03, 0.8, 0.45), 'lowpass', 2600, 0.5);
      wash.frequency.setValueAtTime(3000, at);
      wash.frequency.exponentialRampToValueAtTime(450, at + 0.8);
      hiss(wash, at, 0.8);
      for (let i = 0; i < 4; i += 1) {
        const t = at + 0.2 + i * vary(0.1, 0.4);
        tone(envelope(to, t, 0.004, 0.07, 0.12), 'sine', t, 0.07, [[0, vary(600, 0.3)], [0.07, vary(1100, 0.2)]]);
      }
    },
  };

  const put = (param, value) => { param.value = value; };
  return {
    names: Object.keys(makers),
    play(name, at = null, volume = 1) {
      if (!makers[name]) return;
      const gain = audio.createGain();
      gain.gain.value = volume;
      let place = null;
      if (at) {
        place = audio.createPanner();
        place.panningModel = 'equalpower';
        place.refDistance = 1.6;
        place.rolloffFactor = 0.7;
        put(place.positionX, at.x); put(place.positionY, at.y); put(place.positionZ, at.z);
        gain.connect(place).connect(master);
      } else gain.connect(master);
      makers[name](gain, audio.currentTime + 0.02);
      // A finished sound must not stay in the graph.
      setTimeout(() => { gain.disconnect(); if (place) place.disconnect(); }, 5000);
    },
    listen(at, forward) {
      const l = audio.listener;
      if (!l.positionX) { l.setPosition(at.x, at.y, at.z); l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0); return; }
      put(l.positionX, at.x); put(l.positionY, at.y); put(l.positionZ, at.z);
      put(l.forwardX, forward.x); put(l.forwardY, forward.y); put(l.forwardZ, forward.z);
    },
  };
}
