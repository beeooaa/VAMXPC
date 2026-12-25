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
import { useI18n } from '../i18n/I18nContext';
import {
  BillingConfig,
  LangCode,
  MeteredServiceKey,
  RealtimeMode,
  RealtimeProjectionMode,
  RealtimeSession,
  RealtimeTranslationSettings,
  RealtimeUtterance,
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
  onOpenWorkbench: () => void;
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

function toSpeechBcp47(lang: LangCode): string {
  if (lang === 'vi') return 'vi-VN';
  if (lang === 'en') return 'en-US';
  return 'zh-CN';
}

function inferLangIfBilingual(
  text: string,
  primarySrc: LangCode,
  primaryTgt: LangCode
): { src: LangCode; tgt: LangCode } {
  const trimmed = text.trim();
  const hasCjk = /[\u4e00-\u9fff]/.test(trimmed);
  const hasViDiacritics =
    /[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/.test(
      trimmed
    );
  const isLatin = /^[a-zA-Z0-9\s.,?!'"-]+$/.test(trimmed);

  let detected: LangCode | null = null;
  if (hasCjk) detected = 'zh';
  else if (hasViDiacritics) detected = 'vi';
  else if (isLatin) detected = 'en';

  if (!detected) return { src: primarySrc, tgt: primaryTgt };
  if (detected === primaryTgt) return { src: primaryTgt, tgt: primarySrc };
  return { src: primarySrc, tgt: primaryTgt };
}

export const RealtimeTranslateView: React.FC<RealtimeTranslateViewProps> = ({
  sessions,
  onSaveSession,
  onOpenWorkbench,
  billingConfig = DEFAULT_BILLING_CONFIG,
  availableMinutes = 3000,
  onDeductMinutes,
  onBuyMinutesPack,
  onGenerateSummaryFromSession,
}) => {
  const { t } = useI18n();
  const rt = t.realtime;

  const [viewMode, setViewMode] = useState<'live' | 'history'>('live');
  const [sourceLang, setSourceLang] = useState<LangCode>('zh');
  const [targetLang, setTargetLang] = useState<LangCode>('vi');
  const [mode, setMode] = useState<RealtimeMode>('single');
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
  const [showSamples, setShowSamples] = useState(false);
  const [showBillingInfo, setShowBillingInfo] = useState(false);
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

  const langOptions: Array<{ code: LangCode; label: string }> = [
    { code: 'zh', label: t.langNames.zh },
    { code: 'vi', label: t.langNames.vi },
    { code: 'en', label: t.langNames.en },
  ];

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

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

    const { src, tgt } =
      mode === 'bilingual'
        ? inferLangIfBilingual(cleanText, sourceLang, targetLang)
        : { src: sourceLang, tgt: targetLang };

    const sec = elapsedSecRef.current;
    const uttId = `rt-u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const pendingUtt: RealtimeUtterance = {
      id: uttId,
      timeLabel: formatDuration(sec),
      timestampSec: sec,
      sourceLang: src,
      targetLang: tgt,
      sourceText: cleanText,
      translatedText: '',
      status: 'translating',
    };

    setUtterances((prev) => [...prev, pendingUtt]);
    setIsTranslating(true);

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

      if (settings.autoRead) {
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
    } finally {
      setIsTranslating(false);
    }
  };

  const startSpeechRecognition = (langOverride?: LangCode) => {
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
        title: `${activeServiceLabel}（${t.langNames[sourceLang]} → ${t.langNames[targetLang]}）`,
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
    if (sessionState === 'listening') {
      startSpeechRecognition(prevTgt);
    }
  };

  const handleSourceLangChange = (next: LangCode) => {
    if (next === targetLang) {
      setTargetLang(sourceLang);
    }
    setSourceLang(next);
    if (sessionState === 'listening') {
      startSpeechRecognition(next);
    }
  };

  const handleTargetLangChange = (next: LangCode) => {
    if (next === sourceLang) {
      setSourceLang(targetLang);
    }
    setTargetLang(next);
  };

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

  const handleTriggerSample = (sampleText: string, sampleLang: LangCode) => {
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
    src: LangCode,
    tgt: LangCode
  ) => {
    const lines = [
      `# ${title} (${t.langNames[src]} → ${t.langNames[tgt]})`,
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
                    {t.langNames[session.sourceLang]} → {t.langNames[session.targetLang]}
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
                        {t.langNames[selectedHistorySession.targetLang]} ({rt.readLangTarget})
                      </option>
                      <option value="source">
                        {t.langNames[selectedHistorySession.sourceLang]} ({rt.readLangSource})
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
                  {rt.liveSourcePrefix} · {t.langNames[selectedHistorySession.sourceLang]}
                </div>
                <div>
                  {rt.liveTargetPrefix} · {t.langNames[selectedHistorySession.targetLang]}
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
                        {t.langNames[u.targetLang]}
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
                          : `${rt.speakBtn} · ${t.langNames[u.targetLang]}`}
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
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onOpenWorkbench();
                  }}
                  className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Radio className="w-3.5 h-3.5 text-slate-400" />
                  前往同传工作台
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

      {/* Simplified Billing Line + Optional Details Toggle */}
      <div className="mb-3 space-y-2">
        <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600">
            <span className="font-medium text-slate-800">{activeServiceLabel}</span>
            <span className="text-slate-400 font-mono text-[11px]">
              {activeMultiplier} AI服务分钟/分钟
            </span>
            <button
              type="button"
              onClick={() => setShowBillingInfo((v) => !v)}
              className="text-[11px] text-slate-400 hover:text-[#2563EB]"
            >
              {showBillingInfo ? '收起说明' : '计费说明'}
            </button>
          </div>
          <div className="flex items-center gap-3 tabular-nums text-[11px]">
            <span className="text-slate-500">
              剩余 <strong className="font-mono text-slate-900">{availableMinutes.toLocaleString()}</strong> 分
              · 预计可用 <strong className="font-mono text-[#2563EB]">{estRemainingMin.toLocaleString()}</strong> 分
            </span>
            <button
              type="button"
              onClick={() => setShowRechargeModal(true)}
              className="font-semibold text-[#2563EB] hover:underline"
            >
              充值
            </button>
          </div>
        </div>

        {showBillingInfo && (
          <div className="px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] text-slate-500 leading-relaxed">
            按实际开启翻译的时长计费：实时文字翻译为 {billingConfig.multipliers.realtimeText}x，开启自动语音朗读为 {billingConfig.multipliers.realtimeVoice}x；暂停或结束即停止计费，历史记录查看与导出不扣额度。
          </div>
        )}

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
                : `已保存至历史记录 · 实际时长 ${formatDuration(sessionCostSummary.durationSec)}，消耗 ${sessionCostSummary.consumedMin} AI 服务分钟。`}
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

      {/* Row 2: Language Direction + Mode + Auto-Read + Start/Pause/End */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white border border-slate-200/90 rounded-lg px-2 h-9 gap-1 text-xs">
            <select
              aria-label="Source language"
              value={sourceLang}
              onChange={(e) => handleSourceLangChange(e.target.value as LangCode)}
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
              onChange={(e) => handleTargetLangChange(e.target.value as LangCode)}
              className="bg-transparent font-medium text-[#2563EB] focus:outline-none cursor-pointer"
            >
              {langOptions.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Translation mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as RealtimeMode)}
            className="h-9 px-2.5 rounded-lg border border-slate-200/90 bg-white text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
          >
            <option value="single">{rt.modeSingle}</option>
            <option value="bilingual">{rt.modeBilingual}</option>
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
              {rt.liveSourcePrefix} · {t.langNames[sourceLang]}
              {mode === 'bilingual' ? ` / ${t.langNames[targetLang]}` : ''}
            </div>
          )}
          <div className={!onlyTranslation ? 'sm:pl-5' : ''}>
            {rt.liveTargetPrefix} · {t.langNames[targetLang]}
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
              {utterances.map((u) => (
                <div
                  key={u.id}
                  className={`py-4 grid gap-4 ${
                    onlyTranslation ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {!onlyTranslation && (
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums mb-1">
                        <span>{u.timeLabel}</span>
                        <span>·</span>
                        <span>{t.langNames[u.sourceLang]}</span>
                      </div>
                      <p className="text-sm text-slate-900 leading-relaxed">{u.sourceText}</p>
                    </div>
                  )}

                  <div className={!onlyTranslation ? 'sm:pl-5 sm:border-l sm:border-slate-100' : ''}>
                    {onlyTranslation && (
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums mb-1">
                        {u.timeLabel}
                      </div>
                    )}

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
      {/* SETTINGS MODAL (翻译设置)                  */}
      {/* ========================================== */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">{rt.settingsTitle}</h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">{rt.autoReadLabel}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    生成译文后自动语音播报
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, autoRead: !prev.autoRead }))
                  }
                  className={`w-10 h-6 rounded-full transition-colors px-0.5 flex items-center ${
                    settings.autoRead ? 'bg-[#2563EB] justify-end' : 'bg-slate-200 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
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
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                  >
                    <option value="target">{rt.readLangTarget}</option>
                    <option value="source">{rt.readLangSource}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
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
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 tabular-nums"
                  >
                    <option value={0.85}>0.85x</option>
                    <option value={1.0}>1.0x</option>
                    <option value={1.2}>1.2x</option>
                    <option value={1.5}>1.5x</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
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
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                >
                  <option value="speaker-pause">{rt.routeSpeakerPause}</option>
                  <option value="earpiece-continuous">{rt.routeEarpieceContinuous}</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  {rt.micDeviceLabel}
                </label>
                <select
                  value={settings.micLabel}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, micLabel: e.target.value }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                >
                  <option value="系统默认">系统默认</option>
                  <option value="桌面指向性麦克风">桌面指向性麦克风</option>
                  <option value="蓝牙会议麦">蓝牙会议麦</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-800"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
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
                {t.langNames[sourceLang]} → {t.langNames[targetLang]}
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
              {rt.floatingTitle} · {t.langNames[sourceLang]} → {t.langNames[targetLang]}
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
