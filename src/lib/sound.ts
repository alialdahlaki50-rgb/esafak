// إنذار صوتي بسيط عبر WebAudio (يتطلب نقرة واحدة من المستخدم لفتح الصوت في المتصفح)
let ctx: AudioContext | null = null;

export function unlockSound() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = ctx || new AC();
    void ctx.resume();
  } catch { /* لا صوت */ }
}

export const soundReady = () => ctx?.state === 'running';

export function beep(n = 3, hi = 880) {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = i % 2 ? hi * 0.75 : hi;
      g.gain.setValueAtTime(0.08, t + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.22 + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.22);
      o.stop(t + i * 0.22 + 0.21);
    }
  } catch { /* تجاهل */ }
  if ('vibrate' in navigator) navigator.vibrate?.([200, 100, 200]);
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlockSound, { capture: true });
}
