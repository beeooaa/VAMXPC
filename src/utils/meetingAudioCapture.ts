import { AudioSourceMode } from '../types/meetingNotes';

export interface AudioCaptureCallbacks {
  onLevel: (level: number, bars: number[]) => void;
  onStatusChange: (status: {
    micPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
    systemAudioActive: boolean;
    deviceLabel: string;
    warning?: string;
    disconnected?: boolean;
  }) => void;
  onAudioBlob?: (blobUrl: string) => void;
}

export class MeetingAudioCaptureEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private sysStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId: number | null = null;
  private paused = false;
  private callbacks: AudioCaptureCallbacks | null = null;
  private lowSignalFrames = 0;

  async start(mode: AudioSourceMode, callbacks: AudioCaptureCallbacks): Promise<{
    ok: boolean;
    micDeviceName: string;
    systemAudioActive: boolean;
    warning?: string;
    error?: string;
  }> {
    this.stop();
    this.callbacks = callbacks;
    this.paused = false;
    this.chunks = [];
    this.lowSignalFrames = 0;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      return {
        ok: false,
        micDeviceName: '不可用',
        systemAudioActive: false,
        error: '当前浏览器环境不支持音视频采集接口（请使用 HTTPS 或 localhost 的 Chrome/Edge/Safari）。',
      };
    }

    let micDeviceName = '未连接麦克风';
    let systemAudioActive = false;
    let warning: string | undefined;

    try {
      const wantMic = mode === 'auto' || mode === 'mic' || mode === 'mic+system' || mode === 'hardware';
      const wantSystem = mode === 'system' || mode === 'mic+system';

      if (wantMic) {
        try {
          this.micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          const track = this.micStream.getAudioTracks()[0];
          micDeviceName = track?.label || (mode === 'hardware' ? '外部录音设备（默认输入）' : '默认麦克风');
          track?.addEventListener('ended', () => {
            this.callbacks?.onStatusChange({
              micPermission: 'granted',
              systemAudioActive: Boolean(this.sysStream?.getAudioTracks().some((t) => t.readyState === 'live')),
              deviceLabel: micDeviceName,
              warning: '检测到麦克风已断开，请重新连接或切换音源。',
              disconnected: true,
            });
          });
        } catch (err) {
          const isDenied =
            err instanceof DOMException &&
            (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
          if (!wantSystem) {
            this.callbacks?.onStatusChange({
              micPermission: isDenied ? 'denied' : 'unknown',
              systemAudioActive: false,
              deviceLabel: '未授权',
              warning: isDenied
                ? '麦克风权限未授权，请允许浏览器访问麦克风后再开始录音（不启动虚假录音）。'
                : '未检测到可用麦克风设备，请检查硬件连接后重试。',
            });
            return {
              ok: false,
              micDeviceName: '未授权',
              systemAudioActive: false,
              error: isDenied
                ? '麦克风权限被拒绝。请在浏览器地址栏开启麦克风权限后重试。'
                : '未检测到可用麦克风设备，无法启动真实录音。',
            };
          }
          warning = '麦克风未授权或不可用，仅尝试采集系统音频。';
        }
      }

      if (wantSystem && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
        try {
          const displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          // Stop video track immediately if we only need audio
          displayStream.getVideoTracks().forEach((vt) => vt.stop());
          const sysAudioTracks = displayStream.getAudioTracks();
          if (sysAudioTracks.length > 0) {
            this.sysStream = new MediaStream(sysAudioTracks);
            systemAudioActive = true;
            sysAudioTracks[0].addEventListener('ended', () => {
              this.callbacks?.onStatusChange({
                micPermission: this.micStream ? 'granted' : 'unknown',
                systemAudioActive: false,
                deviceLabel: micDeviceName,
                warning: '系统音频共享已停止，可继续使用麦克风或重新连接系统音频。',
              });
            });
          } else {
            warning = '所选窗口未包含音频轨，请在系统弹窗中勾选「共享音频」以仅采集会议声音（不录制画面）。';
          }
        } catch {
          if (!this.micStream) {
            return {
              ok: false,
              micDeviceName: '不可用',
              systemAudioActive: false,
              error: '未能获取会议软件音频权限。你仍可切换为「仅麦克风」继续记录；桌面端授权仅用于采集声音，不会录制屏幕画面。',
            };
          }
          warning = '系统音频未开启，当前仅使用麦克风记录（如需采集对方声音，可在音频设置中重新开启）。';
        }
      } else if (wantSystem && !this.micStream) {
        return {
          ok: false,
          micDeviceName: '不可用',
          systemAudioActive: false,
          error: '当前浏览器不支持直接采集系统音频，请切换至 Chrome/Edge 或选择「麦克风」音源。',
        };
      }

      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }

      const destination = this.ctx.createMediaStreamDestination();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.72;

      if (this.micStream) {
        const micSrc = this.ctx.createMediaStreamSource(this.micStream);
        micSrc.connect(this.analyser);
        micSrc.connect(destination);
      }
      if (this.sysStream) {
        const sysSrc = this.ctx.createMediaStreamSource(this.sysStream);
        sysSrc.connect(this.analyser);
        sysSrc.connect(destination);
      }

      // Real local recording via MediaRecorder
      try {
        if (typeof MediaRecorder !== 'undefined') {
          this.mediaRecorder = new MediaRecorder(destination.stream);
          this.mediaRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              this.chunks.push(ev.data);
            }
          };
          this.mediaRecorder.start(1000);
        }
      } catch {
        // MediaRecorder optional fallback for unsupported codecs
      }

      this.callbacks?.onStatusChange({
        micPermission: this.micStream ? 'granted' : 'prompt',
        systemAudioActive,
        deviceLabel: micDeviceName,
        warning,
      });

      this.startMeterLoop(micDeviceName, systemAudioActive);

      return {
        ok: true,
        micDeviceName,
        systemAudioActive,
        warning,
      };
    } catch (err) {
      this.stop();
      return {
        ok: false,
        micDeviceName: '错误',
        systemAudioActive: false,
        error: err instanceof Error ? err.message : '音频设备启动失败',
      };
    }
  }

  private startMeterLoop(deviceLabel: string, systemAudioActive: boolean) {
    if (!this.analyser) return;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    const barCount = 8;

    const tick = () => {
      if (!this.analyser) return;
      if (this.paused) {
        this.callbacks?.onLevel(0, new Array(barCount).fill(4));
        this.rafId = requestAnimationFrame(tick);
        return;
      }

      this.analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const avg = data.length > 0 ? sum / data.length : 0;
      const normLevel = Math.min(100, Math.round((avg / 140) * 100));

      const bars: number[] = [];
      const step = Math.max(1, Math.floor(data.length / barCount));
      for (let b = 0; b < barCount; b++) {
        let bucket = 0;
        for (let j = 0; j < step; j++) {
          bucket += data[b * step + j] || 0;
        }
        const val = Math.round(((bucket / step) / 180) * 100);
        bars.push(Math.max(4, Math.min(100, val)));
      }

      if (normLevel < 2) {
        this.lowSignalFrames += 1;
        if (this.lowSignalFrames === 240) {
          this.callbacks?.onStatusChange({
            micPermission: this.micStream ? 'granted' : 'prompt',
            systemAudioActive,
            deviceLabel,
            warning: '长时间未检测到有效声音输入，请确认麦克风未静音或切换音源。',
          });
        }
      } else {
        if (this.lowSignalFrames >= 240) {
          this.callbacks?.onStatusChange({
            micPermission: this.micStream ? 'granted' : 'prompt',
            systemAudioActive,
            deviceLabel,
            warning: undefined,
          });
        }
        this.lowSignalFrames = 0;
      }

      this.callbacks?.onLevel(normLevel, bars);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.paused = true;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      try {
        this.mediaRecorder.pause();
      } catch {
        // ignore
      }
    }
    this.callbacks?.onLevel(0, new Array(8).fill(4));
  }

  resume() {
    this.paused = false;
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      try {
        this.mediaRecorder.resume();
      } catch {
        // ignore
      }
    }
  }

  stop(): string | null {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    let blobUrl: string | null = null;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    if (this.chunks.length > 0) {
      try {
        const blob = new Blob(this.chunks, { type: 'audio/webm' });
        blobUrl = URL.createObjectURL(blob);
        this.callbacks?.onAudioBlob?.(blobUrl);
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    this.chunks = [];

    this.micStream?.getTracks().forEach((t) => t.stop());
    this.sysStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    this.sysStream = null;

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.callbacks?.onLevel(0, new Array(8).fill(4));
    return blobUrl;
  }
}

export const meetingAudioCapture = new MeetingAudioCaptureEngine();

export interface LiveSpeechRecognitionHandle {
  stop: () => void;
}

export function startBrowserSpeechRecognition(opts: {
  lang: string;
  onFinalText: (text: string) => void;
  onInterimText: (text: string) => void;
  onError?: (err: string) => void;
}): LiveSpeechRecognitionHandle | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;

  let active = true;
  const rec = new Ctor();
  const localeMap: Record<string, string> = {
    zh: 'zh-CN',
    en: 'en-US',
    vi: 'vi-VN',
    ja: 'ja-JP',
    ko: 'ko-KR',
    fr: 'fr-FR',
    de: 'de-DE',
    es: 'es-ES',
    th: 'th-TH',
  };
  rec.lang = opts.lang === 'auto' ? (typeof navigator !== 'undefined' ? navigator.language || 'zh-CN' : 'zh-CN') : localeMap[opts.lang] || 'zh-CN';
  rec.continuous = true;
  rec.interimResults = true;

  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript || '';
      if (result.isFinal) {
        if (text.trim()) opts.onFinalText(text.trim());
      } else {
        interim += text;
      }
    }
    opts.onInterimText(interim);
  };

  rec.onerror = (e) => {
    if (e.error && e.error !== 'no-speech' && e.error !== 'aborted') {
      opts.onError?.(e.error);
    }
  };

  rec.onend = () => {
    if (active) {
      try {
        rec.start();
      } catch {
        // ignore restart race
      }
    }
  };

  try {
    rec.start();
  } catch {
    return null;
  }

  return {
    stop: () => {
      active = false;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
  };
}

export function formatClockMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatNowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatNowFull(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
