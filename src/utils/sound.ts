let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playCheckInChime(kind: 'present' | 'late' | 'error'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = (freq: number, start: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.14) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration);
  };

  if (kind === 'present') {
    // Crisp uplifting major triad chime (C5 - E5 - G5)
    playTone(523.25, now, 0.22, 'triangle', 0.14);
    playTone(659.25, now + 0.08, 0.24, 'triangle', 0.14);
    playTone(783.99, now + 0.16, 0.36, 'sine', 0.16);
  } else if (kind === 'late') {
    // Warm double chime (D5 - F#5)
    playTone(587.33, now, 0.2, 'triangle', 0.12);
    playTone(739.99, now + 0.11, 0.28, 'sine', 0.12);
  } else {
    // Subtle low double-tap error tone
    playTone(220, now, 0.12, 'triangle', 0.12);
    playTone(185, now + 0.13, 0.18, 'triangle', 0.12);
  }
}
