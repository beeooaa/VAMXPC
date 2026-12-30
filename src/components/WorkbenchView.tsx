import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Edit3,
  Hand,
  Headphones,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MoreHorizontal,
  PauseCircle,
  PictureInPicture2,
  Play,
  QrCode,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  UserCheck,
  Users,
  UserX,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  REHEARSAL_SAMPLE_SENTENCES,
  SUBTITLE_LANGUAGE_CATALOG,
  detectTextLangCode,
  formatRoomLanguageSummary,
  getCatalogLangLabel,
  getRoomBilingualPair,
  getRoomFixedInputLang,
  getRoomMultiLangs,
  getSpeechLocaleForLang,
  normalizeRoomLanguageMode,
} from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import {
  BillingConfig,
  CaptionMode,
  InterpretationRoom,
  LangCode,
  MeteredServiceKey,
  ProjectionDisplaySettings,
  RoleType,
  SpeakerInvite,
  SpeakerRequest,
  UtteranceSegment,
} from '../types/vamx';
import { audioEngine } from '../utils/audioEngine';
import { DEFAULT_BILLING_CONFIG, getThresholdAlertLevel } from '../utils/billingEngine';
import { AudienceExperienceView } from './AudienceExperienceView';
import { QrCodeDisplay, buildRoomJoinUrl } from './QrCodeDisplay';
import { QuickRechargeModal } from './QuickRechargeModal';

interface WorkbenchViewProps {
  rooms: InterpretationRoom[];
  activeActorContext: 'org-a-host' | 'interpreter' | 'guest';
  selectedRoomId: string;
  onSelectRoom: (id: string) => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
  onGoToArchive: () => void;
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

function detectUtteranceSourceLang(text: string, fallback: string): string {
  const clean = text.trim();
  if (!clean) return fallback;
  if (/[\u3040-\u30ff]/.test(clean)) return 'ja';
  if (/[\uac00-\ud7af]/.test(clean)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(clean)) return 'zh';
  if (/[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/.test(clean)) {
    return 'vi';
  }
  if (/^[a-zA-Z0-9\s.,?!'"’—-]+$/.test(clean)) return 'en';
  return fallback;
}

function getUtteranceDisplayTranslation(
  utt: UtteranceSegment,
  targetLang: string,
  _primaryTargetLang: string
): string {
  if (targetLang === '__mutual__') {
    return utt.confirmedTranslation || utt.draftTranslation;
  }
  if (utt.translationsByLang && utt.translationsByLang[targetLang]) {
    return utt.translationsByLang[targetLang];
  }
  return utt.confirmedTranslation || utt.draftTranslation;
}

const DEFAULT_PROJECTION_SETTINGS: ProjectionDisplaySettings = {
  theme: 'dark',
  targetFontSize: 52,
  sourceFontSize: 26,
  fontWeight: 500,
  showSource: true,
  showQrCard: true,
  showDraftTranslation: true,
  qrOffset: { x: 0, y: 0 },
};

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  rooms,
  activeActorContext,
  selectedRoomId,
  onSelectRoom,
  onUpdateRoom,
  onRecordAudit,
  onGoToArchive,
  billingConfig = DEFAULT_BILLING_CONFIG,
  availableMinutes = 3000,
  onDeductMinutes,
  onBuyMinutesPack,
}) => {
  const { locale, t, statusName, roleName } = useI18n();
  const currentOrgId = 'org-a';

  const allOrgActiveRooms = rooms.filter(
    (r) =>
      !r.inTrash &&
      r.orgId === currentOrgId &&
      (r.status === '待开始' || r.status === '直播中' || r.status === '暂停' || r.status === '收尾中')
  );

  const endedOrgRoomsCount = rooms.filter(
    (r) =>
      !r.inTrash &&
      r.orgId === currentOrgId &&
      (r.status === '已结束' || r.status === '可审阅' || r.status === '已发布')
  ).length;

  // Left sidebar search & status filter
  const [roomSearch, setRoomSearch] = useState('');
  const [roomStatusFilter, setRoomStatusFilter] = useState<'all' | '待开始' | '直播中' | '暂停'>('all');

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return allOrgActiveRooms.filter((r) => {
      if (roomStatusFilter !== 'all' && r.status !== roomStatusFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q);
    });
  }, [allOrgActiveRooms, roomSearch, roomStatusFilter]);

  const room =
    allOrgActiveRooms.find((r) => r.id === selectedRoomId) ||
    filteredRooms[0] ||
    allOrgActiveRooms[0];

  // Role perspective & mode controls
  const [roleView, setRoleView] = useState<'主持人' | '发言人' | '主译员' | '替补译员' | '听众'>('主持人');
  const [captionMode, setCaptionMode] = useState<CaptionMode>('bilingual');
  const [followLatest, setFollowLatest] = useState(true);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState<string>(
    room && normalizeRoomLanguageMode(room) === 'bilingual'
      ? '__mutual__'
      : room?.activeSubtitleLang || room?.targetLang || 'en'
  );
  const [voiceSpeechLang, setVoiceSpeechLang] = useState<string>(
    room ? getRoomFixedInputLang(room) : 'zh'
  );
  const [translatingLangSwitch, setTranslatingLangSwitch] = useState(false);

