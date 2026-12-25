import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileAudio,
  History,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MoreHorizontal,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEFAULT_REALTIME_SETTINGS, REALTIME_QUICK_SAMPLES } from '../data/realtimeSpec';
import {
  SUBTITLE_LANGUAGE_CATALOG,
  getCatalogLangLabel,
  getSpeechLocaleForLang,
} from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import {
  BillingConfig,
  MeteredServiceKey,
  RealtimeMode,
  RealtimeProjectionMode,
  RealtimeSession,
  RealtimeTranslationSettings,
  RealtimeUtterance,
  SubtitleLangCode,
} from '../types/vamx';
import { audioEngine } from '../utils/audioEngine';
import { DEFAULT_BILLING_CONFIG, getThresholdAlertLevel } from '../utils/billingEngine';
import { QuickRechargeModal } from './QuickRechargeModal';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface RealtimeTranslateViewProps {
  sessions: RealtimeSession[];
  onSaveSession: (session: RealtimeSession) => void;
  onOpenWorkbench?: () => void;
  billingConfig?: BillingConfig;
  availableMinutes?: number;
  onDeductMinutes?: (params: {
    serviceKey: MeteredServiceKey;
    rawMinutes: number;
    rawDurationSec: number;
    sessionKey: string;
    title: string;
    detailPrefix?: string;
  }) => { ok: boolean; consumedMin: number; breakdownText?: string };
  onBuyMinutesPack?: (minutes: number, priceLabel: string) => void;
  onGenerateSummaryFromSession?: (session: RealtimeSession) => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDateSlashNow(): string {
  const d = new Date();
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

function toSpeechBcp47(lang: SubtitleLangCode): string {
  return getSpeechLocaleForLang(lang);
}

function detectSpokenLang(text: string, fallback: SubtitleLangCode): SubtitleLangCode {
  const trimmed = text.trim();
  if (/[\u3040-\u30ff]/.test(trimmed)) return 'ja';
  if (/[\uac00-\ud7af]/.test(trimmed)) return 'ko';
  if (/[\u0e00-\u0e7f]/.test(trimmed)) return 'th';
  if (/[\u0600-\u06ff]/.test(trimmed)) return 'ar';
  if (/[\u0400-\u04ff]/.test(trimmed)) return 'ru';
  if (/[\u0900-\u097f]/.test(trimmed)) return 'hi';
  if (/[\u4e00-\u9fff]/.test(trimmed)) return 'zh';
  if (
    /[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/.test(
      trimmed
    )
  ) {
    return 'vi';
  }
  if (/^[a-zA-Z0-9\s.,?!'"-]+$/.test(trimmed)) return 'en';
  return fallback;
}

export const RealtimeTranslateView: React.FC<RealtimeTranslateViewProps> = ({
  sessions,
  onSaveSession,
  billingConfig = DEFAULT_BILLING_CONFIG,
  availableMinutes = 3000,
  onDeductMinutes,
  onBuyMinutesPack,
  onGenerateSummaryFromSession,
}) => {
  const { t, locale } = useI18n();
  const rt = t.realtime;
  const langLabel = (code: SubtitleLangCode) => getCatalogLangLabel(code, locale);

  const [viewMode, setViewMode] = useState<'live' | 'history'>('live');
  const [sourceLang, setSourceLang] = useState<SubtitleLangCode>('zh');
  const [targetLang, setTargetLang] = useState<SubtitleLangCode>('vi');
  const [inputLangs, setInputLangs] = useState<SubtitleLangCode[]>(['zh']);
  const [targetLangs, setTargetLangs] = useState<SubtitleLangCode[]>(['vi']);
  const [outputLayout, setOutputLayout] = useState<'unified' | 'per-source'>('unified');
  const [perSourceTargets, setPerSourceTargets] = useState<
    Partial<Record<SubtitleLangCode, SubtitleLangCode[]>>
  >({});
  const [fallbackTargets, setFallbackTargets] = useState<SubtitleLangCode[]>(['vi']);
  const [onlySelectedInputLangs, setOnlySelectedInputLangs] = useState(false);
  const [mode, setMode] = useState<RealtimeMode>('multilingual');
  const isMultilingual = mode === 'multilingual' || mode === 'bilingual';
  const [sessionState, setSessionState] = useState<'idle' | 'listening' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [utterances, setUtterances] = useState<RealtimeUtterance[]>([]);
  const [interimText, setInterimText] = useState('');
  const [draftInput, setDraftInput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);

  const [settings, setSettings] = useState<RealtimeTranslationSettings>(DEFAULT_REALTIME_SETTINGS);
  const [onlyTranslation, setOnlyTranslation] = useState(false);
  const [focusReading, setFocusReading] = useState(false);
  const [projectionMode, setProjectionMode] = useState<RealtimeProjectionMode>('none');
  const [projBilingual, setProjBilingual] = useState(true);
  const [projAutoScroll, setProjAutoScroll] = useState(true);

  const [showProjMenu, setShowProjMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'translate' | 'tts' | 'devices'>('translate');
  const [audioInputs, setAudioInputs] = useState<string[]>(['系统默认', '桌面指向性麦克风', '蓝牙会议麦']);
  const [audioOutputs, setAudioOutputs] = useState<string[]>(['系统默认']);
  const [selectedOutput, setSelectedOutput] = useState('系统默认');
  const [deviceStatus, setDeviceStatus] = useState<string | null>(null);
  const [showSamples, setShowSamples] = useState(false);
  const [lastSavedSession, setLastSavedSession] = useState<RealtimeSession | null>(null);

  const [speakingUtteranceId, setSpeakingUtteranceId] = useState<string | null>(null);
  const [isReadingAllHistory, setIsReadingAllHistory] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [dismissedWarnLevel, setDismissedWarnLevel] = useState<30 | 10 | 5 | null>(null);
  const [sessionCostSummary, setSessionCostSummary] = useState<{
    durationSec: number;
    consumedMin: number;
    multiplier: number;
    serviceLabel: string;
    reason?: string;
  } | null>(null);
  const activeBillingKeyRef = useRef<string>(`rt-bill-${Date.now()}`);
  const activeServiceKey: MeteredServiceKey = settings.autoRead ? 'realtimeVoice' : 'realtimeText';
  const activeMultiplier = billingConfig.multipliers[activeServiceKey];
  const activeServiceLabel = settings.autoRead ? '实时语音翻译' : '实时文字翻译';
  const estRemainingMin =
    activeMultiplier > 0 ? Math.floor(Math.max(0, availableMinutes) / activeMultiplier) : availableMinutes;
  const warnLevel =
    sessionState === 'listening'
      ? getThresholdAlertLevel(estRemainingMin, billingConfig.warningThresholdsMin)
      : null;

  // History view state
  const [historyDate, setHistoryDate] = useState('');
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyPairFilter, setHistoryPairFilter] = useState<'all' | string>('all');
  const [selectedHistorySession, setSelectedHistorySession] = useState<RealtimeSession | null>(
    null
  );
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const projMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const projEndRef = useRef<HTMLDivElement | null>(null);
  const fullscreenRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const sessionStateRef = useRef<'idle' | 'listening' | 'paused'>('idle');
  sessionStateRef.current = sessionState;
  const elapsedSecRef = useRef(0);
  elapsedSecRef.current = elapsedSec;
  const readAllCancelRef = useRef(false);

  const langOptions: Array<{ code: SubtitleLangCode; label: string }> = useMemo(
    () =>
      SUBTITLE_LANGUAGE_CATALOG.map((item) => ({
        code: item.code,
        label: getCatalogLangLabel(item.code, locale),
      })),
    [locale]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    return audioEngine.onNotice((msg) => {
      showToast(msg);
    });
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (projMenuRef.current && !projMenuRef.current.contains(e.target as Node)) {
        setShowProjMenu(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (sessionState !== 'listening') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionState]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    if (projAutoScroll) {
      projEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [utterances.length, interimText, projAutoScroll]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && projectionMode === 'fullscreen') {
        exitFullscreenSafe();
        setProjectionMode('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projectionMode]);

  useEffect(() => {
    return () => {
      stopSpeechRecognition();
      audioEngine.stopAllTones();
    };
  }, []);

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setInterimText('');
  };

  const translateAndAppend = async (rawText: string) => {
    const cleanText = rawText.trim();
    if (!cleanText) return;

    let src: SubtitleLangCode = sourceLang;
    let targets: SubtitleLangCode[] = [targetLang];

    if (isMultilingual) {
      src = detectSpokenLang(cleanText, sourceLang);
      const isSelectedInput = inputLangs.includes(src);
      if (onlySelectedInputLangs && !isSelectedInput) {
        showToast(`已跳过非所选输入语言（${langLabel(src)}）`);
        return;
      }
      if (outputLayout === 'per-source') {
        const mapped = isSelectedInput
          ? perSourceTargets[src] || inputLangs.filter((l) => l !== src)
          : fallbackTargets;
        const filtered = mapped.filter((l) => l !== src);
        if (filtered.length > 0) {
          targets = filtered;
        } else {
          const fallbackTgt =
            targetLangs.find((l) => l !== src) ||
            inputLangs.find((l) => l !== src) ||
            (src === sourceLang ? targetLang : sourceLang);
          targets = [fallbackTgt];
        }
      } else {
        const filtered = targetLangs.filter((l) => l !== src);
        if (filtered.length > 0) {
          targets = filtered;
        } else {
          const fallbackTgt =
            inputLangs.find((l) => l !== src) ||
            (src === sourceLang ? targetLang : sourceLang);
          targets = [fallbackTgt];
        }
      }
    }

    const sec = elapsedSecRef.current;
    const baseId = `rt-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const jobs = targets.map((tgt, idx) => ({
      uttId: targets.length === 1 ? baseId : `${baseId}-${idx}`,
      tgt,
    }));

    const pendingUtts: RealtimeUtterance[] = jobs.map(({ uttId, tgt }) => ({
      id: uttId,
      timeLabel: formatDuration(sec),
      timestampSec: sec,
      sourceLang: src,
      targetLang: tgt,
      sourceText: cleanText,
      translatedText: '',
      status: 'translating',
    }));

    setUtterances((prev) => [...prev, ...pendingUtts]);
    setIsTranslating(true);

    try {
      await Promise.all(
        jobs.map(async ({ uttId, tgt }, idx) => {
          try {
            const resp = await fetch('/api/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: cleanText,
                sourceLang: src,
                targetLang: tgt,
                glossaryHints: settings.glossaryHints,
              }),
            });
            const data = (await resp.json()) as {
              translation?: string;
              terminologyMatched?: string[];
              error?: string;
            };
            if (!resp.ok || !data.translation) {
              throw new Error(data.error || 'Translation unavailable');
            }

            setUtterances((prev) =>
              prev.map((u) =>
                u.id === uttId
                  ? {
                      ...u,
                      translatedText: data.translation || '',
                      terminologyMatched: data.terminologyMatched || [],
                      status: 'done',
                    }
                  : u
              )
            );

            if (settings.autoRead && idx === 0) {
              const speakText =
                settings.ttsLangMode === 'source' ? cleanText : data.translation;
              const speakLang = settings.ttsLangMode === 'source' ? src : tgt;
              if (speakText) {
                setSpeakingUtteranceId(uttId);
                audioEngine.speakUtterance(
                  speakText,
                  speakLang,
                  0.9,
                  () => setSpeakingUtteranceId((curr) => (curr === uttId ? null : curr)),
                  settings.speechRate
                );
              }
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : '翻译请求失败';
            setUtterances((prev) =>
              prev.map((u) =>
                u.id === uttId
                  ? {
                      ...u,
                      translatedText: msg,
                      status: 'error',
                    }
                  : u
              )
            );
          }
        })
      );
    } finally {
      setIsTranslating(false);
    }
  };

  const startSpeechRecognition = (langOverride?: SubtitleLangCode) => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicNote(
        '当前浏览器环境不支持连续麦克风语音识别，您可直接在下方输入框键入句子或点击样例进行实时翻译。'
      );
      return;
    }

    stopSpeechRecognition();
    try {
      const rec = new SpeechRec();
      rec.lang = toSpeechBcp47(langOverride || sourceLang);
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            setInterimText('');
            if (text.trim()) {
              void translateAndAppend(text);
            }
          } else {
            interim += text;
          }
        }
        setInterimText(interim);
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMicNote(
            '未获取麦克风权限（仍可通过下方输入框或快速样例体验实时翻译与投屏）。'
          );
        }
      };

      rec.onend = () => {
        if (sessionStateRef.current === 'listening') {
          try {
            rec.start();
          } catch {
            // ignore restart timing error
          }
        }
      };

      rec.start();
      recognitionRef.current = rec;
      setMicNote(null);
    } catch {
      setMicNote('麦克风启动受限，您可直接通过下方输入框或快速样例测试实时翻译。');
    }
  };

  const handleStartSession = () => {
    if (activeMultiplier > 0 && availableMinutes < activeMultiplier) {
      setShowRechargeModal(true);
      showToast('当前 AI 服务分钟不足，充值后即可开始（历史记录查看与导出不受影响）');
      return;
    }
    setSessionCostSummary(null);
    setDismissedWarnLevel(null);
    activeBillingKeyRef.current = `rt-bill-${Date.now()}`;
    setSessionState('listening');
    startSpeechRecognition();
  };

  const handlePauseSession = () => {
    setSessionState('paused');
    stopSpeechRecognition();
  };

  const handleResumeSession = () => {
    if (activeMultiplier > 0 && availableMinutes < activeMultiplier) {
      setShowRechargeModal(true);
      showToast('余额已耗尽，仅暂停消耗额度的实时翻译，充值后可继续');
      return;
    }
    setSessionState('listening');
    startSpeechRecognition();
  };

  const handleEndSession = () => {
    stopSpeechRecognition();
    audioEngine.stopAllTones();
    setSpeakingUtteranceId(null);

    const finalDurationSec = Math.max(elapsedSec, utterances.length > 0 ? utterances.length * 6 : 0);
    if (finalDurationSec > 0 && onDeductMinutes) {
      const billedRawMin = Math.max(1, Math.ceil(finalDurationSec / 60));
      const res = onDeductMinutes({
        serviceKey: activeServiceKey,
        rawMinutes: billedRawMin,
        rawDurationSec: finalDurationSec,
        sessionKey: activeBillingKeyRef.current,
        title: `${activeServiceLabel}（${langLabel(sourceLang)} → ${langLabel(targetLang)}）`,
        detailPrefix: `实际时长 ${formatDuration(finalDurationSec)}`,
      });
      setSessionCostSummary({
        durationSec: finalDurationSec,
        consumedMin: res.consumedMin,
        multiplier: activeMultiplier,
        serviceLabel: activeServiceLabel,
      });
    }

    if (utterances.length > 0) {
      const newSession: RealtimeSession = {
        id: `rt-sess-${Date.now()}`,
        title: `PC 麦克风 (${settings.micLabel})`,
        deviceType: 'mic',
        sourceLang,
        targetLang,
        mode,
        createdAt: formatDateSlashNow(),
        durationSec: Math.max(elapsedSec, utterances.length * 6),
        status: '已结束',
        utterances: utterances.filter((u) => u.sourceText.trim()),
      };
      onSaveSession(newSession);
      setLastSavedSession(newSession);
      showToast(rt.savedHistoryToast);
    }

    setSessionState('idle');
    setElapsedSec(0);
    setUtterances([]);
    setMicNote(null);
  };

  // Non-blocking auto-pause if live session hits zero remaining balance
  useEffect(() => {
    if (sessionState !== 'listening' || activeMultiplier <= 0) return;
    if (availableMinutes <= 0) {
      setSessionState('paused');
      stopSpeechRecognition();
      setSessionCostSummary({
        durationSec: elapsedSec,
        consumedMin: 0,
        multiplier: activeMultiplier,
        serviceLabel: activeServiceLabel,
        reason: '额度已耗尽，已自动暂停实时翻译（已转写内容完整保留，支持查看、复制和导出）',
      });
      setShowRechargeModal(true);
    }
  }, [availableMinutes, sessionState, activeMultiplier, elapsedSec, activeServiceLabel]);

  const handleSwapLanguages = () => {
    const prevSrc = sourceLang;
    const prevTgt = targetLang;
    setSourceLang(prevTgt);
    setTargetLang(prevSrc);
    setInputLangs((prev) => (prev.length <= 1 ? [prevTgt] : prev));
    setTargetLangs((prev) => (prev.length <= 1 ? [prevSrc] : prev));
    if (sessionState === 'listening') {
      startSpeechRecognition(prevTgt);
    }
  };

  const handleSourceLangChange = (next: SubtitleLangCode) => {
    if (next === targetLang && !isMultilingual) {
      setTargetLang(sourceLang);
      setTargetLangs([sourceLang]);
    }
    setSourceLang(next);
    setInputLangs((prev) => {
      if (prev.length <= 1) return [next];
      return prev.includes(next) ? prev : [next, ...prev.slice(1)];
    });
    if (sessionState === 'listening') {
      startSpeechRecognition(next);
    }
  };

  const handleTargetLangChange = (next: SubtitleLangCode) => {
    if (next === sourceLang && !isMultilingual) {
      setSourceLang(targetLang);
      setInputLangs([targetLang]);
    }
    setTargetLang(next);
    setTargetLangs((prev) => {
      if (prev.length <= 1) return [next];
      return prev.includes(next) ? prev : [next, ...prev.slice(1)];
    });
  };

  const buildDefaultPerSourceMap = (
    inputs: SubtitleLangCode[],
    current: Partial<Record<SubtitleLangCode, SubtitleLangCode[]>>,
    fallback: SubtitleLangCode[]
  ): Partial<Record<SubtitleLangCode, SubtitleLangCode[]>> => {
    const next: Partial<Record<SubtitleLangCode, SubtitleLangCode[]>> = {};
    inputs.forEach((src) => {
      const existing = current[src]?.filter((l) => l !== src);
      if (existing && existing.length > 0) {
        next[src] = existing;
      } else if (inputs.length > 1) {
        next[src] = inputs.filter((l) => l !== src);
      } else {
        const alt = fallback.filter((l) => l !== src);
        next[src] = alt.length > 0 ? alt : [langOptions.find((o) => o.code !== src)?.code || 'en'];
      }
    });
    return next;
  };

  const handleOutputLayoutChange = (nextLayout: 'unified' | 'per-source') => {
    setOutputLayout(nextLayout);
    if (nextLayout === 'per-source') {
      setPerSourceTargets((prev) => buildDefaultPerSourceMap(inputLangs, prev, targetLangs));
    }
  };

  const handleAddInputLang = (lang: SubtitleLangCode) => {
    setInputLangs((prev) => {
      if (prev.includes(lang)) return prev;
      const nextInputs = [...prev, lang];
      if (outputLayout === 'per-source') {
        setPerSourceTargets((curr) => buildDefaultPerSourceMap(nextInputs, curr, targetLangs));
      }
      return nextInputs;
    });
  };

  const handleRemoveInputLang = (lang: SubtitleLangCode) => {
    setInputLangs((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((l) => l !== lang);
      if (next[0]) setSourceLang(next[0]);
      if (outputLayout === 'per-source') {
        setPerSourceTargets((curr) => buildDefaultPerSourceMap(next, curr, targetLangs));
      }
      return next;
    });
  };

  const handleAddPerSourceTarget = (src: SubtitleLangCode, tgt: SubtitleLangCode) => {
    if (src === tgt) return;
    setPerSourceTargets((prev) => {
      const existing = prev[src] || [];
      if (existing.includes(tgt)) return prev;
      return { ...prev, [src]: [...existing, tgt] };
    });
  };

  const handleRemovePerSourceTarget = (src: SubtitleLangCode, tgt: SubtitleLangCode) => {
    setPerSourceTargets((prev) => {
      const existing = prev[src] || [];
      if (existing.length <= 1) return prev;
      return { ...prev, [src]: existing.filter((l) => l !== tgt) };
    });
  };

  const handleAddFallbackTarget = (lang: SubtitleLangCode) => {
    setFallbackTargets((prev) => (prev.includes(lang) ? prev : [...prev, lang]));
  };

  const handleRemoveFallbackTarget = (lang: SubtitleLangCode) => {
    setFallbackTargets((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l !== lang)));
  };

  const handleAddTargetLang = (lang: SubtitleLangCode) => {
    setTargetLangs((prev) => (prev.includes(lang) ? prev : [...prev, lang]));
  };

  const handleRemoveTargetLang = (lang: SubtitleLangCode) => {
    setTargetLangs((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((l) => l !== lang);
      if (next[0]) setTargetLang(next[0]);
      return next;
    });
  };

  const effectiveTargetSummary = useMemo(() => {
    if (!isMultilingual) return [targetLang];
    if (outputLayout === 'unified') return targetLangs;
    const set = new Set<SubtitleLangCode>();
    inputLangs.forEach((src) => {
      const list = perSourceTargets[src] || inputLangs.filter((l) => l !== src);
      list.forEach((tgt) => set.add(tgt));
    });
    if (!onlySelectedInputLangs) {
      fallbackTargets.forEach((tgt) => set.add(tgt));
    }
    return set.size > 0 ? Array.from(set) : targetLangs;
  }, [
    isMultilingual,
    outputLayout,
    targetLang,
    targetLangs,
    inputLangs,
    perSourceTargets,
    fallbackTargets,
    onlySelectedInputLangs,
  ]);

  const groupedUtterances = useMemo(() => {
    const groups: Array<{
      key: string;
      timeLabel: string;
      sourceLang: SubtitleLangCode;
      sourceText: string;
      items: RealtimeUtterance[];
    }> = [];
    const indexByKey = new Map<string, number>();

    utterances.forEach((u) => {
      const groupKey = `${u.timestampSec}|${u.sourceLang}|${u.sourceText}`;
      const existingIdx = indexByKey.get(groupKey);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(u);
      } else {
        indexByKey.set(groupKey, groups.length);
        groups.push({
          key: groupKey,
          timeLabel: u.timeLabel,
          sourceLang: u.sourceLang,
          sourceText: u.sourceText,
          items: [u],
        });
      }
    });
    return groups;
  }, [utterances]);

  const handleSubmitText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!draftInput.trim() || isTranslating) return;
    if (sessionState === 'idle') {
      setSessionState('listening');
    }
    const text = draftInput;
    setDraftInput('');
    void translateAndAppend(text);
  };

  const handleTriggerSample = (sampleText: string, sampleLang: SubtitleLangCode) => {
    if (sampleLang !== sourceLang) {
      if (sampleLang === targetLang) {
        setTargetLang(sourceLang);
      }
      setSourceLang(sampleLang);
    }
    if (sessionState === 'idle') {
      setSessionState('listening');
    }
    void translateAndAppend(sampleText);
  };

  const handleSpeakUtterance = (u: RealtimeUtterance, forceTarget = true) => {
    const speakTarget = forceTarget ? true : settings.ttsLangMode === 'target';
    const textToSpeak = speakTarget ? u.translatedText : u.sourceText;
    const langToSpeak = speakTarget ? u.targetLang : u.sourceLang;
    if (!textToSpeak || u.status !== 'done') return;

    if (speakingUtteranceId === u.id) {
      audioEngine.stopAllTones();
      setSpeakingUtteranceId(null);
      return;
    }

    setSpeakingUtteranceId(u.id);
    audioEngine.speakUtterance(
      textToSpeak,
      langToSpeak,
      0.9,
      () => setSpeakingUtteranceId((curr) => (curr === u.id ? null : curr)),
      settings.speechRate
    );
  };

  const enterFullscreenProjection = async () => {
    setProjectionMode('fullscreen');
    setShowProjMenu(false);
    try {
      await fullscreenRef.current?.requestFullscreen?.();
    } catch {
      // iFrame environments may restrict Fullscreen API; fixed fullscreen overlay remains active
    }
  };

  const exitFullscreenSafe = () => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      }
    } catch {
      // ignore exit errors
    }
  };

  const exportSessionMarkdown = (
    list: RealtimeUtterance[],
    title: string,
    src: SubtitleLangCode,
    tgt: SubtitleLangCode
  ) => {
    const lines = [
      `# ${title} (${langLabel(src)} → ${langLabel(tgt)})`,
      '',
      ...list.map(
        (u) => `- [${u.timeLabel}] **原文**：${u.sourceText}\n  **译文**：${u.translatedText}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^\w\u4e00-\u9fa5.-]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredHistorySessions = useMemo(() => {
    return sessions.filter((s) => {
      if (historyDate) {
        const formatted = s.createdAt.slice(0, 10).replace(/\//g, '-');
        if (formatted !== historyDate) return false;
      }
      if (historyPairFilter !== 'all') {
        if (`${s.sourceLang}-${s.targetLang}` !== historyPairFilter) return false;
      }
      if (historyQuery.trim()) {
        const q = historyQuery.trim().toLowerCase();
        const titleHit = s.title.toLowerCase().includes(q);
        const textHit = s.utterances.some(
          (u) =>
            u.sourceText.toLowerCase().includes(q) ||
            u.translatedText.toLowerCase().includes(q)
        );
        if (!titleHit && !textHit) return false;
      }
      return true;
    });
  }, [sessions, historyDate, historyPairFilter, historyQuery, historyRefreshKey]);

  const handleReadAllHistory = (session: RealtimeSession) => {
    if (isReadingAllHistory) {
      readAllCancelRef.current = true;
      audioEngine.stopAllTones();
      setIsReadingAllHistory(false);
      setSpeakingUtteranceId(null);
      return;
    }

    const doneItems = session.utterances.filter((u) => u.status === 'done' && u.translatedText);
    if (doneItems.length === 0) return;

    readAllCancelRef.current = false;
    setIsReadingAllHistory(true);

    const speakNext = (idx: number) => {
      if (readAllCancelRef.current || idx >= doneItems.length) {
        setIsReadingAllHistory(false);
        setSpeakingUtteranceId(null);
        return;
      }
      const item = doneItems[idx];
      const text =
        settings.ttsLangMode === 'source' ? item.sourceText : item.translatedText;
      const lang =
        settings.ttsLangMode === 'source' ? item.sourceLang : item.targetLang;
      setSpeakingUtteranceId(item.id);
      audioEngine.speakUtterance(
        text,
        lang,
        0.9,
        () => speakNext(idx + 1),
        settings.speechRate
      );
    };

    speakNext(0);
  };

  const latestUtterance = utterances[utterances.length - 1] || null;
  const statusLabel =
    sessionState === 'listening'
      ? rt.statusListening
      : sessionState === 'paused'
      ? rt.statusPaused
      : rt.statusReady;

  // ==========================================
  // VIEW 1: TRANSLATION HISTORY
  // ==========================================
  if (viewMode === 'history') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold text-slate-900">{rt.historyTitle}</h1>
          <button
            type="button"
            onClick={() => setViewMode('live')}
            className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            {rt.backToLive}
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          {/* Cloud sync info strip + filters */}
          <div className="px-5 py-4 border-b border-slate-100 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">{rt.historyBanner}</p>
              <button
                type="button"
                onClick={() => setHistoryRefreshKey((k) => k + 1)}
                className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                {rt.refreshBtn}
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  {rt.dateLabel}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={historyDate}
                    onChange={(e) => setHistoryDate(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setHistoryDate('')}
                    className={`h-9 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      !historyDate
                        ? 'border-blue-200 bg-[#EEF4FF] text-[#2563EB]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {rt.allDatesBtn}
                  </button>
                </div>
              </div>

              <div className="flex-1 min-w-[200px]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder={rt.searchHistoryPlaceholder}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <select
                value={historyPairFilter}
                onChange={(e) => setHistoryPairFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="all">{rt.allPairsBtn}</option>
                <option value="zh-vi">
                  {t.langNames.zh} → {t.langNames.vi}
                </option>
                <option value="vi-zh">
                  {t.langNames.vi} → {t.langNames.zh}
                </option>
                <option value="zh-en">
                  {t.langNames.zh} → {t.langNames.en}
                </option>
                <option value="en-zh">
                  {t.langNames.en} → {t.langNames.zh}
                </option>
                <option value="en-vi">
                  {t.langNames.en} → {t.langNames.vi}
                </option>
              </select>
            </div>
          </div>

          {/* Session list rows */}
          <div className="divide-y divide-slate-100">
            {filteredHistorySessions.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                {rt.historyEmpty}
              </div>
            ) : (
              filteredHistorySessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => setSelectedHistorySession(session)}
                  className="w-full px-5 py-3.5 text-left hover:bg-slate-50/80 transition-colors grid grid-cols-12 items-center gap-3 text-xs"
                >
                  <div className="col-span-5 sm:col-span-4 flex items-center gap-2.5 min-w-0">
                    {session.deviceType === 'file' ? (
                      <FileAudio className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : session.deviceType === 'hardware' ? (
                      <Radio className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <Mic className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="font-semibold text-slate-900 truncate">{session.title}</span>
                  </div>

                  <div className="col-span-3 sm:col-span-3 text-[#2563EB] font-medium truncate">
                    {langLabel(session.sourceLang)} → {langLabel(session.targetLang)}
                  </div>

                  <div className="hidden sm:block sm:col-span-3 text-slate-400 tabular-nums font-mono">
                    {session.createdAt}
                  </div>

                  <div className="col-span-4 sm:col-span-2 text-right text-slate-500 tabular-nums whitespace-nowrap">
                    {rt.durationPrefix} {formatDuration(session.durationSec)} ·{' '}
                    <span
                      className={
                        session.status === '已中断' ? 'text-amber-600' : 'text-slate-500'
                      }
                    >
                      {session.status === '已中断' ? rt.statusInterrupted : rt.statusEnded}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Translation History Detail Modal (Clean layout, no horizontal overflow, TTS button under target column) */}
        {selectedHistorySession && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{rt.detailModalTitle}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                    <span className="font-semibold text-slate-800">
                      {selectedHistorySession.title}
                    </span>
                    <span>·</span>
                    <span>{selectedHistorySession.createdAt}</span>
                    <span>·</span>
                    <span>
                      {rt.durationPrefix} {formatDuration(selectedHistorySession.durationSec)}
                    </span>
                    <span>·</span>
                    <span>
                      {selectedHistorySession.status === '已中断'
                        ? rt.statusInterrupted
                        : rt.statusEnded}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    readAllCancelRef.current = true;
                    audioEngine.stopAllTones();
                    setIsReadingAllHistory(false);
                    setSpeakingUtteranceId(null);
                    setSelectedHistorySession(null);
                  }}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Clean Playback & Export Bar inside Modal */}
              <div className="px-6 py-2.5 bg-slate-50/90 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleReadAllHistory(selectedHistorySession)}
                    className={`h-8 px-3 rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors ${
                      isReadingAllHistory
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {isReadingAllHistory ? rt.stopReadBtn : rt.readAllBtn}
                  </button>

                  <label className="inline-flex items-center gap-1.5 text-slate-600">
                    <span>{rt.readLangLabel}</span>
                    <select
                      value={settings.ttsLangMode}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          ttsLangMode: e.target.value as 'target' | 'source',
                        }))
                      }
                      className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-slate-700"
                    >
                      <option value="target">
                        {langLabel(selectedHistorySession.targetLang)} ({rt.readLangTarget})
                      </option>
                      <option value="source">
                        {langLabel(selectedHistorySession.sourceLang)} ({rt.readLangSource})
                      </option>
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-slate-600">
                    <span>{rt.rateLabel}</span>
                    <select
                      value={settings.speechRate}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          speechRate: Number(e.target.value),
                        }))
                      }
                      className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-slate-700 tabular-nums"
                    >
                      <option value={0.85}>0.85x</option>
                      <option value={1.0}>1.0x</option>
                      <option value={1.2}>1.2x</option>
                      <option value={1.5}>1.5x</option>
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const txt = selectedHistorySession.utterances
                        .map(
                          (u) => `[${u.timeLabel}] ${u.sourceText}\n→ ${u.translatedText}`
                        )
                        .join('\n\n');
                      navigator.clipboard?.writeText(txt).catch(() => {});
                      showToast(rt.copiedToast);
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    {rt.copyAllBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportSessionMarkdown(
                        selectedHistorySession.utterances,
                        selectedHistorySession.title,
                        selectedHistorySession.sourceLang,
                        selectedHistorySession.targetLang
                      )
                    }
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-400" />
                    {rt.exportTxtBtn}
                  </button>
                </div>
              </div>

              {/* Column Header */}
              <div className="grid grid-cols-2 px-6 py-2.5 bg-slate-50/50 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                <div>
                  {rt.liveSourcePrefix} · {langLabel(selectedHistorySession.sourceLang)}
                </div>
                <div>
                  {rt.liveTargetPrefix} · {langLabel(selectedHistorySession.targetLang)}
                </div>
              </div>

              {/* Utterances List */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-6">
                {selectedHistorySession.utterances.map((u) => (
                  <div key={u.id} className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums mb-1">
                        {u.timeLabel}
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed">{u.sourceText}</p>
                    </div>
                    <div className="sm:pl-4 sm:border-l sm:border-slate-100">
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums mb-1">
                        {langLabel(u.targetLang)}
                      </div>
                      <p className="text-sm text-[#1D4ED8] font-medium leading-relaxed">
                        {u.translatedText}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSpeakUtterance(u, settings.ttsLangMode === 'target')}
                        className={`mt-2 h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                          speakingUtteranceId === u.id
                            ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Volume2 className="w-3 h-3" />
                        {speakingUtteranceId === u.id
                          ? rt.speakingBtn
                          : `${rt.speakBtn} · ${langLabel(u.targetLang)}`}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-lg">
            {toastMsg}
          </div>
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW 2: LIVE TRANSLATION WORKSPACE
  // ==========================================
  return (
    <div
      className={`mx-auto px-4 sm:px-6 transition-all ${
        focusReading ? 'max-w-full py-4' : 'max-w-5xl py-7'
      }`}
    >
      {/* Row 1: Title + Status + Cast / Settings / More */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-slate-900">{rt.title}</h1>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <span
              className={`w-2 h-2 rounded-full ${
                sessionState === 'listening'
                  ? 'bg-emerald-500'
                  : sessionState === 'paused'
                  ? 'bg-amber-500'
                  : 'bg-slate-300'
              }`}
            />
            {statusLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Unified 显示模式 Dropdown (仅看译文 / 专注阅读 / 投屏展示) */}
          <div className="relative" ref={projMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowProjMenu((v) => !v);
                setShowMoreMenu(false);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5 text-slate-500" />
              显示模式
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {showProjMenu && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOnlyTranslation((v) => !v);
                    setShowProjMenu(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    onlyTranslation ? 'text-[#2563EB] font-medium' : 'text-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Eye className="w-3.5 h-3.5 text-slate-400" />
                    {rt.onlyTranslation}
                  </span>
                  {onlyTranslation && <span className="text-[10px]">已开启</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFocusReading((v) => !v);
                    setShowProjMenu(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    focusReading ? 'text-[#2563EB] font-medium' : 'text-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {focusReading ? (
                      <Minimize2 className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    {focusReading ? rt.exitFocus : rt.focusReading}
                  </span>
                  {focusReading && <span className="text-[10px]">已开启</span>}
                </button>

                <div className="my-1.5 border-t border-slate-100" />
                <div className="px-3.5 py-1 text-[10px] font-medium text-slate-400">
                  {rt.projectionBtn}
                </div>
                <button
                  type="button"
                  onClick={() => void enterFullscreenProjection()}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-slate-800">{rt.projFullscreen}</div>
                    <div className="text-[11px] text-slate-400">{rt.projFullscreenDesc}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProjectionMode('window');
                    setShowProjMenu(false);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-slate-800">{rt.projWindow}</div>
                    <div className="text-[11px] text-slate-400">{rt.projWindowDesc}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProjectionMode('floating');
                    setShowProjMenu(false);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-start gap-2.5"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-medium text-slate-800">{rt.projFloating}</div>
                    <div className="text-[11px] text-slate-400">{rt.projFloatingDesc}</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* 翻译设置 */}
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            {rt.settingsBtn}
          </button>

          {/* ... Overflow Menu */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowMoreMenu((v) => !v);
                setShowProjMenu(false);
              }}
              aria-label="More options"
              className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    setViewMode('history');
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <History className="w-3.5 h-3.5 text-slate-400" />
                  {rt.menuHistory}
                </button>
                {utterances.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      exportSessionMarkdown(utterances, rt.title, sourceLang, targetLang);
                    }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 border-t border-slate-100 mt-1 pt-2"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-400" />
                    {rt.menuExport}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Conditional low-balance alert & post-session saved banner only (no permanent billing clutter) */}
      {(warnLevel && dismissedWarnLevel !== warnLevel) || sessionCostSummary ? (
      <div className="mb-3 space-y-2">

        {warnLevel && dismissedWarnLevel !== warnLevel && (
          <div
            className={`px-3.5 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              warnLevel <= 5
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <span>
              提醒：预计剩余可用时长不足 <strong>{warnLevel} 分钟</strong>（当前会话不中断），建议及时充值以免暂停翻译服务。
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowRechargeModal(true)}
                className="h-7 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold"
              >
                立即充值
              </button>
              <button
                type="button"
                onClick={() => setDismissedWarnLevel(warnLevel)}
                className="text-[11px] opacity-70 hover:opacity-100"
              >
                知道了
              </button>
            </div>
          </div>
        )}

        {sessionCostSummary && (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              {sessionCostSummary.reason
                ? sessionCostSummary.reason
                : `已保存至历史记录 · 本次时长 ${formatDuration(sessionCostSummary.durationSec)}`}
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {lastSavedSession && onGenerateSummaryFromSession && (
                <button
                  type="button"
                  onClick={() => {
                    onGenerateSummaryFromSession(lastSavedSession);
                    setSessionCostSummary(null);
                  }}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  生成 AI 总结
                </button>
              )}
              <button
                type="button"
                onClick={() => setSessionCostSummary(null)}
                className="text-[11px] text-emerald-700 hover:underline"
              >
                关闭
              </button>
            </div>
          </div>
        )}
      </div>
      ) : null}

      {/* Row 2: Language Direction + Mode + Auto-Read + Start/Pause/End */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          {isMultilingual ? (
            <button
              type="button"
              onClick={() => {
                setSettingsTab('translate');
                setShowSettingsModal(true);
              }}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-lg px-3 h-9 text-xs transition-colors max-w-[360px]"
              title="点击调整多语翻译配置"
            >
              <span className="font-medium text-slate-800 truncate">
                {inputLangs.map((l) => langLabel(l)).join(' / ')}
              </span>
              <span className="text-slate-400 shrink-0">→</span>
              <span className="font-medium text-[#2563EB] truncate">
                {effectiveTargetSummary.map((l) => langLabel(l)).join(' / ')}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          ) : (
            <div className="inline-flex items-center bg-white border border-slate-200/90 rounded-lg px-2 h-9 gap-1 text-xs">
              <select
                aria-label="Source language"
                value={sourceLang}
                onChange={(e) => handleSourceLangChange(e.target.value as SubtitleLangCode)}
                className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer"
              >
                {langOptions.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSwapLanguages}
                title={rt.swapLangs}
                className="w-6 h-6 rounded hover:bg-slate-100 text-slate-400 hover:text-[#2563EB] flex items-center justify-center transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>

              <select
                aria-label="Target language"
                value={targetLang}
                onChange={(e) => handleTargetLangChange(e.target.value as SubtitleLangCode)}
                className="bg-transparent font-medium text-[#2563EB] focus:outline-none cursor-pointer"
              >
                {langOptions.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <select
            aria-label="Translation mode"
            value={isMultilingual ? 'multilingual' : 'single'}
            onChange={(e) => setMode(e.target.value as RealtimeMode)}
            className="h-9 px-2.5 rounded-lg border border-slate-200/90 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="single">{rt.modeSingle}</option>
            <option value="multilingual">{rt.modeMultilingual}</option>
          </select>

          <button
            type="button"
            onClick={() => setViewMode('history')}
            className="h-9 px-2.5 rounded-lg border border-transparent hover:border-slate-200 hover:bg-white text-xs font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1.5 transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            {rt.menuHistory}
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, autoRead: !prev.autoRead }))
            }
            className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              settings.autoRead
                ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
            }`}
          >
            {settings.autoRead ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            {rt.autoReadLabel}：{settings.autoRead ? rt.on : rt.off}
          </button>

          {sessionState === 'idle' && (
            <button
              type="button"
              onClick={handleStartSession}
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              {rt.startTranslate}
            </button>
          )}

          {sessionState === 'listening' && (
            <>
              <button
                type="button"
                onClick={handlePauseSession}
                className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                {rt.pauseRecognition}
              </button>
              <button
                type="button"
                onClick={handleEndSession}
                className="h-9 px-3.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current" />
                {rt.endTranslate}
              </button>
            </>
          )}

          {sessionState === 'paused' && (
            <>
              <button
                type="button"
                onClick={handleResumeSession}
                className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {rt.resumeRecognition}
              </button>
              <button
                type="button"
                onClick={handleEndSession}
                className="h-9 px-3.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current" />
                {rt.endTranslate}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Split Translation Board */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col min-h-[520px]">
        {/* Column Headers */}
        <div
          className={`grid ${
            onlyTranslation ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          } bg-[#F4F7FB] border-b border-slate-200/70 px-6 py-2.5 text-xs font-semibold text-slate-600`}
        >
          {!onlyTranslation && (
            <div>
              {rt.liveSourcePrefix} ·{' '}
              {isMultilingual
                ? inputLangs.map((l) => langLabel(l)).join(' / ')
                : langLabel(sourceLang)}
            </div>
          )}
          <div className={!onlyTranslation ? 'sm:pl-5' : ''}>
            {rt.liveTargetPrefix} ·{' '}
            {effectiveTargetSummary.map((l) => langLabel(l)).join(' / ')}
          </div>
        </div>

        {/* Stream Body */}
        <div className="flex-1 overflow-y-auto px-6 divide-y divide-slate-100 max-h-[52vh]">
          {utterances.length === 0 && !interimText ? (
            <div className="h-[340px] flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm text-slate-400">{rt.emptyHint}</p>
              <p className="mt-1.5 text-xs text-slate-400 max-w-md">{rt.emptySubHint}</p>
            </div>
          ) : (
            <>
              {groupedUtterances.map((group) => (
                <div
                  key={group.key}
                  className={`py-4 grid gap-4 ${
                    onlyTranslation ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {!onlyTranslation && (
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums mb-1">
                        <span>{group.timeLabel}</span>
                        <span>·</span>
                        <span>{langLabel(group.sourceLang)}</span>
                      </div>
                      <p className="text-sm text-slate-900 leading-relaxed">{group.sourceText}</p>
                    </div>
                  )}

                  <div
                    className={`divide-y divide-slate-100 ${
                      !onlyTranslation ? 'sm:pl-5 sm:border-l sm:border-slate-100' : ''
                    }`}
                  >
                    {group.items.map((u, idx) => (
                      <div
                        key={u.id}
                        className={idx > 0 ? 'pt-3 mt-3' : ''}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                          {onlyTranslation && idx === 0 && (
                            <>
                              <span className="font-mono tabular-nums">{u.timeLabel}</span>
                              <span>·</span>
                            </>
                          )}
                          <span className="font-medium text-slate-500">
                            {langLabel(u.targetLang)}
                          </span>
                          <span>·</span>
                          <span>
                            {u.status === 'done'
                              ? '已确认'
                              : u.status === 'translating'
                              ? '翻译中'
                              : '失败'}
                          </span>
                        </div>

                        {u.status === 'translating' ? (
                          <div className="text-sm text-slate-400 animate-pulse">
                            {rt.translatingBtn}
                          </div>
                        ) : u.status === 'error' ? (
                          <div className="space-y-1.5">
                            <p className="text-xs text-rose-600">{u.translatedText}</p>
                            <button
                              type="button"
                              onClick={() => void translateAndAppend(u.sourceText)}
                              className="h-7 px-2.5 rounded border border-rose-200 bg-rose-50 text-rose-600 text-[11px] font-medium"
                            >
                              重试翻译
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="text-sm font-medium text-[#2563EB] leading-relaxed">
                              {u.translatedText}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSpeakUtterance(u, true)}
                                className={`h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                                  speakingUtteranceId === u.id
                                    ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <Volume2 className="w-3 h-3" />
                                {speakingUtteranceId === u.id ? rt.speakingBtn : rt.speakBtn}
                              </button>
                              {u.terminologyMatched && u.terminologyMatched.length > 0 && (
                                <span className="text-[11px] text-emerald-700">
                                  术语：{u.terminologyMatched.join(' · ')}
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {interimText && (
                <div className="py-3 text-xs text-slate-500 italic flex items-center gap-2">
                  <Mic className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                  <span>{interimText}</span>
                </div>
              )}
              <div ref={listEndRef} />
            </>
          )}
        </div>

        {/* Bottom Text Composer (test samples hidden by default for a clean professional workspace) */}
        <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3 space-y-2.5">
          {micNote && (
            <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/70 rounded-lg px-3 py-1.5 flex items-center gap-2">
              <MicOff className="w-3.5 h-3.5 shrink-0" />
              <span>{micNote}</span>
            </div>
          )}

          {showSamples && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 mr-1">{rt.samplePrefix}</span>
              {REALTIME_QUICK_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleTriggerSample(s.text, s.sourceLang)}
                  className="h-6 px-2.5 rounded-md bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-600 transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmitText} className="flex items-center gap-2">
            <input
              type="text"
              value={draftInput}
              onChange={(e) => setDraftInput(e.target.value)}
              placeholder={rt.inputPlaceholder}
              className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="button"
              onClick={() => setShowSamples((v) => !v)}
              className={`h-9 px-2.5 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors ${
                showSamples
                  ? 'border-blue-200 bg-[#EEF4FF] text-[#2563EB]'
                  : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
              }`}
            >
              测试例句
            </button>
            <button
              type="submit"
              disabled={!draftInput.trim() || isTranslating}
              className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              {isTranslating ? rt.translatingBtn : rt.sendBtn}
            </button>
          </form>
        </div>
      </div>

      {/* Clean Minimal Footer Status */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            {rt.micPrefix}
            {settings.micLabel}
          </span>
          {(sessionState !== 'idle' || elapsedSec > 0) && (
            <span className="inline-flex items-center gap-1 font-mono text-slate-600">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {formatDuration(elapsedSec)}
            </span>
          )}
        </div>
        <span className="text-[11px]">
          {onlyTranslation ? '仅看译文' : '双语对照'}
          {focusReading ? ' · 专注阅读' : ''}
        </span>
      </div>

      {/* ========================================== */}
      {/* SETTINGS MODAL (翻译设置 · 3 Tab 精简版)    */}
      {/* ========================================== */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_24px_60px_rgba(15,23,42,0.18)] w-full max-w-[460px] max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 pt-4 pb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-slate-900">{rt.settingsTitle}</h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                aria-label="关闭设置"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Clean Segmented Tabs */}
            <div className="px-5 pb-3.5 border-b border-slate-100">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90">
                {(
                  [
                    { id: 'translate', label: '翻译' },
                    { id: 'tts', label: '朗读' },
                    { id: 'devices', label: '音频设备' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSettingsTab(tab.id)}
                    className={`h-8 rounded-lg text-xs font-semibold transition-all ${
                      settingsTab === tab.id
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tab Content (Zero billing noise, generous rhythm, scrollable body) */}
            <div className="px-5 py-5 space-y-5 text-xs min-h-[300px] overflow-y-auto flex-1">
              {settingsTab === 'translate' && (
                <>
                  <div className="space-y-2">
                    <div className="font-semibold text-slate-800">翻译模式</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'single', label: '单语', desc: '固定方向实时转译' },
                          { id: 'multilingual', label: '多语', desc: '识别一次，生成各语种译文' },
                        ] as const
                      ).map((opt) => {
                        const active =
                          opt.id === 'multilingual' ? isMultilingual : mode === 'single';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMode(opt.id)}
                            className={`p-3 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-[#EEF4FF] border-[#2563EB] text-slate-900'
                                : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            <div className="font-semibold text-[12.5px]">{opt.label}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                    {isMultilingual && (
                      <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5">
                        识别一次，分别生成各语种译文。输入语言和目标语言均可选择一种或多种。
                      </p>
                    )}
                  </div>

                  {isMultilingual ? (
                    <div className="space-y-4">
                      {/* Multi Input Languages */}
                      <div className="space-y-2">
                        <div className="font-medium text-slate-700">输入语言</div>
                        <div className="flex flex-wrap items-center gap-2">
                          {inputLangs.map((code) => (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#EEF4FF] border border-blue-200/80 text-[#2563EB] font-medium"
                            >
                              {langLabel(code)}
                              {inputLangs.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveInputLang(code)}
                                  aria-label={`移除${langLabel(code)}`}
                                  className="text-blue-400 hover:text-blue-700"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          ))}
                          {langOptions.some((o) => !inputLangs.includes(o.code)) && (
                            <select
                              value=""
                              aria-label="添加输入语言"
                              onChange={(e) => {
                                if (e.target.value) handleAddInputLang(e.target.value as SubtitleLangCode);
                              }}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 focus:outline-none focus:border-[#2563EB]"
                            >
                              <option value="">添加语言</option>
                              {langOptions
                                .filter((o) => !inputLangs.includes(o.code))
                                .map((opt) => (
                                  <option key={opt.code} value={opt.code}>
                                    {opt.label}
                                  </option>
                                ))}
                            </select>
                          )}
                        </div>
                      </div>

                      {/* Output Layout */}
                      <div className="flex items-center gap-3">
                        <label className="font-medium text-slate-700 shrink-0">输出方式</label>
                        <select
                          value={outputLayout}
                          onChange={(e) =>
                            handleOutputLayoutChange(e.target.value as 'unified' | 'per-source')
                          }
                          className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2563EB]"
                        >
                          <option value="unified">统一输出目标语言</option>
                          <option value="per-source">按源语言配置目标</option>
                        </select>
                      </div>

                      {outputLayout === 'per-source' ? (
                        <div className="space-y-3">
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            选择多种输入语言时，每种语言默认翻译为其余输入语言，仍可手动调整。
                          </p>
                          <div className="space-y-2.5">
                            {inputLangs.map((src) => {
                              const targetsForSrc =
                                perSourceTargets[src] || inputLangs.filter((l) => l !== src);
                              const availableForSrc = langOptions.filter(
                                (o) => o.code !== src && !targetsForSrc.includes(o.code)
                              );
                              return (
                                <div
                                  key={src}
                                  className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-3 space-y-2"
                                >
                                  <div className="text-[11.5px] font-medium text-slate-700">
                                    {langLabel(src)} → 目标语言
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {targetsForSrc.map((tgt) => (
                                      <span
                                        key={tgt}
                                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white border border-blue-200/80 text-[#2563EB] font-medium"
                                      >
                                        {langLabel(tgt)}
                                        {targetsForSrc.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() => handleRemovePerSourceTarget(src, tgt)}
                                            aria-label={`移除${langLabel(src)}的目标语言${langLabel(tgt)}`}
                                            className="text-blue-400 hover:text-blue-700"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        )}
                                      </span>
                                    ))}
                                    {availableForSrc.length > 0 && (
                                      <select
                                        value=""
                                        aria-label={`为${langLabel(src)}添加目标语言`}
                                        onChange={(e) => {
                                          if (e.target.value) {
                                            handleAddPerSourceTarget(
                                              src,
                                              e.target.value as SubtitleLangCode
                                            );
                                          }
                                        }}
                                        className="h-7 px-2 rounded-lg border border-dashed border-slate-300 bg-white text-slate-500 text-[11px] focus:outline-none focus:border-[#2563EB]"
                                      >
                                        <option value="">+ 添加语言</option>
                                        {availableForSrc.map((opt) => (
                                          <option key={opt.code} value={opt.code}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Fallback targets — only shown when unmatched languages are translated */}
                          {!onlySelectedInputLangs && (
                            <div className="rounded-xl bg-slate-50/50 border border-dashed border-slate-200 p-3 space-y-2">
                              <div className="text-[11.5px] font-medium text-slate-600">
                                未匹配语言的默认目标
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {fallbackTargets.map((code) => (
                                  <span
                                    key={code}
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium"
                                  >
                                    {langLabel(code)}
                                    {fallbackTargets.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveFallbackTarget(code)}
                                        aria-label={`移除默认目标语言${langLabel(code)}`}
                                        className="text-slate-400 hover:text-slate-700"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                                {langOptions.some((o) => !fallbackTargets.includes(o.code)) && (
                                  <select
                                    value=""
                                    aria-label="添加默认目标语言"
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        handleAddFallbackTarget(e.target.value as SubtitleLangCode);
                                      }
                                    }}
                                    className="h-7 px-2 rounded-lg border border-dashed border-slate-300 bg-white text-slate-500 text-[11px] focus:outline-none focus:border-[#2563EB]"
                                  >
                                    <option value="">+ 添加语言</option>
                                    {langOptions
                                      .filter((o) => !fallbackTargets.includes(o.code))
                                      .map((opt) => (
                                        <option key={opt.code} value={opt.code}>
                                          {opt.label}
                                        </option>
                                      ))}
                                  </select>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Unified Multi Target Languages */
                        <div className="space-y-2">
                          <div className="font-medium text-slate-700">目标语言</div>
                          <div className="flex flex-wrap items-center gap-2">
                            {targetLangs.map((code) => (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#EEF4FF] border border-blue-200/80 text-[#2563EB] font-medium"
                              >
                                {langLabel(code)}
                                {targetLangs.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTargetLang(code)}
                                    aria-label={`移除${langLabel(code)}`}
                                    className="text-blue-400 hover:text-blue-700"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            ))}
                            {langOptions.some((o) => !targetLangs.includes(o.code)) && (
                              <select
                                value=""
                                aria-label="添加目标语言"
                                onChange={(e) => {
                                  if (e.target.value) handleAddTargetLang(e.target.value as SubtitleLangCode);
                                }}
                                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 focus:outline-none focus:border-[#2563EB]"
                              >
                                <option value="">+ 添加语言</option>
                                {langOptions
                                  .filter((o) => !targetLangs.includes(o.code))
                                  .map((opt) => (
                                    <option key={opt.code} value={opt.code}>
                                      {opt.label}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                        </div>
                      )}

                      <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={onlySelectedInputLangs}
                          onChange={(e) => setOnlySelectedInputLangs(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>仅翻译所选输入语言</span>
                      </label>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="font-semibold text-slate-800">语言方向</div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <label className="block text-[11px] text-slate-400 mb-1">输入语言</label>
                          <select
                            value={sourceLang}
                            onChange={(e) => handleSourceLangChange(e.target.value as SubtitleLangCode)}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium focus:outline-none focus:border-[#2563EB]"
                          >
                            {langOptions.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={handleSwapLanguages}
                          title={rt.swapLangs}
                          className="mt-5 w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-[#2563EB] flex items-center justify-center shrink-0 transition-colors"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <label className="block text-[11px] text-slate-400 mb-1">目标语言</label>
                          <select
                            value={targetLang}
                            onChange={(e) => handleTargetLangChange(e.target.value as SubtitleLangCode)}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium focus:outline-none focus:border-[#2563EB]"
                          >
                            {langOptions.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-slate-800">
                      {rt.glossaryLabel}
                    </label>
                    <input
                      type="text"
                      value={settings.glossaryHints.join(', ')}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          glossaryHints: e.target.value
                            .split(/[,，]/)
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }))
                      }
                      placeholder="用逗号分隔专有名词、人名或产品型号"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                    />
                    <p className="text-[11px] text-slate-400">
                      识别与翻译时会优先匹配这些术语，减少同音误差。
                    </p>
                  </div>
                </>
              )}

              {settingsTab === 'tts' && (
                <>
                  <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 text-[13px]">{rt.autoReadLabel}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        译文生成后自动进行自然语音播报
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.autoRead}
                      onClick={() =>
                        setSettings((prev) => ({ ...prev, autoRead: !prev.autoRead }))
                      }
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 flex items-center shrink-0 ${
                        settings.autoRead ? 'bg-[#2563EB] justify-end' : 'bg-slate-300 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block font-medium text-slate-700">
                        {rt.readLangLabel}
                      </label>
                      <select
                        value={settings.ttsLangMode}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            ttsLangMode: e.target.value as 'target' | 'source',
                          }))
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2563EB]"
                      >
                        <option value="target">{rt.readLangTarget}</option>
                        <option value="source">{rt.readLangSource}</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block font-medium text-slate-700">
                        {rt.rateLabel}
                      </label>
                      <select
                        value={settings.speechRate}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            speechRate: Number(e.target.value),
                          }))
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 tabular-nums focus:outline-none focus:border-[#2563EB]"
                      >
                        <option value={0.85}>0.85x 舒缓</option>
                        <option value={1.0}>1.0x 标准</option>
                        <option value={1.2}>1.2x 较快</option>
                        <option value={1.5}>1.5x 快速</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-medium text-slate-700">
                      {rt.listenWayLabel}
                    </label>
                    <select
                      value={settings.listenRoute}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          listenRoute: e.target.value as 'speaker-pause' | 'earpiece-continuous',
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="speaker-pause">{rt.routeSpeakerPause}</option>
                      <option value="earpiece-continuous">{rt.routeEarpieceContinuous}</option>
                    </select>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border text-[11.5px] leading-relaxed ${
                      settings.autoRead
                        ? 'bg-[#EEF4FF]/70 border-blue-200/70 text-slate-700'
                        : 'bg-slate-50 border-slate-200/70 text-slate-500'
                    }`}
                  >
                    <div className={`font-semibold mb-1 ${settings.autoRead ? 'text-[#2563EB]' : 'text-slate-700'}`}>
                      {settings.autoRead ? '自动朗读已开启' : '自动朗读已关闭'}
                    </div>
                    {settings.listenRoute === 'speaker-pause'
                      ? '外放朗读期间会暂停收音，避免回声干扰；读完后自动恢复识别。'
                      : '耳机连续收听模式下可一边播报一边继续识别现场新发言。'}
                  </div>
                </>
              )}

              {settingsTab === 'devices' && (
                <>
                  <div className="space-y-1.5">
                    <label className="block font-medium text-slate-700">
                      {rt.micDeviceLabel}
                    </label>
                    <select
                      value={settings.micLabel}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, micLabel: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2563EB]"
                    >
                      {audioInputs.map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-medium text-slate-700">音频输出</label>
                    <select
                      value={selectedOutput}
                      onChange={(e) => setSelectedOutput(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#2563EB]"
                    >
                      {audioOutputs.map((label) => (
                        <option key={label} value={label}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!navigator.mediaDevices?.getUserMedia) {
                        setDeviceStatus('当前浏览器不支持读取设备列表，将使用系统默认设备。');
                        return;
                      }
                      try {
                        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                        stream.getTracks().forEach((tr) => tr.stop());
                        const devs = await navigator.mediaDevices.enumerateDevices();
                        const ins = devs
                          .filter((d) => d.kind === 'audioinput')
                          .map((d, i) => d.label || `麦克风 ${i + 1}`);
                        const outs = devs
                          .filter((d) => d.kind === 'audiooutput')
                          .map((d, i) => d.label || `扬声器 ${i + 1}`);
                        if (ins.length > 0) setAudioInputs(['系统默认', ...Array.from(new Set(ins))]);
                        if (outs.length > 0) setAudioOutputs(['系统默认', ...Array.from(new Set(outs))]);
                        setDeviceStatus(`已授权并刷新，检测到 ${ins.length} 个输入设备。`);
                      } catch {
                        setDeviceStatus('未获取到麦克风权限，请在浏览器地址栏允许访问后重试。');
                      }
                    }}
                    className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    刷新设备并授权
                  </button>

                  {deviceStatus && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-[11.5px] text-slate-600 leading-relaxed">
                      {deviceStatus}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* PROJECTION 1: CAPTION CAST FULLSCREEN      */}
      {/* (Top-right controls avoid native Esc toast)*/}
      {/* ========================================== */}
      {projectionMode === 'fullscreen' && (
        <div
          ref={fullscreenRef}
          className="fixed inset-0 z-50 bg-[#0B0F17] text-white flex flex-col justify-between p-6 sm:p-10"
        >
          {/* Top Bar: Left status + Top-right floating toolbar (never collides with top-center browser Esc toast) */}
          <div className="flex items-center justify-between gap-4">
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  sessionState === 'listening' ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span>{statusLabel}</span>
              <span className="text-slate-600">·</span>
              <span>
                {langLabel(sourceLang)} → {langLabel(targetLang)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 border border-slate-700/80 rounded-xl p-1.5 text-xs shadow-xl">
              <button
                type="button"
                onClick={() => setProjBilingual((v) => !v)}
                className={`h-7 px-2.5 rounded-lg transition-colors ${
                  projBilingual
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {rt.projBilingualOn}
              </button>
              <button
                type="button"
                onClick={() => setProjAutoScroll((v) => !v)}
                className={`h-7 px-2.5 rounded-lg transition-colors ${
                  projAutoScroll
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {rt.projAutoScroll}
              </button>
              <button
                type="button"
                onClick={() => {
                  exitFullscreenSafe();
                  setProjectionMode('window');
                }}
                className="h-7 px-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                {rt.projWindow}
              </button>
              <button
                type="button"
                onClick={() => {
                  exitFullscreenSafe();
                  setProjectionMode('none');
                }}
                className="h-7 px-2.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              >
                {rt.projExitCast}
              </button>
            </div>
          </div>

          {/* Main Target Translation Canvas */}
          <div className="flex-1 overflow-y-auto py-8 flex flex-col justify-center space-y-6 max-w-5xl w-full">
            {utterances.length === 0 ? (
              <div className="text-3xl sm:text-5xl font-semibold text-slate-300 tracking-tight">
                {rt.waitingTarget}
              </div>
            ) : (
              utterances.slice(-4).map((u, idx, arr) => {
                const isLatest = idx === arr.length - 1;
                return (
                  <div
                    key={u.id}
                    className={`transition-opacity ${isLatest ? 'opacity-100' : 'opacity-45'}`}
                  >
                    <div
                      className={`font-semibold leading-snug tracking-tight ${
                        isLatest ? 'text-3xl sm:text-5xl text-white' : 'text-xl sm:text-2xl text-slate-300'
                      }`}
                    >
                      {u.status === 'translating' ? rt.translatingBtn : u.translatedText}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={projEndRef} />
          </div>

          {/* Bottom Source Subtitle Strip */}
          {projBilingual && (
            <div className="border-t border-slate-800/90 pt-5 text-lg sm:text-2xl text-slate-400 leading-relaxed">
              {interimText || latestUtterance?.sourceText || rt.waitingSource}
            </div>
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* PROJECTION 2: DETACHED IN-APP WINDOW       */}
      {/* (Zero window.open calls for iFrame safety) */}
      {/* ========================================== */}
      {projectionMode === 'window' && (
        <div className="fixed top-20 right-6 z-50 w-[440px] max-w-[calc(100vw-2rem)] bg-[#0F172A] text-white rounded-2xl border border-slate-700 shadow-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-medium text-slate-200">
              <span
                className={`w-2 h-2 rounded-full ${
                  sessionState === 'listening' ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              {rt.windowTitle}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void enterFullscreenProjection()}
                className="px-2 py-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
                title={rt.projFullscreen}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setProjectionMode('none')}
                className="px-2 py-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-5 space-y-3 min-h-[160px] max-h-[280px] overflow-y-auto">
            {latestUtterance ? (
              <>
                <p className="text-base font-semibold text-white leading-relaxed">
                  {latestUtterance.status === 'translating'
                    ? rt.translatingBtn
                    : latestUtterance.translatedText}
                </p>
                <p className="text-xs text-slate-400 border-t border-slate-800 pt-2.5">
                  {interimText || latestUtterance.sourceText}
                </p>
              </>
            ) : (
              <div className="text-sm text-slate-400 py-8 text-center">{rt.waitingTarget}</div>
            )}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* PROJECTION 3: COMPACT FLOATING BAR         */}
      {/* ========================================== */}
      {projectionMode === 'floating' && (
        <div className="fixed bottom-5 right-5 z-40 w-[400px] max-w-[calc(100vw-2rem)] bg-[#0F172A]/95 backdrop-blur-xs text-white rounded-xl border border-slate-700/90 shadow-2xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
            <span>
              {rt.floatingTitle} · {langLabel(sourceLang)} → {langLabel(targetLang)}
            </span>
            <div className="flex items-center gap-2">
              {latestUtterance && latestUtterance.status === 'done' && (
                <button
                  type="button"
                  onClick={() => handleSpeakUtterance(latestUtterance, true)}
                  className="text-slate-300 hover:text-white"
                  title={rt.speakBtn}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setProjectionMode('none')}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="text-sm font-medium text-white leading-snug">
            {latestUtterance?.translatedText || rt.waitingTarget}
          </div>
          {(interimText || latestUtterance?.sourceText) && (
            <div className="mt-1 text-[11px] text-slate-400 truncate">
              {interimText || latestUtterance?.sourceText}
            </div>
          )}
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      {onBuyMinutesPack && (
        <QuickRechargeModal
          isOpen={showRechargeModal}
          config={billingConfig}
          contextHint="充值完成后立即到账并继续当前实时翻译，不会中断或清空现有字幕记录。"
          onClose={() => setShowRechargeModal(false)}
          onBuyPack={(mins, price) => {
            onBuyMinutesPack(mins, price);
            showToast(`已充值 +${mins.toLocaleString()} 分钟，当前实时翻译可继续使用`);
          }}
        />
      )}
    </div>
  );
};
