import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  Hand,
  Headphones,
  Lock,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  PhoneIncoming,
  Play,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  SUBTITLE_LANGUAGE_CATALOG,
  detectTextLangCode,
  getCatalogLangLabel,
  getRoomBilingualPair,
  getRoomFixedInputLang,
  getRoomMultiLangs,
  getSpeechLocaleForLang,
  normalizeRoomLanguageMode,
} from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import {
  CaptionMode,
  InterpretationRoom,
  ListenMode,
  RoleType,
  SpeakerRequest,
  UtteranceSegment,
} from '../types/vamx';
import { audioEngine } from '../utils/audioEngine';
import { QrScannerPanel } from './QrScannerPanel';

interface AudienceExperienceViewProps {
  rooms: InterpretationRoom[];
  selectedRoomId: string;
  onSelectRoom: (id: string) => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
  isDirectGuest?: boolean;
  isStandaloneJoin?: boolean;
  embeddedPreview?: boolean;
  requestedJoinCode?: string | null;
  requestedSpeakerName?: string | null;
  previewAsSpeaker?: boolean;
  previewAsInterpreter?: boolean;
  joinNotFoundCode?: string | null;
  onRetryJoinLookup?: (code: string) => Promise<boolean> | void;
  onExitPreview?: () => void;
  onReturnHome?: () => void;
}

type ClientTerminal = 'pc-public' | 'app-native' | 'h5-mobile' | 'share-h5';
type EntrySimState = 'ok' | 'closed' | 'expired' | 'full' | 'ended' | 'removed' | 'captcha';

const AudioEqualizerBars: React.FC<{ active: boolean }> = ({ active }) => (
  <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
    {[0, 1, 2, 3].map((bar) => (
      <span
        key={bar}
        className={`w-[2.5px] rounded-full transition-all duration-200 ${
          active
            ? 'bg-current animate-pulse'
            : 'bg-current opacity-40 h-1.5'
        }`}
        style={
          active
            ? {
                height: bar === 1 ? '14px' : bar === 2 ? '10px' : bar === 0 ? '8px' : '12px',
                animationDelay: `${bar * 120}ms`,
              }
            : undefined
        }
      />
    ))}
  </span>
);

