/** Efeitos sonoros na web, sintetizados com Web Audio (sem ficheiros para descarregar). */
export type Sfx = 'card' | 'max' | 'win' | 'bust' | 'double';

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    const AC = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx!.state === 'suspended') ctx!.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function bell(ac: AudioContext, freq: number, at: number, dur: number, vol = 0.18) {
  const t = ac.currentTime + at;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(ac.destination);
  [1, 2, 3].forEach((h, i) => {
    const o = ac.createOscillator();
    o.frequency.value = freq * h;
    const hg = ac.createGain();
    hg.gain.value = [1, 0.3, 0.15][i];
    o.connect(hg).connect(g);
    o.start(t);
    o.stop(t + dur);
  });
}

function noise(ac: AudioContext, at: number, dur: number, vol: number, filter: number) {
  const t = ac.currentTime + at;
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filter;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t);
}

function boom(ac: AudioContext) {
  const t = ac.currentTime;
  const o = ac.createOscillator();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.5);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.6);
  noise(ac, 0, 0.25, 0.25, 900);
}

export function playSfx(kind: Sfx, enabled: boolean) {
  if (!enabled) return;
  const ac = audio();
  if (!ac) return;
  try {
    switch (kind) {
      case 'card':
        noise(ac, 0, 0.12, 0.12, 2500);
        break;
      case 'max':
        [784, 988, 1175, 1568].forEach((f, i) => bell(ac, f, i * 0.08, i === 3 ? 0.8 : 0.45));
        break;
      case 'win':
        [523, 659, 784].forEach((f, i) => bell(ac, f, i * 0.12, 0.3));
        bell(ac, 1047, 0.38, 0.9);
        bell(ac, 784, 0.38, 0.9, 0.09);
        break;
      case 'bust':
        boom(ac);
        break;
      case 'double':
        bell(ac, 196, 0, 0.12, 0.3);
        bell(ac, 196, 0.12, 0.12, 0.3);
        bell(ac, 1319, 0.26, 0.6);
        bell(ac, 1047, 0.26, 0.6, 0.1);
        break;
    }
  } catch {
    // Som é um extra: nunca pode partir o jogo.
  }
}
