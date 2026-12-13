// Synthesized coin drop chime + simulated Portuguese voice confirmation

export function playKaiuChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Two-tone warm metallic coin landing + confirmation chord
    const notes = [
      { freq: 587.33, start: 0, dur: 0.14, gain: 0.14 }, // D5
      { freq: 880.0, start: 0.11, dur: 0.28, gain: 0.16 }, // A5
      { freq: 1174.66, start: 0.21, dur: 0.36, gain: 0.12 }, // D6
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Silent fallback if browser blocks autoplay audio
  }
}

export function speakKaiuConfirmation(
  message: string,
  onStart?: () => void,
  onEnd?: () => void
): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onStart?.();
      globalThis.setTimeout(() => onEnd?.(), 2600);
      return;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(message);
    const voices = window.speechSynthesis.getVoices();
    const ptVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('pt-ao')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('pt-pt')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('pt'));

    if (ptVoice) {
      utter.voice = ptVoice;
      utter.lang = ptVoice.lang;
    } else {
      utter.lang = 'pt-PT';
    }
    utter.rate = 0.98;
    utter.pitch = 1.02;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      onEnd?.();
    };

    utter.onstart = () => onStart?.();
    utter.onend = done;
    utter.onerror = done;

    onStart?.();
    window.speechSynthesis.speak(utter);

    // Safety timeout in case speechSynthesis doesn't emit onend in headless/muted browsers
    window.setTimeout(done, 4500);
  } catch {
    onStart?.();
    window.setTimeout(() => onEnd?.(), 2200);
  }
}
