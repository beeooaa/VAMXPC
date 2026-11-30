import { getSpeechLocaleForLang } from '../data/vamxSpec';
import { ListenMode } from '../types/vamx';

class VamxAudioEngine {
  private ctx: AudioContext | null = null;
  private activeOscillators: OscillatorNode[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public stopAllTones() {
    this.activeOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore stopped oscillator
      }
    });
    this.activeOscillators = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public playTestTone(role: 'speaker' | 'interpreter' | 'audience', volume = 0.25) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs =
      role === 'speaker'
        ? [440, 554.37] // A4 -> C#5 warm original voice cue
        : role === 'interpreter'
        ? [523.25, 659.25] // C5 -> E5 clear interpreter cue
        : [587.33, 783.99]; // D5 -> G5 audience verification chime

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.02, volume * 0.35), now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.3);
      this.activeOscillators.push(osc);
    });
  }

  public speakUtterance(
    text: string,
    lang: string,
    volume = 0.85,
    onEnd?: () => void,
    rate = 1.02
  ) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) setTimeout(onEnd, 900);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = getSpeechLocaleForLang(lang);
      utter.volume = Math.min(1, Math.max(0, volume));
      utter.rate = Math.min(2, Math.max(0.6, rate));
      utter.onend = () => onEnd?.();
      utter.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utter);
    } catch {
      if (onEnd) setTimeout(onEnd, 900);
    }
  }

  public playDualTrackSample(
    mode: ListenMode,
    originalVol: number,
    interpretedVol: number,
    originalText: string,
    interpretedText: string,
    targetLang: string,
    sourceLang = 'zh'
  ) {
    this.stopAllTones();
    if (mode === 'original') {
      this.playTestTone('speaker', originalVol / 100);
      this.speakUtterance(originalText, sourceLang, originalVol / 100);
    } else if (mode === 'interpreted') {
      this.playTestTone('interpreter', interpretedVol / 100);
      this.speakUtterance(interpretedText, targetLang, interpretedVol / 100);
    } else {
      // Mixed mode: brief harmonic tone representing dual tracks + primary interpreted voice
      this.playTestTone('speaker', (originalVol / 100) * 0.45);
      setTimeout(() => {
        this.playTestTone('interpreter', interpretedVol / 100);
        this.speakUtterance(interpretedText, targetLang, interpretedVol / 100);
      }, 220);
    }
  }
}

export const audioEngine = new VamxAudioEngine();
