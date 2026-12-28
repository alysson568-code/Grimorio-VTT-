// Sons sintetizados com WebAudio (sem arquivos): dado, espada, flecha,
// escudo, esquiva, magia, alerta, erro crítico e morte. Tudo local no
// aparelho de quem ouve; o liga/desliga fica no localStorage.
let ctx = null;
let enabled = true;
try {
  enabled = localStorage.getItem('grimorio-sound') !== 'off';
} catch { /* sem localStorage: som ligado */ }

export const soundEnabled = () => enabled;
export function setSoundEnabled(on) {
  enabled = !!on;
  try { localStorage.setItem('grimorio-sound', enabled ? 'on' : 'off'); } catch { /* ignora */ }
  return enabled;
}

function audio() {
  if (!enabled || typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone({ freq = 440, end, type = 'sine', dur = 0.15, vol = 0.12, delay = 0 }) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.12, vol = 0.1, delay = 0, freq = 1800, q = 0.8, end }) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, t0);
  if (end) filter.frequency.exponentialRampToValueAtTime(end, t0 + dur);
  filter.Q.value = q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t0);
}

const vibrate = (pattern) => {
  if (!enabled) return;
  try { navigator.vibrate?.(pattern); } catch { /* sem vibração */ }
};

export const sfx = {
  dice() {
    noise({ dur: 0.05, vol: 0.14, freq: 2600, q: 2 });
    noise({ dur: 0.05, vol: 0.12, freq: 1900, q: 2, delay: 0.09 });
    noise({ dur: 0.07, vol: 0.16, freq: 2300, q: 2, delay: 0.19 });
    vibrate(15);
  },
  sword() {
    noise({ dur: 0.16, vol: 0.14, freq: 4200, end: 900, q: 1.2 });
    tone({ freq: 3200, end: 1400, type: 'triangle', dur: 0.12, vol: 0.05, delay: 0.1 });
    vibrate(20);
  },
  bow() {
    noise({ dur: 0.22, vol: 0.1, freq: 900, end: 3400, q: 1.5 });
    tone({ freq: 180, end: 90, type: 'triangle', dur: 0.1, vol: 0.06 });
    vibrate(15);
  },
  shield() {
    tone({ freq: 620, end: 240, type: 'square', dur: 0.14, vol: 0.06 });
    noise({ dur: 0.08, vol: 0.1, freq: 1500, q: 1 });
    vibrate(25);
  },
  dodge() {
    noise({ dur: 0.18, vol: 0.09, freq: 700, end: 2200, q: 1 });
    vibrate(12);
  },
  magic() {
    [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.22, vol: 0.09, delay: i * 0.07 }));
    noise({ dur: 0.35, vol: 0.04, freq: 5200, q: 0.6 });
    vibrate(20);
  },
  alert() {
    tone({ freq: 880, type: 'square', dur: 0.09, vol: 0.05 });
    tone({ freq: 880, type: 'square', dur: 0.09, vol: 0.05, delay: 0.13 });
    vibrate([30, 40, 30]);
  },
  crit() {
    tone({ freq: 220, end: 55, type: 'sawtooth', dur: 0.45, vol: 0.14 });
    noise({ dur: 0.3, vol: 0.12, freq: 500, end: 120, q: 0.7 });
    vibrate([80, 40, 120]);
  },
  death() {
    tone({ freq: 392, type: 'triangle', dur: 0.35, vol: 0.1 });
    tone({ freq: 311, type: 'triangle', dur: 0.35, vol: 0.1, delay: 0.3 });
    tone({ freq: 233, end: 110, type: 'triangle', dur: 0.6, vol: 0.11, delay: 0.6 });
    vibrate([120, 60, 200]);
  },
  pop() {
    tone({ freq: 660, end: 880, type: 'sine', dur: 0.07, vol: 0.04 });
  },
};
