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
  onDualTrackBlobs?: (result: {
    originalBlobUrl?: string;
    interpretedBlobUrl?: string;
    status: 'both' | 'original-only' | 'unavailable';
    note: string;
  }) => void;
}

export function detectDesktopRuntime(): 'desktop' | 'web' {
  if (typeof window === 'undefined') return 'web';
  const win = window as unknown as {
    electronAPI?: unknown;
    vamxDesktop?: unknown;
    __TAURI__?: unknown;
  };
  if (win.vamxDesktop || win.electronAPI || win.__TAURI__) return 'desktop';
  if (typeof navigator !== 'undefined' && /Electron|Tauri/i.test(navigator.userAgent)) {
    return 'desktop';
  }
  return 'web';
}

function getPreferredAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

export class MeetingAudioCaptureEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private sysStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private originalRecorder: MediaRecorder | null = null;
  private interpretedRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private originalChunks: Blob[] = [];
  private interpretedChunks: Blob[] = [];
  private dualTrackEnabled = false;
  private rafId: number | null = null;
  private paused = false;
  private callbacks: AudioCaptureCallbacks | null = null;
  private lowSignalFrames = 0;

  hasReusableSystemAudio(): boolean {
    return Boolean(this.sysStream?.getAudioTracks().some((t) => t.readyState === 'live'));
  }

  releaseSystemAudio() {
    if (this.sysStream) {
      this.sysStream.getTracks().forEach((t) => t.stop());
      this.sysStream = null;
    }
    this.callbacks?.onStatusChange({
      micPermission: this.micStream ? 'granted' : 'unknown',
      systemAudioActive: false,
      deviceLabel: this.micStream?.getAudioTracks()[0]?.label || '默认麦克风',
      warning: undefined,
    });
  }

  async start(
    mode: AudioSourceMode,
    callbacks: AudioCaptureCallbacks,
    options?: { dualTrack?: boolean }
  ): Promise<{
    ok: boolean;
    micDeviceName: string;
    systemAudioActive: boolean;
    warning?: string;
    error?: string;
  }> {
    const wantSystemPrecheck = mode === 'system' || mode === 'mic+system' || mode === 'auto';
    this.stop({ keepSystemStream: wantSystemPrecheck });
    this.callbacks = callbacks;
    this.paused = false;
    this.chunks = [];
    this.originalChunks = [];
    this.interpretedChunks = [];
    this.dualTrackEnabled = Boolean(options?.dualTrack);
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

    const isDesktop = detectDesktopRuntime() === 'desktop';
    try {
      const wantMic = mode === 'auto' || mode === 'mic' || mode === 'mic+system' || mode === 'hardware';
      // Default to capturing both computer system audio and microphone whenever possible
      const wantSystem = mode === 'system' || mode === 'mic+system' || mode === 'auto';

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

      if (wantSystem && this.hasReusableSystemAudio()) {
        systemAudioActive = true;
      } else if (wantSystem && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
        try {
          const displayOptions = {
            video: true,
            audio: true,
            systemAudio: 'include',
            selfBrowserSurface: 'exclude',
            surfaceSwitching: 'include',
          } as DisplayMediaStreamOptions;
          const displayStream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
          // Never retain screen video when only recording audio: stop and detach all video tracks immediately
          displayStream.getVideoTracks().forEach((vt) => {
            vt.stop();
            try {
              displayStream.removeTrack(vt);
            } catch {
              // ignore
            }
          });
          const sysAudioTracks = displayStream.getAudioTracks();
          if (sysAudioTracks.length > 0) {
            this.sysStream = new MediaStream(sysAudioTracks);
            systemAudioActive = true;
            sysAudioTracks[0].addEventListener('ended', () => {
              this.sysStream = null;
              this.callbacks?.onStatusChange({
                micPermission: this.micStream ? 'granted' : 'unknown',
                systemAudioActive: false,
                deviceLabel: micDeviceName,
                warning: '系统音频共享已停止，可继续使用麦克风或重新连接系统音频。',
              });
            });
          } else {
            warning = isDesktop
              ? '未检测到系统音频输入，请检查桌面端系统音频授权（仅采集声音，不录制屏幕画面）。'
              : '所选标签页/窗口未包含音频轨，请在浏览器弹窗中勾选「同时分享系统音频」（仅采集声音，不录制画面）。';
          }
        } catch {
          if (!this.micStream) {
            return {
              ok: false,
              micDeviceName: '不可用',
              systemAudioActive: false,
              error: isDesktop
                ? '未能获取系统音频权限。桌面端完成一次授权后可免重复弹窗；也可先使用「仅麦克风」继续记录。'
                : '未能获取会议系统音频权限。你仍可切换为「仅麦克风」继续记录；浏览器授权仅用于采集声音，不会录制屏幕画面。',
            };
          }
          warning = isDesktop
            ? '系统音频未开启，当前仅使用麦克风记录；完成桌面端系统授权后可避免重复弹窗。'
            : '系统音频未开启，当前仅使用麦克风记录（按浏览器要求需手动勾选共享音频，不会录制屏幕画面）。';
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

      // Real local audio-only recording via MediaRecorder (never records screen video)
      try {
        if (typeof MediaRecorder !== 'undefined') {
          const audioMime = getPreferredAudioMimeType();
          const recorderOpts = audioMime ? { mimeType: audioMime } : undefined;
          this.mediaRecorder = recorderOpts
            ? new MediaRecorder(destination.stream, recorderOpts)
            : new MediaRecorder(destination.stream);
          this.mediaRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              this.chunks.push(ev.data);
            }
          };
          this.mediaRecorder.start(1000);

          if (this.dualTrackEnabled) {
            if (this.micStream && this.micStream.getAudioTracks().length > 0) {
              this.originalRecorder = recorderOpts
                ? new MediaRecorder(this.micStream, recorderOpts)
                : new MediaRecorder(this.micStream);
              this.originalRecorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) this.originalChunks.push(ev.data);
              };
              this.originalRecorder.start(1000);
            }
            if (this.sysStream && this.sysStream.getAudioTracks().length > 0) {
              this.interpretedRecorder = recorderOpts
                ? new MediaRecorder(this.sysStream, recorderOpts)
                : new MediaRecorder(this.sysStream);
              this.interpretedRecorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) this.interpretedChunks.push(ev.data);
              };
              this.interpretedRecorder.start(1000);
            } else if (!warning) {
              warning = '当前仅获取到发言人原声轨；如需独立保存人工同传译音轨，请在音频采集时授权系统/译员独立音轨。';
            }
          }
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
    [this.mediaRecorder, this.originalRecorder, this.interpretedRecorder].forEach((rec) => {
      if (rec && rec.state === 'recording') {
        try {
          rec.pause();
        } catch {
          // ignore
        }
      }
    });
    this.callbacks?.onLevel(0, new Array(8).fill(4));
  }

  resume() {
    this.paused = false;
    [this.mediaRecorder, this.originalRecorder, this.interpretedRecorder].forEach((rec) => {
      if (rec && rec.state === 'paused') {
        try {
          rec.resume();
        } catch {
          // ignore
        }
      }
    });
  }

  stop(options?: { keepSystemStream?: boolean }): string | null {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    let blobUrl: string | null = null;
    let originalBlobUrl: string | undefined;
    let interpretedBlobUrl: string | undefined;
    [this.mediaRecorder, this.originalRecorder, this.interpretedRecorder].forEach((rec) => {
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
    });
    if (this.chunks.length > 0) {
      try {
        const blob = new Blob(this.chunks, { type: 'audio/webm' });
        blobUrl = URL.createObjectURL(blob);
        this.callbacks?.onAudioBlob?.(blobUrl);
      } catch {
        // ignore
      }
    }
    if (this.dualTrackEnabled) {
      if (this.originalChunks.length > 0) {
        try {
          originalBlobUrl = URL.createObjectURL(new Blob(this.originalChunks, { type: 'audio/webm' }));
        } catch {
          // ignore
        }
      }
      if (this.interpretedChunks.length > 0) {
        try {
          interpretedBlobUrl = URL.createObjectURL(new Blob(this.interpretedChunks, { type: 'audio/webm' }));
        } catch {
          // ignore
        }
      }
      const status: 'both' | 'original-only' | 'unavailable' =
        originalBlobUrl && interpretedBlobUrl
          ? 'both'
          : originalBlobUrl || interpretedBlobUrl
          ? 'original-only'
          : 'unavailable';
      const note =
        status === 'both'
          ? '已分别保存发言人原声音轨与人工同传译音轨'
          : originalBlobUrl
          ? '仅获取到发言人原声轨；未能获取独立人工译音轨（可能缺少系统/译员音轨权限）'
          : interpretedBlobUrl
          ? '仅获取到人工同传译音轨；未能获取独立发言人原声轨'
          : '当前浏览器环境未能保存独立音轨';
      this.callbacks?.onDualTrackBlobs?.({
        originalBlobUrl,
        interpretedBlobUrl,
        status,
        note,
      });
    }
    this.mediaRecorder = null;
    this.originalRecorder = null;
    this.interpretedRecorder = null;
    this.chunks = [];
    this.originalChunks = [];
    this.interpretedChunks = [];
    this.dualTrackEnabled = false;

    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    if (!options?.keepSystemStream) {
      this.sysStream?.getTracks().forEach((t) => t.stop());
      this.sysStream = null;
    }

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
