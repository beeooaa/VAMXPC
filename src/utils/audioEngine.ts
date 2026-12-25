import { getSpeechLocaleForLang } from '../data/vamxSpec';
import { ListenMode } from '../types/vamx';

type NoticeListener = (message: string) => void;

class VamxAudioEngine {
  private ctx: AudioContext | null = null;
  private activeOscillators: OscillatorNode[] = [];
  private activeAudioEl: HTMLAudioElement | null = null;
  private audioCache = new Map<string, string>();
  private inflight = new Map<string, Promise<{ url: string | null; error?: string; code?: string }>>();
  private playbackSeq = 0;
  private noticeListeners = new Set<NoticeListener>();
  private ttsUnavailable = false;
  private lastNoticeAt = 0;

  public onNotice(listener: NoticeListener): () => void {
    this.noticeListeners.add(listener);
    return () => {
      this.noticeListeners.delete(listener);
    };
  }

  private emitNotice(message: string) {
    const now = Date.now();
    if (now - this.lastNoticeAt < 4000) return;
    this.lastNoticeAt = now;
    this.noticeListeners.forEach((fn) => fn(message));
  }

  public resetTtsAvailability() {
    this.ttsUnavailable = false;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    this.playbackSeq += 1;
    this.activeOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore stopped oscillator
      }
    });
    this.activeOscillators = [];
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.pause();
        this.activeAudioEl.currentTime = 0;
      } catch {
        // ignore audio pause errors
      }
      this.activeAudioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel errors
      }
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
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.02, volume * 0.35),
        now + idx * 0.14 + 0.03
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.3);
      this.activeOscillators.push(osc);
    });
  }

  private async fetchNaturalTtsUrl(
    text: string,
    language: string
  ): Promise<{ url: string | null; error?: string; code?: string }> {
    const key = `${language}|${text}`;
    const cached = this.audioCache.get(key);
    if (cached) return { url: cached };

    const pending = this.inflight.get(key);
    if (pending) return pending;

    const promise = (async () => {
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            language,
            voice: 'Zephyr',
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          audioBase64?: string;
          mimeType?: string;
          code?: string;
          error?: string;
        };
        if (!resp.ok || !data.audioBase64) {
          if (resp.status === 503 || data.code === 'NO_API_KEY') {
            this.ttsUnavailable = true;
            return {
              url: null,
              code: 'NO_API_KEY',
              error: '自然语音需在 Settings > Secrets 配置 GEMINI_API_KEY 后启用',
            };
          }
          return {
            url: null,
            error: data.error || '自然语音合成失败，请稍后重试',
          };
        }

        const byteChars = window.atob(data.audioBase64);
        const bytes = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i += 1) {
          bytes[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const url = URL.createObjectURL(blob);
        if (this.audioCache.size >= 80) {
          const oldest = this.audioCache.keys().next().value;
          if (oldest) {
            const oldUrl = this.audioCache.get(oldest);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            this.audioCache.delete(oldest);
          }
        }
        this.audioCache.set(key, url);
        return { url };
      } catch {
        return { url: null, error: '语音服务连接失败，请检查网络后重试' };
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, promise);
    return promise;
  }

  public speakUtterance(
    text: string,
    lang: string,
    volume = 0.85,
    onEnd?: () => void,
    rate = 1.02
  ) {
    const clean = (text || '').trim();
    if (!clean || typeof window === 'undefined') {
      onEnd?.();
      return;
    }

    this.stopAllTones();
    const mySeq = this.playbackSeq;
    const speechLocale = getSpeechLocaleForLang(lang);

    if (this.ttsUnavailable) {
      this.emitNotice('自然语音需在 Settings > Secrets 配置 GEMINI_API_KEY 后启用');
      onEnd?.();
      return;
    }

    // Clip overly long passages to match /api/tts limit cleanly
    const ttsText = clean.slice(0, 480);

    void this.fetchNaturalTtsUrl(ttsText, speechLocale).then(({ url, error }) => {
      if (this.playbackSeq !== mySeq) return;
      if (!url) {
        if (error) this.emitNotice(error);
        onEnd?.();
        return;
      }

      const audio = new Audio(url);
      audio.volume = Math.min(1, Math.max(0, volume));
      audio.playbackRate = Math.min(1.8, Math.max(0.6, rate));
      this.activeAudioEl = audio;

      const finish = () => {
        if (this.activeAudioEl === audio) {
          this.activeAudioEl = null;
        }
        if (this.playbackSeq === mySeq) {
          onEnd?.();
        }
      };

      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(() => {
        this.emitNotice('浏览器拦截了自动播放，请点击句子朗读按钮试听');
        finish();
      });
    });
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
      this.playTestTone('speaker', (originalVol / 100) * 0.45);
      setTimeout(() => {
        this.playTestTone('interpreter', interpretedVol / 100);
        this.speakUtterance(interpretedText, targetLang, interpretedVol / 100);
      }, 220);
    }
  }
}

export const audioEngine = new VamxAudioEngine();