export const AudienceExperienceView: React.FC<AudienceExperienceViewProps> = ({
  rooms,
  selectedRoomId,
  onSelectRoom,
  onUpdateRoom,
  onRecordAudit,
  isDirectGuest = false,
  isStandaloneJoin = false,
  embeddedPreview = false,
  requestedJoinCode = null,
  requestedSpeakerName = null,
  previewAsSpeaker = false,
  previewAsInterpreter = false,
  joinNotFoundCode = null,
  onRetryJoinLookup,
  onExitPreview,
  onReturnHome,
}) => {
  const { locale, t, statusName } = useI18n();
  const activeRooms = rooms.filter((r) => !r.inTrash);
  const room = activeRooms.find((r) => r.id === selectedRoomId) || activeRooms[0];

  const [terminal, setTerminal] = useState<ClientTerminal>('app-native');
  const [entryMode, setEntryMode] = useState<'code' | 'qr'>('code');
  const [inviteInput, setInviteInput] = useState(room?.inviteCode || '842916');
  const [manualJoinCodeInput, setManualJoinCodeInput] = useState(joinNotFoundCode || requestedJoinCode || '');
  const [retryingJoinLookup, setRetryingJoinLookup] = useState(false);
  const guestSessionRef = useRef<{ memberId: string; defaultNickname: string } | null>(null);
  if (!guestSessionRef.current) {
    let tag = '';
    if (typeof window !== 'undefined') {
      try {
        const storedTag = window.sessionStorage.getItem('vamx_guest_tag');
        if (storedTag) {
          tag = storedTag;
        } else {
          tag = Math.random().toString(36).slice(2, 6).toUpperCase();
          window.sessionStorage.setItem('vamx_guest_tag', tag);
        }
      } catch {
        tag = Math.random().toString(36).slice(2, 6).toUpperCase();
      }
    } else {
      tag = '0001';
    }
    guestSessionRef.current = {
      memberId: `guest-${tag.toLowerCase()}`,
      defaultNickname: `访客-${tag}`,
    };
  }
  const [nickname, setNickname] = useState(
    requestedSpeakerName || (isStandaloneJoin ? '' : guestSessionRef.current.defaultNickname)
  );
  const [editingInviteCode, setEditingInviteCode] = useState(false);
  const [agreedRecordingNotice, setAgreedRecordingNotice] = useState(true);
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(() =>
    isStandaloneJoin ? null : room?.id || null
  );
  const [entrySim, setEntrySim] = useState<EntrySimState>('ok');
  const [captchaInput, setCaptchaInput] = useState('');
  const [showQaTools, setShowQaTools] = useState(false);
  const [forceFullPreview, setForceFullPreview] = useState(false);
  const [viewerPwdInput, setViewerPwdInput] = useState('');
  const [viewerPwdError, setViewerPwdError] = useState('');
  const [unlockedViewerRoomIds, setUnlockedViewerRoomIds] = useState<Record<string, boolean>>({});
  const [showEndedTranscript, setShowEndedTranscript] = useState(false);
  const [endedCaptionMode, setEndedCaptionMode] = useState<CaptionMode>('bilingual');
  const [copiedEndedTranscript, setCopiedEndedTranscript] = useState(false);
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  const [showSwitchCodeInput, setShowSwitchCodeInput] = useState(false);
  const [switchCodeValue, setSwitchCodeValue] = useState('');
  const hasLeftManuallyRef = useRef(false);
  const subtitleScrollRef = useRef<HTMLDivElement | null>(null);

  const [selectedAudienceSubLang, setSelectedAudienceSubLang] = useState<string>(
    room && normalizeRoomLanguageMode(room) === 'bilingual'
      ? '__mutual__'
      : room?.activeSubtitleLang || room?.targetLang || 'zh'
  );
  const [remoteSpeechLang, setRemoteSpeechLang] = useState<string>(
    room ? getRoomFixedInputLang(room) : 'zh'
  );
  const [translatingAudienceLang, setTranslatingAudienceLang] = useState(false);

  const [listenMode, setListenMode] = useState<ListenMode>(
    room?.humanInterpretationEnabled ? 'interpreted' : 'original'
  );
  const [masterVolume, setMasterVolume] = useState(85);
  const [originalVolume, setOriginalVolume] = useState(35);
  const [interpretedVolume, setInterpretedVolume] = useState(90);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userIntentPaused, setUserIntentPaused] = useState(false);
  const [playbackState, setPlaybackState] = useState<
    'ready' | 'playing' | 'reconnecting' | 'blocked' | 'paused'
  >('ready');
  const [outputDevices, setOutputDevices] = useState<Array<{ id: string; label: string }>>([
    { id: 'default', label: '系统默认音频输出' },
    { id: 'bt', label: '蓝牙耳机 / 无线耳麦' },
    { id: 'wired', label: '有线耳机 / 监听器' },
  ]);
  const [selectedOutputDeviceId, setSelectedOutputDeviceId] = useState('default');
  const [hasMultipleOutputDevices, setHasMultipleOutputDevices] = useState(false);
  const [recoveryLog, setRecoveryLog] = useState<string>(t.audience.startListeningDefault);
  const wasJoinedGuestRef = useRef<string | null>(null);
  const [joinedMemberId, setJoinedMemberId] = useState<string | null>(null);

  // Remote speaking request & mic capture states (PRD V1.2 P0)
  const [remoteMicActive, setRemoteMicActive] = useState(false);
  const [remoteInterimText, setRemoteInterimText] = useState('');
  const [remoteSpeechText, setRemoteSpeechText] = useState('');
  const [remoteMicError, setRemoteMicError] = useState<string | null>(null);
  const [isSendingRemoteUtterance, setIsSendingRemoteUtterance] = useState(false);
  const [interpreterMicOn, setInterpreterMicOn] = useState(false);
  const [interpreterMicError, setInterpreterMicError] = useState<string | null>(null);
  const [interpreterMicBusy, setInterpreterMicBusy] = useState(false);
  const [editingInterpUttId, setEditingInterpUttId] = useState<string | null>(null);
  const [editingInterpDraft, setEditingInterpDraft] = useState('');
  const interpreterMediaStreamRef = useRef<MediaStream | null>(null);
  const remoteSpeechRecRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const remoteMediaStreamRef = useRef<MediaStream | null>(null);
  const remoteMicContinueRef = useRef(false);

  const [captionMode, setCaptionMode] = useState<CaptionMode>('bilingual');
  const [captionFontSize, setCaptionFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [showDrafts, setShowDrafts] = useState(true);
  const [largeCaptionOverlay, setLargeCaptionOverlay] = useState(false);

  const [sharePassword, setSharePassword] = useState('2026');
  const [shareUnlocked, setShareUnlocked] = useState(true);
  const [shareAutoTts, setShareAutoTts] = useState(false);

  const stopInterpreterMicCapture = () => {
    if (interpreterMediaStreamRef.current) {
      interpreterMediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      interpreterMediaStreamRef.current = null;
    }
    setInterpreterMicOn(false);
  };

  const stopRemoteMicCapture = () => {
    remoteMicContinueRef.current = false;
    try {
      remoteSpeechRecRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    remoteSpeechRecRef.current = null;
    if (remoteMediaStreamRef.current) {
      remoteMediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      remoteMediaStreamRef.current = null;
    }
    setRemoteMicActive(false);
    setRemoteInterimText('');
  };

  useEffect(() => {
    return () => {
      stopRemoteMicCapture();
      stopInterpreterMicCapture();
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.label);
        if (outputs.length > 1) {
          setHasMultipleOutputDevices(true);
          setOutputDevices([
            { id: 'default', label: '系统默认音频输出' },
            ...outputs.map((d) => ({ id: d.deviceId, label: d.label })),
          ]);
        }
      })
      .catch(() => {
        // fallback preset output devices remain active
      });
  }, []);

  const lastRoomSyncKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (room?.inviteCode) {
      setInviteInput(room.inviteCode);
    }
  }, [room?.id, room?.inviteCode]);

  const isRolePreview = Boolean(onExitPreview);

  useEffect(() => {
    if (!room) return;
    if (embeddedPreview || (isRolePreview && !hasLeftManuallyRef.current)) {
      setJoinedRoomId(room.id);
      setEntrySim('ok');
    }
    setForceFullPreview(false);
    const mode = normalizeRoomLanguageMode(room);
    if (lastRoomSyncKeyRef.current !== room.id) {
      lastRoomSyncKeyRef.current = room.id;
      setSelectedAudienceSubLang(
        mode === 'bilingual' ? '__mutual__' : room.activeSubtitleLang || room.targetLang
      );
      setRemoteSpeechLang(getRoomFixedInputLang(room));
      setListenMode(room.humanInterpretationEnabled ? 'interpreted' : 'original');
      setViewerPwdError('');
      setViewerPwdInput('');
    }
  }, [room?.id, embeddedPreview, previewAsInterpreter, isDirectGuest, isRolePreview]);

  useEffect(() => {
    if (!room) return;
    setListenMode(room.humanInterpretationEnabled ? 'interpreted' : 'original');
  }, [room?.id, room?.humanInterpretationEnabled]);

  useEffect(() => {
    if (!room) return;
    const mode = normalizeRoomLanguageMode(room);
    if (mode !== 'bilingual' && selectedAudienceSubLang === '__mutual__') {
      setSelectedAudienceSubLang(room.activeSubtitleLang || room.targetLang);
    }
  }, [room?.id, room?.inputLanguageMode, room?.activeSubtitleLang, room?.targetLang, selectedAudienceSubLang]);

  useEffect(() => {
    if (!room || joinedRoomId !== room.id) return;
    if (
      room.status === '已结束' ||
      room.status === '可审阅' ||
      room.status === '已发布'
    ) {
      stopRemoteMicCapture();
      stopInterpreterMicCapture();
      audioEngine.stopAllTones();
      setIsPlaying(false);
      setPlaybackState('paused');
      setJoinedRoomId(null);
      setJoinedMemberId(null);
      setEntrySim('ended');
      setRecoveryLog('房间已结束，您已退出实时音频链路');
      return;
    }
    if (room.status === '暂停' && (remoteMicActive || interpreterMicOn)) {
      stopRemoteMicCapture();
      stopInterpreterMicCapture();
      setRemoteMicError('主持人已暂停会议，麦克风已自动关闭，恢复后需手动重新开麦。');
      setInterpreterMicError('主持人已暂停会议，译音麦已自动关闭，恢复后需手动重新开麦。');
    }
    if (room.interpreterBroadcastPaused && interpreterMicOn) {
      stopInterpreterMicCapture();
      setInterpreterMicError('主持人已暂停人工译音广播，译音麦已关闭；发言人原声与 AI 字幕不受影响。');
    }
    const trackedGuest = wasJoinedGuestRef.current;
    if (
      trackedGuest &&
      !room.members.some((m) => (joinedMemberId ? m.id === joinedMemberId : m.name === trackedGuest))
    ) {
      stopRemoteMicCapture();
      audioEngine.stopAllTones();
      setIsPlaying(false);
      setPlaybackState('paused');
      setJoinedRoomId(null);
      setJoinedMemberId(null);
      wasJoinedGuestRef.current = null;
      setEntrySim('removed');
      setRecoveryLog('您已被主持人移出房间，实时音频链路已断开');
      return;
    }
    if (remoteMicActive && joinedMemberId && room.activeSpeakerId !== joinedMemberId) {
      stopRemoteMicCapture();
      setRecoveryLog('主持人已结束您的发言或切换至其他音源');
    }
  }, [room?.id, room?.status, room?.interpreterBroadcastPaused, room?.members, room?.activeSpeakerId, joinedRoomId, joinedMemberId, remoteMicActive, interpreterMicOn]);

  useEffect(() => {
    if (!subtitleScrollRef.current) return;
    const el = subtitleScrollRef.current;
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    });
  }, [room?.utterances.length, remoteInterimText]);

  if (!room) return null;

  const roomLangMode = normalizeRoomLanguageMode(room);
  const fixedSrcLang = getRoomFixedInputLang(room);
  const multiInputLangs = getRoomMultiLangs(room);
  const [bilingualA, bilingualB] = getRoomBilingualPair(room);
  const activeAudienceSubLabel =
    selectedAudienceSubLang === '__mutual__'
      ? `${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
      : getCatalogLangLabel(selectedAudienceSubLang, locale);

  const audienceSubtitleLangs = SUBTITLE_LANGUAGE_CATALOG.map((l) => l.code);

  const handleSwitchAudienceSubLang = async (nextLang: string) => {
    setSelectedAudienceSubLang(nextLang);
    if (nextLang === '__mutual__') {
      return;
    }
    const missing = room.utterances.filter(
      (u) => !u.translationsByLang?.[nextLang] && u.sourceText.trim().length > 0
    );
    if (missing.length === 0) return;

    setTranslatingAudienceLang(true);
    try {
      const results = await Promise.all(
        missing.map(async (u) => {
          try {
            const resp = await fetch('/api/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: u.sourceText,
                sourceLang:
                  roomLangMode === 'fixed' ? fixedSrcLang : u.detectedSourceLang || 'auto',
                targetLang: nextLang,
                candidateSourceLangs:
                  roomLangMode === 'multilingual' ? multiInputLangs : undefined,
                glossaryHints: room.glossaryHints,
              }),
            });
            const data = await resp.json();
            if (resp.ok && data.translation) {
              return {
                id: u.id,
                translation: data.translation as string,
                detectedSourceLang: data.detectedSourceLang as string | undefined,
              };
            }
          } catch {
            // fallback
          }
          return null;
        })
      );
      const map = new Map(results.filter(Boolean).map((r) => [r!.id, r!]));
      if (map.size > 0) {
        onUpdateRoom(room.id, (prev) => ({
          ...prev,
          utterances: prev.utterances.map((u) => {
            const hit = map.get(u.id);
            return hit
              ? {
                  ...u,
                  detectedSourceLang: hit.detectedSourceLang || u.detectedSourceLang,
                  translationsByLang: {
                    ...(u.translationsByLang || {}),
                    [nextLang]: hit.translation,
                  },
                }
              : u;
          }),
        }));
      }
    } finally {
      setTranslatingAudienceLang(false);
    }
  };

  const getAudienceUttTranslation = (u: InterpretationRoom['utterances'][number]) => {
    if (selectedAudienceSubLang === '__mutual__') {
      return u.confirmedTranslation || u.draftTranslation;
    }
    if (u.translationsByLang && u.translationsByLang[selectedAudienceSubLang]) {
      return u.translationsByLang[selectedAudienceSubLang];
    }
    return u.confirmedTranslation || u.draftTranslation;
  };

  const requiresViewerPwd =
    !embeddedPreview && Boolean(room.viewerPassword && room.viewerPassword.trim().length > 0);
  const viewerPwdUnlocked = !requiresViewerPwd || Boolean(unlockedViewerRoomIds[room.id]);

  const isJoined = joinedRoomId === room.id && entrySim === 'ok';
  const latestUtterance = room.utterances[room.utterances.length - 1];
  const singleScreenGuestMode =
    embeddedPreview || isStandaloneJoin || (isDirectGuest && !forceFullPreview);

  const processJoinWithCode = (rawCode: string, sourceLabel?: string): boolean => {
    const cleanCode = rawCode.trim();
    setJoinCodeError(null);
    if (!agreedRecordingNotice) {
      const msg =
        locale === 'en'
          ? 'Please confirm the meeting recording and archive notice first.'
          : locale === 'vi'
          ? 'Vui lòng xác nhận thông báo ghi âm và lưu trữ trước khi vào.'
          : '请先勾选确认会议记录与归档告知';
      setRecoveryLog(t.audience.recordingNotice);
      setJoinCodeError(msg);
      return false;
    }

    const matchedRoom = activeRooms.find((r) => r.inviteCode === cleanCode);
    const targetRoom = matchedRoom || room;
    if (matchedRoom && matchedRoom.id !== room.id) {
      onSelectRoom(matchedRoom.id);
    }

    setInviteInput(cleanCode);

    if (!targetRoom.entryOpen) {
      setEntrySim('closed');
      return false;
    }
    if (cleanCode !== targetRoom.inviteCode) {
      setEntrySim('expired');
      return false;
    }
    if (
      targetRoom.status === '已结束' ||
      targetRoom.status === '可审阅' ||
      targetRoom.status === '已发布'
    ) {
      setEntrySim('ended');
      return false;
    }
    const cleanGuestName = nickname.trim() || guestSessionRef.current?.defaultNickname || '听众访客';
    if (
      targetRoom.activeAudienceCount >= targetRoom.maxSeats &&
      !targetRoom.members.some(
        (m) =>
          m.id === guestSessionRef.current?.memberId ||
          (Boolean(requestedSpeakerName) && m.name === cleanGuestName)
      )
    ) {
      setEntrySim('full');
      return false;
    }
    if (entrySim === 'captcha' && captchaInput.trim().toUpperCase() !== 'VAMX') {
      return false;
    }

    const isInvitedSpeaker =
      Boolean(requestedSpeakerName && cleanGuestName === requestedSpeakerName) ||
      Boolean((targetRoom.speakerInvites || []).some((inv) => inv.name === cleanGuestName)) ||
      Boolean(targetRoom.members.some((m) => m.name === cleanGuestName && m.role === '发言人'));

    const existingGuest =
      targetRoom.members.find((m) => m.id === (joinedMemberId || guestSessionRef.current?.memberId)) ||
      (isInvitedSpeaker ? targetRoom.members.find((m) => m.name === cleanGuestName) : undefined);
    const guestMemberId =
      existingGuest?.id ||
      (isInvitedSpeaker
        ? `guest-${Date.now()}`
        : guestSessionRef.current?.memberId || `guest-${Date.now()}`);

    hasLeftManuallyRef.current = false;
    setEntrySim('ok');
    setJoinedRoomId(targetRoom.id);
    setJoinedMemberId(guestMemberId);
    wasJoinedGuestRef.current = cleanGuestName;
    const selectedDeviceLabel =
      outputDevices.find((d) => d.id === selectedOutputDeviceId)?.label || '系统默认音频输出';
    onUpdateRoom(targetRoom.id, (prev) => {
      const exists = prev.members.some(
        (m) => m.id === guestMemberId || (isInvitedSpeaker && m.name === cleanGuestName)
      );
      const nextSpeakerInvites = (prev.speakerInvites || []).map((inv) =>
        inv.name === cleanGuestName ? { ...inv, status: '已入席' as const } : inv
      );
      if (exists) {
        return {
          ...prev,
          activeSpeakerId:
            isInvitedSpeaker && !prev.humanInterpretationEnabled ? guestMemberId : prev.activeSpeakerId,
          speakerInvites: nextSpeakerInvites,
          members: prev.members.map((m) =>
            m.id === guestMemberId || m.name === cleanGuestName
              ? {
                  ...m,
                  online: true,
                  role: isInvitedSpeaker && m.role === '听众' ? ('发言人' as RoleType) : m.role,
                  micReady: isInvitedSpeaker ? true : m.micReady,
                }
              : m
          ),
        };
      }
      return {
        ...prev,
        activeSpeakerId:
          isInvitedSpeaker && !prev.humanInterpretationEnabled ? guestMemberId : prev.activeSpeakerId,
        speakerInvites: nextSpeakerInvites,
        activeAudienceCount: prev.activeAudienceCount + 1,
        members: [
          ...prev.members,
          {
            id: guestMemberId,
            name: cleanGuestName,
            role: (isInvitedSpeaker ? '发言人' : '听众') as RoleType,
            orgId: prev.orgId,
            online: true,
            micReady: isInvitedSpeaker,
            network: 'Wi-Fi',
            device: sourceLabel ? `${sourceLabel} · ${selectedDeviceLabel}` : `浏览器 · ${selectedDeviceLabel}`,
          },
        ],
      };
    });
    const viaSuffix = sourceLabel ? ` (${sourceLabel})` : '';
    onRecordAudit(
      '录制告知确认',
      targetRoom.name,
      `${cleanGuestName} joined as ${isInvitedSpeaker ? '发言人' : '听众'}${viaSuffix}.`
    );
    setRecoveryLog(
      sourceLabel
        ? `${sourceLabel} · ${cleanCode}`
        : t.audience.playingAudioLive
    );
    return true;
  };

  const handleLeaveRoom = () => {
    hasLeftManuallyRef.current = true;
    stopRemoteMicCapture();
    audioEngine.stopAllTones();
    setIsPlaying(false);
    setUserIntentPaused(false);
    setPlaybackState('ready');
    setJoinedRoomId(null);
    const leavingMemberId = joinedMemberId;
    setJoinedMemberId(null);
    const cleanGuestName = (wasJoinedGuestRef.current || nickname.trim() || '听众访客').trim();
    wasJoinedGuestRef.current = null;
    onUpdateRoom(room.id, (prev) => {
      const hasGuestMember = prev.members.some(
        (m) => (leavingMemberId ? m.id === leavingMemberId : m.name === cleanGuestName) && m.role !== '主持人'
      );
      const hostMember = prev.members.find((m) => m.role === '主持人');
      const wasActiveSpeaker = Boolean(leavingMemberId && prev.activeSpeakerId === leavingMemberId);
      return {
        ...prev,
        activeSpeakerId: wasActiveSpeaker
          ? !prev.humanInterpretationEnabled
            ? hostMember?.id || ''
            : ''
          : prev.activeSpeakerId,
        activeAudienceCount: hasGuestMember
          ? Math.max(0, prev.activeAudienceCount - 1)
          : prev.activeAudienceCount,
        speakerRequests: (prev.speakerRequests || []).filter(
          (r) => !(leavingMemberId ? r.memberId === leavingMemberId : r.requesterName === cleanGuestName)
        ),
        members: prev.members.filter(
          (m) => !((leavingMemberId ? m.id === leavingMemberId : m.name === cleanGuestName) && m.role !== '主持人')
        ),
      };
    });
    onRecordAudit('入场策略变更', room.name, `${cleanGuestName} 主动离开房间并退出音频链路。`);
    setRecoveryLog('已离开房间，音频链路已断开');
  };

  const currentGuestId =
    joinedMemberId ||
    (wasJoinedGuestRef.current
      ? room.members.find((m) => m.name === wasJoinedGuestRef.current)?.id
      : undefined) ||
    (embeddedPreview ? 'preview-listener' : undefined);

  const currentGuestName =
    (currentGuestId && room.members.find((m) => m.id === currentGuestId)?.name) ||
    wasJoinedGuestRef.current ||
    nickname.trim() ||
    '听众访客';

  const myActiveSpeakRequest = (room.speakerRequests || []).find(
    (req) =>
      (req.memberId && currentGuestId
        ? req.memberId === currentGuestId
        : req.requesterName === currentGuestName) &&
      (req.status === 'pending' || req.status === 'approved')
  );

  const currentGuestMember = currentGuestId
    ? room.members.find((m) => m.id === currentGuestId)
    : undefined;
  const currentParticipantRole: RoleType =
    currentGuestMember?.role ||
    (previewAsInterpreter ? '主译员' : previewAsSpeaker ? '发言人' : '听众');
  const isInterpreterParticipant =
    currentParticipantRole === '主译员' || currentParticipantRole === '替补译员';
  const isPrimaryInterpreterParticipant = currentParticipantRole === '主译员';
  const isHostParticipant = currentParticipantRole === '主持人';

  const isApprovedSpeaker =
    !isInterpreterParticipant &&
    (previewAsSpeaker ||
      currentParticipantRole === '发言人' ||
      (Boolean(currentGuestId) && room.activeSpeakerId === currentGuestId) ||
      myActiveSpeakRequest?.status === 'approved' ||
      Boolean(
        requestedSpeakerName &&
          room.members.some((m) => m.name === requestedSpeakerName && m.role === '发言人')
      ));
  const isPendingSpeakRequest =
    !isInterpreterParticipant && !isApprovedSpeaker && myActiveSpeakRequest?.status === 'pending';

  // Interpreters default to listening to speaker original audio & viewing bilingual source + AI reference
  useEffect(() => {
    if (isInterpreterParticipant) {
      setListenMode('original');
      setCaptionMode('bilingual');
    } else if (room.humanInterpretationEnabled) {
      setListenMode('interpreted');
    } else if (room.aiVoiceBroadcastEnabled) {
      setListenMode('interpreted');
    } else {
      setListenMode('original');
    }
  }, [room.id, room.humanInterpretationEnabled, room.aiVoiceBroadcastEnabled, isInterpreterParticipant]);

  const isUtteranceAiRefFailed = (u: UtteranceSegment): boolean => {
    if (u.status === 'failed') return true;
    const tr = (getAudienceUttTranslation(u) || '').trim();
    if (!tr && u.sourceText.trim()) return true;
    return /(翻译失败|暂不可用|网络异常)/.test(tr);
  };

  const hasAiRefTranslationIssue =
    room.utterances.length > 0 &&
    room.utterances.slice(-3).some((u) => isUtteranceAiRefFailed(u));

  const handleToggleInterpreterMic = async () => {
    if (!isPrimaryInterpreterParticipant || interpreterMicBusy) return;
    if (room.status === '已结束' || room.status === '可审阅' || room.status === '已发布') {
      setRecoveryLog('会议已结束，无法开启人工译音麦克风');
      return;
    }
    if (room.status === '暂停') {
      setInterpreterMicError('会议暂停中，恢复后可手动开启译音麦。');
      return;
    }
    if (room.interpreterBroadcastPaused) {
      setInterpreterMicError('主持人已暂停人工译音广播，恢复后再开启译音麦。');
      return;
    }
    setInterpreterMicError(null);

    if (interpreterMicOn) {
      // Closing interpreter mic ONLY stops this interpreter's personal output; meeting continues unaffected
      stopInterpreterMicCapture();
      audioEngine.stopAllTones();
      setRecoveryLog('已关闭个人人工译音输出，不影响整场会议与发言人原声');
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === currentGuestId ? { ...m, micReady: false } : m
        ),
        tracks: {
          ...prev.tracks,
          interpreted: {
            ...prev.tracks.interpreted,
            label: `人工译音通道（待机）`,
          },
        },
      }));
      return;
    }

    setInterpreterMicBusy(true);
    try {
      // Capture into the independent human interpretation channel (never the ordinary speaker queue)
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        interpreterMediaStreamRef.current = stream;
      }
      setInterpreterMicOn(true);
      audioEngine.playTestTone('interpreter', 0.14);
      setRecoveryLog(`人工译音通道已开启，正在向 ${room.targetLang} 听众输出个人译音`);
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === currentGuestId ? { ...m, micReady: true } : m
        ),
        tracks: {
          ...prev.tracks,
          interpreted: {
            ...prev.tracks.interpreted,
            label: `人工译音通道（输出中 · ${prev.targetLang}）`,
          },
        },
      }));
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? '麦克风权限被拒绝，请在浏览器地址栏允许访问后重试'
          : '无法访问麦克风设备，请检查连接状态（不影响收听原声）';
      setInterpreterMicError(msg);
      setInterpreterMicOn(false);
      setRecoveryLog(msg);
    } finally {
      setInterpreterMicBusy(false);
    }
  };

  const handleRequestToSpeak = () => {
    if (!isJoined || isInterpreterParticipant || isPendingSpeakRequest || isApprovedSpeaker) return;
    setRemoteMicError(null);
    const now = new Date();
    const requestedAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const newReq: SpeakerRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      memberId: currentGuestId,
      requesterName: currentGuestName,
      requestedAt,
      network: 'Wi-Fi',
      status: 'pending',
    };
    onUpdateRoom(room.id, (prev) => {
      const existsPending = (prev.speakerRequests || []).some(
        (r) =>
          (r.memberId && currentGuestId
            ? r.memberId === currentGuestId
            : r.requesterName === currentGuestName) && r.status === 'pending'
      );
      if (existsPending) return prev;
      return {
        ...prev,
        speakerRequests: [...(prev.speakerRequests || []), newReq],
      };
    });
    onRecordAudit('入场策略变更', room.name, `${currentGuestName} 提交了远程发言申请。`);
    setRecoveryLog('已提交发言申请，等待主持人批准');
  };

  const handleCancelSpeakRequest = () => {
    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      speakerRequests: (prev.speakerRequests || []).filter(
        (r) =>
          !(
            (r.memberId && currentGuestId
              ? r.memberId === currentGuestId
              : r.requesterName === currentGuestName) && r.status === 'pending'
          )
      ),
    }));
    setRecoveryLog('已取消发言申请');
  };

  const submitRemoteUtterance = async (rawText: string) => {
    const cleanText = rawText.trim();
    if (!cleanText || !isApprovedSpeaker) return;
    if (
      room.status === '已结束' ||
      room.status === '可审阅' ||
      room.status === '已发布'
    ) {
      setRemoteMicError('会议已结束，无法继续发送发言。');
      return;
    }
    if (room.status === '暂停') {
      setRemoteMicError('当前会议已暂停，请等待主持人恢复会议后再发言。');
      return;
    }

    const id = `utt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const sec = (room.utterances.length + 1) * 20;
    const timeLabel = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    const detectedLocal =
      roomLangMode === 'fixed'
        ? fixedSrcLang
        : detectTextLangCode(cleanText, roomLangMode === 'bilingual' ? bilingualA : room.sourceLang);
    const isMutualActive = roomLangMode === 'bilingual' && selectedAudienceSubLang === '__mutual__';
    const mutualResolvedTarget =
      detectedLocal === bilingualA ? bilingualB : detectedLocal === bilingualB ? bilingualA : bilingualB;
    const targetLangToUse = isMutualActive
      ? mutualResolvedTarget
      : selectedAudienceSubLang && selectedAudienceSubLang !== '__mutual__'
      ? selectedAudienceSubLang
      : room.activeSubtitleLang || room.targetLang;
    const activeInterp = room.members.find((m) => m.id === room.activeInterpreterId);

    const draftSegment: UtteranceSegment = {
      id,
      timestampSec: sec,
      timeLabel,
      speakerRole: currentGuestName,
      interpreterName: room.humanInterpretationEnabled
        ? activeInterp?.name || '主译员'
        : 'AI 字幕引擎',
      sourceText: cleanText,
      detectedSourceLang: detectedLocal,
      targetLang: targetLangToUse,
      draftTranslation: room.aiEnabled ? 'AI 翻译中...' : cleanText,
      confirmedTranslation: room.aiEnabled ? '' : cleanText,
      status: room.aiEnabled ? 'draft' : 'confirmed',
      terminologyMatched: [],
    };

    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      status: prev.status === '待开始' ? '直播中' : prev.status,
      utterances: [...prev.utterances, draftSegment],
    }));
    setRemoteSpeechText('');

    if (!room.aiEnabled) return;

    setIsSendingRemoteUtterance(true);
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          sourceLang: roomLangMode === 'fixed' ? fixedSrcLang : 'auto',
          targetLang: targetLangToUse,
          bilingualPair: isMutualActive ? [bilingualA, bilingualB] : undefined,
          candidateSourceLangs: roomLangMode === 'multilingual' ? multiInputLangs : undefined,
          glossaryHints: room.glossaryHints,
        }),
      });
      const data = await resp.json();
      const resolvedTarget = data.resolvedTargetLang || targetLangToUse;
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === id
            ? resp.ok && data.translation
              ? {
                  ...u,
                  detectedSourceLang: data.detectedSourceLang || u.detectedSourceLang,
                  targetLang: resolvedTarget,
                  status: 'confirmed',
                  draftTranslation: data.translation,
                  confirmedTranslation: data.translation,
                  translationsByLang: {
                    ...(u.translationsByLang || {}),
                    [resolvedTarget]: data.translation,
                  },
                  terminologyMatched: data.terminologyMatched || [],
                }
              : {
                  ...u,
                  status: 'failed',
                  draftTranslation: '翻译服务暂不可用',
                  errorMsg: data.error || '翻译服务暂不可用',
                }
            : u
        ),
      }));
    } catch {
      onUpdateRoom(room.id, (prev) => ({
        ...prev,
        utterances: prev.utterances.map((u) =>
          u.id === id
            ? {
                ...u,
                status: 'failed',
                draftTranslation: '网络异常，翻译失败',
                errorMsg: '网络异常',
              }
            : u
        ),
      }));
    } finally {
      setIsSendingRemoteUtterance(false);
    }
  };

  const handleStartRemoteMic = async () => {
    setRemoteMicError(null);
    if (
      room.status === '已结束' ||
      room.status === '可审阅' ||
      room.status === '已发布'
    ) {
      setRemoteMicError('会议已结束，无法开启麦克风。');
      return;
    }
    if (room.status === '暂停') {
      setRemoteMicError('当前会议已暂停，请等待主持人恢复会议后再开麦。');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setRemoteMicError('当前环境不支持麦克风采集，请使用下方文字输入发送发言内容。');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      remoteMediaStreamRef.current = stream;
    } catch {
      setRemoteMicActive(false);
      setRemoteMicError('麦克风权限未授权或未检测到可用设备，请检查权限后重试，或直接文字输入发言。');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { resultIndex: number; results: { length: number; [k: number]: { isFinal: boolean; [j: number]: { transcript: string } } } }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { resultIndex: number; results: { length: number; [k: number]: { isFinal: boolean; [j: number]: { transcript: string } } } }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    setRemoteMicActive(true);
    setRecoveryLog('正在发言 · 麦克风已开启');

    onUpdateRoom(room.id, (prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === currentGuestId || m.name === currentGuestName ? { ...m, micReady: true } : m
      ),
    }));

    if (!SpeechRecCtor) {
      setRemoteMicError('麦克风已连接；当前浏览器不支持语音转文字，可通过下方输入框发送字幕。');
      return;
    }

    const rec = new SpeechRecCtor();
    rec.lang = getSpeechLocaleForLang(
      roomLangMode === 'fixed' ? fixedSrcLang : remoteSpeechLang || fixedSrcLang
    );
    rec.continuous = true;
    rec.interimResults = true;
    remoteMicContinueRef.current = true;
    remoteSpeechRecRef.current = rec;

    rec.onresult = (event) => {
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
      setRemoteInterimText(interim.trim());
      if (finalChunk.trim()) {
        setRemoteInterimText('');
        void submitRemoteUtterance(finalChunk.trim());
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        stopRemoteMicCapture();
        setRemoteMicError('麦克风语音识别权限被拒绝，请重新授权。');
      }
    };

    rec.onend = () => {
      if (remoteMicContinueRef.current) {
        try {
          rec.start();
        } catch {
          stopRemoteMicCapture();
        }
      }
    };

    try {
      rec.start();
    } catch {
      // keep audio stream open with text fallback notice
    }
  };

  const handleEndRemoteSpeaking = () => {
    stopRemoteMicCapture();
    setRemoteMicError(null);
    onUpdateRoom(room.id, (prev) => {
      const hostMember = prev.members.find((m) => m.role === '主持人');
      return {
        ...prev,
        activeSpeakerId:
          prev.activeSpeakerId === currentGuestId
            ? !prev.humanInterpretationEnabled
              ? hostMember?.id || ''
              : ''
            : prev.activeSpeakerId,
        members: prev.members.map((m) =>
          m.id === currentGuestId || m.name === currentGuestName
            ? { ...m, role: (m.role === '主持人' ? '主持人' : '听众') as RoleType, micReady: false }
            : m
        ),
        speakerRequests: (prev.speakerRequests || []).map((r) =>
          (r.memberId && currentGuestId
            ? r.memberId === currentGuestId
            : r.requesterName === currentGuestName) && r.status === 'approved'
            ? { ...r, status: 'ended' as const }
            : r
        ),
      };
    });
    onRecordAudit('入场策略变更', room.name, `${currentGuestName} 结束远程发言并切回听众身份。`);
    setRecoveryLog('已结束发言，恢复听众收听');
  };

  const handleAttemptJoin = (e: React.FormEvent) => {
    e.preventDefault();
    processJoinWithCode(inviteInput);
  };

  const handlePlayToggle = () => {
    if (playbackState === 'playing') {
      audioEngine.stopAllTones();
      setIsPlaying(false);
      setUserIntentPaused(true);
      setPlaybackState('paused');
      setRecoveryLog(t.audience.pausedAudio);
    } else {
      const sampleText =
        latestUtterance?.sourceText || '海防仓的验收改到 2026 年 12 月 4 日下午 3 点。';
      const targetText =
        latestUtterance?.confirmedTranslation ||
        latestUtterance?.draftTranslation ||
        'Việc nghiệm thu kho Hải Phòng được dời sang 3 giờ chiều ngày 4 tháng 12 năm 2026.';

      const effectiveOrigVol =
        listenMode === 'mixed' ? originalVolume : listenMode === 'original' ? masterVolume : 0;
      const effectiveInterpVol =
        listenMode === 'mixed' ? interpretedVolume : listenMode === 'interpreted' ? masterVolume : 0;

      const playbackLang =
        latestUtterance?.targetLang ||
        (selectedAudienceSubLang !== '__mutual__' ? selectedAudienceSubLang : room.targetLang);

      audioEngine.playDualTrackSample(
        listenMode,
        effectiveOrigVol,
        effectiveInterpVol,
        sampleText,
        targetText,
        playbackLang
      );
      setIsPlaying(true);
      setUserIntentPaused(false);
      setPlaybackState('playing');
      setRecoveryLog(
        `${t.audience.playingAudioLive} · ${
          listenMode === 'interpreted'
            ? t.audience.modeInterpreted
            : listenMode === 'original'
            ? t.audience.modeOriginal
            : t.audience.modeMixed
        }`
      );
    }
  };

  const handleModeSwitch = (mode: ListenMode) => {
    setListenMode(mode);
    if (userIntentPaused) {
      setRecoveryLog(`${t.audience.pausedAudio}`);
      return;
    }
    if (isPlaying) {
      const sampleText = latestUtterance?.sourceText || '海防仓的验收改到 2026 年 12 月 4 日下午 3 点。';
      const targetText =
        latestUtterance?.confirmedTranslation ||
        'Việc nghiệm thu kho Hải Phòng được dời sang 3 giờ chiều ngày 4 tháng 12 năm 2026.';
      audioEngine.playDualTrackSample(
        mode,
        originalVolume,
        interpretedVolume,
        sampleText,
        targetText,
        room.targetLang
      );
      setRecoveryLog(
        `${t.audience.playingAudioLive} · ${
          mode === 'interpreted'
            ? t.audience.modeInterpreted
            : mode === 'original'
            ? t.audience.modeOriginal
            : t.audience.modeMixed
        }`
      );
    }
  };

  const simulateInterrupt = (kind: 'network' | 'lockscreen' | 'call' | 'autoplay-blocked') => {
    audioEngine.stopAllTones();
    setIsPlaying(false);

    if (kind === 'autoplay-blocked') {
      setPlaybackState('blocked');
      setRecoveryLog(t.audience.clickResume);
      return;
    }

    setPlaybackState('reconnecting');
    const desc =
      kind === 'network'
        ? t.audience.btnWifi5g
        : kind === 'lockscreen'
        ? t.audience.btnLockscreen
        : t.audience.btnCall;
    setRecoveryLog(`${t.audience.reconnectingAudio} (${desc})`);

    setTimeout(() => {
      if (userIntentPaused) {
        setPlaybackState('paused');
        setRecoveryLog(`${desc} · ${t.audience.pausedAudio}`);
      } else {
        setPlaybackState('playing');
        setIsPlaying(true);
        audioEngine.playTestTone('interpreter', 0.2);
        setRecoveryLog(`${desc} · ${t.audience.playingAudioLive} (1.8s)`);
      }
    }, 900);
  };

  const entryErrorBanner = () => {
    if (isStandaloneJoin && requestedJoinCode && requestedJoinCode !== room.inviteCode) {
      return { title: t.audience.simStates.expired, desc: `Code: ${requestedJoinCode}` };
    }
    if (
      room.status === '已结束' ||
      room.status === '可审阅' ||
      room.status === '已发布'
    ) {
      return { title: statusName('已结束'), desc: t.archive.deniedGuestDesc };
    }
    if ((!embeddedPreview && !room.entryOpen) || entrySim === 'closed') {
      return { title: t.audience.simStates.closed, desc: room.inviteCode };
    }
    if (entrySim === 'expired') {
      return { title: t.audience.simStates.expired, desc: `Code: ${room.inviteCode}` };
    }
    if (entrySim === 'full') {
      return { title: t.audience.simStates.full, desc: '30/30' };
    }
    if (entrySim === 'ended') {
      return { title: statusName('已结束'), desc: t.archive.deniedGuestDesc };
    }
    if (entrySim === 'removed') {
      return { title: t.audience.simStates.removed, desc: t.audience.captionsDisabledDesc };
    }
    return null;
  };

  const errInfo = entryErrorBanner();

  const handleRetryLookup = async (codeToTry: string) => {
    const clean = codeToTry.trim();
    if (!clean || !onRetryJoinLookup) return;
    setRetryingJoinLookup(true);
    try {
      await onRetryJoinLookup(clean);
    } finally {
      setRetryingJoinLookup(false);
    }
  };

  const renderListenerPlayerCard = () => {
    if (isStandaloneJoin && joinNotFoundCode) {
      return (
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden max-w-[460px] w-full mx-auto">
          <div className="p-8 text-center space-y-4">
            <AlertCircle className="w-9 h-9 text-amber-600 mx-auto" />
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-slate-900">
                未找到邀请码对应的会议
              </h3>
              <p className="text-xs text-slate-500 font-mono">Code: {joinNotFoundCode}</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed pt-1">
                请确认主持人已在当前服务环境中创建并开启该会议，或输入新的 6 位数字邀请码重试。
              </p>
            </div>

            {onRetryJoinLookup && (
              <div className="space-y-2.5 pt-1 max-w-xs mx-auto">
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={manualJoinCodeInput}
                    onChange={(e) => setManualJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="输入 6 位邀请码"
                    className="flex-1 h-9 px-3 text-center font-mono text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    disabled={retryingJoinLookup || !manualJoinCodeInput.trim()}
                    onClick={() => void handleRetryLookup(manualJoinCodeInput)}
                    className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg whitespace-nowrap"
                  >
                    进入会议
                  </button>
                </div>
                <button
                  type="button"
                  disabled={retryingJoinLookup}
                  onClick={() => void handleRetryLookup(joinNotFoundCode)}
                  className="w-full h-9 px-4 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${retryingJoinLookup ? 'animate-spin' : ''}`} />
                  <span>{retryingJoinLookup ? '正在重新查找...' : '重新检测该邀请码'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
    <div
      className={`bg-white rounded-xl border border-slate-200/90 overflow-hidden ${
        singleScreenGuestMode || terminal === 'app-native' || terminal === 'h5-mobile'
          ? 'max-w-[460px] w-full mx-auto'
          : 'w-full'
      }`}
    >
      {/* Player Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-sm font-semibold text-slate-900 truncate">{room.name}</div>
            {room.humanInterpretationEnabled && (
              <span className="text-[11px] font-medium text-[#2563EB] whitespace-nowrap">
                含人工同传
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span>
              {room.humanInterpretationEnabled
                ? `${getCatalogLangLabel(fixedSrcLang, locale)} → ${getCatalogLangLabel(room.targetLang, locale)}`
                : roomLangMode === 'bilingual'
                ? `双语言互转：${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
                : roomLangMode === 'multilingual'
                ? `多语识别(${multiInputLangs.map((c) => getCatalogLangLabel(c, locale)).join('/')}) · 输出 ${activeAudienceSubLabel}`
                : `${getCatalogLangLabel(fixedSrcLang, locale)} → ${activeAudienceSubLabel}`}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                room.status === '直播中'
                  ? 'text-emerald-700 font-medium'
                  : room.status === '暂停'
                  ? 'text-amber-700 font-medium'
                  : ''
              }
            >
              {statusName(room.status)}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                isInterpreterParticipant
                  ? 'text-emerald-700 font-medium'
                  : isApprovedSpeaker
                  ? 'text-[#2563EB] font-medium'
                  : ''
              }
            >
              {isHostParticipant
                ? '主持人'
                : isPrimaryInterpreterParticipant
                ? '人工译员（主）'
                : currentParticipantRole === '替补译员'
                ? '人工译员（替补）'
                : isApprovedSpeaker
                ? '发言人'
                : '听众'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasMultipleOutputDevices && (
            <select
              aria-label="选择播放设备"
              value={selectedOutputDeviceId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedOutputDeviceId(nextId);
                const label = outputDevices.find((d) => d.id === nextId)?.label || '系统默认音频输出';
                setRecoveryLog(`已切换播放设备：${label}`);
              }}
              className="h-8 max-w-[145px] px-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer truncate"
            >
              {outputDevices.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.label}
                </option>
              ))}
            </select>
          )}

          {isJoined && !embeddedPreview && (
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="h-8 px-2.5 text-xs font-medium text-rose-600 bg-rose-50/70 hover:bg-rose-100 border border-rose-200/80 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
              title="离开房间并断开实时音频链路"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>离开房间</span>
            </button>
          )}
        </div>
      </div>

      {errInfo ? (
        <div className="p-10 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900">{errInfo.title}</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            {entrySim === 'ended'
              ? '主持人已结束本场会议，所有成员已退出实时音频链路。'
              : entrySim === 'removed'
              ? '您已被主持人移出房间，实时音频与字幕连接已断开。'
              : errInfo.desc}
          </p>
          <button
            type="button"
            onClick={() => {
              if (isStandaloneJoin && requestedJoinCode && onRetryJoinLookup) {
                void handleRetryLookup(requestedJoinCode);
                return;
              }
              setEntrySim('ok');
              setJoinedRoomId(null);
            }}
            className="h-9 px-4 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            {entrySim === 'ended' || entrySim === 'removed' ? '退出并返回入场页' : t.audience.retryJoin}
          </button>
        </div>
      ) : !viewerPwdUnlocked ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (viewerPwdInput.trim() === (room.viewerPassword || '').trim()) {
              setViewerPwdError('');
              setUnlockedViewerRoomIds((prev) => ({ ...prev, [room.id]: true }));
            } else {
              setViewerPwdError('访问密码不正确，请核对主持人提供的 4 位数字密码');
            }
          }}
          className="p-8 max-w-xs mx-auto text-center space-y-3"
        >
          <Lock className="w-7 h-7 text-[#2563EB] mx-auto" />
          <div className="text-sm font-semibold text-slate-900">该会议已启用密码访问</div>
          <p className="text-xs text-slate-500">请输入 4 位数字观看密码以接入实时音频与字幕</p>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={viewerPwdInput}
            onChange={(e) => {
              setViewerPwdInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setViewerPwdError('');
            }}
            placeholder="请输入 4 位密码"
            className="w-full h-10 px-3 text-center font-mono text-base tracking-[0.25em] border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
          {viewerPwdError && <p className="text-xs text-rose-600">{viewerPwdError}</p>}
          <button
            type="submit"
            disabled={viewerPwdInput.trim().length !== 4}
            className="w-full h-10 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg transition-colors"
          >
            验证并进入
          </button>
        </form>
      ) : !isJoined ? (
        <div className="p-6 space-y-3.5">
          {singleScreenGuestMode ? (
            <>
              <div className="text-center space-y-1 pb-1">
                <div className="text-sm font-semibold text-slate-900">
                  {!room.humanInterpretationEnabled
                    ? '点击进入全屏实时大屏字幕'
                    : '点击即可收听实时音频与翻译字幕'}
                </div>
                <p className="text-xs text-slate-500">
                  无需安装 App，进入后可随时切换字幕语种或举手发言
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAgreedRecordingNotice(true);
                  if (processJoinWithCode(room.inviteCode) && room.humanInterpretationEnabled) {
                    handlePlayToggle();
                  }
                }}
                className="w-full h-11 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
              >
                {!room.humanInterpretationEnabled ? (
                  <Maximize2 className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>
                  {!room.humanInterpretationEnabled ? '进入全屏大屏字幕' : '进入会议并开始收听'}
                </span>
              </button>
              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                进入即默认知悉本场会议实时字幕与音频规则
              </p>
            </>
          ) : (
            <div className="py-4 text-center">
              <p className="text-sm text-slate-500">{t.audience.pleaseJoinFirst}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 space-y-6">
          {room.status === '暂停' && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 text-xs text-amber-900">
              {t.audience.hostPausedBanner}
            </div>
          )}

          {/* Audio Track Player Controls with Equalizer Micro-Feedback */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handlePlayToggle}
                className={`flex-1 h-11 px-5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2.5 transition-colors ${
                  playbackState === 'playing'
                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {playbackState === 'playing' ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>{t.audience.activePause}</span>
                    <AudioEqualizerBars active />
                  </>
                ) : playbackState === 'blocked' ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.audience.clickResume}</span>
                  </>
                ) : playbackState === 'reconnecting' ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t.audience.reconnectingAudio}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{t.audience.startListeningDefault}</span>
                  </>
                )}
              </button>

              <div className="h-11 px-3 text-xs font-medium bg-slate-50 text-slate-600 rounded-lg inline-flex items-center gap-1.5 shrink-0">
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span>{playbackState === 'reconnecting' ? '重连中' : '已连接'}</span>
              </div>
            </div>

            {/* Crisp Inline Playback State Strip */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5 gap-2">
              <span className="inline-flex items-center gap-1.5 truncate">
                <AudioEqualizerBars active={playbackState === 'playing'} />
                <span className="truncate">{recoveryLog}</span>
              </span>
              <span className="text-slate-400 shrink-0 truncate max-w-[140px]">
                {outputDevices.find((d) => d.id === selectedOutputDeviceId)?.label || '系统默认音频输出'}
              </span>
            </div>

            {room.humanInterpretationEnabled || isInterpreterParticipant ? (
              isInterpreterParticipant ? (
                <div className="space-y-3">
                  <div
                    className={`px-3.5 py-3 rounded-xl border space-y-1.5 ${
                      interpreterMicError
                        ? 'bg-rose-50/70 border-rose-200/80'
                        : interpreterMicOn
                        ? 'bg-emerald-50/75 border-emerald-200/90'
                        : 'bg-slate-50/90 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900">
                        {isPrimaryInterpreterParticipant
                          ? '人工译员席 · 独立译音通道'
                          : '替补译员 · 监听待命'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                          interpreterMicError
                            ? 'bg-rose-100/80 border-rose-200 text-rose-700'
                            : interpreterMicOn
                            ? 'bg-emerald-100/90 border-emerald-200 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            interpreterMicError
                              ? 'bg-rose-500'
                              : interpreterMicOn
                              ? 'bg-emerald-500 animate-pulse'
                              : 'bg-slate-400'
                          }`}
                        />
                        {interpreterMicError
                          ? '麦克风不可用'
                          : interpreterMicOn
                          ? `译音输出中 · ${room.targetLang}`
                          : '已静音 · 通道待机'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      默认收听发言人原声；麦克风采集声音仅进入独立人工译音通道，关闭只停止个人译音输出，不影响整场会议。
                    </p>
                  </div>

                  {interpreterMicError && (
                    <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200/80 text-[11px] text-rose-700 flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{interpreterMicError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {isPrimaryInterpreterParticipant ? (
                      <button
                        type="button"
                        disabled={interpreterMicBusy}
                        onClick={() => void handleToggleInterpreterMic()}
                        className={`flex-1 h-10 px-4 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                          interpreterMicOn
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                        }`}
                      >
                        {interpreterMicOn ? (
                          <>
                            <AudioEqualizerBars active />
                            <span>关闭人工译音麦克风（仅停止个人输出）</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4" />
                            <span>{interpreterMicBusy ? '正在连接麦克风...' : '开启人工译音麦克风'}</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex-1 h-10 px-3 text-xs font-medium rounded-lg bg-slate-100 text-slate-500 inline-flex items-center justify-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        仅主译员可开启人工译音通道，等待主持人交接
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                        收听音量（发言人原声）
                      </span>
                      <span className="font-mono">{masterVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={masterVolume}
                      onChange={(e) => setMasterVolume(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {room.interpreterBroadcastPaused && (
                    <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>主持人已暂停人工译音广播，当前仅发言人原声与 AI 参考字幕保持实时。</span>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/80 rounded-lg">
                    {[
                      {
                        id: 'interpreted',
                        label: `人工同传译音 (${room.targetLang})`,
                        unavailable: Boolean(room.interpreterBroadcastPaused),
                      },
                      { id: 'original', label: `发言人原声 (${room.sourceLang})`, unavailable: false },
                      {
                        id: 'mixed',
                        label: '原声+译音混听',
                        unavailable: Boolean(room.interpreterBroadcastPaused),
                      },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={m.unavailable}
                        onClick={() => handleModeSwitch(m.id as ListenMode)}
                        title={m.unavailable ? '人工译音广播已暂停，暂不可选' : undefined}
                        className={`h-8 text-xs font-medium rounded-md transition-colors truncate px-1.5 ${
                          m.unavailable
                            ? 'text-slate-400 opacity-60 cursor-not-allowed'
                            : listenMode === m.id
                            ? 'bg-white text-[#2563EB] shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {listenMode === 'mixed' && !room.interpreterBroadcastPaused ? (
                    <div className="grid grid-cols-2 gap-4 pt-1">
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                          <span>发言人原声音量</span>
                          <span className="font-mono">{originalVolume}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={originalVolume}
                          onChange={(e) => setOriginalVolume(Number(e.target.value))}
                          className="w-full accent-[#2563EB]"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                          <span>人工同传译音音量</span>
                          <span className="font-mono">{interpretedVolume}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={interpretedVolume}
                          onChange={(e) => setInterpretedVolume(Number(e.target.value))}
                          className="w-full accent-emerald-600"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="pt-1">
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                          收听音量（
                          {listenMode === 'interpreted' && !room.interpreterBroadcastPaused
                            ? '人工同传译音'
                            : '发言人原声'}
                          ）
                        </span>
                        <span className="font-mono">{masterVolume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={masterVolume}
                        onChange={(e) => setMasterVolume(Number(e.target.value))}
                        className="w-full accent-[#2563EB]"
                      />
                    </div>
                  )}
                </>
              )
            ) : room.aiVoiceBroadcastEnabled ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/80 rounded-lg">
                  {[
                    { id: 'original', label: `发言人原声 (${room.sourceLang})` },
                    { id: 'interpreted', label: `AI 语音播报 (${activeAudienceSubLabel})` },
                    { id: 'mixed', label: '双轨混听' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModeSwitch(m.id as ListenMode)}
                      className={`h-8 text-xs font-medium rounded-md transition-colors truncate px-1.5 ${
                        listenMode === m.id
                          ? 'bg-white text-[#2563EB] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {listenMode === 'mixed' ? (
                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span>发言人原声音量</span>
                        <span className="font-mono">{originalVolume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={originalVolume}
                        onChange={(e) => setOriginalVolume(Number(e.target.value))}
                        className="w-full accent-[#2563EB]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span>AI 译音音量</span>
                        <span className="font-mono">{interpretedVolume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={interpretedVolume}
                        onChange={(e) => setInterpretedVolume(Number(e.target.value))}
                        className="w-full accent-emerald-600"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                        收听音量（{listenMode === 'interpreted' ? 'AI 语音播报' : '发言人原声'}）
                      </span>
                      <span className="font-mono">{masterVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={masterVolume}
                      onChange={(e) => setMasterVolume(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between text-[11px] text-slate-600">
                  <span>当前收听：发言人原声</span>
                  <span className="text-slate-400">
                    {roomLangMode === 'transcribe-only' ? '仅转写模式' : '未开启译音播报服务'}
                  </span>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                      发言人原声音量
                    </span>
                    <span className="font-mono">{masterVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={masterVolume}
                    onChange={(e) => setMasterVolume(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              </div>
            )}

            {/* Remote Speaking Request & Approved Mic Control (hidden for interpreters who control mic directly) */}
            {isJoined && !isInterpreterParticipant && (
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  isApprovedSpeaker
                    ? remoteMicActive
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-[#EEF4FF]/70 border-blue-200'
                    : isPendingSpeakRequest
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-slate-50/80 border-slate-200/80'
                }`}
              >
                {!isPendingSpeakRequest && !isApprovedSpeaker && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-600">
                      需要提问或补充发言？向主持人发起举手申请
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestToSpeak}
                      className="h-8 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Hand className="w-3.5 h-3.5" />
                      申请发言
                    </button>
                  </div>
                )}

                {isPendingSpeakRequest && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-medium text-amber-900">
                      发言申请已提交，等待主持人批准
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelSpeakRequest}
                      className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      取消申请
                    </button>
                  </div>
                )}

                {isApprovedSpeaker && (
                  <>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        {remoteMicActive ? (
                          <span className="text-emerald-800 inline-flex items-center gap-1.5">
                            <Mic className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                            正在发言 · 语音实时同步至主字幕
                          </span>
                        ) : (
                          <span className="text-[#1D4ED8] inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                            已获得发言权限，请开启麦克风
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!remoteMicActive && roomLangMode !== 'fixed' && (
                          <select
                            aria-label="发言语种"
                            value={remoteSpeechLang}
                            onChange={(e) => setRemoteSpeechLang(e.target.value)}
                            className="h-8 px-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
                          >
                            {(roomLangMode === 'bilingual'
                              ? [bilingualA, bilingualB]
                              : multiInputLangs
                            ).map((code) => (
                              <option key={code} value={code}>
                                发言：{getCatalogLangLabel(code, locale)}
                              </option>
                            ))}
                          </select>
                        )}
                        {!remoteMicActive && (
                          <button
                            type="button"
                            onClick={() => void handleStartRemoteMic()}
                            className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 shadow-xs"
                          >
                            <Mic className="w-3.5 h-3.5" />
                            点击开麦讲话
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleEndRemoteSpeaking}
                          className="h-9 px-3 text-xs font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg inline-flex items-center gap-1"
                        >
                          <MicOff className="w-3.5 h-3.5" />
                          结束发言
                        </button>
                      </div>
                    </div>

                    {remoteMicActive && remoteInterimText && (
                      <div className="px-3 py-2 rounded-lg bg-white/80 border border-emerald-200/70 text-xs text-slate-700">
                        <span className="text-emerald-700 font-medium mr-1.5">识别中:</span>
                        {remoteInterimText}
                      </div>
                    )}

                    {remoteMicError && (
                      <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200/80 rounded-lg px-3 py-2">
                        {remoteMicError}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitRemoteUtterance(remoteSpeechText);
                      }}
                      className="flex items-center gap-2 pt-0.5"
                    >
                      <input
                        type="text"
                        value={remoteSpeechText}
                        onChange={(e) => setRemoteSpeechText(e.target.value)}
                        placeholder="或在此输入文字发言，同步翻译给全员..."
                        disabled={isSendingRemoteUtterance}
                        className="flex-1 h-8 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={isSendingRemoteUtterance || !remoteSpeechText.trim()}
                        className="h-8 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg inline-flex items-center gap-1 shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        发送
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Clean Live Captions Stream */}
          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <span>{t.audience.audienceCaptionsTitle}</span>
              </div>

              {(!room.humanInterpretationEnabled || room.audienceCaptionsEnabled) && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {roomLangMode === 'multilingual' && (
                    <span className="text-[11px] text-slate-500">输出语言:</span>
                  )}
                  <select
                    value={selectedAudienceSubLang}
                    onChange={(e) => void handleSwitchAudienceSubLang(e.target.value)}
                    className="h-7 px-2 text-[11px] bg-slate-50 border border-slate-200/80 rounded-md"
                    aria-label="Subtitle Language"
                  >
                    {roomLangMode === 'bilingual' && (
                      <option value="__mutual__">
                        自动互转（{getCatalogLangLabel(bilingualA, locale)} ↔{' '}
                        {getCatalogLangLabel(bilingualB, locale)}）
                      </option>
                    )}
                    {audienceSubtitleLangs.map((code) => (
                      <option key={code} value={code}>
                        {getCatalogLangLabel(code, locale)}
                      </option>
                    ))}
                  </select>
                  {translatingAudienceLang && (
                    <span className="text-[11px] text-[#2563EB]">翻译中...</span>
                  )}
                  <select
                    value={captionMode}
                    onChange={(e) => setCaptionMode(e.target.value as CaptionMode)}
                    className="h-7 px-2 text-[11px] bg-slate-50 border border-slate-200/80 rounded-md"
                  >
                    <option value="bilingual">{t.audience.captionModeBilingual}</option>
                    <option value="target">{t.audience.captionModeTarget}</option>
                    <option value="source">{t.audience.captionModeSource}</option>
                  </select>
                  <select
                    value={captionFontSize}
                    onChange={(e) => setCaptionFontSize(e.target.value as 'sm' | 'md' | 'lg')}
                    className="h-7 px-2 text-[11px] bg-slate-50 border border-slate-200/80 rounded-md"
                  >
                    <option value="sm">{t.audience.fontSm}</option>
                    <option value="md">{t.audience.fontMd}</option>
                    <option value="lg">{t.audience.fontLg}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setLargeCaptionOverlay(true)}
                    className="h-7 px-2 text-[11px] bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-md inline-flex items-center gap-1 text-slate-700"
                  >
                    <Maximize2 className="w-3 h-3" />
                    {t.audience.largeCaptionsBtn}
                  </button>
                </div>
              )}
            </div>

            {room.humanInterpretationEnabled && !room.audienceCaptionsEnabled && !isInterpreterParticipant ? (
              <div className="py-8 text-center space-y-1">
                <p className="text-xs font-medium text-slate-600">
                  {t.audience.captionsDisabledTitle}
                </p>
                <p className="text-[11px] text-slate-400">
                  {t.audience.captionsAuthOff}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {isInterpreterParticipant && hasAiRefTranslationIssue && (
                  <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      AI 参考译文暂不可用 — 发言人原声监听与人工译音通道不受影响，可继续同传
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-slate-600">
                    <input
                      type="checkbox"
                      checked={showDrafts}
                      onChange={(e) => setShowDrafts(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                    />
                    <span>{t.audience.showDrafts}</span>
                  </label>
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" /> {t.audience.subscribedLatest}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-[280px] overflow-y-auto pr-1">
                  {room.utterances
                    .filter((u) => showDrafts || u.status === 'confirmed' || isInterpreterParticipant)
                    .map((u) => {
                      const hasInterpreterConfirmed = Boolean(
                        room.humanInterpretationEnabled && u.interpreterConfirmedText?.trim()
                      );
                      const aiRefText = getAudienceUttTranslation(u);
                      const aiRefFailed = isUtteranceAiRefFailed(u);
                      const isEditingThisUtt = editingInterpUttId === u.id;
                      return (
                      <div key={u.id} className="py-3 space-y-1.5">
                        <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{u.timeLabel}</span>
                            <span>·</span>
                            <span>{u.speakerRole}</span>
                            <span>·</span>
                            <span>
                              {selectedAudienceSubLang === '__mutual__' && u.targetLang
                                ? getCatalogLangLabel(u.targetLang, locale)
                                : activeAudienceSubLabel}
                            </span>
                          </div>
                          {isPrimaryInterpreterParticipant &&
                            room.humanInterpretationEnabled &&
                            roomLangMode !== 'transcribe-only' &&
                            !isEditingThisUtt && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingInterpUttId(u.id);
                                  setEditingInterpDraft(u.interpreterConfirmedText || aiRefText || '');
                                }}
                                className="font-sans text-[11px] text-[#2563EB] hover:underline"
                              >
                                {hasInterpreterConfirmed ? '修改确认稿' : '校对确认'}
                              </button>
                            )}
                        </div>
                        {(captionMode === 'bilingual' || captionMode === 'source' || isInterpreterParticipant) && (
                          <div className="flex items-start gap-1.5">
                            {(room.humanInterpretationEnabled || isInterpreterParticipant) && (
                              <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                发言原文
                              </span>
                            )}
                            <p
                              className={`text-slate-700 ${
                                captionFontSize === 'lg'
                                  ? 'text-base'
                                  : captionFontSize === 'sm'
                                  ? 'text-xs'
                                  : 'text-sm'
                              }`}
                            >
                              {u.sourceText}
                            </p>
                          </div>
                        )}
                        {(captionMode === 'bilingual' || captionMode === 'target' || isInterpreterParticipant) &&
                          roomLangMode !== 'transcribe-only' && (
                            <div className="space-y-1.5">
                              {isEditingThisUtt ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const trimmed = editingInterpDraft.trim();
                                    onUpdateRoom(room.id, (prev) => ({
                                      ...prev,
                                      utterances: prev.utterances.map((item) =>
                                        item.id === u.id
                                          ? {
                                              ...item,
                                              interpreterConfirmedText: trimmed || undefined,
                                              interpreterConfirmedBy: trimmed
                                                ? currentGuestName || '主译员'
                                                : undefined,
                                              status: trimmed ? 'confirmed' : item.status,
                                            }
                                          : item
                                      ),
                                    }));
                                    setEditingInterpUttId(null);
                                    setEditingInterpDraft('');
                                  }}
                                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5"
                                >
                                  <input
                                    type="text"
                                    value={editingInterpDraft}
                                    onChange={(e) => setEditingInterpDraft(e.target.value)}
                                    placeholder="输入译员人工确认的译文..."
                                    autoFocus
                                    className="flex-1 h-8 px-2.5 text-xs bg-white border border-[#2563EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                                  />
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="submit"
                                      className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
                                    >
                                      保存
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingInterpUttId(null);
                                        setEditingInterpDraft('');
                                      }}
                                      className="h-8 px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs"
                                    >
                                      取消
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <>
                                  {hasInterpreterConfirmed && (
                                    <div className="flex items-start gap-1.5">
                                      <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-medium">
                                        人工确认
                                      </span>
                                      <p
                                        className={`font-medium text-emerald-900 ${
                                          captionFontSize === 'lg'
                                            ? 'text-lg'
                                            : captionFontSize === 'sm'
                                            ? 'text-xs'
                                            : 'text-sm'
                                        }`}
                                      >
                                        {u.interpreterConfirmedText}
                                      </p>
                                    </div>
                                  )}

                                  {(!hasInterpreterConfirmed || isInterpreterParticipant || captionMode === 'bilingual') && (
                                    <div className="flex items-start gap-1.5">
                                      {(room.humanInterpretationEnabled || isInterpreterParticipant) && (
                                        <span
                                          className={`shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                            aiRefFailed
                                              ? 'bg-amber-50 border-amber-200/80 text-amber-700'
                                              : 'bg-[#EEF4FF] border-blue-200/80 text-[#2563EB]'
                                          }`}
                                        >
                                          AI 参考译文
                                        </span>
                                      )}
                                      {aiRefFailed ? (
                                        <p className="text-xs italic text-amber-700/90 mt-0.5">
                                          AI 参考译文暂不可用（不影响继续人工同传）
                                        </p>
                                      ) : (
                                        <p
                                          className={`${
                                            hasInterpreterConfirmed
                                              ? 'text-slate-500 text-xs'
                                              : 'font-medium text-slate-900'
                                          } ${
                                            !hasInterpreterConfirmed &&
                                            (captionFontSize === 'lg'
                                              ? 'text-lg'
                                              : captionFontSize === 'sm'
                                              ? 'text-xs'
                                              : 'text-sm')
                                          }`}
                                        >
                                          {aiRefText}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                      </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    );
  };

  const isSubtitleMeeting = !room.humanInterpretationEnabled;

  const renderSubtitleFullscreenStage = () => {
    const visibleUtterances = room.utterances.slice(-10);
    const isSpeakerView = isApprovedSpeaker || previewAsSpeaker;

    return (
      <div
        className={
          embeddedPreview
            ? 'w-full h-[580px] rounded-xl bg-slate-950 text-white flex flex-col justify-between overflow-hidden border border-slate-800'
            : isRolePreview
            ? 'fixed inset-x-0 top-12 bottom-0 z-20 bg-slate-950 text-white flex flex-col justify-between'
            : 'fixed inset-0 z-40 bg-slate-950 text-white flex flex-col justify-between'
        }
      >
        {/* Top Slim Theatre Bar */}
        <div className="px-5 sm:px-8 py-3.5 border-b border-slate-800/80 bg-slate-950/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-3">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                room.status === '直播中'
                  ? 'bg-emerald-400 animate-pulse'
                  : room.status === '暂停'
                  ? 'bg-amber-400'
                  : 'bg-slate-500'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                  {room.name}
                </h2>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  · {statusName(room.status)}
                </span>
                {isSpeakerView && (
                  <span className="text-xs font-medium text-blue-400 whitespace-nowrap">
                    · 发言人{remoteMicActive ? '（正在收音）' : '已就绪'}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-400 mt-0.5 truncate">
                {roomLangMode === 'bilingual'
                  ? `双语言互转：${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
                  : roomLangMode === 'multilingual'
                  ? `多语识别 · 输出 ${activeAudienceSubLabel}`
                  : `${getCatalogLangLabel(fixedSrcLang, locale)} → ${activeAudienceSubLabel}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedAudienceSubLang}
              onChange={(e) => void handleSwitchAudienceSubLang(e.target.value)}
              className="h-8 px-2.5 text-xs bg-slate-900 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-blue-500"
              aria-label="选择字幕输出语言"
            >
              {roomLangMode === 'bilingual' && (
                <option value="__mutual__">
                  自动互转（{getCatalogLangLabel(bilingualA, locale)} ↔{' '}
                  {getCatalogLangLabel(bilingualB, locale)}）
                </option>
              )}
              {audienceSubtitleLangs.map((code) => (
                <option key={code} value={code}>
                  输出：{getCatalogLangLabel(code, locale)}
                </option>
              ))}
            </select>
            {translatingAudienceLang && (
              <span className="text-xs text-blue-400">翻译中...</span>
            )}

            <select
              value={captionMode}
              onChange={(e) => setCaptionMode(e.target.value as CaptionMode)}
              className="h-8 px-2.5 text-xs bg-slate-900 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-blue-500"
              aria-label="字幕显示模式"
            >
              <option value="bilingual">{t.audience.captionModeBilingual}</option>
              <option value="target">{t.audience.captionModeTarget}</option>
              <option value="source">{t.audience.captionModeSource}</option>
            </select>

            <select
              value={captionFontSize}
              onChange={(e) => setCaptionFontSize(e.target.value as 'sm' | 'md' | 'lg')}
              className="h-8 px-2.5 text-xs bg-slate-900 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-blue-500"
              aria-label="字幕字号"
            >
              <option value="sm">标准字号</option>
              <option value="md">大屏字号</option>
              <option value="lg">超大投屏</option>
            </select>

            {room.aiVoiceBroadcastEnabled ? (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-700 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    handleModeSwitch('original');
                    if (playbackState !== 'playing') handlePlayToggle();
                  }}
                  className={`h-7 px-2.5 rounded-md font-medium transition-colors ${
                    playbackState === 'playing' && listenMode === 'original'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  发言人原声
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleModeSwitch('interpreted');
                    if (playbackState !== 'playing') handlePlayToggle();
                  }}
                  className={`h-7 px-2.5 rounded-md font-medium transition-colors ${
                    playbackState === 'playing' && listenMode === 'interpreted'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  AI 译音
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleModeSwitch('mixed');
                    if (playbackState !== 'playing') handlePlayToggle();
                  }}
                  className={`h-7 px-2.5 rounded-md font-medium transition-colors ${
                    playbackState === 'playing' && listenMode === 'mixed'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  双轨混听
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handlePlayToggle}
                className={`h-8 px-3 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
                  playbackState === 'playing'
                    ? 'bg-blue-600/20 border-blue-500/60 text-blue-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
                title="收听发言人原声"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{playbackState === 'playing' ? '停止原声' : '收听发言人原声'}</span>
              </button>
            )}

            {isInterpreterParticipant ? (
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                    interpreterMicError
                      ? 'bg-rose-950/60 border-rose-700/70 text-rose-200'
                      : interpreterMicOn
                      ? 'bg-emerald-950/70 border-emerald-600/70 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      interpreterMicError
                        ? 'bg-rose-400'
                        : interpreterMicOn
                        ? 'bg-emerald-400 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {interpreterMicError
                      ? '麦克风异常'
                      : interpreterMicOn
                      ? `人工译音输出中 · ${room.targetLang}`
                      : '译音已静音'}
                  </span>
                </span>
                {isPrimaryInterpreterParticipant && (
                  <button
                    type="button"
                    disabled={interpreterMicBusy}
                    onClick={() => void handleToggleInterpreterMic()}
                    title="关闭只停止个人译音输出，不影响整场会议"
                    className={`h-8 px-3 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60 ${
                      interpreterMicOn
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                    }`}
                  >
                    {interpreterMicOn ? (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>关闭译音麦</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="w-3.5 h-3.5" />
                        <span>开启译音麦</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <>
                {isJoined && !isSpeakerView && !isPendingSpeakRequest && (
                  <button
                    type="button"
                    onClick={handleRequestToSpeak}
                    className="h-8 px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Hand className="w-3.5 h-3.5" />
                    <span>申请发言</span>
                  </button>
                )}

                {isPendingSpeakRequest && !isSpeakerView && (
                  <button
                    type="button"
                    onClick={handleCancelSpeakRequest}
                    className="h-8 px-3 text-xs font-medium text-amber-200 bg-amber-950/60 border border-amber-700/70 hover:bg-amber-900/60 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>等待批准 · 取消申请</span>
                  </button>
                )}
              </>
            )}

            {isJoined && !embeddedPreview && (
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="h-8 px-3 text-xs font-medium text-slate-300 bg-slate-900 border border-slate-700 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>退出</span>
              </button>
            )}
          </div>
        </div>

        {isInterpreterParticipant && hasAiRefTranslationIssue && (
          <div className="px-6 py-2 bg-amber-950/70 border-b border-amber-800/60 text-xs text-amber-200 flex items-center justify-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>AI 参考译文暂不可用 — 发言人原声与独立人工译音通道不受影响，可继续同传</span>
          </div>
        )}

        {isInterpreterParticipant && interpreterMicError && (
          <div className="px-6 py-2 bg-rose-950/70 border-b border-rose-800/60 text-xs text-rose-200 flex items-center justify-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{interpreterMicError}</span>
          </div>
        )}

        {room.status === '暂停' && (
          <div className="px-6 py-2 bg-amber-950/70 border-b border-amber-800/60 text-xs text-amber-200 text-center">
            {t.audience.hostPausedBanner}
          </div>
        )}

        {/* Fullscreen Large-Screen Subtitles Stream */}
        <div
          ref={subtitleScrollRef}
          style={{ colorScheme: 'dark' }}
          className="flex-1 overflow-y-auto projection-scroll px-6 sm:px-14 py-8 flex flex-col"
        >
          {visibleUtterances.length === 0 && !(remoteMicActive && remoteInterimText) ? (
            <div className="max-w-3xl mx-auto text-center space-y-3 my-auto">
              <div className="text-2xl sm:text-3xl font-semibold text-slate-200">
                {room.status === '待开始'
                  ? '会议尚未开始，实时大屏字幕已准备就绪'
                  : '等待发言人讲话...'}
              </div>
              <p className="text-sm text-slate-400">
                {isSpeakerView
                  ? '您可在下方直接开启麦克风或输入文字发言，全员大屏字幕将实时同步翻译'
                  : '支持在右上角自由切换字幕输出语言与显示模式'}
              </p>
            </div>
          ) : (
            <div className="max-w-5xl w-full mx-auto space-y-7 my-auto">
              {visibleUtterances.map((u, idx) => {
                const isLatest = idx === visibleUtterances.length - 1;
                const srcCode =
                  u.detectedSourceLang || detectTextLangCode(u.sourceText, fixedSrcLang);
                const tgtCode =
                  selectedAudienceSubLang === '__mutual__'
                    ? u.targetLang || (srcCode === bilingualA ? bilingualB : bilingualA)
                    : selectedAudienceSubLang;

                return (
                  <div
                    key={u.id}
                    className={`space-y-1.5 transition-opacity ${
                      isLatest ? 'opacity-100' : 'opacity-45 hover:opacity-80'
                    }`}
                  >
                    <div className="text-xs text-slate-400 font-mono flex items-center gap-2">
                      <span>{u.timeLabel}</span>
                      <span>·</span>
                      <span className="font-sans">{u.speakerRole}</span>
                      <span>·</span>
                      <span className="font-sans">
                        {getCatalogLangLabel(srcCode, locale)} → {getCatalogLangLabel(tgtCode, locale)}
                      </span>
                    </div>
                    {(captionMode === 'bilingual' || captionMode === 'source') && (
                      <p
                        className={`text-slate-300 leading-relaxed ${
                          captionFontSize === 'lg'
                            ? 'text-xl sm:text-2xl'
                            : captionFontSize === 'sm'
                            ? 'text-sm sm:text-base'
                            : 'text-base sm:text-lg'
                        }`}
                      >
                        {u.sourceText}
                      </p>
                    )}
                    {(captionMode === 'bilingual' || captionMode === 'target' || isInterpreterParticipant) && (
                      isUtteranceAiRefFailed(u) ? (
                        <p className="text-sm italic text-amber-300/90">
                          {isInterpreterParticipant
                            ? 'AI 参考译文暂不可用（不影响继续人工同传）'
                            : '译文暂不可用'}
                        </p>
                      ) : (
                        <p
                          className={`font-semibold text-white leading-snug ${
                            captionFontSize === 'lg'
                              ? 'text-3xl sm:text-5xl'
                              : captionFontSize === 'sm'
                              ? 'text-xl sm:text-2xl'
                              : 'text-2xl sm:text-4xl'
                          }`}
                        >
                          {getAudienceUttTranslation(u)}
                        </p>
                      )
                    )}
                  </div>
                );
              })}

              {remoteMicActive && remoteInterimText && (
                <div className="pt-2 border-t border-slate-800/80 space-y-1">
                  <div className="text-xs text-emerald-400 font-medium">正在语音识别...</div>
                  <p className="text-xl sm:text-2xl text-slate-200">{remoteInterimText}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Dock: Approved/Invited Speaker Mic & Text Composer, or Minimal Status Footer */}
        {isSpeakerView ? (
          <div className="px-5 sm:px-8 py-3.5 border-t border-slate-800/90 bg-slate-900/95 shrink-0">
            <div className="max-w-5xl mx-auto space-y-2">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                {remoteMicActive ? (
                  <button
                    type="button"
                    onClick={stopRemoteMicCapture}
                    className="h-10 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-2 shrink-0"
                  >
                    <Mic className="w-4 h-4 animate-pulse" />
                    <span>正在收音 · 点击闭麦</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartRemoteMic()}
                    className="h-10 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-2 shrink-0"
                  >
                    <Mic className="w-4 h-4" />
                    <span>点击开麦讲话</span>
                  </button>
                )}

                {!remoteMicActive && roomLangMode !== 'fixed' && (
                  <select
                    aria-label="发言语种"
                    value={remoteSpeechLang}
                    onChange={(e) => setRemoteSpeechLang(e.target.value)}
                    className="h-10 px-2.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-slate-100 shrink-0"
                  >
                    {(roomLangMode === 'bilingual' ? [bilingualA, bilingualB] : multiInputLangs).map(
                      (code) => (
                        <option key={code} value={code}>
                          说{getCatalogLangLabel(code, locale)}
                        </option>
                      )
                    )}
                  </select>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitRemoteUtterance(remoteSpeechText);
                  }}
                  className="flex-1 flex items-center gap-2 min-w-[200px]"
                >
                  <input
                    type="text"
                    value={remoteSpeechText}
                    onChange={(e) => setRemoteSpeechText(e.target.value)}
                    placeholder="也可直接输入文字发言，实时生成全屏翻译字幕..."
                    disabled={isSendingRemoteUtterance}
                    className="flex-1 h-10 px-3.5 text-xs bg-slate-800 border border-slate-700 text-white placeholder:text-slate-400 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={isSendingRemoteUtterance || !remoteSpeechText.trim()}
                    className="h-10 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-700 disabled:text-slate-400 rounded-lg inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>发送</span>
                  </button>
                </form>

                {!previewAsSpeaker && !embeddedPreview && (
                  <button
                    type="button"
                    onClick={handleEndRemoteSpeaking}
                    className="h-10 px-3 text-xs font-medium text-rose-300 bg-rose-950/60 border border-rose-800/80 hover:bg-rose-900/60 rounded-lg inline-flex items-center gap-1.5 shrink-0"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    <span>结束发言</span>
                  </button>
                )}
              </div>

              {remoteMicError && (
                <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-800/70 rounded-lg px-3 py-1.5">
                  {remoteMicError}
                </div>
              )}
            </div>
          </div>
        ) : isInterpreterParticipant ? (
          <div className="px-5 sm:px-8 py-2.5 border-t border-slate-800 bg-slate-900/80 text-xs text-slate-400 flex items-center justify-between gap-3 flex-wrap shrink-0">
            <span className="inline-flex items-center gap-2">
              <Headphones className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                独立人工译音通道 ·{' '}
                {interpreterMicOn ? (
                  <strong className="text-emerald-300 font-medium">正在输出译音</strong>
                ) : (
                  <span>已静音（不影响整场会议）</span>
                )}
              </span>
            </span>
            <span className="font-mono">
              原声监听中 · 已同步 {room.utterances.length} 条原文
            </span>
          </div>
        ) : (
          <div className="px-5 sm:px-8 py-2.5 border-t border-slate-900 text-xs text-slate-500 flex items-center justify-between shrink-0">
            <span>
              VAMX 实时大屏字幕 · {room.activeAudienceCount} 人在线
            </span>
            <span className="font-mono">已同步 {room.utterances.length} 条字幕</span>
          </div>
        )}
      </div>
    );
  };

  // Helpers for redesigned standalone join / ended / status screens
  const formatRoomDuration = (r: InterpretationRoom): string => {
    const totalSec = Math.max(
      r.tracks.original.durationSec || 0,
      r.tracks.interpreted.durationSec || 0,
      r.utterances.length > 0 ? r.utterances[r.utterances.length - 1].timestampSec : 0
    );
    if (totalSec <= 0) return '—';
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  };

  const getLanguageDirectionText = (): string => {
    if (room.humanInterpretationEnabled) {
      return `${getCatalogLangLabel(fixedSrcLang, locale)} → ${getCatalogLangLabel(room.targetLang, locale)}`;
    }
    if (roomLangMode === 'bilingual') {
      return `${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`;
    }
    if (roomLangMode === 'multilingual') {
      return `${multiInputLangs.map((c) => getCatalogLangLabel(c, locale)).join('/')} → ${activeAudienceSubLabel}`;
    }
    if (roomLangMode === 'transcribe-only') {
      return `${getCatalogLangLabel(fixedSrcLang, locale)} · 仅转写`;
    }
    return `${getCatalogLangLabel(fixedSrcLang, locale)} → ${activeAudienceSubLabel}`;
  };

  const isMeetingEndedState =
    entrySim === 'ended' ||
    room.status === '已结束' ||
    room.status === '可审阅' ||
    room.status === '已发布';

  const canViewEndedCaptions =
    Boolean(room.postMeetingCaptionsAllowed) &&
    room.utterances.length > 0 &&
    (!room.humanInterpretationEnabled || room.audienceCaptionsEnabled);

  const handleCopyEndedTranscript = () => {
    const text = room.utterances
      .map((u) => {
        const tr = getAudienceUttTranslation(u);
        if (endedCaptionMode === 'source') return `[${u.timeLabel}] ${u.speakerRole}: ${u.sourceText}`;
        if (endedCaptionMode === 'target') return `[${u.timeLabel}] ${tr}`;
        return `[${u.timeLabel}] ${u.speakerRole}\n${u.sourceText}\n${tr}`;
      })
      .join('\n\n');
    try {
      void navigator.clipboard.writeText(text);
      setCopiedEndedTranscript(true);
      setTimeout(() => setCopiedEndedTranscript(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStandaloneJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inviteInput.replace(/\D/g, '').slice(0, 6);
    setJoinCodeError(null);
    if (clean.length !== 6) {
      setJoinCodeError(
        locale === 'en'
          ? 'Please enter a valid 6-digit invite code.'
          : locale === 'vi'
          ? 'Vui lòng nhập mã mời gồm 6 chữ số.'
          : '请输入完整的 6 位数字邀请码'
      );
      return;
    }
    if (!agreedRecordingNotice) {
      setJoinCodeError(
        locale === 'en'
          ? 'Please confirm the notice below before joining.'
          : locale === 'vi'
          ? 'Vui lòng xác nhận lưu ý bên dưới trước khi vào.'
          : '请先勾选下方的提示后再进入'
      );
      return;
    }

    const matchedLocal = activeRooms.find((r) => r.inviteCode === clean);
    if (!matchedLocal && onRetryJoinLookup) {
      setRetryingJoinLookup(true);
      try {
        await onRetryJoinLookup(clean);
      } finally {
        setRetryingJoinLookup(false);
      }
      return;
    }

    const target = matchedLocal || room;
    const ok = processJoinWithCode(
      clean,
      requestedSpeakerName ? '受邀发言人链接' : '邀请链接直连'
    );
    if (ok && target.humanInterpretationEnabled) {
      handlePlayToggle();
    }
  };

  const renderStandaloneNotFoundCard = () => (
    <div className="w-full max-w-[420px] mx-auto bg-white rounded-[20px] border border-slate-200/70 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.10)] overflow-hidden vamx-float-in">
      <div className="px-7 sm:px-8 pt-9 pb-8 text-center space-y-5">
        <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight text-balance">
            {locale === 'en'
              ? "Couldn't find this meeting"
              : locale === 'vi'
              ? 'Không tìm thấy cuộc họp này'
              : '没找到这场会议'}
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            {locale === 'en'
              ? 'Double-check the 6-digit code with the host, or enter a new code below.'
              : locale === 'vi'
              ? 'Vui lòng kiểm tra lại mã 6 số với người chủ trì hoặc nhập mã mới bên dưới.'
              : '请核对邀请码是否正确，或联系主持人确认会议已开始。'}
          </p>
          <p className="text-xs font-mono tabular-nums text-slate-400 tracking-[0.18em]">
            {joinNotFoundCode}
          </p>
        </div>

        {onRetryJoinLookup && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRetryLookup(manualJoinCodeInput);
            }}
            className="space-y-3 pt-1 text-left"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                {locale === 'en' ? 'Invite Code' : locale === 'vi' ? 'Mã mời' : '邀请码'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={manualJoinCodeInput}
                onChange={(e) => setManualJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full h-11 px-4 text-center font-mono tabular-nums text-base font-medium tracking-[0.26em] text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB] focus:ring-3 focus:ring-blue-600/10 transition-all"
              />
            </div>
            <button
              type="submit"
              disabled={retryingJoinLookup || manualJoinCodeInput.trim().length !== 6}
              className="w-full h-11 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 rounded-xl transition-colors"
            >
              {retryingJoinLookup
                ? locale === 'en'
                  ? 'Looking up...'
                  : '正在查找...'
                : locale === 'en'
                ? 'Join Meeting'
                : '进入会议'}
            </button>
          </form>
        )}

        <div className="flex items-center justify-center gap-4 pt-1 text-xs">
          {onRetryJoinLookup && joinNotFoundCode && (
            <button
              type="button"
              disabled={retryingJoinLookup}
              onClick={() => void handleRetryLookup(joinNotFoundCode)}
              className="text-slate-600 hover:text-slate-900 font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retryingJoinLookup ? 'animate-spin' : ''}`} />
              <span>{locale === 'en' ? 'Retry lookup' : '重新检测该邀请码'}</span>
            </button>
          )}
          {(onExitPreview || onReturnHome) && (
            <button
              type="button"
              onClick={() => (onExitPreview ? onExitPreview() : onReturnHome?.())}
              className="text-[#2563EB] hover:text-[#1D4ED8] font-medium transition-colors"
            >
              {locale === 'en' ? 'Back to home' : '返回首页'}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const renderStandaloneEndedCard = () => {
    const durationText = formatRoomDuration(room);
    const titleText = room.humanInterpretationEnabled
      ? locale === 'en'
        ? 'This session has ended'
        : locale === 'vi'
        ? 'Phiên phiên dịch đã kết thúc'
        : '本次传译已结束'
      : locale === 'en'
      ? 'This meeting has ended'
      : locale === 'vi'
      ? 'Cuộc họp đã kết thúc'
      : '这场会议已结束';

    return (
      <div className="w-full max-w-[520px] mx-auto space-y-5 vamx-float-in">
        <div className="bg-white rounded-[20px] border border-slate-200/70 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.10)] overflow-hidden">
          <div className="px-7 sm:px-10 pt-10 pb-8 text-center space-y-6">
            <div className="w-11 h-11 rounded-full bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center mx-auto">
              <Check className="w-5 h-5" strokeWidth={2.5} />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight text-balance">
                {titleText}
              </h1>
              <p className="text-sm text-slate-600">{room.name}</p>
            </div>

            {/* Clean unboxed session metadata summary */}
            <div className="border-y border-slate-100 py-4 grid grid-cols-3 gap-3 text-center">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] text-slate-400">
                  {locale === 'en' ? 'Languages' : locale === 'vi' ? 'Ngôn ngữ' : '语言'}
                </div>
                <div className="text-xs sm:text-sm font-medium text-slate-800 truncate">
                  {getLanguageDirectionText()}
                </div>
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] text-slate-400 inline-flex items-center justify-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{locale === 'en' ? 'Duration' : locale === 'vi' ? 'Thời lượng' : '时长'}</span>
                </div>
                <div className="text-xs sm:text-sm font-medium font-mono tabular-nums text-slate-800">
                  {durationText}
                </div>
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] text-slate-400">
                  {locale === 'en' ? 'Captions' : locale === 'vi' ? 'Phụ đề' : '字幕'}
                </div>
                <div className="text-xs sm:text-sm font-medium font-mono tabular-nums text-slate-800">
                  {room.utterances.length}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
              {canViewEndedCaptions
                ? locale === 'en'
                  ? 'This invite code is no longer active. You can review the captions below as authorized by the host.'
                  : locale === 'vi'
                  ? 'Mã mời không còn hiệu lực. Bạn có thể xem lại phụ đề theo quyền do người tạo cấp.'
                  : '邀请码已结束使用。创建人已开启会后字幕回看，你可以在下方查看本场字幕。'
                : locale === 'en'
                ? 'This invite code is no longer active. Post-meeting captions and recordings are private by default — contact the host for access.'
                : locale === 'vi'
                ? 'Mã mời không còn hiệu lực. Nội dung sau cuộc họp mặc định không mở công khai — liên hệ người tạo để được cấp quyền.'
                : '邀请码已结束使用。会后字幕与录音默认不对外开放，如需访问请联系创建人单独授权。'}
            </p>

            {/* Primary & secondary actions */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (onExitPreview) {
                    onExitPreview();
                    return;
                  }
                  if (onReturnHome) {
                    onReturnHome();
                    return;
                  }
                  setShowSwitchCodeInput((v) => !v);
                }}
                className="w-full sm:w-auto h-10 px-6 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>
                  {onExitPreview
                    ? locale === 'en'
                      ? 'Back to Workbench'
                      : '返回工作台'
                    : locale === 'en'
                    ? 'Back to Meetings'
                    : locale === 'vi'
                    ? 'Quay lại danh sách'
                    : '返回列表'}
                </span>
              </button>

              {canViewEndedCaptions && (
                <button
                  type="button"
                  onClick={() => setShowEndedTranscript((v) => !v)}
                  className="w-full sm:w-auto h-10 px-5 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>
                    {showEndedTranscript
                      ? locale === 'en'
                        ? 'Hide Transcript'
                        : '收起字幕记录'
                      : locale === 'en'
                      ? 'View Transcript'
                      : '查看本场字幕'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      showEndedTranscript ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}
            </div>

            {onRetryJoinLookup && (
              <div className="pt-1">
                {!showSwitchCodeInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSwitchCodeInput(true);
                      setSwitchCodeValue('');
                    }}
                    className="text-xs text-slate-400 hover:text-[#2563EB] transition-colors"
                  >
                    {locale === 'en' ? 'Have another invite code?' : '有新的邀请码？点此加入其他会议'}
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (switchCodeValue.trim().length === 6) {
                        void handleRetryLookup(switchCodeValue.trim());
                      }
                    }}
                    className="flex items-center gap-2 max-w-xs mx-auto pt-1"
                  >
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={switchCodeValue}
                      onChange={(e) => setSwitchCodeValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="输入 6 位邀请码"
                      className="flex-1 h-9 px-3 text-center font-mono tabular-nums text-sm tracking-[0.2em] border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="submit"
                      disabled={retryingJoinLookup || switchCodeValue.trim().length !== 6}
                      className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 rounded-lg whitespace-nowrap"
                    >
                      {locale === 'en' ? 'Join' : '加入'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Clean, calm, collapsible light-mode caption recap */}
          {showEndedTranscript && canViewEndedCaptions && (
            <div className="border-t border-slate-100 bg-slate-50/50">
              <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg">
                  {[
                    { id: 'bilingual', label: t.audience.captionModeBilingual },
                    { id: 'target', label: t.audience.captionModeTarget },
                    { id: 'source', label: t.audience.captionModeSource },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEndedCaptionMode(opt.id as CaptionMode)}
                      className={`h-7 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        endedCaptionMode === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleCopyEndedTranscript}
                  className="h-7 px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  {copiedEndedTranscript ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>复制记录</span>
                    </>
                  )}
                </button>
              </div>

              <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100 px-6">
                {room.utterances.map((u) => (
                  <div key={u.id} className="py-3.5 space-y-1">
                    <div className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-1.5">
                      <span>{u.timeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">{u.speakerRole}</span>
                    </div>
                    {(endedCaptionMode === 'bilingual' || endedCaptionMode === 'source') && (
                      <p className="text-xs text-slate-600 leading-relaxed">{u.sourceText}</p>
                    )}
                    {(endedCaptionMode === 'bilingual' || endedCaptionMode === 'target') &&
                      roomLangMode !== 'transcribe-only' && (
                        <p className="text-sm font-medium text-slate-900 leading-relaxed">
                          {getAudienceUttTranslation(u)}
                        </p>
                      )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {room.endedAt && (
          <p className="text-center text-[11px] text-slate-400 font-mono tabular-nums">
            {locale === 'en' ? 'Ended at' : '结束于'} {room.endedAt}
          </p>
        )}
      </div>
    );
  };

  const renderStandaloneStatusCard = () => {
    if (!errInfo) return null;
    if (isMeetingEndedState) return renderStandaloneEndedCard();

    const descText =
      entrySim === 'removed'
        ? '您已被主持人移出房间，实时音频与字幕连接已断开。'
        : entrySim === 'closed'
        ? '主持人已关闭当前会议入场入口，如需加入请联系主持人重新开启。'
        : entrySim === 'full'
        ? `当前房间人数已达上限（${room.activeAudienceCount}/${room.maxSeats}），请稍后再试。`
        : errInfo.desc;

    return (
      <div className="w-full max-w-[420px] mx-auto bg-white rounded-[20px] border border-slate-200/70 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.10)] overflow-hidden vamx-float-in">
        <div className="px-7 sm:px-8 pt-9 pb-8 text-center space-y-5">
          <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
              {errInfo.title}
            </h1>
            <p className="text-xs font-medium text-slate-500">{room.name}</p>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto pt-1">
              {descText}
            </p>
          </div>

          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                if (isStandaloneJoin && requestedJoinCode && onRetryJoinLookup) {
                  void handleRetryLookup(requestedJoinCode);
                  return;
                }
                setEntrySim('ok');
                setJoinedRoomId(null);
              }}
              className="h-10 px-5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors"
            >
              {entrySim === 'removed' ? '返回' : t.audience.retryJoin}
            </button>
            {(onExitPreview || onReturnHome) && (
              <button
                type="button"
                onClick={() => (onExitPreview ? onExitPreview() : onReturnHome?.())}
                className="h-10 px-4 text-sm font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors"
              >
                {locale === 'en' ? 'Back' : '返回首页'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderStandalonePasswordCard = () => (
    <div className="w-full max-w-[400px] mx-auto bg-white rounded-[20px] border border-slate-200/70 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.10)] overflow-hidden vamx-float-in">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (viewerPwdInput.trim() === (room.viewerPassword || '').trim()) {
            setViewerPwdError('');
            setUnlockedViewerRoomIds((prev) => ({ ...prev, [room.id]: true }));
          } else {
            setViewerPwdError('密码不太对，请确认主持人给的 4 位数字');
          }
        }}
        className="px-7 sm:px-8 pt-9 pb-8 text-center space-y-5"
      >
        <div className="w-11 h-11 rounded-full bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
            {locale === 'en' ? 'Enter meeting password' : locale === 'vi' ? 'Nhập mật khẩu cuộc họp' : '请输入密码进入会议'}
          </h1>
          <p className="text-xs text-slate-500">{room.name}</p>
          <p className="text-xs text-slate-400 pt-0.5">
            {locale === 'en' ? '4-digit code from the host' : '输入主持人提供的 4 位数字密码'}
          </p>
        </div>

        <div className="space-y-2 text-left">
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={viewerPwdInput}
            onChange={(e) => {
              setViewerPwdInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setViewerPwdError('');
            }}
            placeholder="••••"
            className="w-full h-12 px-4 text-center font-mono tabular-nums text-xl font-medium tracking-[0.45em] text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB] focus:ring-3 focus:ring-blue-600/10"
          />
          {viewerPwdError && (
            <p className="text-xs text-rose-600 text-center">{viewerPwdError}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={viewerPwdInput.trim().length !== 4}
          className="w-full h-11 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 rounded-xl transition-colors"
        >
          {locale === 'en' ? 'Continue' : '继续'}
        </button>
      </form>
    </div>
  );

  const renderStandaloneJoinCard = () => {
    const isCodeMatched = inviteInput.trim() === room.inviteCode && inviteInput.trim().length === 6;
    const showCodeInput = !isCodeMatched || editingInviteCode;
    const isInvitedSpeakerLink = Boolean(requestedSpeakerName);
    const recordingNoticeCopy =
      room.recordingEnabled === true
        ? room.humanInterpretationEnabled
          ? locale === 'en'
            ? 'I understand the transcript, translation, speaker audio, and interpreter audio will be saved as meeting records, managed by the host.'
            : locale === 'vi'
            ? 'Tôi hiểu rằng bản gốc, bản dịch, âm thanh diễn giả và phiên dịch sẽ được lưu làm biên bản cuộc họp, do người tạo quản lý.'
            : '我了解会议原文、译文、发言人原声和译员广播音频将保存为会议记录，访问权限由创建人管理。'
          : locale === 'en'
          ? 'I understand the transcript, translation, and speaker audio will be saved as meeting records, managed by the host.'
          : locale === 'vi'
          ? 'Tôi hiểu rằng bản gốc, bản dịch và âm thanh diễn giả sẽ được lưu làm biên bản cuộc họp, do người tạo quản lý.'
          : '我了解会议原文、译文和发言人原声将保存为会议记录，访问权限由创建人管理。'
        : locale === 'en'
        ? 'I understand the transcript and translated captions will be saved as meeting records (audio is not recorded), managed by the host.'
        : locale === 'vi'
        ? 'Tôi hiểu rằng phụ đề gốc và bản dịch sẽ được lưu làm biên bản cuộc họp (không ghi âm), do người tạo quản lý.'
        : '我了解会议原文与译文字幕将保存为会议记录（本场不录制音频），访问权限由创建人管理。';

    return (
      <div className="w-full max-w-[420px] mx-auto bg-white rounded-[20px] border border-slate-200/70 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.10)] overflow-hidden vamx-float-in">
        {/* Meeting-First Header */}
        <div className="px-7 sm:px-8 pt-8 pb-6 space-y-2.5">
          <div className="text-xs flex items-center gap-1.5 flex-wrap text-slate-500">
            {room.humanInterpretationEnabled && (
              <>
                <span className="text-[#2563EB] font-medium">
                  {locale === 'en' ? 'Interpretation' : locale === 'vi' ? 'Phiên dịch' : '人工同传'}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span
              className={
                room.status === '直播中'
                  ? 'text-emerald-600 font-medium'
                  : room.status === '暂停'
                  ? 'text-amber-600 font-medium'
                  : 'text-slate-500'
              }
            >
              {room.status === '直播中'
                ? locale === 'en'
                  ? 'Live now'
                  : locale === 'vi'
                  ? 'Đang diễn ra'
                  : '进行中'
                : statusName(room.status)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {locale === 'en'
                ? `${room.activeAudienceCount} here`
                : locale === 'vi'
                ? `${room.activeAudienceCount} người`
                : `${room.activeAudienceCount} 人在线`}
            </span>
          </div>

          <h1 className="text-xl sm:text-[22px] font-semibold text-slate-900 tracking-tight leading-snug text-balance">
            {room.name}
          </h1>

          <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
            <span>{getLanguageDirectionText()}</span>
            {isInvitedSpeakerLink && (
              <>
                <span aria-hidden="true">·</span>
                <span>{locale === 'en' ? 'Speaker invite' : '受邀发言'}</span>
              </>
            )}
          </p>
        </div>

        {/* Calm Join Form */}
        <form
          onSubmit={(e) => void handleStandaloneJoinSubmit(e)}
          className="px-7 sm:px-8 pt-5 pb-7 border-t border-slate-100 space-y-5"
        >
          {showCodeInput ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="standalone-invite-code" className="text-xs font-medium text-slate-700">
                  {locale === 'en' ? 'Invite code' : locale === 'vi' ? 'Mã mời' : '邀请码'}
                </label>
                {isCodeMatched && (
                  <button
                    type="button"
                    onClick={() => setEditingInviteCode(false)}
                    className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {locale === 'en' ? 'Done' : '完成'}
                  </button>
                )}
              </div>
              <input
                id="standalone-invite-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus={editingInviteCode}
                value={inviteInput}
                onChange={(e) => {
                  setInviteInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setJoinCodeError(null);
                }}
                placeholder="输入 6 位邀请码"
                className="w-full h-11 px-4 font-mono tabular-nums text-base font-medium tracking-[0.24em] text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB] focus:ring-3 focus:ring-blue-600/10 transition-all"
              />
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-500">
                <span>{locale === 'en' ? 'Invite code' : locale === 'vi' ? 'Mã mời' : '邀请码'}</span>
                <span className="font-mono tabular-nums text-slate-800 tracking-[0.14em] font-medium">
                  {inviteInput}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingInviteCode(true)}
                className="text-slate-400 hover:text-[#2563EB] transition-colors cursor-pointer"
              >
                {locale === 'en' ? 'Change' : locale === 'vi' ? 'Đổi' : '更换'}
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="standalone-nickname" className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
              <span>
                {locale === 'en' ? 'Your name' : locale === 'vi' ? 'Tên của bạn' : '你的昵称'}
              </span>
              <span className="text-slate-400 font-normal">
                {locale === 'en' ? '(optional)' : locale === 'vi' ? '(tùy chọn)' : '选填'}
              </span>
            </label>
            <input
              id="standalone-nickname"
              type="text"
              maxLength={24}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={
                isInvitedSpeakerLink
                  ? requestedSpeakerName || ''
                  : locale === 'en'
                  ? 'What should we call you?'
                  : locale === 'vi'
                  ? 'Mọi người nên gọi bạn là gì?'
                  : '怎么称呼你？'
              }
              className="w-full h-11 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB] focus:ring-3 focus:ring-blue-600/10 transition-all"
            />
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agreedRecordingNotice}
              onChange={(e) => {
                setAgreedRecordingNotice(e.target.checked);
                if (e.target.checked) setJoinCodeError(null);
              }}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] accent-[#2563EB] shrink-0"
            />
            <span className="text-xs text-slate-500 leading-relaxed">{recordingNoticeCopy}</span>
          </label>

          {joinCodeError && (
            <p className="text-xs text-rose-600 leading-relaxed">{joinCodeError}</p>
          )}

          <div className="space-y-3 pt-1">
            <button
              type="submit"
              disabled={retryingJoinLookup || inviteInput.trim().length !== 6}
              className="w-full h-11 px-5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <span>
                {room.humanInterpretationEnabled
                  ? locale === 'en'
                    ? 'Join & listen'
                    : locale === 'vi'
                    ? 'Vào phòng nghe'
                    : '进入并收听'
                  : locale === 'en'
                  ? 'Enter meeting'
                  : locale === 'vi'
                  ? 'Vào cuộc họp'
                  : '进入会议'}
              </span>
              {retryingJoinLookup ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
            </button>

            {(onExitPreview || onReturnHome) && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => (onExitPreview ? onExitPreview() : onReturnHome?.())}
                  className="text-xs text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  {locale === 'en' ? 'Go back' : locale === 'vi' ? 'Quay lại' : '返回'}
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    );
  };

  // Single-Screen Direct Scan/Guest Listener Layout
  if (singleScreenGuestMode) {
    if (isMeetingEndedState && !joinNotFoundCode) {
      return (
        <div className={embeddedPreview ? 'w-full p-4 bg-[#F7F9FC] rounded-xl' : 'w-full flex flex-col items-center justify-center py-8 px-4'}>
          {renderStandaloneEndedCard()}
        </div>
      );
    }

    if (
      isSubtitleMeeting &&
      !joinNotFoundCode &&
      !errInfo &&
      viewerPwdUnlocked &&
      isJoined
    ) {
      return renderSubtitleFullscreenStage();
    }

    if (isStandaloneJoin) {
      return (
        <div className="w-full flex flex-col items-center">
          {joinNotFoundCode
            ? renderStandaloneNotFoundCard()
            : errInfo
            ? renderStandaloneStatusCard()
            : !viewerPwdUnlocked
            ? renderStandalonePasswordCard()
            : !isJoined
            ? renderStandaloneJoinCard()
            : renderListenerPlayerCard()}

          {largeCaptionOverlay && (!room.humanInterpretationEnabled || room.audienceCaptionsEnabled) && (
            <div className="fixed inset-0 z-50 bg-slate-950 text-white p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {t.audience.largeCaptionHeader} · {room.name}（
                  {roomLangMode === 'bilingual'
                    ? `${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
                    : roomLangMode === 'multilingual'
                    ? `多语识别 → ${activeAudienceSubLabel}`
                    : `${getCatalogLangLabel(fixedSrcLang, locale)} → ${activeAudienceSubLabel}`}
                  ）
                </span>
                <button
                  type="button"
                  onClick={() => setLargeCaptionOverlay(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                >
                  {t.audience.exitLargeCaption}
                </button>
              </div>

              <div className="max-w-4xl mx-auto space-y-6">
                {room.utterances.slice(-2).map((u) => (
                  <div key={u.id} className="space-y-2">
                    <p className="text-lg text-slate-300">{u.sourceText}</p>
                    <p className="text-3xl sm:text-4xl font-semibold leading-snug text-white">
                      {getAudienceUttTranslation(u)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4" />
                  {t.audience.listenModeLabel}:{' '}
                  {listenMode === 'interpreted'
                    ? t.audience.modeInterpreted
                    : listenMode === 'original'
                    ? t.audience.modeOriginal
                    : t.audience.modeMixed}
                </span>
                <span>{t.audience.largeCaptionFooterRule}</span>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className={embeddedPreview ? 'w-full' : 'max-w-[520px] mx-auto px-4 py-8 space-y-4'}>
        {!embeddedPreview && (
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/assets/aistudio/image_2b016d2a.png"
                alt="VAMX"
                className="h-5 w-auto object-contain shrink-0 select-none"
              />
              <span className="text-slate-300 shrink-0" aria-hidden="true">·</span>
              <span className="truncate font-medium text-slate-600">
                {t.audience.directGuestTitle}
              </span>
            </div>
            {!onExitPreview && (
              <button
                type="button"
                onClick={() => setForceFullPreview(true)}
                className="text-[#2563EB] hover:underline font-medium shrink-0"
              >
                {t.audience.showFullPreview}
              </button>
            )}
          </div>
        )}
        {renderListenerPlayerCard()}

        {largeCaptionOverlay && (!room.humanInterpretationEnabled || room.audienceCaptionsEnabled) && (
          <div className="fixed inset-0 z-50 bg-slate-950 text-white p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                {t.audience.largeCaptionHeader} · {room.name}（
                {roomLangMode === 'bilingual'
                  ? `${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
                  : roomLangMode === 'multilingual'
                  ? `多语识别 → ${activeAudienceSubLabel}`
                  : `${getCatalogLangLabel(fixedSrcLang, locale)} → ${activeAudienceSubLabel}`}
                ）
              </span>
              <button
                type="button"
                onClick={() => setLargeCaptionOverlay(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
              >
                {t.audience.exitLargeCaption}
              </button>
            </div>

            <div className="max-w-4xl mx-auto space-y-6">
              {room.utterances.slice(-2).map((u) => (
                <div key={u.id} className="space-y-2">
                  <p className="text-lg text-slate-300">{u.sourceText}</p>
                  <p className="text-3xl sm:text-4xl font-semibold leading-snug text-white">
                    {getAudienceUttTranslation(u)}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-4 h-4" />
                {t.audience.listenModeLabel}:{' '}
                {listenMode === 'interpreted'
                  ? t.audience.modeInterpreted
                  : listenMode === 'original'
                  ? t.audience.modeOriginal
                  : t.audience.modeMixed}
              </span>
              <span>{t.audience.largeCaptionFooterRule}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-7 space-y-6">
      {/* Clean Page Header + Terminal Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">{t.audience.title}</h1>
            {isDirectGuest && (
              <button
                type="button"
                onClick={() => {
                  setForceFullPreview(false);
                  if (isSubtitleMeeting && !isJoined && room?.id) {
                    hasLeftManuallyRef.current = false;
                    setJoinedRoomId(room.id);
                    setEntrySim('ok');
                  }
                }}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                {t.audience.backToSimplePlayer}
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">{t.audience.noAppBannerTitle}</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-lg self-start flex-wrap">
          {[
            { id: 'app-native', label: t.audience.tabApp },
            { id: 'h5-mobile', label: t.audience.tabH5 },
            { id: 'pc-public', label: t.audience.tabPc },
            { id: 'share-h5', label: t.audience.tabShareH5 },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTerminal(tab.id as ClientTerminal)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                terminal === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Split: Clean Join Form on Left, Live Listener Player on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">{t.audience.joinGateTitle}</h2>
              <select
                value={room.id}
                onChange={(e) => {
                  const target = activeRooms.find((r) => r.id === e.target.value);
                  onSelectRoom(e.target.value);
                  if (target) setInviteInput(target.inviteCode);
                }}
                className="h-8 px-2.5 max-w-[180px] text-xs bg-slate-50 border border-slate-200/80 rounded-lg"
              >
                {activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100/80 rounded-lg">
              <button
                type="button"
                onClick={() => setEntryMode('code')}
                className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors ${
                  entryMode === 'code'
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.audience.entryModeCode}
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('qr')}
                className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                  entryMode === 'qr'
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                {t.audience.entryModeQr}
              </button>
            </div>

            {entryMode === 'code' ? (
              <form onSubmit={handleAttemptJoin} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">{t.audience.codeLabel}</label>
                    <input
                      type="text"
                      value={inviteInput}
                      onChange={(e) => setInviteInput(e.target.value)}
                      className="w-full h-9 px-3 font-mono text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      {t.audience.nicknameLabel}
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {entrySim === 'captcha' && (
                  <div>
                    <label className="block text-xs text-amber-700 mb-1">
                      {t.audience.captchaLabel}
                    </label>
                    <input
                      type="text"
                      value={captchaInput}
                      onChange={(e) => setCaptchaInput(e.target.value)}
                      placeholder={t.audience.captchaPlaceholder}
                      className="w-full h-9 px-3 font-mono text-sm border border-amber-300 rounded-lg"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedRecordingNotice}
                    onChange={(e) => setAgreedRecordingNotice(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="leading-relaxed">{t.audience.recordingNotice}</span>
                </label>

                <button
                  type="submit"
                  className="w-full h-10 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors"
                >
                  {t.audience.joinButton}
                </button>
              </form>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.audience.nicknameLabel}
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedRecordingNotice}
                    onChange={(e) => setAgreedRecordingNotice(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="leading-relaxed">{t.audience.recordingNotice}</span>
                </label>

                <QrScannerPanel
                  roomName={room.name}
                  roomId={room.id}
                  inviteCode={room.inviteCode}
                  onDecodedCode={(code, sourceLabel) => processJoinWithCode(code, sourceLabel)}
                />
              </div>
            )}
          </section>

          {/* Collapsible Edge-Case & Network Simulation Drawer */}
          <section className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowQaTools((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50/60 transition-colors"
            >
              <span>{t.audience.qaSimPanelTitle}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showQaTools ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showQaTools && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-500">
                    {t.audience.edgeTesterTitle}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['ok', 'closed', 'expired', 'full', 'captcha', 'removed'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setEntrySim(s)}
                        className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                          entrySim === s
                            ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB] font-medium'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t.audience.simStates[s]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-medium text-slate-500">
                      {t.audience.interruptTitle}
                    </span>
                    <span className="text-[11px] text-slate-400">{t.audience.interruptTarget}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('network')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <WifiOff className="w-3.5 h-3.5" />
                      {t.audience.btnWifi5g}
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('lockscreen')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      {t.audience.btnLockscreen}
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('call')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <PhoneIncoming className="w-3.5 h-3.5" />
                      {t.audience.btnCall}
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('autoplay-blocked')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      {t.audience.btnAutoplay}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Clean Listener Experience */}
        <div className="lg:col-span-7">
          {terminal === 'share-h5' ? (
            <div className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs text-slate-400">{t.audience.shareH5Kicker}</div>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {room.name} · {t.audience.shareH5TitleSuffix}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {t.audience.shareH5SourceNote}
                    <span className="font-mono text-slate-700">{room.shareShortCode}</span>
                  </p>
                </div>
                <span className="text-xs text-slate-500 shrink-0">{t.audience.shareH5Mp3}</span>
              </div>

              {!shareUnlocked ? (
                <div className="py-8 max-w-xs mx-auto space-y-3 text-center">
                  <Lock className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-600">{t.audience.shareH5PwdPrompt}</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sharePassword}
                      onChange={(e) => setSharePassword(e.target.value)}
                      className="flex-1 h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShareUnlocked(true)}
                      className="h-9 px-4 text-xs font-semibold bg-[#2563EB] text-white rounded-lg"
                    >
                      {t.audience.unlock}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
                    <div className="text-xs text-slate-600">
                      {t.audience.shareH5AuthorizedLang}: {activeAudienceSubLabel} ·{' '}
                      {t.audience.shareH5AutoRead}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !shareAutoTts;
                          setShareAutoTts(next);
                          if (next && latestUtterance) {
                            audioEngine.speakUtterance(
                              getAudienceUttTranslation(latestUtterance),
                              latestUtterance.targetLang ||
                                (selectedAudienceSubLang !== '__mutual__'
                                  ? selectedAudienceSubLang
                                  : room.targetLang),
                              0.85
                            );
                          } else {
                            audioEngine.stopAllTones();
                          }
                        }}
                        className={`h-8 px-3 text-xs font-medium rounded-lg ${
                          shareAutoTts
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {shareAutoTts ? t.audience.stopTts : t.audience.startTts}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareUnlocked(false)}
                        className="h-8 px-2.5 text-xs text-slate-500 hover:text-slate-900"
                      >
                        {t.audience.lockPwd}
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {room.utterances.map((u) => (
                      <div key={u.id} className="py-3.5 space-y-1">
                        <div className="text-[11px] font-mono text-slate-400">{u.timeLabel}</div>
                        <div className="text-sm font-medium text-slate-900">
                          {getAudienceUttTranslation(u)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            renderListenerPlayerCard()
          )}

          {largeCaptionOverlay && room.audienceCaptionsEnabled && (
            <div className="fixed inset-0 z-50 bg-slate-950 text-white p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {t.audience.largeCaptionHeader} · {room.name}（
                  {roomLangMode === 'bilingual'
                    ? `${getCatalogLangLabel(bilingualA, locale)} ↔ ${getCatalogLangLabel(bilingualB, locale)}`
                    : roomLangMode === 'multilingual'
                    ? `多语识别 → ${activeAudienceSubLabel}`
                    : `${getCatalogLangLabel(fixedSrcLang, locale)} → ${activeAudienceSubLabel}`}
                  ）
                </span>
                <button
                  type="button"
                  onClick={() => setLargeCaptionOverlay(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                >
                  {t.audience.exitLargeCaption}
                </button>
              </div>

              <div className="max-w-4xl mx-auto space-y-6">
                {room.utterances.slice(-2).map((u) => (
                  <div key={u.id} className="space-y-2">
                    <p className="text-lg text-slate-300">{u.sourceText}</p>
                    <p className="text-3xl sm:text-4xl font-semibold leading-snug text-white">
                      {getAudienceUttTranslation(u)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4" />
                  {t.audience.listenModeLabel}:{' '}
                  {listenMode === 'interpreted'
                    ? t.audience.modeInterpreted
                    : listenMode === 'original'
                    ? t.audience.modeOriginal
                    : t.audience.modeMixed}
                </span>
                <span>{t.audience.largeCaptionFooterRule}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
