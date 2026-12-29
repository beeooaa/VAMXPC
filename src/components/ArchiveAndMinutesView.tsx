import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  Filter,
  Headphones,
  Loader2,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { SUBTITLE_LANGUAGE_CATALOG, getCatalogLangLabel } from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import {
  InterpretationRoom,
  ListenMode,
  MeetingMinutes,
  UtteranceSegment,
} from '../types/vamx';
import { audioEngine } from '../utils/audioEngine';
import {
  downloadRoomRoleDataJson,
  downloadRoomRoleDataMarkdown,
} from '../utils/meetingExport';

export type ArchiveStage = 'pending' | 'processing' | 'completed' | 'archived';
type DetailTab = 'playback' | 'transcript' | 'members' | 'minutes';
type PlaybackState = 'ready' | 'playing' | 'paused' | 'ended';

export function formatArchiveSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getRoomDurationSec(room: InterpretationRoom): number {
  const lastUttSec =
    room.utterances.length > 0
      ? room.utterances[room.utterances.length - 1].timestampSec + 15
      : 0;
  return Math.max(
    room.tracks?.original?.durationSec || 0,
    room.tracks?.interpreted?.durationSec || 0,
    lastUttSec,
    1
  );
}

export function getArchiveStage(room: InterpretationRoom): ArchiveStage {
  if (room.status === '已发布' || room.minutes?.status === '已发布') {
    return 'archived';
  }
  if (room.status === '直播中' || room.status === '暂停' || room.status === '收尾中') {
    return 'processing';
  }
  if (room.minutes && room.minutesReviewed) {
    return 'completed';
  }
  return 'pending';
}

function getSegmentIssueKind(u: UtteranceSegment): 'missing' | 'draft' | null {
  const text = (u.confirmedTranslation || u.draftTranslation || '').trim();
  if (u.status === 'failed' || !text) return 'missing';
  if (u.status === 'draft' || !u.confirmedTranslation.trim()) return 'draft';
  return null;
}

function isPendingValue(val: string | undefined): boolean {
  const clean = (val || '').trim();
  return !clean || clean === '待确认' || clean === 'Pending Confirmation' || clean === 'Chờ xác nhận';
}

export interface RoomArchiveDetailProps {
  room: InterpretationRoom;
  activeActorContext: 'org-a-host' | 'interpreter' | 'guest';
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onMoveToTrash: (room: InterpretationRoom) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
  onOpenInUnifiedDetail?: (room: InterpretationRoom) => void;
}