  // Modals & menus
  const [showPreflightPanel, setShowPreflightPanel] = useState(false);
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showSeatsModal, setShowSeatsModal] = useState(false);
  const [showSpeakerJoinPreview, setShowSpeakerJoinPreview] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showEndConfirmModal, setShowEndConfirmModal] = useState(false);
  const [showNoInterpConfirmModal, setShowNoInterpConfirmModal] = useState(false);
  const [startBlockerReason, setStartBlockerReason] = useState<{
    title: string;
    detail: string;
    fixAction: 'mic' | 'assign-interp' | 'handover-interp' | 'split-roles' | 'network' | 'settings';
    allowForceStart?: boolean;
  } | null>(null);
  const [dualRoleConfirmed, setDualRoleConfirmed] = useState(false);
  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showRequestsPopover, setShowRequestsPopover] = useState(false);

  // Projection & floating window states
  const [showProjectionOverlay, setShowProjectionOverlay] = useState(false);
  const [showProjectionSettings, setShowProjectionSettings] = useState(false);
  const [projectionPaused, setProjectionPaused] = useState(false);
  const [projectionControlsVisible, setProjectionControlsVisible] = useState(true);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [projectionSettings, setProjectionSettings] = useState<ProjectionDisplaySettings>(
    DEFAULT_PROJECTION_SETTINGS
  );
  const [showFloatingCaption, setShowFloatingCaption] = useState(false);
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [dismissedWarnLevel, setDismissedWarnLevel] = useState<30 | 10 | 5 | null>(null);
  const [activeInterpSec, setActiveInterpSec] = useState(0);
  const [interpSummary, setInterpSummary] = useState<{
    roomName: string;
    durationSec: number;
    consumedMin: number;
    multiplier: number;
    reason?: string;
  } | null>(null);
  const interpSessionKeyRef = useRef<string>('');
  const interpMultiplier = billingConfig.multipliers.interpretation;
  const estInterpRemainingMin =
    interpMultiplier > 0 ? Math.floor(Math.max(0, availableMinutes) / interpMultiplier) : availableMinutes;
  const projectionContainerRef = useRef<HTMLDivElement | null>(null);
  const projectionScrollRef = useRef<HTMLDivElement | null>(null);
  const projectionIdleTimerRef = useRef<number | null>(null);
  const qrDragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // Edit meeting draft states
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDefaultSubLang, setEditDefaultSubLang] = useState<string>('en');
  const [editLangMode, setEditLangMode] = useState<
    'transcribe-only' | 'fixed' | 'multilingual' | 'bilingual'
  >('fixed');
  const [editFixedInputLang, setEditFixedInputLang] = useState<string>('en');
  const [editMultiLangs, setEditMultiLangs] = useState<string[]>(['zh', 'en', 'vi']);
  const [editBilingualA, setEditBilingualA] = useState<string>('zh');
  const [editBilingualB, setEditBilingualB] = useState<string>('en');
  const [editHumanInterp, setEditHumanInterp] = useState(false);

  // Access password draft
  const [pwdDraft, setPwdDraft] = useState('');

  // Invite speaker draft & join preview
  const [inviteSpeakerName, setInviteSpeakerName] = useState('');
  const [joinPreviewName, setJoinPreviewName] = useState('M');
  const [joinPreviewLang, setJoinPreviewLang] = useState('zh');
  const [joinPreviewConsent, setJoinPreviewConsent] = useState(true);

  // Member role management modal states
  const [newMemberName, setNewMemberName] = useState('');
  const [roleNotice, setRoleNotice] = useState<string | null>(null);

  // Audio, mic, speech input
  const [speakerMicOn, setSpeakerMicOn] = useState(true);
  const [interpreterMicOn, setInterpreterMicOn] = useState(true);
  const [interpreterBroadcasting, setInterpreterBroadcasting] = useState(false);
  const [interpreterInputDevice, setInterpreterInputDevice] = useState('line-in-default');
  const [availableInputDevices, setAvailableInputDevices] = useState<Array<{ id: string; label: string }>>([
    { id: 'line-in-default', label: '现场独立声卡输入（默认线路）' },
    { id: 'usb-mixer', label: 'USB 会议调音台音频' },
    { id: 'sys-mic', label: '系统内置麦克风' },
  ]);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestState, setMicTestState] = useState<'idle' | 'testing' | 'ok' | 'denied'>('idle');
  const [speechInput, setSpeechInput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [aiErrorBanner, setAiErrorBanner] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Voice dictation (Web Speech API)
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceShouldContinueRef = useRef(false);

  // Inline translation editing
  const [editingUttId, setEditingUttId] = useState<string | null>(null);
  const [uttEditDraft, setUttEditDraft] = useState('');

  // Auto-scroll + unread jump
  const transcriptListRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevUtteranceCountRef = useRef(room?.utterances.length || 0);
  const [hasNewUnreadCaptions, setHasNewUnreadCaptions] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const displayMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const requestsMenuRef = useRef<HTMLDivElement | null>(null);
  const speechInputRef = useRef<HTMLInputElement | null>(null);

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
      if (displayMenuRef.current && !displayMenuRef.current.contains(e.target as Node)) {
        setShowDisplayMenu(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
      if (requestsMenuRef.current && !requestsMenuRef.current.contains(e.target as Node)) {
        setShowRequestsPopover(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const inputs = devices.filter((d) => d.kind === 'audioinput' && d.label);
        if (inputs.length > 0) {
          setAvailableInputDevices([
            { id: 'line-in-default', label: '现场独立声卡输入（默认线路）' },
            ...inputs.map((d) => ({ id: d.deviceId, label: d.label })),
          ]);
        }
      })
      .catch(() => {
        // fallback preset input devices remain
      });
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

  // Reset state on room switch
  useEffect(() => {
    voiceShouldContinueRef.current = false;
    recognitionRef.current?.stop();
    setIsVoiceListening(false);
    setInterimSpeech('');
    setEditingUttId(null);
    setShowPreflightPanel(false);
    setShowSeatsModal(false);
    setShowEditModal(false);
    setShowQrModal(false);
    setShowHandoverModal(false);
    setShowSpeakerJoinPreview(false);
    setShowDisplayMenu(false);
    setShowMoreMenu(false);
    setShowRequestsPopover(false);
    setInterpreterBroadcasting(false);
    setShowEndConfirmModal(false);
    setShowNoInterpConfirmModal(false);
    setStartBlockerReason(null);
    setDualRoleConfirmed(false);
    if (room) {
      const mode = normalizeRoomLanguageMode(room);
      setSelectedSubtitleLang(
        mode === 'bilingual' ? '__mutual__' : room.activeSubtitleLang || room.targetLang || 'en'
      );
      setVoiceSpeechLang(
        mode === 'fixed'
          ? getRoomFixedInputLang(room)
          : mode === 'bilingual'
          ? getRoomBilingualPair(room)[0]
          : getRoomMultiLangs(room)[0] || 'zh'
      );
    }
    prevUtteranceCountRef.current = room?.utterances.length || 0;
    setHasNewUnreadCaptions(false);
  }, [room?.id]);

  useEffect(() => {
    if (
      room &&
      !room.humanInterpretationEnabled &&
      (roleView === '主译员' || roleView === '替补译员')
    ) {
      setRoleView('主持人');
    }
  }, [room?.id, room?.humanInterpretationEnabled, roleView]);

  // Auto-scroll live list
  useEffect(() => {
    const currentCount = room?.utterances.length || 0;
    if (currentCount > prevUtteranceCountRef.current) {
      const container = transcriptListRef.current;
      if (container) {
        if (followLatest || isNearBottomRef.current) {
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
  }, [room?.utterances.length, followLatest]);

  // Auto-scroll projection overlay when not paused
  useEffect(() => {
    if (showProjectionOverlay && !projectionPaused && projectionScrollRef.current) {
      const el = projectionScrollRef.current;
      requestAnimationFrame(() => {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      });
    }
  }, [showProjectionOverlay, projectionPaused, room?.utterances.length]);

  const revealProjectionControls = () => {
    setProjectionControlsVisible(true);
    if (projectionIdleTimerRef.current) {
      window.clearTimeout(projectionIdleTimerRef.current);
    }
    projectionIdleTimerRef.current = window.setTimeout(() => {
      setProjectionControlsVisible(false);
    }, 2400);
  };

  useEffect(() => {
    if (!showProjectionOverlay) {
      if (projectionIdleTimerRef.current) {
        window.clearTimeout(projectionIdleTimerRef.current);
        projectionIdleTimerRef.current = null;
      }
      return;
    }
    revealProjectionControls();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        if (showProjectionSettings) {
          setShowProjectionSettings(false);
        } else {
          setShowProjectionOverlay(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (projectionIdleTimerRef.current) {
        window.clearTimeout(projectionIdleTimerRef.current);
        projectionIdleTimerRef.current = null;
      }
    };
  }, [showProjectionOverlay, showProjectionSettings]);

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

    return (
      <div className="max-w-3xl mx-auto my-12 p-10 bg-white rounded-xl border border-slate-200 text-center space-y-4">
        <p className="text-sm text-slate-600">
          暂无活跃会议，请点击右上角「新建会议」或前往会后归档查看历史记录。
        </p>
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

  const isHumanInterp = Boolean(room.humanInterpretationEnabled);
  const subtitleLangs = SUBTITLE_LANGUAGE_CATALOG.map((l) => l.code);
  const roomLangMode = normalizeRoomLanguageMode(room);
  const fixedSrcLang = getRoomFixedInputLang(room);
  const multiInputLangs = getRoomMultiLangs(room);
  const [bilingualA, bilingualB] = getRoomBilingualPair(room);

  const seatedSpeakers = room.members.filter((m) => m.role === '发言人');
  const speakerSeatLimit = room.speakerSeatLimit || 2;
  const hostMember = room.members.find((m) => m.role === '主持人');
  const activeSpeaker = room.members.find(
    (m) => m.id === room.activeSpeakerId && (m.role === '发言人' || m.role === '主持人')
  );
  const activeInterpreter = room.members.find(
    (m) => m.id === room.activeInterpreterId && m.role === '主译员'
  );
  const backupInterpreters = room.members.filter(
    (m) => (m.role === '替补译员' || m.role === '主译员') && m.id !== room.activeInterpreterId
  );
  const pendingSpeakerRequests = (room.speakerRequests || []).filter((r) => r.status === 'pending');
  const activeApprovedRequest = (room.speakerRequests || []).find((r) => r.status === 'approved');
  const activeRemoteSpeakerMember =
    (activeApprovedRequest?.memberId &&
      room.members.find((m) => m.id === activeApprovedRequest.memberId)) ||
    (activeSpeaker && hostMember && activeSpeaker.id !== hostMember.id ? activeSpeaker : undefined);
  const isRemoteSpeakerActive = Boolean(activeRemoteSpeakerMember || activeApprovedRequest);

  const isLive = room.status === '直播中';
  const isPaused = room.status === '暂停';
  const isEnded =
    room.status === '已结束' ||
    room.status === '收尾中' ||
    room.status === '可审阅' ||
    room.status === '已发布';

  const formatCurrentTimestamp = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  };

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
    onRecordAudit(
      '入场策略变更',
      room.name,
      nextOpen ? '重新开启新访客入场入口。' : '关闭新访客入场入口。'
    );
  };

  const handleToggleAudienceCaptions = () => {
    const next = !room.audienceCaptionsEnabled;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      audienceCaptionsEnabled: next,
    }));
    onRecordAudit(
      '入场策略变更',
      room.name,
      next ? '授权听众订阅实时字幕。' : '撤回听众字幕授权（2s 内清空在线字幕，音频持续）。'
    );
  };

  // Track actual active interpretation duration (stops immediately when paused or ended)
  useEffect(() => {
    if (!room || room.status !== '直播中') return;
    if (!interpSessionKeyRef.current) {
      interpSessionKeyRef.current = `interp-${room.id}-${Date.now()}`;
    }
    const timer = window.setInterval(() => {
      setActiveInterpSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [room?.id, room?.status]);

  const interpWarnLevel =
    room?.status === '直播中'
      ? getThresholdAlertLevel(estInterpRemainingMin, billingConfig.warningThresholdsMin)
      : null;

  // Non-blocking auto-pause when balance hits zero (keeps all transcripts & viewing intact)
  useEffect(() => {
    if (!room || room.status !== '直播中' || interpMultiplier <= 0) return;
    if (availableMinutes <= 0) {
      onUpdateRoom(room.id, (prev) => ({ ...prev, status: '暂停' }));
      setInterpreterBroadcasting(false);
      setInterpSummary({
        roomName: room.name,
        durationSec: activeInterpSec,
        consumedMin: 0,
        multiplier: interpMultiplier,
        reason: '额度已耗尽，已自动暂停同传计费服务（已有录音、字幕与纪要完整保留，支持查看与导出）',
      });
      setShowRechargeModal(true);
    }
  }, [availableMinutes, room?.id, room?.status, interpMultiplier, activeInterpSec, onUpdateRoom]);

  const settleInterpretationUsage = (durationSec: number, label: string) => {
    if (durationSec <= 0 || !onDeductMinutes) return;
    const rawMin = Math.max(1, Math.ceil(durationSec / 60));
    const key = interpSessionKeyRef.current || `interp-${room.id}-${Date.now()}`;
    const res = onDeductMinutes({
      serviceKey: 'interpretation',
      rawMinutes: rawMin,
      rawDurationSec: durationSec,
      sessionKey: `${key}-${rawMin}`,
      title: `会议同声传译 · ${label}`,
      detailPrefix: `实际开启时长 ${Math.floor(durationSec / 60)}分${durationSec % 60}秒（不按人数/语言数叠加）`,
    });
    setInterpSummary({
      roomName: label,
      durationSec,
      consumedMin: res.consumedMin,
      multiplier: interpMultiplier,
    });
  };

  const executeStartOrResume = () => {
    const nextStatus = room.status === '待开始' || room.status === '暂停' ? '直播中' : '暂停';
    if (nextStatus === '直播中' && interpMultiplier > 0 && availableMinutes < interpMultiplier) {
      setShowRechargeModal(true);
      showToast('当前 AI 服务分钟不足，充值后即可开启同传（历史字幕与导出不受影响）');
      return;
    }
    if (nextStatus === '直播中' && !interpSessionKeyRef.current) {
      interpSessionKeyRef.current = `interp-${room.id}-${Date.now()}`;
      setDismissedWarnLevel(null);
      setInterpSummary(null);
    }
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: nextStatus,
      startedAt: prev.startedAt || formatCurrentTimestamp(),
    }));
    if (nextStatus === '暂停') {
      setInterpreterBroadcasting(false);
      if (isVoiceListening) {
        voiceShouldContinueRef.current = false;
        recognitionRef.current?.stop();
        setIsVoiceListening(false);
        setInterimSpeech('');
      }
      if (activeInterpSec > 0) {
        settleInterpretationUsage(activeInterpSec, room.name);
      }
    }
    if (nextStatus === '直播中' && isHumanInterp) {
      audioEngine.playTestTone('interpreter', 0.18);
    }
  };

  const handleQuickStartAndSpeak = () => {
    if (isEnded) return;
    if (room.status === '待开始' || room.status === '暂停') {
      executeStartOrResume();
    }
    if (!isVoiceListening) {
      toggleVoiceDictation();
    }
  };

  const handleStartOrResume = async () => {
    const wantsToStart = room.status === '待开始' || room.status === '暂停';
    if (!wantsToStart) {
      executeStartOrResume();
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStartBlockerReason({
        title: '网络连接异常',
        detail: '当前设备处于离线状态，无法连接实时语音识别与字幕翻译服务，请检查网络后重试。',
        fixAction: 'network',
      });
      return;
    }

    if (!selectedSubtitleLang && !room.targetLang) {
      setStartBlockerReason({
        title: '尚未设置目标输出语言',
        detail: '请先在「会议设置」中选择目标翻译语言后再开始会议。',
        fixAction: 'settings',
      });
      return;
    }

    let micDenied = micTestState === 'denied';
    if (!micDenied && typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const perm = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        if (perm.state === 'denied') {
          micDenied = true;
          setMicTestState('denied');
        }
      } catch {
        // Permissions API may not support microphone query in all browsers
      }
    }

    if (micDenied) {
      setStartBlockerReason({
        title: '麦克风权限未授权',
        detail: '浏览器已拒绝麦克风访问，开始后将无法采集发言语音。请重新授权并完成设备检测。',
        fixAction: 'mic',
        allowForceStart: !isHumanInterp,
      });
      return;
    }

    if (isHumanInterp) {
      if (!activeInterpreter) {
        setShowNoInterpConfirmModal(true);
        return;
      }
      if (!activeInterpreter.online) {
        setStartBlockerReason({
          title: '主译员当前处于离线状态',
          detail: `主译员「${activeInterpreter.name}」尚未上线，听众端暂无法收听人工译音广播。建议切换在线译员或等待其上线。`,
          fixAction: 'handover-interp',
          allowForceStart: true,
        });
        return;
      }
      const samePersonDualRole =
        activeInterpreter.id === activeSpeaker?.id ||
        (!activeSpeaker && activeInterpreter.name === room.creatorName) ||
        (activeSpeaker?.name === room.creatorName && activeInterpreter.name === room.creatorName);
      if (samePersonDualRole && !dualRoleConfirmed) {
        setStartBlockerReason({
          title: '需确认原声与译音设备隔离',
          detail: `当前「${activeInterpreter.name}」同时承担发言人与主译员角色，请确认现场输入音源与译员广播麦克风已隔离，避免声音回传或混音。`,
          fixAction: 'split-roles',
          allowForceStart: true,
        });
        return;
      }
    }

    executeStartOrResume();
  };

  const handleApproveSpeakerRequest = (req: SpeakerRequest) => {
    if (isVoiceListening) {
      voiceShouldContinueRef.current = false;
      recognitionRef.current?.stop();
      setIsVoiceListening(false);
      setInterimSpeech('');
    }
    const targetMemberId = req.memberId || `mem-${Date.now()}`;
    onUpdateRoom(room.id, (prev) => {
      const hasMatched = prev.members.some(
        (m) => (req.memberId && m.id === req.memberId) || m.name === req.requesterName
      );
      const updatedMembers = prev.members.map((m) => {
        if ((req.memberId && m.id === req.memberId) || m.name === req.requesterName) {
          return {
            ...m,
            role: (m.role === '主持人' ? '主持人' : '发言人') as RoleType,
            online: true,
            micReady: true,
          };
        }
        if (m.role === '发言人') {
          return { ...m, role: '听众' as RoleType };
        }
        return m;
      });
      const finalMembers = hasMatched
        ? updatedMembers
        : [
            ...updatedMembers,
            {
              id: targetMemberId,
              name: req.requesterName,
              role: '发言人' as RoleType,
              orgId: prev.orgId,
              online: true,
              micReady: true,
              network: req.network,
              device: '远程参会端麦克风',
            },
          ];
      const matched = finalMembers.find(
        (m) => (req.memberId && m.id === req.memberId) || m.name === req.requesterName
      );
      return {
        ...prev,
        activeSpeakerId: matched?.id || targetMemberId,
        members: finalMembers,
        speakerRequests: (prev.speakerRequests || []).map((r) => {
          if (r.id === req.id) return { ...r, status: 'approved' as const };
          if (r.status === 'approved') return { ...r, status: 'ended' as const };
          return r;
        }),
      };
    });
    onRecordAudit('角色指派与换人', room.name, `主持人批准 ${req.requesterName} 发言，主翻译音源已切换。`);
    showToast(`已批准 ${req.requesterName} 发言，主音源已切换`);
  };

  const handleRejectSpeakerRequest = (reqId: string) => {
    const req = (room.speakerRequests || []).find((r) => r.id === reqId);
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      speakerRequests: (prev.speakerRequests || []).map((r) =>
        r.id === reqId ? { ...r, status: 'rejected' as const } : r
      ),
    }));
    if (req) {
      onRecordAudit('角色指派与换人', room.name, `主持人暂未批准 ${req.requesterName} 的发言申请。`);
    }
    showToast('已拒绝该发言申请');
  };

  const handleEndCurrentSpeaker = () => {
    const prevName = activeRemoteSpeakerMember?.name || activeApprovedRequest?.requesterName || '远程发言人';
    onUpdateRoom(room.id, (prev) => {
      const host = prev.members.find((m) => m.role === '主持人');
      return {
        ...prev,
        activeSpeakerId: !prev.humanInterpretationEnabled ? host?.id || '' : '',
        members: prev.members.map((m) => {
          if (
            (activeRemoteSpeakerMember && m.id === activeRemoteSpeakerMember.id) ||
            (m.role === '发言人' && host && m.id !== host.id)
          ) {
            return { ...m, role: '听众' as RoleType, micReady: false };
          }
          return m;
        }),
        speakerRequests: (prev.speakerRequests || []).map((r) =>
          r.status === 'approved' ? { ...r, status: 'ended' as const } : r
        ),
      };
    });
    onRecordAudit('角色指派与换人', room.name, `主持人结束 ${prevName} 的发言并切回主持人音源。`);
    showToast('已结束当前发言并切回主持人音源');
  };

  const handleEndMeeting = () => {
    voiceShouldContinueRef.current = false;
    recognitionRef.current?.stop();
    setIsVoiceListening(false);
    setInterpreterBroadcasting(false);
    setInterimSpeech('');
    setShowEndConfirmModal(false);
    audioEngine.stopAllTones();
    if (activeInterpSec > 0) {
      settleInterpretationUsage(activeInterpSec, room.name);
      setActiveInterpSec(0);
      interpSessionKeyRef.current = '';
    }
    const endedTs = formatCurrentTimestamp();
    const allowAudioRecording = room.recordingEnabled === true;

    onUpdateRoom(room.id, (prev) => {
      const inferredDuration = allowAudioRecording
        ? Math.max(
            prev.tracks.original.durationSec,
            prev.tracks.interpreted.durationSec,
            prev.utterances.length > 0 ? prev.utterances[prev.utterances.length - 1].timestampSec + 20 : 60
          )
        : 0;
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
        tracks: allowAudioRecording
          ? {
              original: {
                ...prev.tracks.original,
                durationSec: inferredDuration,
                segments: finalizeSegments(prev.tracks.original.segments, prev.tracks.original.label),
              },
              interpreted: {
                ...prev.tracks.interpreted,
                durationSec: inferredDuration,
                segments: prev.humanInterpretationEnabled
                  ? finalizeSegments(prev.tracks.interpreted.segments, prev.tracks.interpreted.label)
                  : prev.tracks.interpreted.segments,
              },
            }
          : {
              original: { ...prev.tracks.original, durationSec: 0, segments: [] },
              interpreted: { ...prev.tracks.interpreted, durationSec: 0, segments: [] },
            },
      };
    });
    onRecordAudit(
      '建房与配置',
      room.name,
      allowAudioRecording
        ? '主持人二次确认结束会议，录音与双语记录已进入会后归档。'
        : '主持人二次确认结束会议，实时链路已断开；因默认无录音权限，仅双语字幕与记录进入会后归档。'
    );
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
    showToast(`已指派 ${targetMember.name} 接替主译员`);
  };

  const handleSwitchSubtitleLang = async (nextLang: string) => {
    setSelectedSubtitleLang(nextLang);
    if (nextLang === '__mutual__') {
      return;
    }
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      activeSubtitleLang: nextLang,
    }));

    const missingUtterances = room.utterances.filter(
      (u) => !u.translationsByLang?.[nextLang] && u.sourceText.trim().length > 0
    );
    if (missingUtterances.length === 0) return;

    setTranslatingLangSwitch(true);
    try {
      await Promise.all(
        missingUtterances.map(async (u) => {
          try {
            const resp = await fetch('/api/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: u.sourceText,
                sourceLang:
                  roomLangMode === 'fixed'
                    ? fixedSrcLang
                    : u.detectedSourceLang || 'auto',
                targetLang: nextLang,
                candidateSourceLangs: roomLangMode === 'multilingual' ? multiInputLangs : undefined,
                glossaryHints: room.glossaryHints,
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
                        translationsByLang: {
                          ...(item.translationsByLang || {}),
                          [nextLang]: data.translation,
                        },
                      }
                    : item
                ),
              }));
            }
          } catch {
            // keep graceful fallback
          }
        })
      );
    } finally {
      setTranslatingLangSwitch(false);
    }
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
    if (isEnded) {
      showToast('会议已结束，无法继续发言');
      return;
    }
    if (room.status === '暂停') {
      showToast('会议暂停中，请先点击「恢复会议」后再发言');
      return;
    }

    setAiErrorBanner(null);
    const id = `utt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const sec = (room.utterances.length + 1) * 20;
    const timeLabel = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    const detectedLocal =
      roomLangMode === 'fixed'
        ? fixedSrcLang
        : detectTextLangCode(cleanText, roomLangMode === 'bilingual' ? bilingualA : room.sourceLang);
    const isMutualActive = roomLangMode === 'bilingual' && selectedSubtitleLang === '__mutual__';
    const mutualResolvedTarget =
      detectedLocal === bilingualA ? bilingualB : detectedLocal === bilingualB ? bilingualA : bilingualB;
    const targetToUse = isMutualActive
      ? mutualResolvedTarget
      : selectedSubtitleLang && selectedSubtitleLang !== '__mutual__'
      ? selectedSubtitleLang
      : room.activeSubtitleLang || room.targetLang;

    const draftSegment: UtteranceSegment = {
      id,
      timestampSec: sec,
      timeLabel,
      speakerRole: activeSpeaker?.name || (!isHumanInterp ? room.creatorName : '发言席'),
      interpreterName: isHumanInterp
        ? activeInterpreter?.name || t.workbench.interpreterLabel
        : 'AI 字幕引擎',
      sourceText: cleanText,
      detectedSourceLang: detectedLocal,
      targetLang: targetToUse,
      draftTranslation: room.aiEnabled ? t.workbench.statusDraft : t.workbench.aiAssistToggle,
      confirmedTranslation: room.aiEnabled ? '' : t.workbench.aiAssistToggle,
      status: room.aiEnabled ? 'draft' : 'confirmed',
      terminologyMatched: [],
    };

    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: prev.status === '待开始' ? '直播中' : prev.status,
      startedAt: prev.startedAt || formatCurrentTimestamp(),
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
          sourceLang: roomLangMode === 'fixed' ? fixedSrcLang : 'auto',
          targetLang: targetToUse,
          bilingualPair: isMutualActive ? [bilingualA, bilingualB] : undefined,
          candidateSourceLangs: roomLangMode === 'multilingual' ? multiInputLangs : undefined,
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
                  translationsByLang: fallbackVi ? { [targetToUse]: fallbackVi } : undefined,
                  errorMsg: fallbackVi ? undefined : data.error,
                  latencyMs: elapsed,
                }
              : u
          ),
        }));
      } else {
        const finalTargetLang = data.resolvedTargetLang || targetToUse;
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((u) =>
            u.id === id
              ? {
                  ...u,
                  detectedSourceLang: data.detectedSourceLang || detectedLocal,
                  targetLang: finalTargetLang,
                  status: 'confirmed',
                  draftTranslation: data.translation,
                  confirmedTranslation: data.translation,
                  translationsByLang: {
                    ...(u.translationsByLang || {}),
                    [finalTargetLang]: data.translation,
                  },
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
    const isMutualActive = roomLangMode === 'bilingual' && selectedSubtitleLang === '__mutual__';
    const fallbackMutualTarget =
      utt.detectedSourceLang === bilingualA ? bilingualB : bilingualA;
    const targetToUse = isMutualActive
      ? utt.targetLang || fallbackMutualTarget
      : selectedSubtitleLang && selectedSubtitleLang !== '__mutual__'
      ? selectedSubtitleLang
      : room.targetLang;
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
          sourceLang: roomLangMode === 'fixed' ? fixedSrcLang : utt.detectedSourceLang || 'auto',
          targetLang: targetToUse,
          bilingualPair: isMutualActive ? [bilingualA, bilingualB] : undefined,
          candidateSourceLangs: roomLangMode === 'multilingual' ? multiInputLangs : undefined,
          glossaryHints: room.glossaryHints,
          instructionNote: '请重新生成更准确自然的目标语字幕译文。',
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
      const finalTargetLang = data.resolvedTargetLang || targetToUse;
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === utt.id
            ? {
                ...u,
                detectedSourceLang: data.detectedSourceLang || u.detectedSourceLang,
                targetLang: finalTargetLang,
                status: 'confirmed',
                confirmedTranslation: data.translation,
                translationsByLang: {
                  ...(u.translationsByLang || {}),
                  [finalTargetLang]: data.translation,
                },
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
    const currentUtt = room.utterances.find((u) => u.id === uttId);
    const targetToUse =
      selectedSubtitleLang === '__mutual__'
        ? currentUtt?.targetLang || (currentUtt?.detectedSourceLang === bilingualA ? bilingualB : bilingualA)
        : selectedSubtitleLang || room.targetLang;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      utterances: prev.utterances.map((u) =>
        u.id === uttId
          ? {
              ...u,
              confirmedTranslation: clean,
              translationsByLang: {
                ...(u.translationsByLang || {}),
                [targetToUse]: clean,
              },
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

  const toggleVoiceDictation = (langOverride?: string) => {
    if (isEnded) return;
    if (isVoiceListening && !langOverride) {
      voiceShouldContinueRef.current = false;
      recognitionRef.current?.stop();
      setIsVoiceListening(false);
      setInterimSpeech('');
      return;
    }
    if (isVoiceListening && langOverride) {
      voiceShouldContinueRef.current = false;
      recognitionRef.current?.stop();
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

    const activeDictationLang =
      langOverride ||
      (roomLangMode === 'fixed' ? fixedSrcLang : voiceSpeechLang || room.sourceLang || 'zh');
    const recognition = new SpeechRecCtor();
    recognition.lang = getSpeechLocaleForLang(activeDictationLang);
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

  const openEditModal = () => {
    setEditName(room.name);
    setEditNotes(room.notes);
    setEditDefaultSubLang(room.activeSubtitleLang || room.targetLang || 'en');
    setEditLangMode(roomLangMode);
    setEditFixedInputLang(fixedSrcLang);
    setEditMultiLangs(multiInputLangs);
    setEditBilingualA(bilingualA);
    setEditBilingualB(bilingualB);
    setEditHumanInterp(isHumanInterp);
    setPwdDraft(room.viewerPassword || '');
    setShowEditModal(true);
  };

  const handleSaveEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveHumanInterp =
      room.status === '待开始' ? editHumanInterp : Boolean(room.humanInterpretationEnabled);

    if (!effectiveHumanInterp && editLangMode === 'fixed' && editFixedInputLang === editDefaultSubLang) {
      showToast('会议语言与输出语言不能相同');
      return;
    }
    if (!effectiveHumanInterp && editLangMode === 'bilingual' && editBilingualA === editBilingualB) {
      showToast('双语言互转需要选择两种不同的语言');
      return;
    }
    if (!effectiveHumanInterp && editLangMode === 'multilingual' && editMultiLangs.length === 0) {
      showToast('多语言模式请至少选择一种会议输入语言');
      return;
    }

    const nextName = editName.trim() || room.name;
    const nextActiveSub =
      !effectiveHumanInterp && editLangMode === 'transcribe-only'
        ? editFixedInputLang
        : !effectiveHumanInterp && editLangMode === 'bilingual'
        ? editBilingualB
        : editDefaultSubLang || room.activeSubtitleLang || room.targetLang;
    const cleanPwd = pwdDraft.replace(/\D/g, '').slice(0, 4);
    const pwdChanged = cleanPwd !== (room.viewerPassword || '');
    const toLang = (c: string, fallback: LangCode): LangCode =>
      c === 'zh' || c === 'vi' || c === 'en' ? c : fallback;

    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      name: nextName,
      notes: editNotes.trim(),
      sourceLang: effectiveHumanInterp
        ? prev.sourceLang
        : editLangMode === 'transcribe-only' || editLangMode === 'fixed'
        ? toLang(editFixedInputLang, prev.sourceLang)
        : editLangMode === 'bilingual'
        ? toLang(editBilingualA, 'zh')
        : toLang(editMultiLangs[0] || 'zh', 'zh'),
      targetLang: effectiveHumanInterp ? prev.targetLang : toLang(nextActiveSub, 'en'),
      inputLanguageMode: effectiveHumanInterp ? 'fixed' : editLangMode,
      aiVoiceBroadcastEnabled:
        !effectiveHumanInterp && editLangMode === 'transcribe-only'
          ? false
          : prev.aiVoiceBroadcastEnabled,
      bilingualPair:
        !effectiveHumanInterp && editLangMode === 'bilingual'
          ? [editBilingualA, editBilingualB]
          : undefined,
      outputDecidedByAudience: !effectiveHumanInterp && editLangMode === 'multilingual',
      subtitleLanguages: SUBTITLE_LANGUAGE_CATALOG.map((l) => l.code),
      supportedSpeakerLanguages: effectiveHumanInterp
        ? [prev.sourceLang]
        : editLangMode === 'transcribe-only' || editLangMode === 'fixed'
        ? [editFixedInputLang]
        : editLangMode === 'bilingual'
        ? [editBilingualA, editBilingualB]
        : editMultiLangs,
      activeSubtitleLang: nextActiveSub,
      humanInterpretationEnabled: effectiveHumanInterp,
      audienceCaptionsEnabled: effectiveHumanInterp ? prev.audienceCaptionsEnabled : true,
      viewerPassword: cleanPwd,
      accessPolicy: cleanPwd ? '受控访问' : '公开邀请',
    }));

    if (!effectiveHumanInterp && editLangMode === 'bilingual') {
      setSelectedSubtitleLang('__mutual__');
      setVoiceSpeechLang(editBilingualA);
    } else {
      void handleSwitchSubtitleLang(nextActiveSub);
      setVoiceSpeechLang(
        editLangMode === 'transcribe-only' || editLangMode === 'fixed'
          ? editFixedInputLang
          : editMultiLangs[0] || 'zh'
      );
    }

    setShowEditModal(false);
    const modeAuditLabel = effectiveHumanInterp
      ? '人工同传'
      : editLangMode === 'transcribe-only'
      ? '仅转写'
      : editLangMode === 'fixed'
      ? '固定语言翻译'
      : editLangMode === 'bilingual'
      ? '双语言互转'
      : '多语言翻译';
    onRecordAudit(
      '建房与配置',
      nextName,
      `更新会议配置：${modeAuditLabel} 模式，默认字幕 ${nextActiveSub}`
    );
    if (pwdChanged) {
      onRecordAudit(
        '入场策略变更',
        nextName,
        cleanPwd ? `启用 4 位观众观看密码 (${cleanPwd})。` : '关闭观众观看密码保护。'
      );
    }
    showToast('会议设置已保存');
  };

  const handleInviteSpeakerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = inviteSpeakerName.trim();
    if (!cleanName) return;
    const newInvite: SpeakerInvite = {
      id: `sp-inv-${Date.now()}`,
      name: cleanName,
      lang: room.sourceLang || 'zh',
      status: '待入席',
      inviteUrl: `${window.location.origin}/?join=${room.inviteCode}&speaker=${encodeURIComponent(
        cleanName
      )}`,
      createdAt: formatCurrentTimestamp(),
    };
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      speakerInvites: [newInvite, ...(prev.speakerInvites || [])],
    }));
    setInviteSpeakerName('');
    showToast(`已生成发言人「${cleanName}」入席邀请`);
  };

  const handleJoinAsSpeakerPreview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinPreviewConsent) return;
    const cleanName = joinPreviewName.trim() || '外部参会成员';
    const newMemberId = `mem-${Date.now()}`;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      activeAudienceCount: prev.activeAudienceCount + 1,
      members: [
        ...prev.members,
        {
          id: newMemberId,
          name: cleanName,
          role: '听众',
          orgId: prev.orgId,
          online: true,
          micReady: true,
          network: 'Wi-Fi',
          device: `浏览器直连 · ${getCatalogLangLabel(joinPreviewLang, locale)}`,
        },
      ],
      speakerInvites: (prev.speakerInvites || []).map((inv) =>
        inv.name === cleanName ? { ...inv, status: '已入席', lang: joinPreviewLang } : inv
      ),
    }));
    setShowSpeakerJoinPreview(false);
    showToast(
      isHumanInterp
        ? `${cleanName} 已进入房间（默认听众，可在成员中设为发言人或译员）`
        : `${cleanName} 已进入房间（默认听众，可在成员中设为发言人）`
    );
  };

  const handleSetMemberRole = (
    memberId: string,
    nextRole: '发言人' | '主译员' | '替补译员' | 'none'
  ) => {
    setRoleNotice(null);
    const target = room.members.find((m) => m.id === memberId);
    if (!target) return;

    if (room.status === '直播中') {
      setRoleNotice('更换角色前请先暂停会议，再调整成员角色。');
      return;
    }

    if (nextRole === 'none') {
      onUpdateRoom(room.id, (prev) => {
        const updatedMembers = prev.members.map((m) =>
          m.id === memberId ? { ...m, role: '听众' as RoleType } : m
        );
        const nextSpeaker =
          prev.activeSpeakerId === memberId
            ? updatedMembers.find((m) => m.role === '发言人')?.id || ''
            : prev.activeSpeakerId;
        const nextInterp =
          prev.activeInterpreterId === memberId
            ? updatedMembers.find((m) => m.role === '主译员')?.id || ''
            : prev.activeInterpreterId;
        return {
          ...prev,
          activeSpeakerId: nextSpeaker,
          activeInterpreterId: nextInterp,
          members: updatedMembers,
        };
      });
      onRecordAudit('角色指派与换人', room.name, `已取消「${target.name}」的发言/翻译角色。`);
      showToast(`已取消 ${target.name} 的角色`);
      return;
    }

    if (!target.online) {
      setRoleNotice(
        isHumanInterp
          ? '发言人和译员须为在线成员，请先确认该成员在线。'
          : '发言人须为在线成员，请先确认该成员在线。'
      );
      return;
    }

    if (nextRole === '发言人') {
      if (target.role === '主译员' || target.role === '替补译员' || room.activeInterpreterId === memberId) {
        setRoleNotice('发言人和译员须为不同在线成员，交换时请先取消原角色。');
        return;
      }
      if (target.role !== '发言人' && seatedSpeakers.length >= speakerSeatLimit) {
        setRoleNotice(`发言席上限为 ${speakerSeatLimit} 位，请先取消一位现有发言人角色。`);
        return;
      }
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        activeSpeakerId: memberId,
        members: prev.members.map((m) =>
          m.id === memberId ? { ...m, role: '发言人' as RoleType } : m
        ),
      }));
      onRecordAudit('角色指派与换人', room.name, `将「${target.name}」设为发言人。`);
      showToast(`已将 ${target.name} 设为发言人`);
      return;
    }

    if (nextRole === '主译员' || nextRole === '替补译员') {
      if (!isHumanInterp) {
        setRoleNotice('字幕会议无需设置译员。');
        return;
      }
      if (target.role === '发言人' || room.activeSpeakerId === memberId) {
        setRoleNotice('发言人和翻译人须为不同在线成员，交换时请先取消原角色。');
        return;
      }
      onUpdateRoom(room.id, (prev) => {
        const updatedMembers = prev.members.map((m) => {
          if (m.id === memberId) return { ...m, role: nextRole as RoleType };
          if (nextRole === '主译员' && m.role === '主译员') {
            return { ...m, role: '替补译员' as RoleType };
          }
          return m;
        });
        return {
          ...prev,
          humanInterpretationEnabled: true,
          activeInterpreterId:
            nextRole === '主译员'
              ? memberId
              : prev.activeInterpreterId === memberId
              ? ''
              : prev.activeInterpreterId,
          members: updatedMembers,
        };
      });
      onRecordAudit(
        '角色指派与换人',
        room.name,
        `将「${target.name}」设为${nextRole === '主译员' ? '译员（主译员）' : '替补译员'}。`
      );
      showToast(`已将 ${target.name} 设为${nextRole === '主译员' ? '译员' : '替补译员'}`);
    }
  };

  const handleAddRoomMember = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newMemberName.trim();
    if (!clean) return;
    const newId = `mem-${Date.now()}`;
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      activeAudienceCount: prev.activeAudienceCount + 1,
      members: [
        ...prev.members,
        {
          id: newId,
          name: clean,
          role: '听众',
          orgId: prev.orgId,
          online: true,
          micReady: true,
          network: 'Wi-Fi',
          device: '浏览器（在线）',
        },
      ],
    }));
    setNewMemberName('');
    setRoleNotice(null);
    showToast(`已添加在线听众 ${clean}`);
  };

  const handleRemoveMember = (memberId: string) => {
    setRoleNotice(null);
    const target = room.members.find((m) => m.id === memberId);
    if (!target || target.role === '主持人') return;

    if (
      room.status === '直播中' &&
      (target.role === '发言人' || target.role === '主译员' || target.role === '替补译员')
    ) {
      setRoleNotice(
        isHumanInterp
          ? '移除当前发言人或译员前请先暂停会议，或先取消其角色。'
          : '移除当前发言人前请先暂停会议，或先取消其角色。'
      );
      return;
    }

    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      activeAudienceCount:
        target.role === '听众'
          ? Math.max(0, prev.activeAudienceCount - 1)
          : prev.activeAudienceCount,
      activeSpeakerId: prev.activeSpeakerId === memberId ? '' : prev.activeSpeakerId,
      activeInterpreterId: prev.activeInterpreterId === memberId ? '' : prev.activeInterpreterId,
      members: prev.members.filter((m) => m.id !== memberId),
    }));
    onRecordAudit('角色指派与换人', room.name, `已将成员「${target.name}」移出房间。`);
    showToast(`已移除成员 ${target.name}`);
  };

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && projectionContainerRef.current) {
        await projectionContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if fullscreen denied by iframe
    }
  };

  const currentMicOn = roleView === '发言人' || roleView === '主持人' ? speakerMicOn : interpreterMicOn;
  const activeTargetLabel =
    selectedSubtitleLang === '__mutual__'
      ? `${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
      : getCatalogLangLabel(selectedSubtitleLang, locale);
  const latestUtt = room.utterances[room.utterances.length - 1];

  return (
    <div className="min-h-[calc(100vh-100px)] flex flex-col lg:flex-row">
      {/* Unified Left Sidebar: Single Meeting List */}
      <aside className="w-full lg:w-[272px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 p-5 flex flex-col gap-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">我的会议</span>
            <span className="text-slate-400 tabular-nums">{allOrgActiveRooms.length} 场</span>
          </div>

          {/* Search & Status Filter */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                placeholder="搜索会议名称"
                className="w-full h-8 pl-8 pr-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <select
              aria-label="筛选会议状态"
              value={roomStatusFilter}
              onChange={(e) =>
                setRoomStatusFilter(e.target.value as 'all' | '待开始' | '直播中' | '暂停')
              }
              className="h-8 px-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
            >
              <option value="all">全部状态</option>
              <option value="待开始">待开始</option>
              <option value="直播中">直播中</option>
              <option value="暂停">暂停</option>
            </select>
          </div>

          <div className="space-y-1 max-h-[300px] overflow-y-auto pr-0.5">
            {filteredRooms.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">暂无匹配会议</div>
            ) : (
              filteredRooms.map((item) => {
                const selected = item.id === room.id;
                const itemLangSummary = item.humanInterpretationEnabled
                  ? `${getCatalogLangLabel(item.sourceLang, locale)} → ${getCatalogLangLabel(item.targetLang, locale)}`
                  : formatRoomLanguageSummary(item, locale);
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold truncate">{item.name}</span>
                      <span
                        className={`text-[11px] shrink-0 tabular-nums ${
                          item.status === '直播中'
                            ? 'text-emerald-700 font-semibold'
                            : item.status === '暂停'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-400'
                        }`}
                      >
                        {statusName(item.status)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="min-w-0 truncate">{itemLangSummary}</span>
                      {item.humanInterpretationEnabled && (
                        <span className="text-[#2563EB] font-medium shrink-0 whitespace-nowrap">
                          含人工同传
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {endedOrgRoomsCount > 0 && (
            <button
              type="button"
              onClick={onGoToArchive}
              className="w-full pt-1 text-[11px] font-medium text-slate-500 hover:text-[#2563EB] flex items-center justify-between transition-colors"
            >
              <span>已结束会议（{endedOrgRoomsCount} 场）</span>
              <span>前往归档查看 →</span>
            </button>
          )}
        </div>

        {/* Audience Invite Block (Host Only - Simplified to 2 primary actions) */}
        {room && roleView === '主持人' && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">邀请观众</span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {room.viewerPassword
                  ? '密码访问'
                  : !room.entryOpen
                  ? '已停新入场'
                  : `${room.activeAudienceCount}/${room.maxSeats} 在线`}
              </span>
            </div>

            <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 border border-slate-200/70">
              <span className="text-[11px] text-slate-500">入场码</span>
              <span className="font-mono text-base font-bold text-slate-900 tracking-widest">
                {room.inviteCode}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                {copiedCode ? '已复制' : '复制链接'}
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="h-8 px-2.5 text-xs font-medium text-[#2563EB] bg-[#EEF4FF]/80 hover:bg-[#EEF4FF] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                二维码
              </button>
            </div>

            <div className="text-[11px] text-slate-400">
              网页免下载 · 密码与入场控制见「会议设置」
            </div>
          </div>
        )}

        {/* Role Perspective Switcher (kept in sidebar only when Human Interp is enabled; otherwise accessible in More menu) */}
        {isHumanInterp && (
          <div className="pt-4 border-t border-slate-100 mt-auto">
            <label
              htmlFor="role-view-select"
              className="block text-[11px] font-medium text-slate-500 mb-1.5"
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
        )}
      </aside>

      {/* Main Content Area */}
      {roleView === '听众' || (!isHumanInterp && roleView === '发言人') ? (
        <main className="flex-1 px-6 lg:px-8 py-6 flex flex-col items-center">
          <div className={`w-full space-y-4 ${!isHumanInterp ? 'max-w-5xl' : 'max-w-[520px]'}`}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 px-1">
              <span className="inline-flex items-center gap-1.5">
                {roleView === '发言人' ? (
                  <Mic className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                ) : (
                  <Headphones className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                )}
                {!isHumanInterp
                  ? roleView === '发言人'
                    ? '当前视角：受邀发言人全屏大屏字幕视图（可底部直接开麦/输入发言）'
                    : '当前视角：受邀听众全屏大屏字幕视图（可自由切换输出语言）'
                  : t.workbench.loggedInListenerHint}
              </span>
              <button
                type="button"
                onClick={() => setRoleView('主持人')}
                className="text-xs font-medium text-[#2563EB] hover:underline shrink-0"
              >
                返回控场台
              </button>
            </div>
            <AudienceExperienceView
              rooms={[room]}
              selectedRoomId={room.id}
              onSelectRoom={onSelectRoom}
              onUpdateRoom={onUpdateRoom}
              onRecordAudit={onRecordAudit}
              embeddedPreview
              previewAsSpeaker={roleView === '发言人'}
            />
          </div>
        </main>
      ) : (
        <main className="flex-1 px-6 lg:px-8 py-6 max-w-[1180px] mx-auto w-full flex flex-col gap-5">
          {/* Unified Room Header & Adaptive Action Bar */}
          <div className="space-y-3">
            {/* Top Row: Room Title & Metadata on Left, Primary Meeting Lifecycle Controls on Right */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">
                    {room.name}
                  </h1>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      isLive
                        ? 'text-emerald-700'
                        : isPaused
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    · {statusName(room.status)}
                  </span>
                  {isHumanInterp && (
                    <span className="text-xs font-medium text-[#2563EB] whitespace-nowrap">
                      · 含人工同传
                    </span>
                  )}
                </div>

                {/* Clean Zero-Pill Metadata Row */}
                <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap tabular-nums">
                  <span className="font-medium text-slate-700">
                    {roomLangMode === 'bilingual'
                      ? `双语言互转：${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
                      : roomLangMode === 'multilingual'
                      ? `多语言(${multiInputLangs
                          .map((c) => getCatalogLangLabel(c, locale))
                          .join('/')}) · 输出由听众决定`
                      : `${getCatalogLangLabel(fixedSrcLang, locale)} → ${getCatalogLangLabel(
                          selectedSubtitleLang === '__mutual__' ? room.targetLang : selectedSubtitleLang,
                          locale
                        )}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{room.activeAudienceCount} 人在线</span>
                  {(isHumanInterp || isRemoteSpeakerActive) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        发言人：
                        {activeSpeaker?.name ||
                          (seatedSpeakers.length > 0
                            ? seatedSpeakers.map((s) => s.name).join('、')
                            : '未设置（仅广播译音）')}
                      </span>
                    </>
                  )}
                  {room.viewerPassword && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-700 inline-flex items-center gap-1 whitespace-nowrap">
                        <Lock className="w-3 h-3 text-slate-400" />
                        已启用密码访问
                      </span>
                    </>
                  )}
                  {isHumanInterp && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-700 whitespace-nowrap">
                        译员：{activeInterpreter?.name || '待指派'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Primary Lifecycle Controls Pinned Top-Right */}
              <div className="flex items-center gap-2 shrink-0">
                {roleView !== '主持人' ? (
                  <div className="flex items-center gap-2">
                    <span className="h-9 px-3 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap">
                      {roleView === '主译员'
                        ? '当前视角：主译员（译音广播与校对）'
                        : roleView === '替补译员'
                        ? '当前视角：替补译员（监听待命）'
                        : '当前视角：发言人'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRoleView('主持人')}
                      className="h-9 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100/80 rounded-lg whitespace-nowrap"
                    >
                      切回主持人
                    </button>
                  </div>
                ) : !isEnded ? (
                  room.status === '收尾中' ? (
                    <button
                      type="button"
                      disabled
                      className="h-9 px-4 text-xs font-medium text-slate-500 bg-slate-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-not-allowed"
                    >
                      等待数据归档...
                    </button>
                  ) : (
                    <>
                      {room.status === '待开始' && (
                        <button
                          type="button"
                          onClick={handleCopyInvite}
                          className="h-9 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {copiedCode ? '已复制链接' : '邀请听众'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleStartOrResume}
                        className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {isLive ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            {isHumanInterp ? '应急暂停' : '暂停会议'}
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            {isPaused ? '恢复会议' : '开始会议'}
                          </>
                        )}
                      </button>
                      {(isLive || isPaused) && (
                        <button
                          type="button"
                          onClick={() => setShowEndConfirmModal(true)}
                          className="h-9 px-3 text-xs font-medium text-rose-700 bg-rose-50/70 hover:bg-rose-100 border border-rose-200/80 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          结束会议
                        </button>
                      )}
                    </>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={onGoToArchive}
                    className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {t.workbench.goToArchive}
                  </button>
                )}
              </div>
            </div>

            {/* Active interpretation timer, low-balance alert & post-session summary (no permanent billing strip) */}
            {(activeInterpSec > 0 || (interpWarnLevel && dismissedWarnLevel !== interpWarnLevel) || interpSummary) && (
            <div className="space-y-1.5 pt-1">
              {activeInterpSec > 0 && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-medium text-emerald-700 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  本次同传已开启 {Math.floor(activeInterpSec / 60)}:{String(activeInterpSec % 60).padStart(2, '0')}
                </div>
              )}

              {interpWarnLevel && dismissedWarnLevel !== interpWarnLevel && (
                <div
                  className={`px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
                    interpWarnLevel <= 5
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <span>
                    提醒：预计剩余同传时长不足 <strong>{interpWarnLevel} 分钟</strong>（不中断会议），可立即充值继续使用。
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowRechargeModal(true)}
                      className="h-6 px-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold"
                    >
                      立即充值
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissedWarnLevel(interpWarnLevel)}
                      className="text-[11px] opacity-70 hover:opacity-100"
                    >
                      关闭
                    </button>
                  </div>
                </div>
              )}

              {interpSummary && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    {interpSummary.reason
                      ? interpSummary.reason
                      : `同传已结束（${interpSummary.roomName}）· 实际开启 ${Math.floor(interpSummary.durationSec / 60)}分${interpSummary.durationSec % 60}秒`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInterpSummary(null)}
                    className="text-[11px] text-emerald-700 hover:underline shrink-0"
                  >
                    知道了
                  </button>
                </div>
              )}
            </div>
            )}

            {/* Second Row: Streamlined Role-Scoped Action Toolbar + Non-Squeezing Remote Speaker Queue on Right */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
              {roleView === '主持人' && (
                <button
                  type="button"
                  onClick={() => {
                    setRoleNotice(null);
                    setShowSeatsModal(true);
                  }}
                  className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5" />
                  成员管理 ({room.members.length})
                </button>
              )}

              {/* Subtitle Display & Projection Dropdown */}
              <div className="relative" ref={displayMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowDisplayMenu((v) => !v)}
                  className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Monitor className="w-3.5 h-3.5 text-[#2563EB]" />
                  字幕展示
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
                {showDisplayMenu && (
                  <div className="absolute left-0 sm:right-0 sm:left-auto mt-1.5 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDisplayMenu(false);
                        setShowProjectionOverlay(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#2563EB]" />
                      全屏大屏投屏
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFloatingCaption((v) => !v);
                        setShowDisplayMenu(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <PictureInPicture2 className="w-3.5 h-3.5 text-slate-500" />
                      {showFloatingCaption ? '关闭右下角浮窗' : '开启右下角浮窗'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDisplayMenu(false);
                        setShowProjectionOverlay(true);
                        setShowProjectionSettings(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                      投屏字号与二维码设置
                    </button>
                  </div>
                )}
              </div>

              {roleView === '主持人' && (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  会议设置
                </button>
              )}

              {/* Overflow menu (Host Only) */}
              {roleView === '主持人' && (
                <div className="relative" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowMoreMenu((v) => !v)}
                    aria-label={t.workbench.moreControls}
                    className="h-8 px-2.5 text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {showMoreMenu && (
                    <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 z-30 text-xs">
                      <label
                        className={`w-full px-3.5 py-2 flex items-center justify-between ${
                          room.status !== '待开始'
                            ? 'text-slate-400 cursor-not-allowed bg-slate-50/50'
                            : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                        }`}
                        title={
                          room.status !== '待开始'
                            ? '会议开始后不可修改人工同传开关'
                            : '待开始阶段可切换纯 AI 字幕或人工同传模式'
                        }
                      >
                        <div>
                          <div className="font-medium inline-flex items-center gap-1.5">
                            <span>开启人工同传声道</span>
                            {room.status !== '待开始' && (
                              <Lock className="w-3 h-3 text-slate-400" />
                            )}
                          </div>
                          {room.status !== '待开始' && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              会议开始后已锁定模式
                            </div>
                          )}
                        </div>
                        <input
                          type="checkbox"
                          disabled={room.status !== '待开始'}
                          checked={isHumanInterp}
                          onChange={(e) => {
                            if (room.status !== '待开始') return;
                            const next = e.target.checked;
                            onUpdateRoom(room.id, (prev) => ({
                              ...prev,
                              humanInterpretationEnabled: next,
                              audienceCaptionsEnabled: next ? prev.audienceCaptionsEnabled : true,
                            }));
                            setShowMoreMenu(false);
                            showToast(next ? '已开启人工同传控制项' : '已切回纯 AI 字幕模式');
                          }}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 disabled:opacity-50"
                        />
                      </label>

                      {isHumanInterp && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setShowPreflightPanel((v) => !v);
                              setShowMoreMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                          >
                            <span className="inline-flex items-center gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                              {t.workbench.preflightBtn}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {showPreflightPanel ? '收起' : '展开'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              handleToggleAudienceCaptions();
                              setShowMoreMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                          >
                            <span>{t.workbench.audienceCaptions}</span>
                            <span
                              className={`text-[11px] font-medium ${
                                room.audienceCaptionsEnabled ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {room.audienceCaptionsEnabled ? '已开启' : '已关闭'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onUpdateRoom(room.id, (prev) => ({
                                ...prev,
                                postMeetingCaptionsAllowed: !prev.postMeetingCaptionsAllowed,
                              }));
                              setShowMoreMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                          >
                            <span>会后允许回看字幕</span>
                            <span
                              className={`text-[11px] font-medium ${
                                room.postMeetingCaptionsAllowed ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {room.postMeetingCaptionsAllowed ? '已开启' : '默认关闭'}
                            </span>
                          </button>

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
                        </>
                      )}

                      <div className="my-1 border-t border-slate-100" />

                      <label className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer">
                        <span>AI 实时字幕辅助</span>
                        <input
                          type="checkbox"
                          checked={room.aiEnabled}
                          onChange={(e) =>
                            onUpdateRoom(room.id, (prev) => ({
                              ...prev,
                              aiEnabled: e.target.checked,
                            }))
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
                        {room.aiFaultSimulated
                          ? t.workbench.aiFaultSimOn
                          : t.workbench.aiFaultSimOff}
                      </button>

                      {!isHumanInterp && (
                        <>
                          <div className="my-1 border-t border-slate-100" />
                          <div className="px-3.5 py-1 text-[11px] font-medium text-slate-400">
                            预览其他视角
                          </div>
                          <div className="px-3 pb-1.5 flex items-center gap-1">
                            {(['主持人', '发言人', '听众'] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => {
                                  if (r === '听众' && isVoiceListening) {
                                    voiceShouldContinueRef.current = false;
                                    recognitionRef.current?.stop();
                                    setIsVoiceListening(false);
                                    setInterimSpeech('');
                                  }
                                  setRoleView(r);
                                  setShowMoreMenu(false);
                                }}
                                className={`flex-1 py-1 rounded text-[11px] font-medium ${
                                  roleView === r
                                    ? 'bg-[#EEF4FF] text-[#2563EB]'
                                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
              </div>

              {/* Right-aligned Remote Speaker Queue & Active Speaker Control (0px vertical squeeze) */}
              {roleView === '主持人' && (pendingSpeakerRequests.length > 0 || isRemoteSpeakerActive) && (
                <div className="relative flex items-center gap-2 ml-auto" ref={requestsMenuRef}>
                  {pendingSpeakerRequests.length === 1 && !isRemoteSpeakerActive ? (
                    <div className="h-8 px-2.5 bg-[#EEF4FF] border border-blue-200/90 rounded-lg inline-flex items-center gap-2 text-xs">
                      <Hand className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span className="text-slate-700 whitespace-nowrap">
                        <strong className="font-semibold text-slate-900">
                          {pendingSpeakerRequests[0].requesterName}
                        </strong>{' '}
                        申请发言
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApproveSpeakerRequest(pendingSpeakerRequests[0])}
                        className="h-6 px-2 text-[11px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded whitespace-nowrap"
                      >
                        批准
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectSpeakerRequest(pendingSpeakerRequests[0].id)}
                        className="h-6 px-2 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded whitespace-nowrap"
                      >
                        拒绝
                      </button>
                    </div>
                  ) : isRemoteSpeakerActive && pendingSpeakerRequests.length === 0 ? (
                    <div className="h-8 px-2.5 bg-emerald-50 border border-emerald-200/90 rounded-lg inline-flex items-center gap-2 text-xs">
                      <Mic className="w-3.5 h-3.5 text-emerald-600 animate-pulse shrink-0" />
                      <span className="text-emerald-950 font-medium whitespace-nowrap">
                        {room.status === '待开始' ? '调试发言：' : '远程发言：'}
                        {activeRemoteSpeakerMember?.name || activeApprovedRequest?.requesterName}
                      </span>
                      {activeRemoteSpeakerMember && !activeRemoteSpeakerMember.online && (
                        <span className="text-amber-700 font-medium whitespace-nowrap">
                          (已断连)
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleEndCurrentSpeaker}
                        className="h-6 px-2 text-[11px] font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded whitespace-nowrap"
                      >
                        结束发言
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowRequestsPopover((v) => !v)}
                        className={`h-8 px-3 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 whitespace-nowrap ${
                          pendingSpeakerRequests.length > 0
                            ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB] hover:bg-blue-100/70'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/70'
                        }`}
                      >
                        <Hand className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          发言调度
                          {pendingSpeakerRequests.length > 0
                            ? ` · 待批 ${pendingSpeakerRequests.length}`
                            : ''}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            showRequestsPopover ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {showRequestsPopover && (
                        <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 bg-white rounded-xl border border-slate-200 shadow-lg p-3.5 z-30 space-y-3">
                          {isRemoteSpeakerActive && (
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Mic className="w-3.5 h-3.5 text-emerald-600 animate-pulse shrink-0" />
                                <span className="font-semibold text-slate-900 truncate">
                                  当前：{activeRemoteSpeakerMember?.name || activeApprovedRequest?.requesterName}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  handleEndCurrentSpeaker();
                                  if (pendingSpeakerRequests.length === 0) setShowRequestsPopover(false);
                                }}
                                className="h-7 px-2.5 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-md whitespace-nowrap shrink-0"
                              >
                                结束发言
                              </button>
                            </div>
                          )}

                          {pendingSpeakerRequests.length > 0 && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                                <span>远程发言申请队列（{pendingSpeakerRequests.length}）</span>
                              </div>
                              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                                {pendingSpeakerRequests.map((req) => (
                                  <div
                                    key={req.id}
                                    className="py-2 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-medium text-slate-900 truncate">
                                        {req.requesterName}
                                      </div>
                                      <div className="text-[11px] text-slate-400 font-mono">
                                        {req.requestedAt} · {req.network}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          handleApproveSpeakerRequest(req);
                                          if (pendingSpeakerRequests.length <= 1) {
                                            setShowRequestsPopover(false);
                                          }
                                        }}
                                        className="h-7 px-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md"
                                      >
                                        批准
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          handleRejectSpeakerRequest(req.id);
                                          if (pendingSpeakerRequests.length <= 1 && !isRemoteSpeakerActive) {
                                            setShowRequestsPopover(false);
                                          }
                                        }}
                                        className="h-7 px-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md"
                                      >
                                        拒绝
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Interpreter Booth Strip (when viewing as 主译员 or 替补译员) */}
          {(roleView === '主译员' || roleView === '替补译员') && (
            <section className="bg-white rounded-xl border border-blue-200/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isEnded || roleView === '替补译员'}
                  onClick={() => {
                    const next = !interpreterBroadcasting;
                    setInterpreterBroadcasting(next);
                    setInterpreterMicOn(next);
                    if (next) {
                      audioEngine.playTestTone('interpreter', 0.16);
                      showToast('译员麦克风已开麦，正在向全体听众广播译音');
                    } else {
                      audioEngine.stopAllTones();
                      showToast('译员麦克风已静音，暂停广播译音');
                    }
                  }}
                  className={`h-9 px-4 text-xs font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                    roleView === '替补译员'
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : interpreterBroadcasting
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                  }`}
                >
                  {interpreterBroadcasting && roleView === '主译员' ? (
                    <>
                      <Mic className="w-3.5 h-3.5 animate-pulse" />
                      译音广播中 · 点击闭麦
                    </>
                  ) : roleView === '替补译员' ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      仅主译员可广播（待命中）
                    </>
                  ) : (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      麦克风已静音 · 点击广播译音
                    </>
                  )}
                </button>

                <div className="text-xs text-slate-600 flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    在线听众：<strong className="text-slate-900 tabular-nums">{room.activeAudienceCount}</strong> 人
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 whitespace-nowrap">原声输入音源</span>
                <select
                  aria-label="原声输入音源"
                  value={interpreterInputDevice}
                  onChange={(e) => {
                    setInterpreterInputDevice(e.target.value);
                    const devName =
                      availableInputDevices.find((d) => d.id === e.target.value)?.label || '默认输入';
                    showToast(`已切换原声获取音源：${devName}`);
                  }}
                  className="h-8 px-2.5 max-w-[230px] text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                >
                  {availableInputDevices.map((dev) => (
                    <option key={dev.id} value={dev.id}>
                      {dev.label}
                    </option>
                  ))}
                </select>
              </div>
            </section>
          )}

          {/* Collapsible Preflight Checklist (only when Human Interp enabled & toggled open) */}
          {isHumanInterp && showPreflightPanel && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {t.workbench.preflightTitle}
                  </h2>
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
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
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

          {/* Primary Focal Workspace: Live Bilingual Subtitles */}
          <section className="relative flex-1 bg-white rounded-xl border border-slate-200/90 flex flex-col overflow-hidden min-h-[480px]">
            {/* Top Sub-Toolbar: 双语对照 / 原文 / 译文 + 字幕语言 + 跟随最新 */}
            <div className="px-5 py-3 border-b border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-lg">
                {(
                  [
                    { id: 'bilingual', label: '双语对照' },
                    { id: 'source', label: '原文' },
                    { id: 'target', label: '译文' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCaptionMode(tab.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      captionMode === tab.id
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">
                    {roomLangMode === 'multilingual' ? '工作台预览字幕' : '字幕语言'}
                  </span>
                  <select
                    aria-label="字幕语言"
                    value={selectedSubtitleLang}
                    onChange={(e) => handleSwitchSubtitleLang(e.target.value)}
                    className="h-8 px-2.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                  >
                    {roomLangMode === 'bilingual' && (
                      <option value="__mutual__">
                        自动互转（{getCatalogLangLabel(bilingualA, locale)} ↔{' '}
                        {getCatalogLangLabel(bilingualB, locale)}）
                      </option>
                    )}
                    {subtitleLangs.map((code) => (
                      <option key={code} value={code}>
                        {getCatalogLangLabel(code, locale)}
                      </option>
                    ))}
                  </select>
                  {translatingLangSwitch && (
                    <span className="text-[11px] text-[#2563EB] inline-flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      切换语种翻译中
                    </span>
                  )}
                </div>

                <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={followLatest}
                    onChange={(e) => setFollowLatest(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB]"
                  />
                  <span>跟随最新</span>
                </label>
              </div>
            </div>

            {/* Column Header */}
            <div
              className={`grid ${
                captionMode === 'bilingual' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
              } bg-slate-50/70 border-b border-slate-200/80 text-xs font-medium text-slate-600`}
            >
              {captionMode !== 'target' && (
                <div
                  className={`px-5 py-2.5 flex items-center justify-between ${
                    captionMode === 'bilingual' ? 'md:border-r border-slate-200/70' : ''
                  }`}
                >
                  <span>
                    {roomLangMode === 'bilingual'
                      ? `原文（${getCatalogLangLabel(bilingualA, locale)} / ${getCatalogLangLabel(
                          bilingualB,
                          locale
                        )} 双向识别）`
                      : roomLangMode === 'multilingual'
                      ? `原文（多语言：${multiInputLangs
                          .map((c) => getCatalogLangLabel(c, locale))
                          .join(' / ')}）`
                      : `原文（${getCatalogLangLabel(fixedSrcLang, locale)}）`}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {activeSpeaker?.name || (!isHumanInterp ? room.creatorName : '发言席')}
                  </span>
                </div>
              )}
              {captionMode !== 'source' && (
                <div className="px-5 py-2.5 flex items-center justify-between">
                  <span>
                    {selectedSubtitleLang === '__mutual__'
                      ? `译文 · 双向互转（${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(
                          bilingualB,
                          locale
                        )}）`
                      : `译文 · ${activeTargetLabel}`}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isHumanInterp
                      ? activeInterpreter?.name || '主译员'
                      : roomLangMode === 'multilingual'
                      ? '听众端自选输出语种'
                      : 'AI 实时字幕'}
                  </span>
                </div>
              )}
            </div>

            {/* Transcript Feed */}
            <div
              ref={transcriptListRef}
              onScroll={handleTranscriptScroll}
              className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[480px]"
            >
              {room.utterances.length === 0 && !(isVoiceListening && interimSpeech) ? (
                <div className="h-80 flex flex-col items-center justify-center text-center px-6 space-y-4">
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-base font-semibold text-slate-900">
                      {isEnded
                        ? '本场会议已结束'
                        : isLive
                        ? '会议已开始，开口即可生成实时字幕'
                        : '准备就绪，一键开始并开口讲话'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {isEnded
                        ? '请前往「会后归档」查看记录与纪要。'
                        : roomLangMode === 'bilingual'
                        ? `当前支持 ${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)} 双向互译，无需额外设置即可发言。`
                        : roomLangMode === 'multilingual'
                        ? `支持 ${multiInputLangs.map((c) => getCatalogLangLabel(c, locale)).join(' / ')} 识别，听众可自由选择字幕语种。`
                        : `说话自动识别 ${getCatalogLangLabel(fixedSrcLang, locale)} 并实时翻译为 ${activeTargetLabel}。`}
                    </p>
                  </div>

                  {!isEnded && (
                    <>
                      <button
                        type="button"
                        onClick={handleQuickStartAndSpeak}
                        className="h-11 px-6 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl inline-flex items-center gap-2 shadow-xs transition-colors"
                      >
                        <Mic className="w-4 h-4" />
                        <span>
                          {isVoiceListening
                            ? '正在收音中，直接讲话即可'
                            : isLive
                            ? '点击开启麦克风讲话'
                            : '开始会议并讲话'}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 pt-1">
                        <button
                          type="button"
                          onClick={() => speechInputRef.current?.focus()}
                          className="hover:text-[#2563EB] transition-colors"
                        >
                          文字输入发言
                        </button>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyInvite}
                          className="hover:text-[#2563EB] transition-colors"
                        >
                          {copiedCode ? '已复制参会链接' : '复制参会链接给听众'}
                        </button>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <button
                          type="button"
                          disabled={isTranslating}
                          onClick={() =>
                            handleSpeakSentence(
                              REHEARSAL_SAMPLE_SENTENCES[0].sourceText,
                              REHEARSAL_SAMPLE_SENTENCES[0].viTranslation
                            )
                          }
                          className="hover:text-[#2563EB] transition-colors disabled:opacity-50"
                        >
                          试讲一句示例
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <>
                  {room.status === '待开始' && (
                    <div className="px-5 py-2.5 bg-amber-50/80 border-b border-amber-200/70 text-[11px] text-amber-800 flex items-center justify-between gap-2">
                      <span>
                        会前调试状态：当前字幕仅用于联调预览，未正式开始会议且不计费。
                      </span>
                      <span className="font-medium shrink-0">测试状态</span>
                    </div>
                  )}
                  {room.utterances.map((utt) => {
                  const isEditing = editingUttId === utt.id;
                  const displayTranslation = getUtteranceDisplayTranslation(
                    utt,
                    selectedSubtitleLang,
                    room.targetLang
                  );
                  const detectedSrcLabel = getCatalogLangLabel(
                    utt.detectedSourceLang || detectUtteranceSourceLang(utt.sourceText, room.sourceLang),
                    locale
                  );

                  return (
                    <div
                      key={utt.id}
                      className={`group grid ${
                        captionMode === 'bilingual' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                      } hover:bg-slate-50/60 transition-colors`}
                    >
                      {/* LEFT COLUMN: Source Only (NO retranslate button here!) */}
                      {captionMode !== 'target' && (
                        <div
                          className={`px-5 py-4 space-y-1.5 ${
                            captionMode === 'bilingual' ? 'md:border-r border-slate-100' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                            <span>{utt.timeLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-slate-500">{utt.speakerRole}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-slate-500">{detectedSrcLabel}</span>
                          </div>
                          <p className="text-[15px] leading-relaxed text-slate-900">
                            {utt.sourceText}
                          </p>
                        </div>
                      )}

                      {/* RIGHT COLUMN: Translation + Edit / Retranslate / Speak */}
                      {captionMode !== 'source' && (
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
                                    : 'text-[#2563EB] font-medium'
                                }
                              >
                                {utt.status === 'confirmed' && '已确认'}
                                {utt.status === 'draft' && '翻译中'}
                                {utt.status === 'retranslating' && '重译中...'}
                                {utt.status === 'failed' && '翻译失败'}
                              </span>
                            </div>

                            {!isEditing && (
                              <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const ttsLang =
                                      selectedSubtitleLang === '__mutual__'
                                        ? utt.targetLang ||
                                          (utt.detectedSourceLang === bilingualA ? bilingualB : bilingualA)
                                        : selectedSubtitleLang;
                                    audioEngine.speakUtterance(
                                      displayTranslation,
                                      (ttsLang === 'en' || ttsLang === 'vi' || ttsLang === 'zh'
                                        ? ttsLang
                                        : 'en') as LangCode,
                                      0.85
                                    );
                                  }}
                                  className="text-slate-400 hover:text-blue-600 transition-colors"
                                  title={t.workbench.speakUtterance}
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                                {roleView !== '替补译员' && (
                                  <>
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
                                      重新翻译
                                    </button>
                                  </>
                                )}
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
                      )}
                    </div>
                  );
                })}
                </>
              )}
              {isVoiceListening && interimSpeech && (
                <div
                  className={`grid ${
                    captionMode === 'bilingual' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                  } bg-[#EEF4FF]/45 border-t border-blue-100/80`}
                >
                  {captionMode !== 'target' && (
                    <div
                      className={`px-5 py-3.5 space-y-1 ${
                        captionMode === 'bilingual' ? 'md:border-r border-blue-100/70' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] font-medium text-[#2563EB]">
                        <Mic className="w-3 h-3 animate-pulse" />
                        <span>
                          正在识别中... · {activeSpeaker?.name || (!isHumanInterp ? room.creatorName : '发言席')}
                        </span>
                      </div>
                      <p className="text-[15px] leading-relaxed text-slate-700/85">
                        {interimSpeech}
                      </p>
                    </div>
                  )}
                  {captionMode !== 'source' && (
                    <div className="px-5 py-3.5 space-y-1">
                      <div className="text-[11px] font-medium text-[#2563EB]">
                        实时翻译同步中...
                      </div>
                      <p className="text-sm text-slate-500 italic">
                        等待句末确认并生成 {activeTargetLabel} 字幕
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {hasNewUnreadCaptions && (
              <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20">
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
                  onClick={() => toggleVoiceDictation()}
                  className="text-[11px] font-medium text-slate-600 hover:text-slate-900 shrink-0"
                >
                  {t.workbench.voiceStop}
                </button>
              </div>
            )}

            {/* Bottom Composer + Optional Human Interp Status Strip */}
            <div className="p-4 bg-slate-50/60 border-t border-slate-200/80 space-y-2.5">
              {roleView === '替补译员' ? (
                <div className="h-10 px-3.5 rounded-lg bg-white border border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    当前为替补译员监听待命视角，仅查看实时原文与译文，等待主译员交接后开启广播与校对。
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSpeakSentence(speechInput);
                  }}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <button
                    type="button"
                    disabled={isEnded}
                    onClick={() => toggleVoiceDictation()}
                    title={isVoiceListening ? t.workbench.voiceStop : t.workbench.voiceDictate}
                    className={`h-10 px-3.5 shrink-0 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isVoiceListening
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : currentMicOn
                        ? 'bg-white border-slate-200 text-slate-800 hover:bg-[#EEF4FF] hover:border-blue-200 hover:text-[#2563EB]'
                        : 'bg-rose-50 border-rose-200 text-rose-600'
                    }`}
                  >
                    {isVoiceListening ? (
                      <>
                        <Mic className="w-4 h-4 animate-pulse" />
                        <span>停止说话</span>
                      </>
                    ) : currentMicOn ? (
                      <>
                        <Mic className="w-4 h-4 text-[#2563EB]" />
                        <span>点击说话</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="w-4 h-4" />
                        <span>点击开麦</span>
                      </>
                    )}
                  </button>

                  {roomLangMode !== 'fixed' && (() => {
                    const spokenChoices =
                      roomLangMode === 'bilingual' ? [bilingualA, bilingualB] : multiInputLangs;
                    if (spokenChoices.length <= 4) {
                      return (
                        <div
                          className="inline-flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-lg shrink-0 h-10"
                          role="group"
                          aria-label="切换发言语种"
                        >
                          {spokenChoices.map((code) => {
                            const active = voiceSpeechLang === code;
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => {
                                  setVoiceSpeechLang(code);
                                  if (isVoiceListening) {
                                    toggleVoiceDictation(code);
                                  }
                                }}
                                className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                  active
                                    ? 'bg-[#EEF4FF] text-[#2563EB]'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                说{getCatalogLangLabel(code, locale)}
                              </button>
                            );
                          })}
                        </div>
                      );
                    }
                    return (
                      <select
                        aria-label="麦克风识别语种"
                        value={voiceSpeechLang}
                        onChange={(e) => {
                          const nextLang = e.target.value;
                          setVoiceSpeechLang(nextLang);
                          if (isVoiceListening) {
                            toggleVoiceDictation(nextLang);
                          }
                        }}
                        className="h-10 px-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-600 shrink-0 cursor-pointer"
                        title="当前语音识别输入语种"
                      >
                        {spokenChoices.map((code) => (
                          <option key={code} value={code}>
                            说 {getCatalogLangLabel(code, locale)}
                          </option>
                        ))}
                      </select>
                    );
                  })()}

                  <input
                    ref={speechInputRef}
                    type="text"
                    disabled={isEnded || isTranslating}
                    value={speechInput}
                    onChange={(e) => setSpeechInput(e.target.value)}
                    placeholder={
                      isEnded
                        ? '当前会议已结束，请前往会后归档查看记录'
                        : roomLangMode === 'bilingual'
                        ? `输入或讲话（${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(
                            bilingualB,
                            locale
                          )} 自动互转）...`
                        : roomLangMode === 'multilingual'
                        ? `输入或讲话（支持 ${multiInputLangs
                            .map((c) => getCatalogLangLabel(c, locale))
                            .join(' / ')} 自动识别）...`
                        : `输入或讲 ${getCatalogLangLabel(fixedSrcLang, locale)}，自动翻译为 ${activeTargetLabel}...`
                    }
                    className="flex-1 min-w-[180px] h-10 px-3.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:bg-slate-100"
                  />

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
                        发送翻译
                      </>
                    )}
                  </button>
                </form>
              )}

              {isHumanInterp && (
                <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Headphones className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>
                      人工同传通道：{activeInterpreter?.name || '待指派'} ·{' '}
                      {room.interpreterBroadcastPaused ? (
                        <span className="text-amber-700 font-medium">译音广播已暂停</span>
                      ) : (
                        room.speechLineName
                      )}{' '}
                      ·{' '}
                      {room.recordingEnabled
                        ? '原声/译音双轨独立录制已开启'
                        : '仅实时广播与字幕（无默认录音）'}
                    </span>
                  </div>
                  {roleView === '主持人' && (
                    <div className="flex items-center gap-3">
                      {room.status !== '已结束' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRoom(room.id, (prev) => ({
                              ...prev,
                              interpreterBroadcastPaused: !prev.interpreterBroadcastPaused,
                            }))
                          }
                          className={`font-medium hover:underline ${
                            room.interpreterBroadcastPaused ? 'text-amber-700' : 'text-slate-600'
                          }`}
                          title="仅停止或恢复人工译音广播，不影响发言人原声与 AI 字幕"
                        >
                          {room.interpreterBroadcastPaused ? '恢复译员广播' : '暂停译员广播'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowHandoverModal(true)}
                        className="text-[#2563EB] hover:underline font-medium"
                      >
                        切换/交接译员
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Toast */}
          {toastMsg && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-lg">
              {toastMsg}
            </div>
          )}

          {/* Floating Bottom-Right Preview Window */}
          {showFloatingCaption && (
            <div className="fixed bottom-6 right-6 z-40 w-[380px] max-w-[calc(100vw-2rem)] bg-slate-900/95 text-white rounded-xl border border-slate-700 shadow-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  实时字幕浮窗 · {activeTargetLabel}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFloatingCaption(false);
                      setShowProjectionOverlay(true);
                    }}
                    className="text-blue-400 hover:text-blue-300"
                  >
                    全屏投屏
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFloatingCaption(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    关闭
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                {room.utterances.slice(-2).map((u) => (
                  <div key={u.id} className="text-xs leading-relaxed">
                    <div className="text-slate-300">{u.sourceText}</div>
                    <div className="text-white font-medium">
                      {getUtteranceDisplayTranslation(u, selectedSubtitleLang, room.targetLang)}
                    </div>
                  </div>
                ))}
                {room.utterances.length === 0 && (
                  <p className="text-xs text-slate-400">{t.workbench.waitingCaptions}</p>
                )}
              </div>
            </div>
          )}

          {/* FULL-SCREEN SUBTITLE PROJECTION OVERLAY */}
          {showProjectionOverlay && (
            <div
              ref={projectionContainerRef}
              style={{
                colorScheme: projectionSettings.theme === 'dark' ? 'dark' : 'light',
              }}
              className={`fixed inset-0 z-50 flex flex-col overflow-hidden ${
                projectionSettings.theme === 'dark'
                  ? 'bg-[#0B0F17] text-white'
                  : 'bg-white text-slate-950'
              }`}
              onMouseMove={(e) => {
                revealProjectionControls();
                if (!qrDragStateRef.current.dragging) return;
                const dx = e.clientX - qrDragStateRef.current.startX;
                const dy = e.clientY - qrDragStateRef.current.startY;
                setProjectionSettings((prev) => ({
                  ...prev,
                  qrOffset: {
                    x: qrDragStateRef.current.origX + dx,
                    y: qrDragStateRef.current.origY + dy,
                  },
                }));
              }}
              onTouchStart={() => revealProjectionControls()}
              onMouseUp={() => {
                qrDragStateRef.current.dragging = false;
              }}
              onMouseLeave={() => {
                qrDragStateRef.current.dragging = false;
              }}
            >
              {/* Soft Top-Edge Fade (prevents harsh clipping without taking header height) */}
              <div
                className={`pointer-events-none fixed top-0 left-0 right-0 h-14 z-10 bg-gradient-to-b to-transparent ${
                  projectionSettings.theme === 'dark' ? 'from-[#0B0F17]' : 'from-white'
                }`}
              />

              {/* Auto-Hiding Floating Top-Right Toolbar (no permanent navbar) */}
              <div
                onMouseEnter={() => {
                  if (projectionIdleTimerRef.current) {
                    window.clearTimeout(projectionIdleTimerRef.current);
                  }
                  setProjectionControlsVisible(true);
                }}
                onMouseLeave={() => revealProjectionControls()}
                className={`fixed top-4 right-5 z-30 flex items-center gap-0.5 p-1 rounded-lg border text-xs backdrop-blur-md shadow-xl transition-opacity duration-300 ${
                  projectionControlsVisible || showProjectionSettings
                    ? 'opacity-100'
                    : 'opacity-0 pointer-events-none'
                } ${
                  projectionSettings.theme === 'dark'
                    ? 'bg-slate-900/75 border-white/10 text-slate-100'
                    : 'bg-white/85 border-slate-200/90 text-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setShowProjectionSettings((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                    showProjectionSettings
                      ? projectionSettings.theme === 'dark'
                        ? 'bg-white/20'
                        : 'bg-slate-200/80'
                      : projectionSettings.theme === 'dark'
                      ? 'hover:bg-white/10'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  展示设置
                </button>
                <button
                  type="button"
                  onClick={() => setProjectionPaused((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                    projectionSettings.theme === 'dark'
                      ? 'hover:bg-white/10'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  {projectionPaused ? '继续滚动' : '暂停滚动'}
                </button>
                <button
                  type="button"
                  onClick={toggleBrowserFullscreen}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors inline-flex items-center gap-1 ${
                    projectionSettings.theme === 'dark'
                      ? 'hover:bg-white/10'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  {isBrowserFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      退出全屏
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      全屏展示
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (document.fullscreenElement) {
                      document.exitFullscreen().catch(() => {});
                    }
                    setShowProjectionOverlay(false);
                    setShowProjectionSettings(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                    projectionSettings.theme === 'dark'
                      ? 'text-rose-300 hover:bg-rose-500/20'
                      : 'text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  退出投屏
                </button>
              </div>

              {/* Display Settings Popover */}
              {showProjectionSettings && (
                <div className="fixed top-14 right-5 z-30 w-72 rounded-xl border border-white/15 bg-slate-900/95 text-white shadow-2xl p-4 space-y-4 text-xs backdrop-blur-md">
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/10 rounded-lg">
                    <button
                      type="button"
                      onClick={() =>
                        setProjectionSettings((p) => ({ ...p, theme: 'dark' }))
                      }
                      className={`py-1.5 rounded-md font-medium ${
                        projectionSettings.theme === 'dark'
                          ? 'bg-white text-slate-900'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      黑底白字
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setProjectionSettings((p) => ({ ...p, theme: 'light' }))
                      }
                      className={`py-1.5 rounded-md font-medium ${
                        projectionSettings.theme === 'light'
                          ? 'bg-white text-slate-900'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      白底黑字
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-slate-300 tabular-nums">
                        <span>译文字号</span>
                        <span>{projectionSettings.targetFontSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={76}
                        value={projectionSettings.targetFontSize}
                        onChange={(e) =>
                          setProjectionSettings((p) => ({
                            ...p,
                            targetFontSize: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#2563EB]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-slate-300 tabular-nums">
                        <span>原文字号</span>
                        <span>{projectionSettings.sourceFontSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={16}
                        max={42}
                        value={projectionSettings.sourceFontSize}
                        onChange={(e) =>
                          setProjectionSettings((p) => ({
                            ...p,
                            sourceFontSize: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#2563EB]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-slate-300 tabular-nums">
                        <span>字体粗细</span>
                        <span>{projectionSettings.fontWeight}</span>
                      </div>
                      <input
                        type="range"
                        min={400}
                        max={700}
                        step={100}
                        value={projectionSettings.fontWeight}
                        onChange={(e) =>
                          setProjectionSettings((p) => ({
                            ...p,
                            fontWeight: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#2563EB]"
                      />
                    </label>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-white/10">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>显示底部原文条</span>
                      <input
                        type="checkbox"
                        checked={projectionSettings.showSource}
                        onChange={(e) =>
                          setProjectionSettings((p) => ({
                            ...p,
                            showSource: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>显示观看二维码</span>
                      <input
                        type="checkbox"
                        checked={projectionSettings.showQrCard}
                        onChange={(e) =>
                          setProjectionSettings((p) => ({
                            ...p,
                            showQrCard: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>显示实时草稿译文</span>
                      <input
                        type="checkbox"
                        checked={projectionSettings.showDraftTranslation}
                        onChange={(e) =>
                          setProjectionSettings((p) => ({
                            ...p,
                            showDraftTranslation: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-[#2563EB]"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setProjectionSettings((p) => ({
                        ...p,
                        showQrCard: true,
                        qrOffset: { x: 0, y: 0 },
                      }))
                    }
                    className="w-full h-8 rounded-lg border border-white/20 hover:bg-white/10 text-slate-200 font-medium"
                  >
                    重置二维码位置
                  </button>
                </div>
              )}

              {/* Full-Width Scrollable Stage with Centered Max-Width Caption Stream */}
              <div
                ref={projectionScrollRef}
                className="flex-1 w-full overflow-y-auto projection-scroll"
              >
                {(() => {
                  const projectionItems = room.utterances.filter(
                    (u) => projectionSettings.showDraftTranslation || u.status === 'confirmed'
                  );
                  return (
                    <div
                      className={`min-h-full max-w-6xl w-full mx-auto px-8 sm:px-16 pt-14 flex flex-col justify-end space-y-6 ${
                        projectionSettings.showQrCard ? 'pb-12 sm:pr-44' : 'pb-10'
                      }`}
                    >
                      {projectionItems.length === 0 ? (
                        <div className="my-auto text-center space-y-3 py-12">
                          <div className="text-2xl sm:text-3xl font-medium opacity-60">
                            等待实时发言字幕...
                          </div>
                          <p className="text-sm opacity-45">
                            发言内容与实时翻译将在大屏中央自动滚动展示
                          </p>
                        </div>
                      ) : (
                        projectionItems.map((u, idx) => {
                          const txt = getUtteranceDisplayTranslation(
                            u,
                            selectedSubtitleLang,
                            room.targetLang
                          );
                          const isLatest = idx === projectionItems.length - 1;
                          const isError =
                            u.status === 'failed' ||
                            txt.includes('任务失败') ||
                            txt.includes('翻译失败');
                          return (
                            <div
                              key={u.id}
                              style={{
                                fontSize: `${projectionSettings.targetFontSize}px`,
                                fontWeight: projectionSettings.fontWeight,
                              }}
                              className={`leading-snug tracking-tight transition-opacity ${
                                isError
                                  ? projectionSettings.theme === 'dark'
                                    ? 'text-amber-300/75'
                                    : 'text-amber-700/80'
                                  : isLatest
                                  ? 'opacity-100'
                                  : 'opacity-50'
                              }`}
                            >
                              {txt || u.sourceText}
                            </div>
                          );
                        })
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Bottom Live Source Strip (respects QR card clearance) */}
              {projectionSettings.showSource && (
                <div
                  className={`border-t shrink-0 ${
                    projectionSettings.theme === 'dark'
                      ? 'border-white/[0.06] text-slate-300 bg-white/[0.02]'
                      : 'border-slate-200/80 text-slate-600 bg-slate-50/70'
                  }`}
                >
                  <div
                    className={`max-w-6xl mx-auto px-8 sm:px-16 py-4 truncate ${
                      projectionSettings.showQrCard ? 'sm:pr-48' : ''
                    }`}
                    style={{ fontSize: `${projectionSettings.sourceFontSize}px` }}
                  >
                    {latestUtt?.sourceText || '原文识别准备就绪'}
                  </div>
                </div>
              )}

              {/* Draggable Bottom-Right Audience QR Code Card */}
              {projectionSettings.showQrCard && (
                <div
                  style={{
                    transform: `translate(${projectionSettings.qrOffset.x}px, ${projectionSettings.qrOffset.y}px)`,
                  }}
                  onMouseDown={(e) => {
                    qrDragStateRef.current = {
                      dragging: true,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: projectionSettings.qrOffset.x,
                      origY: projectionSettings.qrOffset.y,
                    };
                  }}
                  className="fixed bottom-5 right-6 z-20 bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl p-3 cursor-move select-none flex flex-col items-center gap-1.5"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setProjectionSettings((p) => ({ ...p, showQrCard: false }));
                    }}
                    className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-500 hover:text-slate-900"
                    aria-label="隐藏二维码"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <QrCodeDisplay
                    value={buildRoomJoinUrl(room.inviteCode, room.id)}
                    size={120}
                  />
                  <span className="text-[11px] font-medium text-slate-600">
                    扫码观看实时翻译
                  </span>
                </div>
              )}
            </div>
          )}

          {/* MEETING SETTINGS MODAL (Consolidated Edit + Access Password + Entry Control) */}
          {showEditModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                  <h3 className="text-base font-semibold text-slate-900">会议设置</h3>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveEditModal} className="flex-1 overflow-y-auto flex flex-col">
                  <div className="p-6 space-y-5 flex-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        会议名称
                      </label>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        备注（选填）
                      </label>
                      <textarea
                        rows={2}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    {!editHumanInterp && (
                      <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">翻译语言模式</span>
                          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-[11px] flex-wrap">
                            {(
                              [
                                { id: 'transcribe-only', label: '仅转写' },
                                { id: 'fixed', label: '固定语言翻译' },
                                { id: 'bilingual', label: '双语言互转' },
                                { id: 'multilingual', label: '多语言翻译' },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setEditLangMode(tab.id)}
                                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                                  editLangMode === tab.id
                                    ? 'bg-white text-[#2563EB] shadow-xs'
                                    : 'text-slate-600'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {editLangMode === 'transcribe-only' && (
                          <div className="space-y-2">
                            <div className="max-w-xs">
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                发言识别语言
                              </label>
                              <select
                                value={editFixedInputLang}
                                onChange={(e) => setEditFixedInputLang(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                              >
                                {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                                  <option key={lang.code} value={lang.code}>
                                    {getCatalogLangLabel(lang.code, locale)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              仅识别并保留原文转写，不生成译文字幕与 AI 语音播报。已生成的历史原文和译文不会被清除。
                            </p>
                          </div>
                        )}

                        {editLangMode === 'fixed' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                会议语言（输入）
                              </label>
                              <select
                                value={editFixedInputLang}
                                onChange={(e) => setEditFixedInputLang(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                              >
                                {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                                  <option key={lang.code} value={lang.code}>
                                    {getCatalogLangLabel(lang.code, locale)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                输出语言（字幕）
                              </label>
                              <select
                                value={editDefaultSubLang}
                                onChange={(e) => setEditDefaultSubLang(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                              >
                                {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                                  <option key={lang.code} value={lang.code}>
                                    {getCatalogLangLabel(lang.code, locale)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}

                        {editLangMode === 'multilingual' && (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between text-[11px] gap-2 flex-wrap">
                              <span className="font-medium text-slate-700">
                                会议语言（多选，数量以服务能力为准）：已选 {editMultiLangs.length} 种
                              </span>
                              <span className="text-slate-500">输出语言由听众端决定</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-32 overflow-y-auto p-2 rounded-lg border border-slate-200 bg-slate-50/60">
                              {SUBTITLE_LANGUAGE_CATALOG.map((lang) => {
                                const checked = editMultiLangs.includes(lang.code);
                                return (
                                  <label
                                    key={lang.code}
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] cursor-pointer ${
                                      checked ? 'bg-white text-[#2563EB] font-medium' : 'text-slate-600'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setEditMultiLangs((prev) =>
                                          prev.includes(lang.code)
                                            ? prev.filter((c) => c !== lang.code)
                                            : [...prev, lang.code]
                                        )
                                      }
                                      className="w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB]"
                                    />
                                    <span className="truncate">
                                      {getCatalogLangLabel(lang.code, locale)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                工作台默认预览字幕语言
                              </label>
                              <select
                                value={editDefaultSubLang}
                                onChange={(e) => setEditDefaultSubLang(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                              >
                                {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                                  <option key={lang.code} value={lang.code}>
                                    {getCatalogLangLabel(lang.code, locale)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}

                        {editLangMode === 'bilingual' && (
                          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                互转语种 A
                              </label>
                              <select
                                value={editBilingualA}
                                onChange={(e) => setEditBilingualA(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                              >
                                {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                                  <option key={lang.code} value={lang.code}>
                                    {getCatalogLangLabel(lang.code, locale)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditBilingualA(editBilingualB);
                                setEditBilingualB(editBilingualA);
                              }}
                              className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-50 inline-flex items-center justify-center text-slate-600"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                互转语种 B
                              </label>
                              <select
                                value={editBilingualB}
                                onChange={(e) => setEditBilingualB(e.target.value)}
                                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                              >
                                {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                                  <option key={lang.code} value={lang.code}>
                                    {getCatalogLangLabel(lang.code, locale)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Consolidated Access & Entry Controls */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3.5">
                      <div className="text-xs font-semibold text-slate-900">观众访问与入场控制</div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                          观看密码（留空则免密直接进入）
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={pwdDraft}
                            onChange={(e) =>
                              setPwdDraft(e.target.value.replace(/\D/g, '').slice(0, 4))
                            }
                            placeholder="选填，4 位数字"
                            className="flex-1 h-9 px-3 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPwdDraft(String(Math.floor(1000 + Math.random() * 9000)))
                            }
                            className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                          >
                            随机生成
                          </button>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-slate-600">
                          <span>入场码</span>
                          <span className="font-mono font-bold text-slate-900 tracking-wider">
                            {room.inviteCode}
                          </span>
                          <button
                            type="button"
                            onClick={handleRotateCode}
                            className="h-7 px-2 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md inline-flex items-center gap-1"
                          >
                            <RotateCw className="w-3 h-3" />
                            更换
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handleToggleEntry}
                          className={`h-7 px-2.5 text-[11px] font-medium rounded-md border whitespace-nowrap ${
                            room.entryOpen
                              ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                              : 'text-amber-800 bg-amber-50 border-amber-200'
                          }`}
                        >
                          {room.entryOpen ? t.workbench.closeEntry : t.workbench.reopenEntry}
                        </button>
                      </div>
                    </div>

                    <div
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                        room.status !== '待开始'
                          ? 'border-slate-200/80 bg-slate-100/70'
                          : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                          <span>人工同传声道开关</span>
                          {room.status !== '待开始' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                              <Lock className="w-3 h-3 text-slate-400" />
                              已锁定
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {room.status !== '待开始'
                            ? `会议已开始（${statusName(room.status)}），为保证音轨录制与角色权限一致，不可再更改是否开启人工同传。`
                            : '开启后将在当前工作台提供会前联调、听众字幕授权、译员指派与交接控台。'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={editHumanInterp}
                        disabled={room.status !== '待开始'}
                        onClick={() => {
                          if (room.status !== '待开始') return;
                          setEditHumanInterp((v) => !v);
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                          room.status !== '待开始'
                            ? 'cursor-not-allowed opacity-50'
                            : 'cursor-pointer'
                        } ${editHumanInterp ? 'bg-[#2563EB]' : 'bg-slate-300'}`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                            editHumanInterp ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500 flex items-center justify-between gap-2">
                      <span>录音留档权限（第一版规则）</span>
                      <span className="font-medium text-slate-700">
                        {room.recordingEnabled ? '已授权录制音频' : '默认无录音权限（仅保存字幕与纪要）'}
                      </span>
                    </div>
                  </div>

                  <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEditModal(false)}
                      className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      className="h-9 px-5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                    >
                      保存设置
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ROOM MEMBERS & ROLE SETTINGS MODAL */}
          {showSeatsModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-[88vh] flex flex-col">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">成员管理</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      发言席 {seatedSpeakers.length}/{speakerSeatLimit}
                      {isHumanInterp
                        ? ` · 译员：${activeInterpreter?.name || '待指派'}`
                        : ' · AI 实时字幕会议（无译员）'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRoleNotice(null);
                      setShowSeatsModal(false);
                    }}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                  {isLive && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-amber-900 flex items-center justify-between gap-3">
                      <span>当前会议直播中，更换角色前请先暂停会议。</span>
                      <button
                        type="button"
                        onClick={() => {
                          handleStartOrResume();
                          setRoleNotice(null);
                        }}
                        className="h-7 px-2.5 text-[11px] font-semibold bg-amber-700 text-white rounded-md hover:bg-amber-800 shrink-0 whitespace-nowrap"
                      >
                        立即暂停
                      </button>
                    </div>
                  )}

                  {roleNotice && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                      <span>{roleNotice}</span>
                      <button
                        type="button"
                        onClick={() => setRoleNotice(null)}
                        className="text-rose-600 hover:text-rose-800 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Quick Add Member */}
                  <form onSubmit={handleAddRoomMember} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder={
                        isHumanInterp
                          ? '添加在线成员（如：李华、Alex）以指派发言人/译员'
                          : '添加在线成员（如：李华、Alex）以指派发言人'
                      }
                      className="flex-1 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="submit"
                      disabled={!newMemberName.trim()}
                      className="h-9 px-3 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg whitespace-nowrap"
                    >
                      添加成员
                    </button>
                  </form>

                  {/* Member List with Role Assignment Controls */}
                  <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                    {room.members.map((m) => {
                      const hasAssignableRole =
                        m.role === '发言人' || m.role === '主译员' || m.role === '替补译员';
                      const roleLabel =
                        m.role === '主译员'
                          ? '译员'
                          : m.role === '听众'
                          ? '听众'
                          : m.role;
                      return (
                        <div
                          key={m.id}
                          className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {m.name}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRoom(room.id, (prev) => ({
                                    ...prev,
                                    members: prev.members.map((item) =>
                                      item.id === m.id ? { ...item, online: !item.online } : item
                                    ),
                                  }))
                                }
                                className={`text-[11px] font-medium whitespace-nowrap ${
                                  m.online ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                                title="点击切换在线/离线状态"
                              >
                                {m.online ? '在线' : '离线'}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span
                                className={
                                  m.role === '发言人' || m.role === '主译员'
                                    ? 'text-[#2563EB] font-medium'
                                    : ''
                                }
                              >
                                {roleLabel}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{m.device}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            {hasAssignableRole ? (
                              <>
                                {isHumanInterp && m.role === '替补译员' && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetMemberRole(m.id, '主译员')}
                                    className="h-7 px-2.5 text-[11px] font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-md whitespace-nowrap"
                                  >
                                    设为译员
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleSetMemberRole(m.id, 'none')}
                                  className="h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-rose-200 hover:text-rose-700 rounded-md whitespace-nowrap"
                                >
                                  {m.role === '发言人' ? '收回发言权' : '取消角色'}
                                </button>
                              </>
                            ) : m.role !== '主持人' ? (
                              <>
                                {isHumanInterp && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetMemberRole(m.id, '主译员')}
                                    className="h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] rounded-md whitespace-nowrap"
                                  >
                                    设为译员
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleSetMemberRole(m.id, '发言人')}
                                  className="h-7 px-2.5 text-[11px] font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-md whitespace-nowrap"
                                >
                                  设为发言人
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(m.id)}
                                  className="h-7 px-2.5 text-[11px] font-medium text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 rounded-md whitespace-nowrap"
                                >
                                  移除
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] text-slate-400 px-1">场控主持人</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Consolidated Speaker Invite Link Generator */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="text-xs font-semibold text-slate-800">生成发言人专属邀请链接</div>
                    <form onSubmit={handleInviteSpeakerSubmit} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={inviteSpeakerName}
                        onChange={(e) => setInviteSpeakerName(e.target.value)}
                        placeholder="输入外部发言人姓名"
                        className="flex-1 h-8 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={!inviteSpeakerName.trim()}
                        className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 disabled:opacity-50 rounded-lg whitespace-nowrap"
                      >
                        生成链接
                      </button>
                    </form>

                    {(room.speakerInvites || []).length > 0 && (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {(room.speakerInvites || []).map((inv) => (
                          <div
                            key={inv.id}
                            className="px-3 py-2 rounded-lg border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800">{inv.name}</span>
                              <span className="text-[11px] text-slate-400 ml-2">
                                {inv.status}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(inv.inviteUrl).catch(() => {});
                                showToast('已复制发言人专属入席链接');
                              }}
                              className="h-6 px-2 text-[11px] font-medium text-[#2563EB] hover:bg-[#EEF4FF] rounded shrink-0"
                            >
                              复制链接
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
                    {isHumanInterp
                      ? '发言人可不设置，此时仅广播译音。设置后，发言人和译员须为不同在线成员。更换前请先暂停，交换时先取消原角色。'
                      : '字幕会议无需设置译员，默认由主持人直接讲话；如需他人轮流发言，可将其设为发言人或生成上方专属邀请链接。'}
                  </p>
                </div>

                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSeatsModal(false);
                      setShowSpeakerJoinPreview(true);
                    }}
                    className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-lg whitespace-nowrap"
                  >
                    模拟外部成员入场（默认听众）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoleNotice(null);
                      setShowSeatsModal(false);
                    }}
                    className="h-8 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    关闭
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EXTERNAL SPEAKER JOIN GATE PREVIEW */}
          {showSpeakerJoinPreview && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-400">VAMX · 成员入场（默认听众）</div>
                    <h3 className="text-sm font-semibold text-slate-900">{room.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSpeakerJoinPreview(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleJoinAsSpeakerPreview} className="p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      参会姓名
                    </label>
                    <input
                      type="text"
                      required
                      value={joinPreviewName}
                      onChange={(e) => setJoinPreviewName(e.target.value)}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      常用语言（仅作参考，开麦后自动识别）
                    </label>
                    <select
                      value={joinPreviewLang}
                      onChange={(e) => setJoinPreviewLang(e.target.value)}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      {SUBTITLE_LANGUAGE_CATALOG.map((l) => (
                        <option key={l.code} value={l.code}>
                          {getCatalogLangLabel(l.code, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={joinPreviewConsent}
                      onChange={(e) => setJoinPreviewConsent(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB]"
                    />
                    <span>我已知晓并同意本次会议音视频及字幕仅用于实时转译与记录。</span>
                  </label>

                  <button
                    type="submit"
                    disabled={!joinPreviewConsent}
                    className="w-full h-10 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg"
                  >
                    加入房间（默认听众）
                  </button>
                </form>
              </div>
            </div>
          )}


          {/* EMERGENCY HANDOVER MODAL (when Human Interpretation Enabled) */}
          {showHandoverModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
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
                    <span className="font-medium text-slate-900">
                      {activeInterpreter?.name || '未指派'}
                    </span>
                    {t.workbench.handoverModalDesc2}
                  </p>

                  <div className="space-y-2">
                    {backupInterpreters.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        disabled={!candidate.online}
                        onClick={() => handleEmergencyHandover(candidate.id)}
                        className={`w-full p-3 text-left rounded-lg border transition-colors flex items-center justify-between ${
                          candidate.online
                            ? 'border-slate-200 hover:border-blue-400 hover:bg-[#EEF4FF]/60'
                            : 'border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-900">{candidate.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {candidate.device} · {candidate.network} ·{' '}
                            {candidate.online
                              ? candidate.micReady
                                ? '在线待命 · 麦克风就绪'
                                : '在线 · 麦克风待检测'
                              : '离线（暂不可接管）'}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            candidate.online ? 'text-[#2563EB]' : 'text-slate-400'
                          }`}
                        >
                          {candidate.online ? t.workbench.assignTakeover : '需先上线'}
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

          {/* QR INVITE MODAL */}
          {showQrModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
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
                      {subtitleLangs.map((c) => getCatalogLangLabel(c, locale)).join(' / ')} ·{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {room.inviteCode}
                      </span>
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
          {/* END MEETING DOUBLE-CONFIRM MODAL */}
          {showEndConfirmModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="end-meeting-modal-title"
            >
              <div className="w-full max-w-[440px] bg-white rounded-2xl border border-slate-200/80 shadow-[0_20px_50px_-16px_rgba(15,23,42,0.22)] overflow-hidden vamx-float-in">
                <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h3 id="end-meeting-modal-title" className="text-base font-bold text-slate-900 tracking-tight">
                      结束当前会议？
                    </h3>
                    <p className="text-xs text-slate-500 truncate">{room.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEndConfirmModal(false)}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
                    aria-label="关闭弹窗"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-6 py-5 space-y-4">
                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100 text-center">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[11px] text-slate-400">当前在线</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                        {room.activeAudienceCount} 人
                      </div>
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[11px] text-slate-400">语言方向</div>
                      <div className="text-xs font-semibold text-slate-900 truncate pt-0.5">
                        {getCatalogLangLabel(room.sourceLang, locale)} → {getCatalogLangLabel(room.targetLang, locale)}
                      </div>
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[11px] text-slate-400">已录字幕</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                        {room.utterances.length} 条
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                    <p>
                      结束后，当前邀请码 <span className="font-mono tabular-nums font-medium text-slate-900">{room.inviteCode}</span> 将立即失效，所有成员将退出实时广播并看到「本次传译已结束」提示页，且不可重新开启。
                    </p>
                    <p className="text-slate-500">
                      {room.recordingEnabled === true
                        ? '本场会议已开启录音，音频轨道与双语字幕将自动进入会后归档。'
                        : '本场会议默认未开启音频录制，结束仅保留双语字幕与会议纪要。'}
                    </p>
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowEndConfirmModal(false)}
                    className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    继续会议
                  </button>
                  <button
                    type="button"
                    onClick={handleEndMeeting}
                    className="h-9 px-5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors whitespace-nowrap"
                  >
                    确认结束会议
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* START WITHOUT INTERPRETER WARNING MODAL */}
          {showNoInterpConfirmModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">尚未指派主译员</h3>
                  <button
                    type="button"
                    onClick={() => setShowNoInterpConfirmModal(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p>当前会议已开启人工同传声道，但尚未指派主译员。</p>
                  <p className="text-slate-500">
                    若现在开始会议，听众端将暂无人工译音广播（AI 实时字幕仍可运行）。建议先前往「成员管理」指派译员。
                  </p>
                </div>
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNoInterpConfirmModal(false);
                      setShowSeatsModal(true);
                    }}
                    className="h-8 px-3.5 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-lg"
                  >
                    去指派译员
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNoInterpConfirmModal(false);
                      executeStartOrResume();
                    }}
                    className="h-8 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    仍要开始
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* PRE-START READINESS BLOCKER MODAL (PRD V1.2 P0) */}
          {startBlockerReason && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    {startBlockerReason.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStartBlockerReason(null)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 text-xs text-slate-600 leading-relaxed">
                  {startBlockerReason.detail}
                </div>
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStartBlockerReason(null)}
                    className="h-8 px-3 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    取消
                  </button>

                  {startBlockerReason.fixAction === 'mic' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await handleMicPreflightCheck();
                        setStartBlockerReason(null);
                      }}
                      className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                    >
                      重新检测麦克风
                    </button>
                  )}

                  {startBlockerReason.fixAction === 'settings' && (
                    <button
                      type="button"
                      onClick={() => {
                        setStartBlockerReason(null);
                        openEditModal();
                      }}
                      className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                    >
                      前往会议设置
                    </button>
                  )}

                  {startBlockerReason.fixAction === 'handover-interp' && (
                    <button
                      type="button"
                      onClick={() => {
                        setStartBlockerReason(null);
                        setShowHandoverModal(true);
                      }}
                      className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                    >
                      切换在线译员
                    </button>
                  )}

                  {startBlockerReason.fixAction === 'split-roles' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDualRoleConfirmed(true);
                        setStartBlockerReason(null);
                        executeStartOrResume();
                      }}
                      className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                    >
                      确认线路已隔离并开始
                    </button>
                  )}

                  {startBlockerReason.allowForceStart && startBlockerReason.fixAction !== 'split-roles' && (
                    <button
                      type="button"
                      onClick={() => {
                        setStartBlockerReason(null);
                        executeStartOrResume();
                      }}
                      className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100 rounded-lg"
                    >
                      仍要开始
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {onBuyMinutesPack && (
        <QuickRechargeModal
          isOpen={showRechargeModal}
          config={billingConfig}
          contextHint="充值完成后立即到账，可在不退出当前同传会议的情况下继续使用。"
          onClose={() => setShowRechargeModal(false)}
          onBuyPack={(mins, price) => {
            onBuyMinutesPack(mins, price);
            showToast(`已充值 +${mins.toLocaleString()} 分钟，当前同传会议可无缝继续`);
          }}
        />
      )}
    </div>
  );
};
