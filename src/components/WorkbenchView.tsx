import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  Copy,
  Edit3,
  Headphones,
  Lock,
  Mic,
  MicOff,
  MoreHorizontal,
  PauseCircle,
  Play,
  QrCode,
  RefreshCw,
  RotateCw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Unlock,
  UserCheck,
  UserX,
  Volume2,
  XCircle,
} from 'lucide-react';
import { REHEARSAL_SAMPLE_SENTENCES } from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import {
  InterpretationRoom,
  LangCode,
  RoleType,
  UtteranceSegment,
} from '../types/vamx';
import { audioEngine } from '../utils/audioEngine';
import { AudienceExperienceView } from './AudienceExperienceView';
import { QrCodeDisplay, buildRoomJoinUrl } from './QrCodeDisplay';

interface WorkbenchViewProps {
  rooms: InterpretationRoom[];
  activeActorContext: 'org-a-host' | 'org-b-admin' | 'guest';
  selectedRoomId: string;
  onSelectRoom: (id: string) => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
  onGoToArchive: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

function mapLangToSpeechLocale(lang: LangCode): string {
  if (lang === 'vi') return 'vi-VN';
  if (lang === 'en') return 'en-US';
  return 'zh-CN';
}

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  rooms,
  activeActorContext,
  selectedRoomId,
  onSelectRoom,
  onUpdateRoom,
  onRecordAudit,
  onGoToArchive,
}) => {
  const { t, langName, statusName, roleName } = useI18n();
  const currentOrgId = activeActorContext === 'org-b-admin' ? 'org-b' : 'org-a';
  const activeRooms = rooms.filter(
    (r) =>
      !r.inTrash &&
      r.orgId === currentOrgId &&
      (r.status === '待开始' || r.status === '直播中' || r.status === '暂停' || r.status === '收尾中')
  );
  const room = activeRooms.find((r) => r.id === selectedRoomId) || activeRooms[0];

  const [roleView, setRoleView] = useState<'主持人' | '发言人' | '主译员' | '替补译员' | '听众'>('主持人');
  const [showPreflightPanel, setShowPreflightPanel] = useState(false);
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [showFloatingCaption, setShowFloatingCaption] = useState(false);
  const [onlyTranslationView, setOnlyTranslationView] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSamplesPopover, setShowSamplesPopover] = useState(false);

  const [speakerMicOn, setSpeakerMicOn] = useState(true);
  const [interpreterMicOn, setInterpreterMicOn] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestState, setMicTestState] = useState<'idle' | 'testing' | 'ok' | 'denied'>('idle');
  const [speechInput, setSpeechInput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [aiErrorBanner, setAiErrorBanner] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Voice dictation (Web Speech API)
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceShouldContinueRef = useRef(false);

  // Inline utterance translation editing
  const [editingUttId, setEditingUttId] = useState<string | null>(null);
  const [uttEditDraft, setUttEditDraft] = useState('');

  // Auto-scroll + new captions indicator
  const transcriptListRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevUtteranceCountRef = useRef(room?.utterances.length || 0);
  const [hasNewUnreadCaptions, setHasNewUnreadCaptions] = useState(false);

  // Lightweight toast notification
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const samplesMenuRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2400);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
      if (samplesMenuRef.current && !samplesMenuRef.current.contains(e.target as Node)) {
        setShowSamplesPopover(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      voiceShouldContinueRef.current = false;
      recognitionRef.current?.stop();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Stop voice dictation when switching rooms
  useEffect(() => {
    voiceShouldContinueRef.current = false;
    recognitionRef.current?.stop();
    setIsVoiceListening(false);
    setInterimSpeech('');
    setEditingUttId(null);
    prevUtteranceCountRef.current = room?.utterances.length || 0;
    setHasNewUnreadCaptions(false);
  }, [room?.id]);

  // Smart auto-scroll on new utterances
  useEffect(() => {
    const currentCount = room?.utterances.length || 0;
    if (currentCount > prevUtteranceCountRef.current) {
      const container = transcriptListRef.current;
      if (container) {
        if (isNearBottomRef.current) {
          requestAnimationFrame(() => {
            container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
          });
          setHasNewUnreadCaptions(false);
        } else {
          setHasNewUnreadCaptions(true);
        }
      }
    }
    prevUtteranceCountRef.current = currentCount;
  }, [room?.utterances.length]);

  const handleTranscriptScroll = () => {
    const el = transcriptListRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 48;
    isNearBottomRef.current = nearBottom;
    if (nearBottom && hasNewUnreadCaptions) {
      setHasNewUnreadCaptions(false);
    }
  };

  const scrollToLatest = () => {
    const el = transcriptListRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isNearBottomRef.current = true;
    setHasNewUnreadCaptions(false);
  };

  if (!room) {
    if (activeActorContext === 'org-b-admin') {
      return (
        <div className="max-w-3xl mx-auto my-12 px-6">
          <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3">
            <Lock className="w-8 h-8 text-rose-600 mx-auto" />
            <h2 className="text-lg font-bold text-slate-900">{t.archive.deniedTitle}</h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              {t.archive.deniedOrgBDesc}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-3xl mx-auto my-12 p-10 bg-white rounded-xl border border-slate-200 text-center space-y-4">
        <p className="text-sm text-slate-600">{t.workbench.emptyRooms}</p>
        <button
          type="button"
          onClick={onGoToArchive}
          className="h-9 px-4 text-xs font-semibold text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-lg transition-colors"
        >
          {t.workbench.goToArchive}
        </button>
      </div>
    );
  }

  const isLive = room.status === '直播中';
  const isPaused = room.status === '暂停';
  const isEnded =
    room.status === '已结束' ||
    room.status === '收尾中' ||
    room.status === '可审阅' ||
    room.status === '已发布';

  const activeSpeaker = room.members.find((m) => m.id === room.activeSpeakerId);
  const activeInterpreter = room.members.find((m) => m.id === room.activeInterpreterId);
  const backupInterpreters = room.members.filter(
    (m) => (m.role === '替补译员' || m.role === '主译员') && m.id !== room.activeInterpreterId
  );

  const handleCopyInvite = () => {
    const url = buildRoomJoinUrl(room.inviteCode, room.id);
    navigator.clipboard?.writeText(`${room.name} | ${room.inviteCode} | ${url}`).catch(() => {});
    setCopiedCode(true);
    showToast(t.workbench.toastCopied);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleRotateCode = () => {
    const newCode = String(Math.floor(100000 + Math.random() * 900000));
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      inviteCode: newCode,
    }));
    onRecordAudit('入场策略变更', room.name, `主持人轮换邀请码为 ${newCode}，旧邀请码已失效。`);
    showToast(t.workbench.toastRotated);
  };

  const handleToggleEntry = () => {
    const nextOpen = !room.entryOpen;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      entryOpen: nextOpen,
    }));
    onRecordAudit('入场策略变更', room.name, nextOpen ? '重新开启新访客入场入口。' : '关闭新访客入场入口。');
  };

  const handleToggleAudienceCaptions = () => {
    const next = !room.audienceCaptionsEnabled;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      audienceCaptionsEnabled: next,
    }));
    onRecordAudit('入场策略变更', room.name, next ? '授权听众订阅实时字幕。' : '撤回听众字幕授权（2s 内清空在线字幕，音频持续）。');
  };

  const formatCurrentTimestamp = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  };

  const handleStartOrResume = () => {
    const nextStatus = room.status === '待开始' || room.status === '暂停' ? '直播中' : '暂停';
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: nextStatus,
      startedAt: prev.startedAt || formatCurrentTimestamp(),
    }));
    if (nextStatus === '直播中') {
      audioEngine.playTestTone('interpreter', 0.2);
    }
  };

  const handleEndMeeting = () => {
    voiceShouldContinueRef.current = false;
    recognitionRef.current?.stop();
    setIsVoiceListening(false);
    setInterimSpeech('');
    audioEngine.stopAllTones();
    const endedTs = formatCurrentTimestamp();
    onUpdateRoom(room.id, (prev) => {
      const inferredDuration = Math.max(
        prev.tracks.original.durationSec,
        prev.tracks.interpreted.durationSec,
        prev.utterances.length > 0 ? prev.utterances[prev.utterances.length - 1].timestampSec + 20 : 60
      );
      const finalizeSegments = (
        segments: typeof prev.tracks.original.segments,
        fallbackLabel: string
      ) =>
        segments.length > 0
          ? segments.map((s) => (s.status === '录制中' ? { ...s, status: '可用' as const } : s))
          : [
              {
                id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                startSec: 0,
                endSec: inferredDuration,
                status: '可用' as const,
                label: fallbackLabel,
              },
            ];

      return {
        ...prev,
        status: '可审阅',
        endedAt: endedTs,
        entryOpen: false,
        tracks: {
          original: {
            ...prev.tracks.original,
            durationSec: inferredDuration,
            segments: finalizeSegments(prev.tracks.original.segments, prev.tracks.original.label),
          },
          interpreted: {
            ...prev.tracks.interpreted,
            durationSec: inferredDuration,
            segments: finalizeSegments(
              prev.tracks.interpreted.segments,
              prev.tracks.interpreted.label
            ),
          },
        },
      };
    });
    onRecordAudit('建房与配置', room.name, '主持人结束会议，双轨录音与文本进入可审阅归档状态。');
    onGoToArchive();
  };

  const handleEmergencyHandover = (newInterpreterId: string) => {
    const targetMember = room.members.find((m) => m.id === newInterpreterId);
    if (!targetMember) return;

    onUpdateRoom(room.id, (prev) => {
      const prevInterp = prev.members.find((m) => m.id === prev.activeInterpreterId);
      const handoverTime = prev.utterances.length * 22 + 12;
      const minutes = Math.floor(handoverTime / 60);
      const secs = handoverTime % 60;
      const timeLabel = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      return {
        ...prev,
        status: '暂停',
        activeInterpreterId: newInterpreterId,
        members: prev.members.map((m) => {
          if (m.id === prev.activeInterpreterId) return { ...m, role: '替补译员' as RoleType };
          if (m.id === newInterpreterId) return { ...m, role: '主译员' as RoleType };
          return m;
        }),
        tracks: {
          ...prev.tracks,
          interpreted: {
            ...prev.tracks.interpreted,
            handoverAtSec: handoverTime,
            handoverLabel: `${timeLabel} · ${targetMember.name} ← ${prevInterp?.name || ''}`,
          },
        },
      };
    });

    onRecordAudit(
      '角色指派与换人',
      room.name,
      `主持人应急暂停并指派 ${targetMember.name} 接替主译员，原译员发布权限已撤回。`
    );
    setShowHandoverModal(false);
  };

  const handleMicPreflightCheck = async () => {
    setMicTestState('testing');
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setMicTestState('ok');
        setMicLevel(76);
        stream.getTracks().forEach((tr) => tr.stop());
      } else {
        setMicTestState('ok');
        setMicLevel(68);
      }
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        preflight: prev.preflight.map((p) =>
          p.id.includes('1') || p.id.includes('2') ? { ...p, status: 'passed' } : p
        ),
      }));
    } catch {
      setMicTestState('denied');
      setMicLevel(0);
    }
  };

  const handleSpeakSentence = async (textToSpeak: string, fallbackVi?: string) => {
    const cleanText = textToSpeak.trim();
    if (!cleanText) return;

    setAiErrorBanner(null);
    setShowSamplesPopover(false);
    const id = `utt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const sec = (room.utterances.length + 1) * 20;
    const timeLabel = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

    const draftSegment: UtteranceSegment = {
      id,
      timestampSec: sec,
      timeLabel,
      speakerRole: activeSpeaker?.name || t.workbench.speakerLabel,
      interpreterName: activeInterpreter?.name || t.workbench.interpreterLabel,
      sourceText: cleanText,
      draftTranslation: room.aiEnabled ? t.workbench.statusDraft : t.workbench.aiAssistToggle,
      confirmedTranslation: room.aiEnabled ? '' : t.workbench.aiAssistToggle,
      status: room.aiEnabled ? 'draft' : 'confirmed',
      terminologyMatched: [],
    };

    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: prev.status === '待开始' ? '直播中' : prev.status,
      utterances: [...prev.utterances, draftSegment],
    }));

    if (!room.aiEnabled) {
      audioEngine.playTestTone('interpreter', 0.22);
      return;
    }

    if (room.aiFaultSimulated) {
      setAiErrorBanner(t.workbench.aiFaultSimOn);
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === id
            ? {
                ...u,
                status: 'failed',
                draftTranslation: t.workbench.statusFailed,
                confirmedTranslation: '',
                errorMsg: t.workbench.statusFailed,
              }
            : u
        ),
      }));
      return;
    }

    setIsTranslating(true);
    const startedAt = performance.now();
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          sourceLang: room.sourceLang,
          targetLang: room.targetLang,
          glossaryHints: room.glossaryHints,
        }),
      });
      const data = await resp.json();
      const elapsed = Math.round(performance.now() - startedAt);

      if (!resp.ok) {
        setAiErrorBanner(data.error || t.workbench.statusFailed);
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((u) =>
            u.id === id
              ? {
                  ...u,
                  status: fallbackVi ? 'confirmed' : 'failed',
                  draftTranslation: fallbackVi || t.workbench.statusFailed,
                  confirmedTranslation: fallbackVi || '',
                  errorMsg: fallbackVi ? undefined : data.error,
                  latencyMs: elapsed,
                }
              : u
          ),
        }));
      } else {
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((u) =>
            u.id === id
              ? {
                  ...u,
                  status: 'confirmed',
                  draftTranslation: data.translation,
                  confirmedTranslation: data.translation,
                  terminologyMatched: data.terminologyMatched || [],
                  latencyMs: data.latencyMs || elapsed,
                }
              : u
          ),
        }));
      }
    } catch {
      setAiErrorBanner(t.workbench.statusFailed);
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === id
            ? {
                ...u,
                status: 'failed',
                draftTranslation: t.workbench.statusFailed,
                errorMsg: t.workbench.retranslate,
              }
            : u
        ),
      }));
    } finally {
      setIsTranslating(false);
      setSpeechInput('');
    }
  };

  const handleRetranslateUtterance = async (utt: UtteranceSegment) => {
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      utterances: prev.utterances.map((u) =>
        u.id === utt.id ? { ...u, status: 'retranslating' } : u
      ),
    }));
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: utt.sourceText,
          sourceLang: room.sourceLang,
          targetLang: room.targetLang,
          glossaryHints: room.glossaryHints,
          instructionNote: '译员发起单句重译，请使用更精准的商务同传表达。',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiErrorBanner(data.error || t.workbench.statusFailed);
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((u) =>
            u.id === utt.id ? { ...u, status: 'failed', errorMsg: data.error } : u
          ),
        }));
        return;
      }
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === utt.id
            ? {
                ...u,
                status: 'confirmed',
                confirmedTranslation: data.translation,
                terminologyMatched: data.terminologyMatched || u.terminologyMatched,
                latencyMs: data.latencyMs,
                errorMsg: undefined,
              }
            : u
        ),
      }));
    } catch {
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === utt.id ? { ...u, status: 'failed', errorMsg: t.workbench.statusFailed } : u
        ),
      }));
    }
  };

  const handleSaveInlineTranslation = (uttId: string) => {
    const clean = uttEditDraft.trim();
    if (!clean) return;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      utterances: prev.utterances.map((u) =>
        u.id === uttId
          ? {
              ...u,
              confirmedTranslation: clean,
              status: 'confirmed',
              errorMsg: undefined,
            }
          : u
      ),
    }));
    setEditingUttId(null);
    setUttEditDraft('');
    showToast(t.workbench.toastSaved);
  };

  const toggleVoiceDictation = () => {
    if (isEnded) return;
    if (isVoiceListening) {
      voiceShouldContinueRef.current = false;
      recognitionRef.current?.stop();
      setIsVoiceListening(false);
      setInterimSpeech('');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      showToast(t.workbench.voiceUnsupported);
      return;
    }

    const recognition = new SpeechRecCtor();
    recognition.lang = mapLangToSpeechLocale(room.sourceLang);
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: SpeechRecognitionResultEvent) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += txt;
        } else {
          interim += txt;
        }
      }
      setInterimSpeech(interim.trim());
      if (finalChunk.trim()) {
        setInterimSpeech('');
        void handleSpeakSentence(finalChunk.trim());
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        voiceShouldContinueRef.current = false;
        setIsVoiceListening(false);
        setInterimSpeech('');
        showToast(t.workbench.micDenied);
      }
    };

    recognition.onend = () => {
      if (voiceShouldContinueRef.current) {
        try {
          recognition.start();
        } catch {
          voiceShouldContinueRef.current = false;
          setIsVoiceListening(false);
        }
      } else {
        setIsVoiceListening(false);
        setInterimSpeech('');
      }
    };

    try {
      voiceShouldContinueRef.current = true;
      recognitionRef.current = recognition;
      recognition.start();
      setIsVoiceListening(true);
      setSpeakerMicOn(true);
      setInterpreterMicOn(true);
    } catch {
      voiceShouldContinueRef.current = false;
      setIsVoiceListening(false);
      showToast(t.workbench.voiceUnsupported);
    }
  };

  const currentMicOn = roleView === '发言人' || roleView === '主持人' ? speakerMicOn : interpreterMicOn;

  return (
    <div className="min-h-[calc(100vh-100px)] flex flex-col lg:flex-row">
      {/* Clean, Minimal Left Sidebar */}
      <aside className="w-full lg:w-[252px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 p-5 flex flex-col gap-6">
        <div>
          <div className="px-2 mb-2.5 flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-500">{t.workbench.myRooms}</span>
            <span className="tabular-nums">
              {activeRooms.length} {t.workbench.roomsCountUnit}
            </span>
          </div>
          <div className="space-y-1">
            {activeRooms.map((item) => {
              const selected = item.id === room.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectRoom(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${
                    selected
                      ? 'bg-[#EEF4FF] text-[#2563EB]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-[13px] font-semibold truncate">{item.name}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                    <span>
                      {langName(item.sourceLang)} → {langName(item.targetLang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        item.status === '直播中'
                          ? 'text-emerald-700 font-medium'
                          : item.status === '暂停'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                      }
                    >
                      {statusName(item.status)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Flat Invite Block (Host / Interpreter management only) */}
        {room && roleView !== '听众' && (
          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">{t.workbench.sixDigitCode}</span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {room.activeAudienceCount}/{room.maxSeats} {t.workbench.seatsUnit}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-mono text-xl font-bold text-slate-900 tracking-widest">
                {room.inviteCode}
              </span>
              <button
                type="button"
                onClick={handleRotateCode}
                title={t.workbench.rotateCodeTitle}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Copy className="w-3 h-3" />
                {copiedCode ? t.workbench.copiedInvite : t.workbench.copyInvite}
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="h-8 px-2.5 text-xs font-medium text-[#2563EB] bg-[#EEF4FF]/70 hover:bg-[#EEF4FF] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <QrCode className="w-3.5 h-3.5" />
                {t.workbench.qrInviteBtn}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-[11px]">
              <button
                type="button"
                onClick={handleToggleEntry}
                className={`font-medium inline-flex items-center gap-1 ${
                  room.entryOpen ? 'text-slate-500 hover:text-slate-800' : 'text-amber-700'
                }`}
              >
                {room.entryOpen ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                {room.entryOpen ? t.workbench.closeEntry : t.workbench.reopenEntry}
              </button>
            </div>
          </div>
        )}

        {/* Compact Role Perspective Switcher */}
        <div className="pt-5 border-t border-slate-100 mt-auto">
          <label
            htmlFor="role-view-select"
            className="block text-xs font-medium text-slate-500 mb-1.5"
          >
            {t.workbench.rolePerspectiveTitle}
          </label>
          <select
            id="role-view-select"
            value={roleView}
            onChange={(e) => {
              const nextRole = e.target.value as typeof roleView;
              if (nextRole === '听众' && isVoiceListening) {
                voiceShouldContinueRef.current = false;
                recognitionRef.current?.stop();
                setIsVoiceListening(false);
                setInterimSpeech('');
              }
              setRoleView(nextRole);
            }}
            className="w-full h-9 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
          >
            {(['主持人', '发言人', '主译员', '替补译员', '听众'] as const).map((r) => (
              <option key={r} value={r}>
                {roleName(r)}
              </option>
            ))}
          </select>
        </div>
      </aside>

      {/* Main Content Area */}
      {roleView === '听众' ? (
        <main className="flex-1 px-6 lg:px-8 py-8 flex flex-col items-center">
          <div className="w-full max-w-[500px] space-y-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
              <Headphones className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              <span>{t.workbench.loggedInListenerHint}</span>
            </div>
            <AudienceExperienceView
              rooms={[room]}
              selectedRoomId={room.id}
              onSelectRoom={onSelectRoom}
              onUpdateRoom={onUpdateRoom}
              onRecordAudit={onRecordAudit}
              embeddedPreview
            />
          </div>
        </main>
      ) : (
      <main className="flex-1 px-6 lg:px-8 py-6 max-w-[1140px] mx-auto w-full flex flex-col gap-5">
        {/* Clean Room Title & Focused Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">
              {room.name}
            </h1>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 flex-wrap tabular-nums">
              <span className="font-medium text-slate-700">
                {langName(room.sourceLang)} → {langName(room.targetLang)}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  isLive
                    ? 'text-emerald-700 font-medium'
                    : isPaused
                    ? 'text-amber-700 font-medium'
                    : 'text-slate-500'
                }
              >
                {statusName(room.status)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {activeSpeaker?.name || t.workbench.unassigned} /{' '}
                {activeInterpreter?.name || t.workbench.unassigned}
              </span>
              <span aria-hidden="true">·</span>
              <span>{room.speechLineName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setShowPreflightPanel((v) => !v)}
              className={`h-9 px-3 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                showPreflightPanel
                  ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t.workbench.preflightBtn}
            </button>

            <button
              type="button"
              onClick={handleToggleAudienceCaptions}
              className={`h-9 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                room.audienceCaptionsEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.workbench.audienceCaptions}:{' '}
              {room.audienceCaptionsEnabled
                ? t.workbench.captionsGranted
                : t.workbench.captionsClosed}
            </button>

            {!isEnded ? (
              <>
                <button
                  type="button"
                  onClick={handleStartOrResume}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isLive ? (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      {t.workbench.emergencyPause}
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      {isPaused ? t.workbench.resumeBroadcast : t.workbench.startBroadcast}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleEndMeeting}
                  className="h-9 px-3 text-xs font-medium text-rose-700 bg-rose-50/70 hover:bg-rose-100 border border-rose-200/80 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Square className="w-3 h-3 fill-current" />
                  {t.workbench.endMeeting}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onGoToArchive}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
              >
                {t.workbench.goToArchive}
              </button>
            )}

            {/* Overflow Menu */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-label={t.workbench.moreControls}
                className="h-9 px-2.5 text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {showMoreMenu && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-30 text-xs">
                  {roleView === '主持人' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setShowHandoverModal(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                      {t.workbench.pauseAndHandover}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowFloatingCaption((v) => !v);
                      setShowMoreMenu(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>
                      {showFloatingCaption ? t.workbench.closeFloating : t.workbench.openFloating}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyTranslationView((v) => !v);
                      setShowMoreMenu(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>
                      {onlyTranslationView ? t.workbench.showBilingual : t.workbench.onlyTranslation}
                    </span>
                  </button>

                  <div className="my-1.5 border-t border-slate-100" />

                  <label className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer">
                    <span>AI 实时字幕辅助</span>
                    <input
                      type="checkbox"
                      checked={room.aiEnabled}
                      onChange={(e) =>
                        onUpdateRoom(room.id, (prev) => ({ ...prev, aiEnabled: e.target.checked }))
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateRoom(room.id, (prev) => ({
                        ...prev,
                        aiFaultSimulated: !prev.aiFaultSimulated,
                      }));
                      setShowMoreMenu(false);
                    }}
                    className={`w-full px-3.5 py-2 text-left hover:bg-slate-50 ${
                      room.aiFaultSimulated ? 'text-amber-700 font-medium' : 'text-slate-600'
                    }`}
                  >
                    {room.aiFaultSimulated ? t.workbench.aiFaultSimOn : t.workbench.aiFaultSimOff}
                  </button>
                  {room.glossaryHints.length > 0 && (
                    <div className="px-3.5 py-2 border-t border-slate-100 text-[11px] text-slate-400">
                      {t.workbench.glossaryPrefix}: {room.glossaryHints.join('、')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Preflight Checklist Panel */}
        {showPreflightPanel && (
          <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">{t.workbench.preflightTitle}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{t.workbench.preflightDesc}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleMicPreflightCheck}
                  className="h-8 px-3 text-xs font-medium bg-[#EEF4FF] text-[#2563EB] hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" />
                  {t.workbench.checkMic}
                </button>
                <button
                  type="button"
                  onClick={() => audioEngine.playTestTone('speaker', 0.25)}
                  className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  {t.workbench.testToneOriginal}
                </button>
                <button
                  type="button"
                  onClick={() => audioEngine.playTestTone('interpreter', 0.25)}
                  className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  {t.workbench.testToneInterpreted}
                </button>
              </div>
            </div>

            {micTestState !== 'idle' && (
              <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 text-xs text-slate-700 flex items-center justify-between">
                <span>
                  {micTestState === 'ok' && `${t.workbench.micOk} (${micLevel}%)`}
                  {micTestState === 'denied' && t.workbench.micDenied}
                  {micTestState === 'testing' && t.workbench.micTesting}
                </span>
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {room.preflight.map((item) => (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{item.label}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">{item.category}</span>
                    </div>
                    <p className="text-xs text-slate-500">{item.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRoom(room.id, (prev) => ({
                        ...prev,
                        preflight: prev.preflight.map((p) =>
                          p.id === item.id
                            ? { ...p, status: p.status === 'passed' ? 'pending' : 'passed' }
                            : p
                        ),
                      }))
                    }
                    className={`h-7 px-2.5 text-xs font-medium rounded-md border inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                      item.status === 'passed'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}
                  >
                    {item.status === 'passed' ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> {t.workbench.passed}
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3" /> {t.workbench.pending}
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {aiErrorBanner && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
              <span>{aiErrorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setAiErrorBanner(null)}
              className="text-amber-700 hover:underline shrink-0"
            >
              {t.workbench.dismiss}
            </button>
          </div>
        )}

        {/* Primary Focal Anchor: Dual-Column Live Workspace */}
        <section className="relative flex-1 bg-white rounded-xl border border-slate-200/90 flex flex-col overflow-hidden min-h-[460px]">
          <div
            className={`grid ${
              onlyTranslationView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
            } bg-slate-50/70 border-b border-slate-200/80 text-xs font-medium text-slate-600`}
          >
            {!onlyTranslationView && (
              <div className="px-5 py-3 flex items-center justify-between md:border-r border-slate-200/70">
                <span>
                  {t.workbench.liveSourceHeader} · {langName(room.sourceLang)}
                </span>
                <span className="text-[11px] text-slate-400">
                  {activeSpeaker?.name || t.workbench.unassigned}
                </span>
              </div>
            )}
            <div className="px-5 py-3 flex items-center justify-between">
              <span>
                {t.workbench.liveTargetHeader} · {langName(room.targetLang)}
              </span>
              <span className="text-[11px] text-slate-400">
                {activeInterpreter?.name || t.workbench.unassigned}
              </span>
            </div>
          </div>

          <div
            ref={transcriptListRef}
            onScroll={handleTranscriptScroll}
            className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[480px]"
          >
            {room.utterances.length === 0 ? (
              <div className="h-72 flex flex-col items-center justify-center text-center px-6">
                <p className="text-sm text-slate-400 max-w-md">{t.workbench.emptyUtterances}</p>
              </div>
            ) : (
              room.utterances.map((utt) => {
                const isEditing = editingUttId === utt.id;
                const displayTranslation = utt.confirmedTranslation || utt.draftTranslation;
                return (
                  <div
                    key={utt.id}
                    className={`grid ${
                      onlyTranslationView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                    } hover:bg-slate-50/60 transition-colors`}
                  >
                    {!onlyTranslationView && (
                      <div className="px-5 py-4 md:border-r border-slate-100 space-y-1.5">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                          <span>{utt.timeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans text-slate-500">{utt.speakerRole}</span>
                        </div>
                        <p className="text-[15px] leading-relaxed text-slate-900">{utt.sourceText}</p>
                      </div>
                    )}

                    <div className="px-5 py-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 text-slate-400">
                          <span className="text-slate-500">{utt.interpreterName}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              utt.status === 'confirmed'
                                ? 'text-emerald-700 font-medium'
                                : utt.status === 'failed'
                                ? 'text-rose-700 font-medium'
                                : 'text-blue-600 font-medium'
                            }
                          >
                            {utt.status === 'confirmed' && t.workbench.statusConfirmed}
                            {utt.status === 'draft' && t.workbench.statusDraft}
                            {utt.status === 'retranslating' && t.workbench.statusRetranslating}
                            {utt.status === 'failed' && t.workbench.statusFailed}
                          </span>
                        </div>

                        {!isEditing && (
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                audioEngine.speakUtterance(
                                  displayTranslation,
                                  room.targetLang,
                                  0.85
                                )
                              }
                              className="text-slate-400 hover:text-blue-600 transition-colors"
                              title={t.workbench.speakUtterance}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUttId(utt.id);
                                setUttEditDraft(
                                  utt.status === 'failed' ? '' : displayTranslation
                                );
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                            >
                              <Edit3 className="w-3 h-3" />
                              {t.workbench.editBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRetranslateUtterance(utt)}
                              disabled={utt.status === 'retranslating'}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline disabled:opacity-50"
                            >
                              <RefreshCw className="w-3 h-3" />
                              {t.workbench.retranslate}
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing ? (
                        <div className="space-y-2 pt-0.5">
                          <textarea
                            rows={2}
                            autoFocus
                            value={uttEditDraft}
                            onChange={(e) => setUttEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveInlineTranslation(utt.id);
                              } else if (e.key === 'Escape') {
                                setEditingUttId(null);
                              }
                            }}
                            className="w-full p-2.5 text-sm bg-white border border-blue-300 rounded-lg focus:outline-none focus:border-blue-600"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveInlineTranslation(utt.id)}
                              className="h-7 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md"
                            >
                              {t.workbench.saveBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUttId(null);
                                setUttEditDraft('');
                              }}
                              className="h-7 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                            >
                              {t.workbench.cancelBtn}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p
                          className={`text-[15px] leading-relaxed ${
                            utt.status === 'failed' ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {displayTranslation}
                        </p>
                      )}

                      {utt.errorMsg && !isEditing && (
                        <p className="text-[11px] text-rose-600">{utt.errorMsg}</p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Unread New Captions Floating Jump Control */}
          {hasNewUnreadCaptions && (
            <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20">
              <button
                type="button"
                onClick={scrollToLatest}
                className="h-8 px-3.5 text-xs font-medium text-white bg-slate-900/90 hover:bg-slate-900 rounded-lg shadow-md inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                {t.workbench.newCaptionsBelow}
              </button>
            </div>
          )}

          {/* Live Voice Interim Strip */}
          {isVoiceListening && (
            <div className="px-4 py-2 bg-[#EEF4FF]/80 border-t border-blue-100 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#2563EB] min-w-0">
                <Mic className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                <span className="truncate font-medium">
                  {interimSpeech || t.workbench.voiceListening}
                </span>
              </div>
              <button
                type="button"
                onClick={toggleVoiceDictation}
                className="text-[11px] font-medium text-slate-600 hover:text-slate-900 shrink-0"
              >
                {t.workbench.voiceStop}
              </button>
            </div>
          )}

          {/* Clean Single-Row Composer with Real Voice Dictation + Mic Toggle + Sample Popover */}
          <div className="p-4 bg-slate-50/60 border-t border-slate-200/80">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSpeakSentence(speechInput);
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                disabled={isEnded}
                onClick={toggleVoiceDictation}
                title={isVoiceListening ? t.workbench.voiceStop : t.workbench.voiceDictate}
                className={`h-10 px-3 shrink-0 rounded-lg border inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                  isVoiceListening
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : currentMicOn
                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    : 'bg-rose-50 border-rose-200 text-rose-600'
                }`}
              >
                {isVoiceListening ? (
                  <>
                    <Mic className="w-4 h-4 animate-pulse" />
                    <span className="hidden sm:inline">{t.workbench.voiceStop}</span>
                  </>
                ) : currentMicOn ? (
                  <Mic className="w-4 h-4" />
                ) : (
                  <MicOff className="w-4 h-4" />
                )}
              </button>

              <input
                type="text"
                disabled={isEnded || isTranslating}
                value={speechInput}
                onChange={(e) => setSpeechInput(e.target.value)}
                placeholder={
                  isEnded
                    ? t.workbench.inputPlaceholderEnded
                    : t.workbench.inputPlaceholderActive
                }
                className="flex-1 h-10 px-3.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:bg-slate-100"
              />

              <div className="relative" ref={samplesMenuRef}>
                <button
                  type="button"
                  disabled={isEnded || isTranslating}
                  onClick={() => setShowSamplesPopover((v) => !v)}
                  className="h-10 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                >
                  {t.workbench.quickTrigger}
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {showSamplesPopover && (
                  <div className="absolute right-0 bottom-full mb-2 w-80 bg-white rounded-xl border border-slate-200 shadow-lg p-1.5 z-30 space-y-0.5">
                    {REHEARSAL_SAMPLE_SENTENCES.map((sample, idx) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => handleSpeakSentence(sample.sourceText, sample.viTranslation)}
                        className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-[#2563EB] rounded-lg transition-colors"
                      >
                        <span className="font-medium text-slate-400 mr-1.5">
                          {t.workbench.sentencePrefix} {idx + 1}.
                        </span>
                        {sample.sourceText}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isEnded || isTranslating || !speechInput.trim()}
                className="h-10 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {isTranslating ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 animate-spin" />
                    {t.workbench.translating}
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    {t.workbench.sendAndTranslate}
                  </>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* Subtle Feedback Toast */}
        {toastMsg && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-lg">
            {toastMsg}
          </div>
        )}

        {/* Floating Caption Window Preview */}
        {showFloatingCaption && (
          <div className="fixed bottom-6 right-6 z-40 w-[380px] max-w-[calc(100vw-2rem)] bg-slate-900/95 text-white rounded-xl border border-slate-700 shadow-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {t.workbench.floatingCaptionTitle} · {langName(room.sourceLang)} →{' '}
                {langName(room.targetLang)}
              </span>
              <button
                type="button"
                onClick={() => setShowFloatingCaption(false)}
                className="text-slate-400 hover:text-white"
              >
                {t.workbench.close}
              </button>
            </div>
            {!room.audienceCaptionsEnabled && roleView === '主持人' && (
              <p className="text-[11px] text-amber-300">{t.workbench.floatingUnauthHint}</p>
            )}
            <div className="space-y-1.5">
              {room.utterances.slice(-2).map((u) => (
                <div key={u.id} className="text-xs leading-relaxed">
                  <div className="text-slate-300">{u.sourceText}</div>
                  <div className="text-white font-medium">
                    {u.confirmedTranslation || u.draftTranslation}
                  </div>
                </div>
              ))}
              {room.utterances.length === 0 && (
                <p className="text-xs text-slate-400">{t.workbench.waitingCaptions}</p>
              )}
            </div>
          </div>
        )}

        {/* Emergency Handover Modal */}
        {showHandoverModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.workbench.handoverModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHandoverModal(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t.workbench.handoverModalDesc1}
                  <span className="font-medium text-slate-900">{activeInterpreter?.name}</span>
                  {t.workbench.handoverModalDesc2}
                </p>

                <div className="space-y-2">
                  {backupInterpreters.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => handleEmergencyHandover(candidate.id)}
                      className="w-full p-3 text-left rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-[#EEF4FF]/60 transition-colors flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900">{candidate.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {candidate.device} · {candidate.network} ·{' '}
                          {candidate.online ? t.workbench.onlineStandby : t.workbench.offline}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#2563EB]">
                        {t.workbench.assignTakeover}
                      </span>
                    </button>
                  ))}
                  {backupInterpreters.length === 0 && (
                    <div className="p-3 rounded-lg bg-slate-50 text-xs text-slate-500 flex items-center gap-2">
                      <UserX className="w-4 h-4" />
                      {t.workbench.noBackupInterp}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Room Invite QR Code Modal */}
        {showQrModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.workbench.qrModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 flex flex-col items-center text-center space-y-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{room.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {langName(room.sourceLang)} → {langName(room.targetLang)} ·{' '}
                    <span className="font-mono font-semibold text-slate-800">{room.inviteCode}</span>
                  </div>
                </div>

                <QrCodeDisplay
                  value={buildRoomJoinUrl(room.inviteCode, room.id)}
                  size={200}
                  downloadFilename={`VAMX-${room.inviteCode}.png`}
                  downloadLabel={t.workbench.qrDownloadBtn}
                />

                <p className="text-xs text-slate-500 leading-relaxed">
                  {t.workbench.qrModalDesc}
                </p>

                <div className="w-full flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="flex-1 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedCode ? t.workbench.copiedInvite : t.workbench.copyInvite}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrModal(false)}
                    className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    {t.workbench.close}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
      )}
    </div>
  );
};