export const RoomArchiveDetail: React.FC<RoomArchiveDetailProps> = ({
  room,
  activeActorContext,
  onUpdateRoom,
  onMoveToTrash,
  onRecordAudit,
  onOpenInUnifiedDetail,
}) => {
  const { locale, t, langName } = useI18n();

  const [detailTab, setDetailTab] = useState<DetailTab>('playback');
  const [playerTimeSec, setPlayerTimeSec] = useState(0);
  const [playbackState, setPlaybackState] = useState<PlaybackState>('ready');
  const [activeTrackMode, setActiveTrackMode] = useState<ListenMode>(
    room.humanInterpretationEnabled ? 'interpreted' : 'original'
  );
  const [highlightedUtteranceId, setHighlightedUtteranceId] = useState<string | null>(null);
  const playbackTimerRef = useRef<number | null>(null);
  const origAudioElRef = useRef<HTMLAudioElement | null>(null);
  const interpAudioElRef = useRef<HTMLAudioElement | null>(null);
  const origTrackUrl = room.tracks.original?.audioUrl;
  const interpTrackUrl = room.tracks.interpreted?.audioUrl;
  const hasRealOrigAudio = Boolean(origTrackUrl);
  const hasRealInterpAudio = Boolean(room.humanInterpretationEnabled && interpTrackUrl);
  const hasAnyRealAudio = hasRealOrigAudio || hasRealInterpAudio;

  const [transcriptFilter, setTranscriptFilter] = useState<'all' | 'issues'>('all');
  const [transcriptDisplayMode, setTranscriptDisplayMode] = useState<'bilingual' | 'source' | 'target'>('bilingual');
  const [transcriptGranularity, setTranscriptGranularity] = useState<'sentence' | 'raw'>('sentence');
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [selectedArchiveSubLang, setSelectedArchiveSubLang] = useState<string>(
    room.activeSubtitleLang || room.targetLang
  );
  const [showAccessShareModal, setShowAccessShareModal] = useState(false);
  const [collaboratorInput, setCollaboratorInput] = useState('');
  const [editingUttId, setEditingUttId] = useState<string | null>(null);
  const [uttTranslationDraft, setUttTranslationDraft] = useState('');

  const [generatingMinutes, setGeneratingMinutes] = useState(false);
  const [minutesError, setMinutesError] = useState<string | null>(null);
  const [minutesSuccessToast, setMinutesSuccessToast] = useState<string | null>(null);
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [newTopicText, setNewTopicText] = useState('');
  const [editingActionIdx, setEditingActionIdx] = useState<number | null>(null);
  const [actionDraft, setActionDraft] = useState({ task: '', owner: '', deadline: '' });
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const pauseRealAudioElements = () => {
    if (origAudioElRef.current) {
      origAudioElRef.current.pause();
    }
    if (interpAudioElRef.current) {
      interpAudioElRef.current.pause();
    }
  };

  const applyRealAudioVolumesAndSync = (
    mode: ListenMode,
    timeSec: number,
    shouldPlay: boolean
  ) => {
    const origEl = origAudioElRef.current;
    const interpEl = interpAudioElRef.current;
    const targetOrigVol =
      mode === 'original' ? 1 : mode === 'mixed' ? 0.45 : 0;
    const targetInterpVol =
      mode === 'interpreted' ? 1 : mode === 'mixed' ? 0.95 : 0;

    if (origEl && origTrackUrl) {
      origEl.volume = targetOrigVol;
      if (Math.abs(origEl.currentTime - timeSec) > 0.35) {
        try {
          origEl.currentTime = timeSec;
        } catch {
          // metadata not ready yet
        }
      }
      if (shouldPlay && targetOrigVol > 0) {
        void origEl.play().catch(() => {});
      } else {
        origEl.pause();
      }
    }
    if (interpEl && interpTrackUrl) {
      interpEl.volume = targetInterpVol;
      if (Math.abs(interpEl.currentTime - timeSec) > 0.35) {
        try {
          interpEl.currentTime = timeSec;
        } catch {
          // metadata not ready yet
        }
      }
      if (shouldPlay && targetInterpVol > 0) {
        void interpEl.play().catch(() => {});
      } else {
        interpEl.pause();
      }
    }
  };

  const stopPlaybackEngine = (nextState: PlaybackState = 'paused') => {
    if (playbackTimerRef.current !== null) {
      window.clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
    pauseRealAudioElements();
    audioEngine.stopAllTones();
    setPlaybackState(nextState);
  };

  useEffect(() => {
    return () => {
      if (playbackTimerRef.current !== null) {
        window.clearInterval(playbackTimerRef.current);
      }
      pauseRealAudioElements();
      audioEngine.stopAllTones();
    };
  }, []);

  useEffect(() => {
    stopPlaybackEngine('ready');
    setPlayerTimeSec(0);
    setHighlightedUtteranceId(null);
    setEditingUttId(null);
    setEditingSummary(false);
    setEditingActionIdx(null);
    setMinutesError(null);
    setMinutesSuccessToast(null);
    setFeedbackBanner(null);
    setSelectedArchiveSubLang(room.activeSubtitleLang || room.targetLang);
    setActiveTrackMode(room.humanInterpretationEnabled ? 'interpreted' : 'original');
  }, [room.id, room.humanInterpretationEnabled]);

  useEffect(() => {
    if (playbackState !== 'playing') {
      if (playbackTimerRef.current !== null) {
        window.clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
      return;
    }
    const maxDur = getRoomDurationSec(room);
    playbackTimerRef.current = window.setInterval(() => {
      setPlayerTimeSec((prev) => {
        if (prev + 1 >= maxDur) {
          audioEngine.stopAllTones();
          setPlaybackState('ended');
          return maxDur;
        }
        return prev + 1;
      });
    }, 1000);

    return () => {
      if (playbackTimerRef.current !== null) {
        window.clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    };
  }, [playbackState, room]);

  if (activeActorContext !== 'org-a-host') {
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3">
        <Lock className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">{t.archive.deniedTitle}</h2>
        <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
          {activeActorContext === 'guest' || activeActorContext === 'interpreter'
            ? t.archive.deniedGuestDesc
            : t.archive.deniedOrgBDesc}
        </p>
      </div>
    );
  }

  const triggerSampleAtTime = (sec: number, uttId?: string) => {
    if (hasAnyRealAudio) {
      const wantRealPlay =
        (activeTrackMode === 'original' && hasRealOrigAudio) ||
        (activeTrackMode === 'interpreted' && hasRealInterpAudio) ||
        (activeTrackMode === 'mixed' && (hasRealOrigAudio || hasRealInterpAudio));
      if (wantRealPlay) {
        audioEngine.stopAllTones();
        applyRealAudioVolumesAndSync(activeTrackMode, sec, true);
        return;
      }
    }

    pauseRealAudioElements();
    const nearestUtt =
      (uttId ? room.utterances.find((u) => u.id === uttId) : undefined) ||
      room.utterances.find((u) => u.timestampSec >= sec) ||
      room.utterances[room.utterances.length - 1];

    audioEngine.playDualTrackSample(
      activeTrackMode,
      55,
      90,
      nearestUtt?.sourceText || '正在回放会议原声轨。',
      nearestUtt?.confirmedTranslation ||
        nearestUtt?.draftTranslation ||
        'Playing meeting audio track.',
      room.targetLang
    );
  };

  const handlePlayPauseToggle = () => {
    const totalDur = getRoomDurationSec(room);
    if (playbackState === 'playing') {
      stopPlaybackEngine('paused');
      return;
    }
    const startSec = playbackState === 'ended' || playerTimeSec >= totalDur ? 0 : playerTimeSec;
    setPlayerTimeSec(startSec);
    setPlaybackState('playing');
    triggerSampleAtTime(startSec);
  };

  const handleTrackModeChange = (mode: ListenMode) => {
    setActiveTrackMode(mode);
    if (playbackState === 'playing') {
      if (
        hasAnyRealAudio &&
        ((mode === 'original' && hasRealOrigAudio) ||
          (mode === 'interpreted' && hasRealInterpAudio) ||
          (mode === 'mixed' && (hasRealOrigAudio || hasRealInterpAudio)))
      ) {
        audioEngine.stopAllTones();
        applyRealAudioVolumesAndSync(mode, playerTimeSec, true);
        return;
      }
      pauseRealAudioElements();
      const nearestUtt =
        room.utterances.find((u) => u.timestampSec >= playerTimeSec) || room.utterances[0];
      audioEngine.playDualTrackSample(
        mode,
        55,
        90,
        nearestUtt?.sourceText || '正在回放会议原声轨。',
        nearestUtt?.confirmedTranslation ||
          nearestUtt?.draftTranslation ||
          'Playing meeting audio track.',
        room.targetLang
      );
    }
  };

  const jumpToTimestamp = (sec: number, uttId?: string, switchToPlayback = false) => {
    const clamped = Math.min(Math.max(0, sec), getRoomDurationSec(room));
    setPlayerTimeSec(clamped);
    if (uttId) setHighlightedUtteranceId(uttId);
    setPlaybackState('playing');
    triggerSampleAtTime(clamped, uttId);
    if (switchToPlayback) {
      setDetailTab('playback');
    }
  };

  const stageLabel = (stage: ArchiveStage) => {
    switch (stage) {
      case 'pending':
        return t.archive.statusPending;
      case 'processing':
        return t.archive.statusProcessing;
      case 'completed':
        return t.archive.statusCompleted;
      case 'archived':
        return t.archive.statusArchived;
    }
  };

  const stageTextClass = (stage: ArchiveStage) => {
    switch (stage) {
      case 'pending':
        return 'text-amber-700';
      case 'processing':
        return 'text-[#2563EB]';
      case 'completed':
        return 'text-emerald-700';
      case 'archived':
        return 'text-slate-500';
    }
  };

  const validUtterances = room.utterances.filter((u) => u.sourceText.trim().length > 0);
  const hasSufficientContentForMinutes = validUtterances.length > 0;

  const handleGenerateMinutes = async () => {
    if (!hasSufficientContentForMinutes) {
      setMinutesError(t.archive.insufficientContentReason);
      return;
    }
    setGeneratingMinutes(true);
    setMinutesError(null);
    setMinutesSuccessToast(null);
    try {
      const resp = await fetch('/api/minutes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomName: room.name,
          sourceLang: room.sourceLang,
          targetLang: room.targetLang,
          uiLocale: locale,
          utterances: validUtterances.map((u) => ({
            id: u.id,
            timeLabel: u.timeLabel,
            speakerRole: u.speakerRole,
            sourceText: u.sourceText,
            confirmedTranslation: u.confirmedTranslation || u.draftTranslation || '',
            status: u.status,
          })),
        }),
      });
      const rawText = await resp.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }
      if (!resp.ok) {
        setMinutesError(
          (typeof data.error === 'string' && data.error) || t.archive.generateFailedTitle
        );
        return;
      }

      const newMinutes: MeetingMinutes = {
        version: (room.minutes?.version || 0) + 1,
        status: '可审阅',
        generatedAt: '2026-11-18 17:45',
        textVersionUsed: `v${(room.minutes?.version || 0) + 1}.0`,
        summary: typeof data.summary === 'string' ? data.summary : '',
        topics: Array.isArray(data.topics) ? (data.topics as string[]) : [],
        topicAnalyses: Array.isArray(data.topicAnalyses)
          ? (data.topicAnalyses as MeetingMinutes['topicAnalyses'])
          : [],
        keyConclusions: Array.isArray(data.keyConclusions)
          ? (data.keyConclusions as MeetingMinutes['keyConclusions'])
          : [],
        actionItems: Array.isArray(data.actionItems)
          ? (data.actionItems as MeetingMinutes['actionItems'])
          : [],
        risksAndOpenQuestions: Array.isArray(data.risksAndOpenQuestions)
          ? (data.risksAndOpenQuestions as string[])
          : [],
        shareUrl: `https://vamx.example/minutes/${room.id}?v=${(room.minutes?.version || 0) + 1}`,
      };
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        status: prev.status === '已发布' ? '已发布' : '可审阅',
        minutes: newMinutes,
        minutesReviewed: false,
      }));
      setMinutesSuccessToast(t.archive.generateSuccessToast);
    } catch {
      setMinutesError(t.archive.generateFailedTitle);
    } finally {
      setGeneratingMinutes(false);
    }
  };

  const handleConfirmReview = () => {
    if (!room.minutes) return;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: '可审阅',
      transcriptReviewed: true,
      minutesReviewed: true,
    }));
    setFeedbackBanner(t.archive.readyToArchiveNotice);
  };

  const handleConfirmArchive = () => {
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: '已发布',
      transcriptReviewed: true,
      minutesReviewed: true,
      archivedAt: '2026-11-18 17:48',
      minutes: prev.minutes
        ? {
            ...prev.minutes,
            status: '已发布',
            publishedAt: '2026-11-18 17:48',
          }
        : undefined,
    }));
    onRecordAudit('导出与分享', room.name, `Confirmed review & archived (${room.name}).`);
    setFeedbackBanner(t.archive.archivedToast);
  };

  const handleExportFile = (format: 'DOCX' | 'TXT' | 'SRT') => {
    let content = '';
    let filename = `${room.name}.${format.toLowerCase()}`;
    let mime = 'text/plain;charset=utf-8';

    if (format === 'SRT') {
      content = room.utterances
        .map((u, i) => {
          const start = `00:${u.timeLabel},000`;
          const endSec = u.timestampSec + 8;
          const end = `00:${String(Math.floor(endSec / 60)).padStart(2, '0')}:${String(
            endSec % 60
          ).padStart(2, '0')},000`;
          return `${i + 1}\n${start} --> ${end}\n${u.sourceText}\n${
            u.confirmedTranslation || u.draftTranslation || ''
          }\n`;
        })
        .join('\n');
    } else if (format === 'TXT') {
      const speakers = room.members.filter((m) => m.role === '主持人' || m.role === '发言人');
      const interpreters = room.members.filter((m) => m.role === '主译员' || m.role === '替补译员');
      const audience = room.members.filter((m) => m.role === '听众');
      content = [
        `VAMX · ${room.name}`,
        `${langName(room.sourceLang)} -> ${langName(room.targetLang)}`,
        '',
        '=== 发言人 / 译员 / 听众名单 ===',
        `发言人/主持人 (${speakers.length}): ${speakers.map((m) => m.name).join('、') || '暂无'}`,
        `人工译员 (${interpreters.length}): ${interpreters.map((m) => m.name).join('、') || 'AI 字幕模式'}`,
        `听众 (在线 ${room.activeAudienceCount} / 已登记 ${audience.length}): ${audience.map((m) => m.name).join('、') || '暂无明细'}`,
        '',
        '=== 发言与译文记录 ===',
        ...room.utterances.map(
          (u) =>
            `[${u.timeLabel}] ${u.speakerRole}: ${u.sourceText}\n-> (${u.interpreterName}): ${
              u.confirmedTranslation || u.draftTranslation || t.archive.missingTranslationTag
            }`
        ),
        '',
        room.minutes ? `${t.archive.summaryLabel}:\n${room.minutes.summary}` : '',
      ].join('\n');
    } else {
      mime = 'application/msword;charset=utf-8';
      filename = `${room.name}.doc`;
      content = `<html><head><meta charset="utf-8"><title>${room.name}</title></head><body><h1>${
        room.name
      }</h1><p>${langName(room.sourceLang)} → ${langName(room.targetLang)}</p><p>${
        room.minutes?.summary || ''
      }</p>${room.utterances
        .map(
          (u) =>
            `<p><strong>[${u.timeLabel}]</strong> ${u.sourceText}<br/><em>${
              u.confirmedTranslation || u.draftTranslation || ''
            }</em></p>`
        )
        .join('')}</body></html>`;
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onRecordAudit('导出与分享', room.name, `Exported ${format} (${filename}).`);
    setFeedbackBanner(`${t.archive.exportLabel} ${format}: ${filename}`);
  };

  const handleSaveUtteranceEdit = (uttId: string) => {
    const cleaned = uttTranslationDraft.trim();
    if (!cleaned) return;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      utterances: prev.utterances.map((u) =>
        u.id === uttId
          ? {
              ...u,
              confirmedTranslation: cleaned,
              translationsByLang: {
                ...(u.translationsByLang || {}),
                [selectedArchiveSubLang]: cleaned,
              },
              status: 'confirmed',
              errorMsg: undefined,
            }
          : u
      ),
    }));
    setEditingUttId(null);
    setUttTranslationDraft('');
  };

  const handleRetranslateArchiveUtterance = async (u: UtteranceSegment) => {
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      utterances: prev.utterances.map((item) =>
        item.id === u.id ? { ...item, status: 'retranslating' } : item
      ),
    }));
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: u.sourceText,
          sourceLang: u.detectedSourceLang || 'auto',
          targetLang: selectedArchiveSubLang,
          glossaryHints: room.glossaryHints,
          instructionNote: '会后归档复核重译，请精准自然地翻译原文。',
        }),
      });
      const data = await resp.json();
      if (resp.ok && data.translation) {
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((item) =>
            item.id === u.id
              ? {
                  ...item,
                  detectedSourceLang: data.detectedSourceLang || item.detectedSourceLang,
                  status: 'confirmed',
                  confirmedTranslation: data.translation,
                  translationsByLang: {
                    ...(item.translationsByLang || {}),
                    [selectedArchiveSubLang]: data.translation,
                  },
                  errorMsg: undefined,
                }
              : item
          ),
        }));
        setFeedbackBanner('已完成单句重新翻译');
      } else {
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((item) =>
            item.id === u.id ? { ...item, status: 'failed', errorMsg: data.error } : item
          ),
        }));
      }
    } catch {
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((item) =>
          item.id === u.id ? { ...item, status: 'failed' } : item
        ),
      }));
    }
  };

  const roomStage = getArchiveStage(room);
  const isArchived = roomStage === 'archived';
  const archiveSubtitleLangs = SUBTITLE_LANGUAGE_CATALOG.map((l) => l.code);
  const roomIssuesCount = room.utterances.filter((u) => getSegmentIssueKind(u) !== null).length;
  const displayedUtterances = room.utterances.filter((u) => {
    if (transcriptFilter === 'issues' && getSegmentIssueKind(u) === null) return false;
    const q = transcriptSearch.trim().toLowerCase();
    if (!q) return true;
    const transText = (
      u.translationsByLang?.[selectedArchiveSubLang] ||
      u.confirmedTranslation ||
      u.draftTranslation
    ).toLowerCase();
    return u.sourceText.toLowerCase().includes(q) || transText.includes(q);
  });

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
      {/* Compact Archive Status & Action Bar */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap text-xs">
          <span className={`font-semibold ${stageTextClass(roomStage)}`}>
            {stageLabel(roomStage)}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-500">
            {roomStage === 'archived'
              ? t.archive.archivedDoneNotice
              : roomStage === 'completed'
              ? t.archive.readyToArchiveNotice
              : t.archive.pendingReviewNotice}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {roomStage === 'completed' && (
            <button
              type="button"
              onClick={handleConfirmArchive}
              className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              {t.archive.confirmArchiveBtn}
            </button>
          )}
          {onOpenInUnifiedDetail && (
            <button
              type="button"
              onClick={() => {
                stopPlaybackEngine('ready');
                onOpenInUnifiedDetail(room);
              }}
              className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] border border-blue-200/80 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              打开统一详情
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAccessShareModal(true)}
            className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            管理档案访问
          </button>
          <button
            type="button"
            onClick={() => {
              stopPlaybackEngine('ready');
              onMoveToTrash(room);
            }}
            className="h-8 px-3 text-xs font-medium text-slate-600 hover:text-rose-700 bg-white border border-slate-200 hover:border-rose-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.archive.moveToTrash}
          </button>
        </div>
      </div>

      {feedbackBanner && (
        <div className="mx-5 mt-3 px-3 py-2 rounded-lg bg-[#EEF4FF] text-xs text-[#2563EB] flex items-center justify-between gap-2">
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-blue-600 hover:text-blue-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-Tabs inside Archive Detail: Audio Playback / Transcript / Minutes */}
      <div className="px-5 border-b border-slate-200/80 bg-slate-50/60 flex items-center gap-6 overflow-x-auto">
        <button
          type="button"
          onClick={() => setDetailTab('playback')}
          className={`relative py-3 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
            detailTab === 'playback' ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Headphones className="w-3.5 h-3.5" />
          {t.archive.tabPlayback}
          {detailTab === 'playback' && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setDetailTab('transcript')}
          className={`relative py-3 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
            detailTab === 'transcript' ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          {t.archive.tabTranscript}
          {roomIssuesCount > 0 && (
            <span className="text-[11px] font-semibold text-amber-700">({roomIssuesCount})</span>
          )}
          {detailTab === 'transcript' && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setDetailTab('minutes')}
          className={`relative py-3 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
            detailTab === 'minutes' ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          {t.archive.tabMinutes}
          {detailTab === 'minutes' && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setDetailTab('members')}
          className={`relative py-3 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
            detailTab === 'members' ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          参与成员 ({room.members.length})
          {detailTab === 'members' && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
          )}
        </button>
      </div>

      {/* TAB 1: AUDIO PLAYBACK */}
      {detailTab === 'playback' && (
        <div className="p-6 space-y-6">
          {room.recordingEnabled === false &&
          room.tracks.original.segments.length === 0 &&
          room.tracks.interpreted.segments.length === 0 ? (
            <div className="py-10 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center space-y-3">
              <Headphones className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-800">
                  本次会议未录制音频轨道（仅保留双语字幕与会议纪要）
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  根据主机无默认录音权限规则，本场会议仅保存了实时识别与译文文本及参会成员记录。
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailTab('transcript')}
                  className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                >
                  查看双语字幕（{room.utterances.length} 条）
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('minutes')}
                  className="h-8 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  查看智能纪要
                </button>
              </div>
            </div>
          ) : (
            <>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handlePlayPauseToggle}
                  className="h-10 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-2 transition-colors"
                >
                  {playbackState === 'playing' ? (
                    <>
                      <Pause className="w-4 h-4" />
                      {t.archive.pauseBtn}
                    </>
                  ) : playbackState === 'ended' ? (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      {t.archive.replayBtn}
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      {t.archive.playBtn}
                    </>
                  )}
                </button>

                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-800">
                    {playbackState === 'playing' && t.archive.playbackStatePlaying}
                    {playbackState === 'paused' && t.archive.playbackStatePaused}
                    {playbackState === 'ended' && t.archive.playbackStateEnded}
                    {playbackState === 'ready' && t.archive.playbackStateReady}
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {formatArchiveSec(playerTimeSec)} / {formatArchiveSec(getRoomDurationSec(room))}
                  </div>
                </div>
              </div>

              {hasRealOrigAudio && (
                <audio ref={origAudioElRef} src={origTrackUrl} preload="metadata" className="hidden" />
              )}
              {hasRealInterpAudio && (
                <audio ref={interpAudioElRef} src={interpTrackUrl} preload="metadata" className="hidden" />
              )}

              {room.humanInterpretationEnabled ? (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg self-start flex-wrap">
                  {[
                    { id: 'interpreted', label: '人工同传译音' },
                    { id: 'original', label: '发言人原声' },
                    { id: 'mixed', label: '原声+译音混听' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleTrackModeChange(m.id as ListenMode)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        activeTrackMode === m.id
                          ? 'bg-white text-[#2563EB] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              ) : room.aiVoiceBroadcastEnabled ? (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg self-start flex-wrap">
                  {[
                    { id: 'interpreted', label: 'AI 语音播报' },
                    { id: 'original', label: '发言人原声' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleTrackModeChange(m.id as ListenMode)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        activeTrackMode === m.id
                          ? 'bg-white text-[#2563EB] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-600 self-start whitespace-nowrap">
                  <Volume2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>发言人原声</span>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={getRoomDurationSec(room)}
                value={playerTimeSec}
                onChange={(e) => {
                  const nextSec = Number(e.target.value);
                  setPlayerTimeSec(nextSec);
                  if (hasAnyRealAudio) {
                    applyRealAudioVolumesAndSync(
                      activeTrackMode,
                      nextSec,
                      playbackState === 'playing'
                    );
                  }
                  if (playbackState === 'ended' && nextSec < getRoomDurationSec(room)) {
                    setPlaybackState('paused');
                  }
                }}
                className="w-full h-1.5 accent-[#2563EB] cursor-pointer"
                aria-label="Audio Seek"
              />
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>00:00</span>
                <span>{formatArchiveSec(getRoomDurationSec(room))}</span>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 space-y-4">
            <div className="text-xs font-semibold text-slate-700">{t.archive.trackSegmentsTitle}</div>

            {(room.humanInterpretationEnabled
              ? [room.tracks.original, room.tracks.interpreted]
              : [room.tracks.original]
            ).map((track) => (
              <div key={track.trackType} className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{track.label}</span>
                  {track.handoverLabel && (
                    <span className="text-[11px] text-amber-700">{track.handoverLabel}</span>
                  )}
                </div>

                <div className="flex gap-1.5 h-8">
                  {track.segments.map((seg) => {
                    const widthPct =
                      track.durationSec > 0
                        ? Math.max(14, ((seg.endSec - seg.startSec) / track.durationSec) * 100)
                        : 100;
                    const isActiveSeg = playerTimeSec >= seg.startSec && playerTimeSec <= seg.endSec;
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => jumpToTimestamp(seg.startSec)}
                        style={{ width: `${widthPct}%` }}
                        title={seg.gapReason || seg.label}
                        className={`rounded-lg px-2.5 text-[11px] font-medium truncate text-left border transition-colors ${
                          seg.status === '缺段'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : isActiveSeg
                            ? 'bg-[#EEF4FF] border-blue-400 text-[#2563EB]'
                            : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:border-blue-300'
                        }`}
                      >
                        {seg.status === '缺段'
                          ? `${t.archive.gapTag} · ${seg.label}`
                          : `${formatArchiveSec(seg.startSec)} ${seg.label}`}
                      </button>
                    );
                  })}
                </div>

                {track.segments.some((s) => s.status === '缺段') && (
                  <div className="text-[11px] text-rose-700 flex items-center justify-between gap-2 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {track.segments.find((s) => s.status === '缺段')?.gapReason}
                    </span>
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRoom(room.id, (prev) => ({
                            ...prev,
                            tracks: {
                              ...prev.tracks,
                              interpreted: {
                                ...prev.tracks.interpreted,
                                segments: prev.tracks.interpreted.segments.map((s) =>
                                  s.status === '缺段'
                                    ? { ...s, status: '可用', label: 'Patched segment' }
                                    : s
                                ),
                              },
                            },
                          }))
                        }
                        className="text-[#2563EB] hover:underline font-medium shrink-0"
                      >
                        {t.archive.markGapResolved}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: SIDE-BY-SIDE TRANSCRIPT & TRANSLATION */}
      {detailTab === 'transcript' && (
        <div className="divide-y divide-slate-100">
          <div className="p-4 space-y-3 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTranscriptGranularity('sentence')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      transcriptGranularity === 'sentence'
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    完整句
                  </button>
                  <button
                    type="button"
                    onClick={() => setTranscriptGranularity('raw')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      transcriptGranularity === 'raw'
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    原始分段
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTranscriptFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      transcriptFilter === 'all'
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {t.archive.filterAllSegments} ({room.utterances.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTranscriptFilter('issues')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1 ${
                      transcriptFilter === 'issues'
                        ? 'bg-white text-amber-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Filter className="w-3 h-3" />
                    {t.archive.filterIssueSegments} ({roomIssuesCount})
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg">
                  {(
                    [
                      { id: 'bilingual', label: '双语对照' },
                      { id: 'source', label: '原文' },
                      { id: 'target', label: '译文' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTranscriptDisplayMode(m.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                        transcriptDisplayMode === m.id
                          ? 'bg-white text-[#2563EB] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="归档字幕语言"
                  value={selectedArchiveSubLang}
                  onChange={(e) => setSelectedArchiveSubLang(e.target.value)}
                  className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                >
                  {archiveSubtitleLangs.map((code) => (
                    <option key={code} value={code}>
                      {getCatalogLangLabel(code, locale)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={transcriptSearch}
                  onChange={(e) => setTranscriptSearch(e.target.value)}
                  placeholder="输入原文或译文关键词搜索..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              {!isArchived && room.utterances.length > 0 && (
                <div>
                  {room.transcriptReviewed && roomIssuesCount === 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.archive.transcriptConfirmedTag}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRoom(room.id, (prev) => ({
                          ...prev,
                          transcriptReviewed: true,
                        }))
                      }
                      className="h-9 px-3 text-xs font-medium bg-[#EEF4FF] hover:bg-blue-100 text-[#2563EB] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {t.archive.markTranscriptOk}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {displayedUtterances.length > 0 && (
            <div
              className={`hidden md:grid ${
                transcriptDisplayMode === 'bilingual' ? 'grid-cols-2' : 'grid-cols-1'
              } gap-6 px-5 py-2.5 bg-slate-50/60 text-xs font-semibold text-slate-500`}
            >
              {transcriptDisplayMode !== 'target' && (
                <div>{t.archive.colOriginal}</div>
              )}
              {transcriptDisplayMode !== 'source' && (
                <div>
                  {t.archive.colTranslation} ({getCatalogLangLabel(selectedArchiveSubLang, locale)})
                </div>
              )}
            </div>
          )}

          {room.utterances.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">{t.archive.noSegmentsMsg}</div>
          ) : displayedUtterances.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
              <p className="text-xs font-medium text-slate-600">{t.archive.noIssueSegmentsMsg}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayedUtterances.map((u) => {
                const issueKind = getSegmentIssueKind(u);
                const isHighlighted = highlightedUtteranceId === u.id;
                const isEditing = editingUttId === u.id;
                const translationDisplay =
                  u.translationsByLang?.[selectedArchiveSubLang] ||
                  u.confirmedTranslation.trim() ||
                  u.draftTranslation.trim();
                const detectedSrcLabel = getCatalogLangLabel(
                  u.detectedSourceLang || room.sourceLang,
                  locale
                );

                return (
                  <div
                    key={u.id}
                    className={`p-5 grid grid-cols-1 ${
                      transcriptDisplayMode === 'bilingual' ? 'md:grid-cols-2' : ''
                    } gap-5 transition-colors ${
                      isHighlighted
                        ? 'bg-[#EEF4FF]/50'
                        : issueKind === 'missing'
                        ? 'bg-rose-50/30'
                        : issueKind === 'draft'
                        ? 'bg-amber-50/30'
                        : 'hover:bg-slate-50/50'
                    }`}
                  >
                    {transcriptDisplayMode !== 'target' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap">
                          <button
                            type="button"
                            onClick={() => jumpToTimestamp(u.timestampSec, u.id)}
                            className="font-mono font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                          >
                            <Play className="w-2.5 h-2.5" />
                            {u.timeLabel}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span>{u.speakerRole}</span>
                          {room.humanInterpretationEnabled ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium text-[10px]">
                              发言原文 · {detectedSrcLabel}
                            </span>
                          ) : (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>原文 · {detectedSrcLabel}</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm text-slate-900 leading-relaxed">{u.sourceText}</p>
                      </div>
                    )}

                    {transcriptDisplayMode !== 'source' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 text-[11px] flex-wrap">
                            {room.humanInterpretationEnabled ? (
                              u.interpreterName &&
                              !u.interpreterName.includes('AI') &&
                              u.interpreterName !== '待指派' ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/80 text-emerald-700 font-medium text-[10px]">
                                  人工译文 · {u.interpreterName}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200/80 text-[#2563EB] font-medium text-[10px]">
                                  AI 参考译文
                                </span>
                              )
                            ) : (
                              <span className="text-slate-400">{u.interpreterName}</span>
                            )}
                            {issueKind === 'missing' && (
                              <span className="text-rose-700 font-medium inline-flex items-center gap-1">
                                · <AlertTriangle className="w-3 h-3" />
                                {t.archive.missingTranslationTag}
                              </span>
                            )}
                            {issueKind === 'draft' && (
                              <span className="text-amber-700 font-medium inline-flex items-center gap-1">
                                · <AlertCircle className="w-3 h-3" />
                                {t.archive.abnormalTranslationTag}
                              </span>
                            )}
                          </div>

                          {!isArchived && !isEditing && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUttId(u.id);
                                  setUttTranslationDraft(translationDisplay);
                                }}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                {t.archive.editTranslation}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRetranslateArchiveUtterance(u)}
                                disabled={u.status === 'retranslating'}
                                className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <RefreshCw className="w-3 h-3" />
                                重新翻译
                              </button>
                            </div>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={uttTranslationDraft}
                              onChange={(e) => setUttTranslationDraft(e.target.value)}
                              className="w-full p-2.5 text-sm bg-white border border-blue-300 rounded-lg focus:outline-none focus:border-blue-600"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveUtteranceEdit(u.id)}
                                className="h-7 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md"
                              >
                                {t.archive.saveConfirmTranslation}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingUttId(null);
                                  setUttTranslationDraft('');
                                }}
                                className="h-7 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md"
                              >
                                {t.archive.cancelEdit}
                              </button>
                            </div>
                          </div>
                        ) : translationDisplay ? (
                          <p
                            className={`text-sm leading-relaxed ${
                              issueKind ? 'text-slate-700 italic' : 'text-slate-800'
                            }`}
                          >
                            {translationDisplay}
                          </p>
                        ) : (
                          <p className="text-xs text-rose-700">
                            {u.errorMsg || t.archive.missingTranslationPlaceholder}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AI MEETING MINUTES & ARCHIVE */}
      {detailTab === 'minutes' && (
        <div className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="text-sm font-semibold text-slate-900">
              {t.archive.tabMinutes}
              {room.minutes && (
                <span className="ml-2 text-xs font-normal text-slate-400">
                  v{room.minutes.version}
                </span>
              )}
            </div>

            {!isArchived && (
              <button
                type="button"
                disabled={generatingMinutes || !hasSufficientContentForMinutes}
                onClick={handleGenerateMinutes}
                className="h-9 px-3.5 text-xs font-semibold bg-[#EEF4FF] text-[#2563EB] hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg inline-flex items-center gap-1.5 self-start sm:self-auto"
              >
                {generatingMinutes ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {room.minutes ? t.archive.regenerateMinutesBtn : t.archive.generateMinutesBtn}
              </button>
            )}
          </div>

          {!hasSufficientContentForMinutes && (
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-amber-900">
                <div className="font-semibold">{t.archive.insufficientContentTitle}</div>
                <p className="leading-relaxed">{t.archive.insufficientContentReason}</p>
              </div>
            </div>
          )}

          {generatingMinutes && (
            <div className="py-10 text-center space-y-2.5">
              <Loader2 className="w-7 h-7 text-[#2563EB] animate-spin mx-auto" />
              <p className="text-xs font-medium text-slate-600">{t.archive.generatingMinutesMsg}</p>
            </div>
          )}

          {minutesError && !generatingMinutes && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start justify-between gap-3">
              <div className="space-y-1 text-xs text-rose-800">
                <div className="font-semibold">{t.archive.generateFailedTitle}</div>
                <p>{minutesError}</p>
              </div>
              {hasSufficientContentForMinutes && !isArchived && (
                <button
                  type="button"
                  onClick={handleGenerateMinutes}
                  className="h-8 px-3 text-xs font-medium bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 rounded-lg inline-flex items-center gap-1 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  {t.archive.retryBtn}
                </button>
              )}
            </div>
          )}

          {minutesSuccessToast && !generatingMinutes && (
            <div className="p-3 rounded-lg bg-emerald-50 text-xs text-emerald-800 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                {minutesSuccessToast}
              </span>
              <button
                type="button"
                onClick={() => setMinutesSuccessToast(null)}
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!room.minutes && !generatingMinutes && hasSufficientContentForMinutes && (
            <div className="py-12 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-[#2563EB] mx-auto" />
              <div className="text-sm font-semibold text-slate-900">{t.archive.noMinutesTitle}</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {t.archive.noMinutesDesc}
              </p>
              {!isArchived && (
                <button
                  type="button"
                  onClick={handleGenerateMinutes}
                  className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t.archive.generateMinutesBtn}
                </button>
              )}
            </div>
          )}

          {room.minutes && !generatingMinutes && (
            <div className="space-y-6">
              {/* Topics */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">{t.archive.topicsLabel}</div>
                <div className="flex flex-wrap items-center gap-2">
                  {room.minutes.topics.map((topic, idx) => (
                    <span
                      key={`${topic}-${idx}`}
                      className="px-2.5 py-1 text-xs font-medium bg-slate-100/80 text-slate-700 rounded-md inline-flex items-center gap-1.5"
                    >
                      {topic}
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRoom(room.id, (prev) => ({
                              ...prev,
                              minutes: prev.minutes
                                ? {
                                    ...prev.minutes,
                                    topics: prev.minutes.topics.filter((_, i) => i !== idx),
                                  }
                                : undefined,
                            }))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {!isArchived && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = newTopicText.trim();
                        if (!val) return;
                        onUpdateRoom(room.id, (prev) => ({
                          ...prev,
                          minutes: prev.minutes
                            ? {
                                ...prev.minutes,
                                topics: [...prev.minutes.topics, val],
                              }
                            : undefined,
                        }));
                        setNewTopicText('');
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={newTopicText}
                        onChange={(e) => setNewTopicText(e.target.value)}
                        placeholder={t.archive.addTopicPlaceholder}
                        className="h-7 px-2.5 text-xs bg-white border border-slate-200 rounded-md w-40 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        className="h-7 px-2 text-xs bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-md"
                        aria-label="Add topic"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Discussion Summary */}
              <div className="pt-5 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {t.archive.summaryLabel}
                  </span>
                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() => {
                        if (editingSummary) {
                          onUpdateRoom(room.id, (prev) => ({
                            ...prev,
                            minutes: prev.minutes
                              ? { ...prev.minutes, summary: summaryDraft }
                              : undefined,
                          }));
                          setEditingSummary(false);
                        } else {
                          setSummaryDraft(room.minutes?.summary || '');
                          setEditingSummary(true);
                        }
                      }}
                      className="text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      {editingSummary ? t.archive.saveBtn : t.archive.editBtn}
                    </button>
                  )}
                </div>
                {editingSummary ? (
                  <textarea
                    rows={3}
                    value={summaryDraft}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                    className="w-full p-2.5 text-sm bg-white border border-blue-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                ) : (
                  <p className="text-sm text-slate-800 leading-relaxed">{room.minutes.summary}</p>
                )}
              </div>

              {/* Topic-by-Topic Discussion Analysis */}
              {room.minutes.topicAnalyses && room.minutes.topicAnalyses.length > 0 && (
                <div className="pt-5 border-t border-slate-100 space-y-3">
                  <div className="text-xs font-semibold text-slate-500">
                    {t.archive.topicAnalysesLabel}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {room.minutes.topicAnalyses.map((ta, idx) => (
                      <div key={`${ta.topic}-${idx}`} className="py-3.5 first:pt-1 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="text-sm font-semibold text-slate-900">
                            {idx + 1}. {ta.topic}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {ta.sourceTimestamps.map((ts, tIdx) => (
                              <button
                                key={`${ts}-${tIdx}`}
                                type="button"
                                onClick={() => {
                                  const seg = room.utterances.find((u) => u.timeLabel === ts);
                                  if (seg) jumpToTimestamp(seg.timestampSec, seg.id, true);
                                }}
                                className="font-mono text-[11px] text-[#2563EB] hover:underline"
                              >
                                [{ts}]
                              </button>
                            ))}
                          </div>
                        </div>

                        {ta.discussionPoints.length > 0 && (
                          <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                            {ta.discussionPoints.map((pt, pIdx) => (
                              <li key={pIdx} className="leading-relaxed">
                                {pt}
                              </li>
                            ))}
                          </ul>
                        )}

                        {ta.decisionOrOutcome && (
                          <div className="text-xs text-slate-800">
                            <span className="font-semibold text-[#2563EB]">
                              {t.archive.decisionOutcomeLabel}:{' '}
                            </span>
                            <span>{ta.decisionOrOutcome}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Conclusions */}
              {room.minutes.keyConclusions.length > 0 && (
                <div className="pt-5 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-500">
                    {t.archive.conclusionsLabel}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {room.minutes.keyConclusions.map((c, idx) => (
                      <div key={idx} className="py-2.5 flex items-start justify-between gap-3">
                        <p className="text-xs text-slate-800 leading-relaxed">
                          {idx + 1}. {c.conclusion}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const seg = room.utterances.find(
                              (u) =>
                                u.id === c.sourceSegmentId || u.timeLabel === c.sourceTimestamp
                            );
                            if (seg) jumpToTimestamp(seg.timestampSec, seg.id, true);
                          }}
                          className="font-mono text-[11px] text-[#2563EB] hover:underline shrink-0"
                        >
                          [{c.sourceTimestamp}]
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Items */}
              <div className="pt-5 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-semibold text-slate-500">
                  {t.archive.actionItemsLabel}
                </div>
                <div className="border border-slate-200/80 rounded-xl max-h-[420px] overflow-auto projection-scroll">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">{t.archive.colTask}</th>
                        <th className="py-2.5 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">{t.archive.colOwner}</th>
                        <th className="py-2.5 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">{t.archive.colDeadline}</th>
                        <th className="py-2.5 px-3 font-medium text-right bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">{t.archive.colSource}</th>
                        {!isArchived && <th className="py-2.5 px-3 w-16 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]" />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {room.minutes.actionItems.map((item, idx) => {
                        const ownerPending = isPendingValue(item.owner);
                        const deadlinePending = isPendingValue(item.deadline);
                        const isRowEditing = editingActionIdx === idx;
                        return (
                          <tr key={idx} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  value={actionDraft.task}
                                  onChange={(e) =>
                                    setActionDraft((d) => ({ ...d, task: e.target.value }))
                                  }
                                  className="w-full h-7 px-2 text-xs border border-blue-300 rounded"
                                />
                              ) : (
                                item.task
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  value={actionDraft.owner}
                                  onChange={(e) =>
                                    setActionDraft((d) => ({ ...d, owner: e.target.value }))
                                  }
                                  className="w-28 h-7 px-2 text-xs border border-blue-300 rounded"
                                />
                              ) : ownerPending ? (
                                <span className="text-amber-700 font-medium">
                                  {t.archive.pendingConfirmValue}
                                </span>
                              ) : (
                                <span className="text-slate-700">{item.owner}</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  value={actionDraft.deadline}
                                  onChange={(e) =>
                                    setActionDraft((d) => ({
                                      ...d,
                                      deadline: e.target.value,
                                    }))
                                  }
                                  className="w-32 h-7 px-2 text-xs border border-blue-300 rounded"
                                />
                              ) : deadlinePending ? (
                                <span className="text-amber-700 font-medium">
                                  {t.archive.pendingConfirmValue}
                                </span>
                              ) : (
                                <span className="text-slate-600">{item.deadline}</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  const seg = room.utterances.find(
                                    (u) =>
                                      u.id === item.sourceSegmentId ||
                                      u.timeLabel === item.sourceTimestamp
                                  );
                                  if (seg) jumpToTimestamp(seg.timestampSec, seg.id, true);
                                }}
                                className="font-mono text-[#2563EB] hover:underline"
                              >
                                [{item.sourceTimestamp}]
                              </button>
                            </td>
                            {!isArchived && (
                              <td className="py-2.5 px-3 text-right">
                                {isRowEditing ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateRoom(room.id, (prev) => ({
                                        ...prev,
                                        minutes: prev.minutes
                                          ? {
                                              ...prev.minutes,
                                              actionItems: prev.minutes.actionItems.map((ai, i) =>
                                                i === idx
                                                  ? {
                                                      ...ai,
                                                      task: actionDraft.task.trim() || ai.task,
                                                      owner:
                                                        actionDraft.owner.trim() ||
                                                        t.archive.pendingConfirmValue,
                                                      deadline:
                                                        actionDraft.deadline.trim() ||
                                                        t.archive.pendingConfirmValue,
                                                    }
                                                  : ai
                                              ),
                                            }
                                          : undefined,
                                      }));
                                      setEditingActionIdx(null);
                                    }}
                                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                                  >
                                    {t.archive.saveBtn}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingActionIdx(idx);
                                      setActionDraft({
                                        task: item.task,
                                        owner: item.owner,
                                        deadline: item.deadline,
                                      });
                                    }}
                                    className="text-xs font-medium text-slate-400 hover:text-[#2563EB]"
                                  >
                                    {t.archive.editBtn}
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Open Questions & Risks */}
              {room.minutes.risksAndOpenQuestions && room.minutes.risksAndOpenQuestions.length > 0 && (
                <div className="pt-5 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    {t.archive.risksLabel}
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc list-inside">
                    {room.minutes.risksAndOpenQuestions.map((r, rIdx) => (
                      <li key={rIdx} className="leading-relaxed">
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {isArchived ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.archive.statusArchived}
                    </span>
                  ) : room.minutesReviewed ? (
                    <button
                      type="button"
                      onClick={handleConfirmArchive}
                      className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      {t.archive.confirmArchiveBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConfirmReview}
                      className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.archive.confirmReviewBtn}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {(['DOCX', 'TXT', 'SRT'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => handleExportFile(fmt)}
                      className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {fmt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      downloadRoomRoleDataJson(room);
                      onRecordAudit('导出与分享', room.name, `Exported role dataset JSON (${room.name}).`);
                      setFeedbackBanner('已导出发言人/译员/听众结构化数据 (.json)');
                    }}
                    className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    角色数据 JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadRoomRoleDataMarkdown(room);
                      onRecordAudit('导出与分享', room.name, `Exported role report MD (${room.name}).`);
                      setFeedbackBanner('已导出发言人/译员/听众报告 (.md)');
                    }}
                    className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    角色报告 MD
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(room.minutes?.shareUrl || '')
                        .catch(() => {});
                      setFeedbackBanner(room.minutes?.shareUrl || '');
                    }}
                    className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    {t.archive.copyShareLink}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PARTICIPANTS */}
      {detailTab === 'members' && (
        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                参与成员与席位 ({room.members.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {room.humanInterpretationEnabled ? '含人工同传席位' : 'AI 字幕会议模式'} · 在线听众 {room.activeAudienceCount} / {room.maxSeats} 人
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadRoomRoleDataJson(room);
                  onRecordAudit('导出与分享', room.name, `Exported role dataset JSON (${room.name}).`);
                  setFeedbackBanner('已导出发言人/译员/听众结构化数据 (.json)');
                }}
                className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                导出 JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadRoomRoleDataMarkdown(room);
                  onRecordAudit('导出与分享', room.name, `Exported role report MD (${room.name}).`);
                  setFeedbackBanner('已导出发言人/译员/听众报告 (.md)');
                }}
                className="h-8 px-2.5 text-xs font-medium bg-[#EEF4FF] hover:bg-blue-100 text-[#2563EB] rounded-lg inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                导出角色报告
              </button>
            </div>
          </div>

          {room.members.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">暂无记录的参与成员</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {room.members.map((m) => (
                <div
                  key={m.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{m.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {m.role} · {m.device} · {m.network}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 shrink-0">
                    {m.micReady ? '麦控就绪' : '仅收听'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MANAGE ARCHIVE ACCESS MODAL */}
      {showAccessShareModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">管理档案访问</h3>
              <button
                type="button"
                onClick={() => setShowAccessShareModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = collaboratorInput.trim();
                  if (!clean) return;
                  onUpdateRoom(room.id, (prev) => ({
                    ...prev,
                    sharedWithMe: true,
                    sharedCollaborators: Array.from(
                      new Set([...(prev.sharedCollaborators || []), clean])
                    ),
                  }));
                  setCollaboratorInput('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={collaboratorInput}
                  onChange={(e) => setCollaboratorInput(e.target.value)}
                  placeholder="输入组织成员姓名或邮箱授权查看"
                  className="flex-1 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  授权
                </button>
              </form>

              <div className="space-y-2">
                {(room.sharedCollaborators || []).length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    当前仅会议创建人可查看该归档
                  </p>
                ) : (
                  (room.sharedCollaborators || []).map((person) => (
                    <div
                      key={person}
                      className="px-3 py-2 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-slate-800">{person}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRoom(room.id, (prev) => ({
                            ...prev,
                            sharedCollaborators: (prev.sharedCollaborators || []).filter(
                              (c) => c !== person
                            ),
                          }))
                        }
                        className="text-rose-600 hover:underline text-[11px]"
                      >
                        移除
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowAccessShareModal(false)}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                >
                  完成
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export interface TrashManagerPanelProps {
  rooms: InterpretationRoom[];
  onRestoreRoom: (roomId: string) => void;
  onDeletePermanent: (roomId: string) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
}

export const TrashManagerPanel: React.FC<TrashManagerPanelProps> = ({
  rooms,
  onRestoreRoom,
  onDeletePermanent,
  onRecordAudit,
}) => {
  const { t, langName } = useI18n();
  const [trashSearch, setTrashSearch] = useState('');
  const [deleteConfirmRoomId, setDeleteConfirmRoomId] = useState<string | null>(null);

  const trashRoomsAll = useMemo(() => rooms.filter((r) => r.inTrash), [rooms]);
  const filteredTrashRooms = useMemo(() => {
    const q = trashSearch.trim().toLowerCase();
    if (!q) return trashRoomsAll;
    return trashRoomsAll.filter((r) => r.name.toLowerCase().includes(q));
  }, [trashRoomsAll, trashSearch]);

  const deleteTargetRoom = useMemo(
    () => trashRoomsAll.find((r) => r.id === deleteConfirmRoomId) || null,
    [trashRoomsAll, deleteConfirmRoomId]
  );

  return (
    <section className="space-y-4">
      <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-900">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">{t.archive.trashPolicyBanner}</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-900">
            {t.archive.trashList} ({filteredTrashRooms.length})
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trashSearch}
              onChange={(e) => setTrashSearch(e.target.value)}
              placeholder={t.archive.searchPlaceholder}
              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {filteredTrashRooms.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Trash2 className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">{t.archive.trashEmptyTitle}</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">{t.archive.trashEmptyDesc}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTrashRooms.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{item.name}</div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap tabular-nums">
                    <span className="text-rose-700 font-medium">
                      {t.archive.trashRemainPrefix} {item.trashExpireDays ?? 7} {t.archive.daysUnit}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.endedAt || item.createdAt}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {langName(item.sourceLang)} → {langName(item.targetLang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatArchiveSec(getRoomDurationSec(item))}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestoreRoom(item.id)}
                    className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t.archive.restoreBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmRoomId(item.id)}
                    className="h-8 px-3 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.archive.deletePermanentBtn}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {deleteTargetRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="text-sm font-semibold">{t.archive.deleteModalTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmRoomId(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="font-semibold text-slate-900 text-sm">{deleteTargetRoom.name}</div>
              <p className="text-slate-600 leading-relaxed">{t.archive.deleteModalDesc}</p>
              <ul className="space-y-1.5 p-3 rounded-lg bg-rose-50/70 border border-rose-200 text-rose-900 list-disc list-inside">
                <li>{t.archive.deleteModalItem1}</li>
                <li>{t.archive.deleteModalItem2}</li>
                <li>{t.archive.deleteModalItem3}</li>
              </ul>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmRoomId(null)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  {t.archive.cancelEdit}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = deleteTargetRoom;
                    setDeleteConfirmRoomId(null);
                    onDeletePermanent(target.id);
                    onRecordAudit(
                      '回收站与删除',
                      target.name,
                      'Permanently deleted recording, transcripts, minutes, and share links.'
                    );
                  }}
                  className="h-9 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  {t.archive.confirmPermanentDeleteBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export interface ArchiveAndMinutesViewProps {
  rooms: InterpretationRoom[];
  activeActorContext: 'org-a-host' | 'interpreter' | 'guest';
  selectedRoomId?: string;
  onSelectRoom?: (id: string) => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onDeletePermanent: (roomId: string) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
  onOpenInUnifiedDetail?: (room: InterpretationRoom) => void;
}

export const ArchiveAndMinutesView: React.FC<ArchiveAndMinutesViewProps> = ({
  rooms,
  activeActorContext,
  selectedRoomId: controlledRoomId,
  onSelectRoom,
  onUpdateRoom,
  onDeletePermanent,
  onRecordAudit,
  onOpenInUnifiedDetail,
}) => {
  const { locale, t } = useI18n();

  const [viewMode, setViewMode] = useState<'active' | 'shared' | 'trash'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ArchiveStage>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [localSelectedRoomId, setLocalSelectedRoomId] = useState<string>(() => {
    const firstActive = rooms.find((r) => !r.inTrash);
    return controlledRoomId || firstActive?.id || '';
  });
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  useEffect(() => {
    if (controlledRoomId) {
      setLocalSelectedRoomId(controlledRoomId);
    }
  }, [controlledRoomId]);

  const activeRoomsAll = useMemo(
    () => rooms.filter((r) => !r.inTrash && r.status !== '待开始'),
    [rooms]
  );
  const sharedRoomsAll = useMemo(
    () => rooms.filter((r) => !r.inTrash && r.status !== '待开始' && Boolean(r.sharedWithMe)),
    [rooms]
  );
  const trashRoomsAll = useMemo(() => rooms.filter((r) => r.inTrash), [rooms]);

  const baseListRooms = viewMode === 'shared' ? sharedRoomsAll : activeRoomsAll;

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    baseListRooms.forEach((r) => {
      const datePart = (r.endedAt || r.createdAt || '').slice(0, 10);
      if (datePart) dates.add(datePart);
    });
    return Array.from(dates).sort((a, b) => b.localeCompare(a));
  }, [baseListRooms]);

  const filteredActiveRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = baseListRooms.filter((r) => {
      if (statusFilter !== 'all' && getArchiveStage(r) !== statusFilter) return false;
      const roomDate = (r.endedAt || r.createdAt || '').slice(0, 10);
      if (dateFilter !== 'all' && roomDate !== dateFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.utterances.some(
          (u) =>
            u.sourceText.toLowerCase().includes(q) ||
            u.confirmedTranslation.toLowerCase().includes(q) ||
            u.draftTranslation.toLowerCase().includes(q)
        )
      );
    });
    return list.sort((a, b) => {
      const timeA = a.endedAt || a.createdAt || '';
      const timeB = b.endedAt || b.createdAt || '';
      return sortOrder === 'newest' ? timeB.localeCompare(timeA) : timeA.localeCompare(timeB);
    });
  }, [baseListRooms, searchQuery, statusFilter, dateFilter, sortOrder]);

  const room = useMemo(
    () =>
      filteredActiveRooms.find((r) => r.id === localSelectedRoomId) ||
      filteredActiveRooms[0] ||
      null,
    [filteredActiveRooms, localSelectedRoomId]
  );

  if (activeActorContext !== 'org-a-host') {
    return (
      <div className="max-w-3xl mx-auto my-12 px-6">
        <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3">
          <Lock className="w-8 h-8 text-rose-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">{t.archive.deniedTitle}</h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            {activeActorContext === 'guest' || activeActorContext === 'interpreter'
              ? t.archive.deniedGuestDesc
              : t.archive.deniedOrgBDesc}
          </p>
        </div>
      </div>
    );
  }

  const stageLabel = (stage: ArchiveStage) => {
    switch (stage) {
      case 'pending':
        return t.archive.statusPending;
      case 'processing':
        return t.archive.statusProcessing;
      case 'completed':
        return t.archive.statusCompleted;
      case 'archived':
        return t.archive.statusArchived;
    }
  };

  const stageTextClass = (stage: ArchiveStage) => {
    switch (stage) {
      case 'pending':
        return 'text-amber-700';
      case 'processing':
        return 'text-[#2563EB]';
      case 'completed':
        return 'text-emerald-700';
      case 'archived':
        return 'text-slate-500';
    }
  };

  const formatLangSummary = (item: InterpretationRoom) => {
    if (item.humanInterpretationEnabled) {
      return `${getCatalogLangLabel(item.sourceLang, locale)} → ${getCatalogLangLabel(item.targetLang, locale)}`;
    }
    return `自动识别 · 主字幕 ${getCatalogLangLabel(item.activeSubtitleLang || item.targetLang, locale)}`;
  };

  const handleSelectRoom = (nextId: string) => {
    if (nextId === room?.id) return;
    setLocalSelectedRoomId(nextId);
    onSelectRoom?.(nextId);
    setIsLoadingDetail(true);
    window.setTimeout(() => {
      setIsLoadingDetail(false);
    }, 150);
  };

  return (
    <div className="max-w-[1220px] mx-auto px-6 py-7 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{t.archive.title}</h1>
          <p className="text-xs text-slate-500 mt-1">{t.archive.subtitle}</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-lg self-start flex-wrap">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              viewMode === 'active'
                ? 'bg-[#2563EB] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            {t.archive.activeList} ({activeRoomsAll.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('shared')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              viewMode === 'shared'
                ? 'bg-[#2563EB] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            授权给我的 ({sharedRoomsAll.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('trash')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              viewMode === 'trash'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.archive.trashList} ({trashRoomsAll.length})
          </button>
        </div>
      </div>

      {viewMode === 'trash' ? (
        <TrashManagerPanel
          rooms={rooms}
          onRestoreRoom={(roomId) => {
            const target = rooms.find((r) => r.id === roomId);
            onUpdateRoom(roomId, (prev) => ({ ...prev, inTrash: false }));
            if (target) {
              onRecordAudit('回收站与删除', target.name, 'Restored meeting from trash.');
            }
            setLocalSelectedRoomId(roomId);
            onSelectRoom?.(roomId);
            setViewMode('active');
          }}
          onDeletePermanent={onDeletePermanent}
          onRecordAudit={onRecordAudit}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Archive Meeting List */}
          <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200/90 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-100 space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.archive.searchPlaceholder}
                  className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200/80 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | ArchiveStage)}
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                >
                  <option value="all">{t.archive.filterAllStatuses}</option>
                  <option value="pending">{t.archive.statusPending}</option>
                  <option value="processing">{t.archive.statusProcessing}</option>
                  <option value="completed">{t.archive.statusCompleted}</option>
                  <option value="archived">{t.archive.statusArchived}</option>
                </select>

                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                >
                  <option value="all">{t.archive.filterAllDates}</option>
                  {availableDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  {sortOrder === 'newest' ? t.archive.sortNewest : t.archive.sortOldest}
                </button>
                {(searchQuery || statusFilter !== 'all' || dateFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                      setDateFilter('all');
                    }}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    {t.archive.resetFilters}
                  </button>
                )}
              </div>
            </div>

            {baseListRooms.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Archive className="w-7 h-7 text-slate-300 mx-auto" />
                <div className="text-xs font-medium text-slate-700">
                  {viewMode === 'shared' ? '暂无其他成员授权给您的归档' : t.archive.emptyNoMeetings}
                </div>
              </div>
            ) : filteredActiveRooms.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Search className="w-7 h-7 text-slate-300 mx-auto" />
                <div className="text-xs font-semibold text-slate-800">{t.archive.emptyListTitle}</div>
                <p className="text-[11px] text-slate-500">{t.archive.emptyListDesc}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setDateFilter('all');
                  }}
                  className="mt-1 h-7 px-3 text-[11px] font-medium text-[#2563EB] bg-[#EEF4FF] rounded-md"
                >
                  {t.archive.resetFilters}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
                {filteredActiveRooms.map((item) => {
                  const stage = getArchiveStage(item);
                  const isSelected = room?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRoom(item.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors ${
                        isSelected ? 'bg-[#EEF4FF]/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold line-clamp-1 ${
                            isSelected ? 'text-[#2563EB]' : 'text-slate-900'
                          }`}
                        >
                          {item.name}
                        </span>
                        <span className={`text-[11px] font-medium shrink-0 whitespace-nowrap ${stageTextClass(stage)}`}>
                          {stageLabel(stage)}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                        <span className="min-w-0 truncate">{formatLangSummary(item)}</span>
                        <span className="shrink-0 whitespace-nowrap font-mono">
                          {formatArchiveSec(getRoomDurationSec(item))} · {(item.endedAt || item.createdAt).slice(0, 10)}
                        </span>
                      </div>
                      {item.humanInterpretationEnabled && (
                        <div className="mt-1 text-[11px] font-medium text-[#2563EB]">
                          含人工同传
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Archive Detail Workspace */}
          <div className="lg:col-span-8 space-y-4">
            {!room ? (
              <div className="bg-white rounded-xl border border-slate-200/90 p-14 text-center space-y-2">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-500">{t.archive.selectRoomPrompt}</p>
              </div>
            ) : isLoadingDetail ? (
              <div className="bg-white rounded-xl border border-slate-200/90 p-16 text-center space-y-3">
                <Loader2 className="w-7 h-7 text-[#2563EB] animate-spin mx-auto" />
                <p className="text-xs font-medium text-slate-500">{t.archive.loadingDetail}</p>
              </div>
            ) : (
              <>
                <div className="bg-white rounded-xl border border-slate-200/90 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-base font-bold text-slate-900 truncate">{room.name}</h2>
                      {room.humanInterpretationEnabled && (
                        <span className="text-xs font-medium text-[#2563EB] shrink-0 whitespace-nowrap">
                          · 含人工同传声道
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {room.endedAt || room.createdAt}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatLangSummary(room)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {formatArchiveSec(getRoomDurationSec(room))}
                      </span>
                    </div>
                  </div>
                </div>

                <RoomArchiveDetail
                  room={room}
                  activeActorContext={activeActorContext}
                  onUpdateRoom={onUpdateRoom}
                  onMoveToTrash={(targetRoom) => {
                    onUpdateRoom(targetRoom.id, (prev) => ({
                      ...prev,
                      inTrash: true,
                      trashExpireDays: 7,
                    }));
                    onRecordAudit('回收站与删除', targetRoom.name, 'Moved meeting to 7-day trash.');
                  }}
                  onRecordAudit={onRecordAudit}
                  onOpenInUnifiedDetail={onOpenInUnifiedDetail}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
