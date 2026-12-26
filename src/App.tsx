import { normalizeRecord, createRecordRoom, recordFromRoom, prepareRecordMinutes } from './utils/unifiedRecord';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Archive, Radio, X } from 'lucide-react';
import { AccountPlanView, AccountSubTab } from './components/AccountPlanView';
import { ArchiveAndMinutesView } from './components/ArchiveAndMinutesView';
import { AudienceExperienceView } from './components/AudienceExperienceView';
import { CreateRoomModal } from './components/CreateRoomModal';
import { MediaAssistantView } from './components/MediaAssistantView';
import {
  FloatingMeetingWidget,
  TopActiveRecordingPill,
} from './components/meetingNotes/FloatingMeetingWidget';
import { DemoMeetingTutorial } from './components/meetingNotes/DemoMeetingTutorial';
import { MeetingNotesModule } from './components/meetingNotes/MeetingNotesModule';
import {
  MeetingReminderPayload,
  MeetingReminderToast,
  getBrowserNotificationPermission,
  sendBrowserMeetingNotification,
} from './components/MeetingReminderToast';
import { PricingView } from './components/PricingView';
import { RealtimeTranslateView } from './components/RealtimeTranslateView';
import { ReferralCenterView } from './components/ReferralCenterView';
import { VamxSidebar } from './components/VamxSidebar';
import { WorkbenchView } from './components/WorkbenchView';
import {
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CONFLICTS,
  INITIAL_CUSTOMERS,
  INITIAL_GLOBAL_ASK_CONVERSATIONS,
  INITIAL_HARDWARE_DEVICES,
  INITIAL_INTEGRATIONS,
  INITIAL_MEETING_NOTES,
  INITIAL_MEETING_TEMPLATES,
} from './data/meetingNotesSpec';
import {
  INITIAL_MEDIA_FOLDERS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_QUOTA_STATE,
  INITIAL_REFERRAL_RECORDS,
} from './data/quotaSpec';
import { INITIAL_REALTIME_SESSIONS } from './data/realtimeSpec';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_ROOMS,
  SPEECH_LINES,
} from './data/vamxSpec';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import {
  AppIntegrationItem,
  AudioSourceMode,
  CalendarEventItem,
  CustomerKnowledgeRecord,
  FloatingWidgetMode,
  GlobalAskConversation,
  HardwareDeviceRecord,
  MeetingConflictRecord,
  MeetingNoteRecord,
  MeetingNoteSubSection,
  MeetingTemplateItem,
  MeetingTranscriptSegment,
} from './types/meetingNotes';
import {
  AuditLogEntry,
  BillingConfig,
  BillingCycle,
  InterpretationRoom,
  MediaFolder,
  MediaTranscriptItem,
  MeteredServiceKey,
  PlanTier,
  QuotaState,
  RealtimeSession,
  ReferralRecord,
  TestPersonaKey,
  TopSection,
  WorkbenchTab,
} from './types/vamx';
import {
  DEFAULT_BILLING_CONFIG,
  applyMembershipChange,
  applyTopupPack,
  buildTestPersonaQuota,
  computeBucketSummary,
  deductQuotaFifo,
  ensureQuotaBuckets,
  formatPriceCny,
} from './utils/billingEngine';
import {
  formatClockMMSS,
  formatNowFull,
  formatNowHHMM,
  LiveSpeechRecognitionHandle,
  meetingAudioCapture,
  startBrowserSpeechRecognition,
} from './utils/meetingAudioCapture';

function loadStored<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadStoredRooms(): InterpretationRoom[] {
  const stored = loadStored('vamx_rooms_v1', INITIAL_ROOMS);
  if (typeof window === 'undefined') return stored;
  try {
    let updated = stored;
    const migrated = window.localStorage.getItem('vamx_seed_v2_merged');
    if (!migrated) {
      window.localStorage.setItem('vamx_seed_v2_merged', '1');
      const existingIds = new Set(stored.map((r) => r.id));
      const newSeeds = INITIAL_ROOMS.filter((r) => !existingIds.has(r.id));
      updated = [...stored, ...newSeeds].map((r) => {
        if (r.id === 'room-sg-compliance' && r.minutes && r.minutesReviewed === undefined) {
          return { ...r, transcriptReviewed: true, minutesReviewed: true };
        }
        return r;
      });
    }
    const webMigrated = window.localStorage.getItem('vamx_no_app_web_v1');
    if (!webMigrated) {
      window.localStorage.setItem('vamx_no_app_web_v1', '1');
      updated = updated.map((r) => ({
        ...r,
        members: r.members.map((m) => {
          if (m.device === 'iPhone 15 · 原生 App') {
            return { ...m, device: 'iPhone 15 · Safari 浏览器（免下载）' };
          }
          if (m.device === 'iPhone App · 免登录入场') {
            return { ...m, device: 'iPhone Safari · 扫码免下载入场' };
          }
          if (m.device === 'MacBook App') {
            return { ...m, device: 'MacBook Chrome 浏览器' };
          }
          if (m.device === 'iPhone 原生 App') {
            return { ...m, device: 'iPhone Safari 浏览器（免下载）' };
          }
          return m;
        }),
      }));
    }
    const unifiedMigrated = window.localStorage.getItem('vamx_unified_workbench_v1');
    if (!unifiedMigrated) {
      window.localStorage.setItem('vamx_unified_workbench_v1', '1');
      const existingIds = new Set(updated.map((r) => r.id));
      const newSeeds = INITIAL_ROOMS.filter((r) => !existingIds.has(r.id));
      updated = [...newSeeds, ...updated].map((r) => ({
        ...r,
        humanInterpretationEnabled:
          r.humanInterpretationEnabled !== undefined ? r.humanInterpretationEnabled : true,
        subtitleLanguages:
          r.subtitleLanguages && r.subtitleLanguages.length > 0
            ? r.subtitleLanguages
            : [r.targetLang, r.sourceLang, 'en'].filter((v, idx, arr) => arr.indexOf(v) === idx),
        supportedSpeakerLanguages:
          r.supportedSpeakerLanguages && r.supportedSpeakerLanguages.length > 0
            ? r.supportedSpeakerLanguages
            : [r.sourceLang, r.targetLang].filter((v, idx, arr) => arr.indexOf(v) === idx),
        activeSubtitleLang: r.activeSubtitleLang || r.targetLang,
        speakerSeatLimit: r.speakerSeatLimit || 2,
      }));
    }
    return updated;
  } catch {
    // ignore storage errors
  }
  return stored;
}

function getInitialJoinIntent(): {
  joinCode: string | null;
  roomParam: string | null;
  speakerParam: string | null;
} {
  if (typeof window === 'undefined') {
    return { joinCode: null, roomParam: null, speakerParam: null };
  }
  const params = new URLSearchParams(window.location.search);
  const joinCode = params.get('join') || params.get('code');
  const roomParam = params.get('room');
  const speakerParam = params.get('speaker');
  return {
    joinCode: joinCode ? joinCode.trim() : null,
    roomParam: roomParam ? roomParam.trim() : null,
    speakerParam: speakerParam ? speakerParam.trim() : null,
  };
}

function VamxAppContent() {
  const { t, locale } = useI18n();
  const initialJoin = useMemo(() => getInitialJoinIntent(), []);
  const isJoinLinkRoute = Boolean(initialJoin.joinCode);

  const [rooms, setRooms] = useState<InterpretationRoom[]>(() => loadStoredRooms());
  const roomsRef = useRef<InterpretationRoom[]>(rooms);
  roomsRef.current = rooms;

  const [joinLookupState, setJoinLookupState] = useState<'idle' | 'loading' | 'found' | 'not_found'>(() => {
    if (!isJoinLinkRoute) return 'idle';
    const hasLocalExact = roomsRef.current.some(
      (r) => !r.inTrash && Boolean(initialJoin.joinCode) && r.inviteCode === initialJoin.joinCode
    );
    return hasLocalExact ? 'found' : 'loading';
  });
  const [activeJoinCode, setActiveJoinCode] = useState<string | null>(() => initialJoin.joinCode);

  const [activeSection, setActiveSection] = useState<TopSection>(() =>
    isJoinLinkRoute ? 'audience' : 'ai-notes'
  );
  const [legacyMode, setLegacyMode] = useState(() => window.localStorage.getItem('vamx_legacy_ui') === 'true' || new URLSearchParams(window.location.search).get('legacy') === '1');
  const [workbenchTab, setWorkbenchTab] = useState<WorkbenchTab>('live');
  const [selectedRoomId, setSelectedRoomId] = useState<string>(() => {
    const { joinCode, roomParam } = initialJoin;
    if (joinCode || roomParam) {
      const storedRooms = loadStored('vamx_rooms_v1', INITIAL_ROOMS);
      const matchedByCode = joinCode
        ? storedRooms.find((r) => !r.inTrash && r.inviteCode === joinCode)
        : undefined;
      const matchedByRoom = roomParam
        ? storedRooms.find((r) => !r.inTrash && r.id === roomParam)
        : undefined;
      const matched = matchedByCode || matchedByRoom;
      if (matched) return matched.id;
    }
    return loadStored('vamx_selected_room_v1', INITIAL_ROOMS[0].id);
  });
  const [defaultSpeechLineId, setDefaultSpeechLineId] = useState<string>(() =>
    loadStored('vamx_default_line_v1', SPEECH_LINES[0].id)
  );
  const [accountTab, setAccountTab] = useState<AccountSubTab>('plan');
  const [activeActorContext, setActiveActorContext] = useState<
    'org-a-host' | 'org-b-admin' | 'guest'
  >(() => (isJoinLinkRoute ? 'guest' : 'org-a-host'));
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadStored('vamx_audit_logs_v1', INITIAL_AUDIT_LOGS)
  );
  const [billingConfig, setBillingConfig] = useState<BillingConfig>(() =>
    loadStored('vamx_billing_config_v1', DEFAULT_BILLING_CONFIG)
  );
  const [quota, setQuota] = useState<QuotaState>(() =>
    ensureQuotaBuckets(loadStored('vamx_quota_v1', INITIAL_QUOTA_STATE), DEFAULT_BILLING_CONFIG)
  );
  const [mediaFolders, setMediaFolders] = useState<MediaFolder[]>(() =>
    loadStored('vamx_media_folders_v1', INITIAL_MEDIA_FOLDERS)
  );
  const [mediaItems, setMediaItems] = useState<MediaTranscriptItem[]>(() =>
    loadStored('vamx_media_items_v1', INITIAL_MEDIA_ITEMS)
  );
  const [referralRecords, setReferralRecords] = useState<ReferralRecord[]>(() =>
    loadStored('vamx_referrals_v1', INITIAL_REFERRAL_RECORDS)
  );
  const [realtimeSessions, setRealtimeSessions] = useState<RealtimeSession[]>(() =>
    loadStored('vamx_realtime_sessions_v1', INITIAL_REALTIME_SESSIONS)
  );

  // VAMX AI Meeting Assistant V1.0 persistent states
  const [meetingSubSection, setMeetingSubSection] = useState<MeetingNoteSubSection>('home');
  const detailReturnRef = useRef<'home' | 'files'>('home');
  const [showDemoTutorial, setShowDemoTutorial] = useState(false);
  const [demoTutorialDone, setDemoTutorialDone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('vamx_demo_tutorial_done') === '1';
    } catch {
      return false;
    }
  });
  const [meetingReminderEnabled, setMeetingReminderEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem('vamx_meeting_reminder_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const [notificationPerm, setNotificationPerm] = useState<NotificationPermission | 'unsupported'>(
    () => getBrowserNotificationPermission()
  );
  const [activeReminder, setActiveReminder] = useState<MeetingReminderPayload | null>(null);
  const dismissedReminderIdsRef = useRef<Set<string>>(new Set());
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const lastSyncNoticeAtRef = useRef<number>(0);
  const syncNoticeTimerRef = useRef<number | null>(null);
  const notifySyncError = useCallback((message: string) => {
    const now = Date.now();
    if (now - lastSyncNoticeAtRef.current < 3500) return;
    lastSyncNoticeAtRef.current = now;
    setSyncNotice(message);
    if (syncNoticeTimerRef.current) window.clearTimeout(syncNoticeTimerRef.current);
    syncNoticeTimerRef.current = window.setTimeout(() => {
      setSyncNotice(null);
    }, 4500);
  }, []);

  const handleToggleMeetingReminder = useCallback(() => {
    setMeetingReminderEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('vamx_meeting_reminder_enabled', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleRequestNotificationPerm = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPerm('unsupported');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotificationPerm(res);
    } catch {
      setNotificationPerm(getBrowserNotificationPermission());
    }
  }, []);

  const handlePreviewMeetingReminder = useCallback(() => {
    const payload: MeetingReminderPayload = {
      id: `preview-${Date.now()}`,
      title: '检测到会议 · Chrome',
      subtitle: '点击即可开始录音纪要或开启实时多语翻译',
      sourceApp: 'Chrome',
      isPreview: true,
    };
    setActiveReminder(payload);
    sendBrowserMeetingNotification(payload.title, payload.subtitle, () => {
      setActiveSection('ai-notes');
      setMeetingSubSection('home');
    });
  }, []);

  const [meetingNotes, setMeetingNotes] = useState<MeetingNoteRecord[]>(() => {
    const stored = loadStored<MeetingNoteRecord[]>('vamx_meeting_notes_v1', INITIAL_MEETING_NOTES);
    const seedIds = new Set(stored.map((n) => n.id));
    const missingSeeds = INITIAL_MEETING_NOTES.filter(
      (s) => s.id === 'note-q1-launch-sync' && !seedIds.has(s.id)
    );
    return (missingSeeds.length > 0 ? [...missingSeeds, ...stored] : stored).map(normalizeRecord);
  });
  useEffect(() => {
    setMeetingNotes(prev => {
      const roomIdsAvailable = new Set(rooms.map(r => r.id));
      const reconciled = prev.map(n => {
        const inferredRoomId = `room-${n.id}`;
        const linked = !n.linkedRoomId && roomIdsAvailable.has(inferredRoomId)
          ? {...n, linkedRoomId: inferredRoomId}
          : n;
        const room = rooms.find(r => r.id === linked.linkedRoomId);
        if (!room?.utterances?.length) return linked;
        const segmentIds = new Set(linked.rawTranscript.map(segment => segment.id));
        const additions = room.utterances.filter(utterance => !segmentIds.has(utterance.id)).map(utterance => ({
          id: utterance.id, speaker: utterance.speakerRole || '远程发言人',
          timeLabel: utterance.timeLabel, timestampSec: utterance.timestampSec,
          lang: utterance.detectedSourceLang || linked.sourceLang,
          sourceText: utterance.sourceText,
          translatedText: utterance.confirmedTranslation || utterance.draftTranslation || undefined,
          translations: utterance.translationsByLang,
        }));
        const roomById = new Map(room.utterances.map(utterance => [utterance.id,utterance]));
        const synced = linked.rawTranscript.map(segment => {
          const utterance = roomById.get(segment.id);
          const translation = utterance?.confirmedTranslation || utterance?.draftTranslation;
          return translation && !segment.translatedText
            ? {...segment, translatedText:translation, translations:utterance?.translationsByLang || segment.translations}
            : segment;
        });
        return additions.length || synced.some((segment,i)=>segment!==linked.rawTranscript[i])
          ? {...linked, rawTranscript:[...synced,...additions].sort((a,b)=>a.timestampSec-b.timestampSec),updatedAt:Date.now()}
          : linked;
      });
      const roomIds = new Set(reconciled.map(n => n.linkedRoomId));
      const ids = new Set(reconciled.map(n => n.id));
      const additions = rooms.filter(r => !roomIds.has(r.id)).map(recordFromRoom);
      for (const sess of realtimeSessions) {
        const id = `rt-record-${sess.id}`;
        if (!ids.has(id)) additions.push(normalizeRecord({id, title:sess.title, createdAt:sess.createdAt,
          source:'realtime-translation', recordingState:'ended', durationSec:sess.durationSec, sourceLang:sess.sourceLang,
          targetLang:sess.targetLang, enableLiveTranslation:true, tags:['实时翻译'],
          rawTranscript:sess.utterances.map(u=>({id:u.id,speaker:'发言人',timeLabel:u.timeLabel,timestampSec:u.timestampSec,
            lang:u.sourceLang,sourceText:u.sourceText,translatedText:u.status==='done'?u.translatedText:undefined}))}));
      }
      return additions.length || reconciled.some((n,i) => n !== prev[i]) ? [...reconciled, ...additions] : prev;
    });
  }, [rooms, realtimeSessions]);

  useEffect(() => {
    if (legacyMode) return;
    const pending = meetingNotes.filter(n => n.minutesStatus === 'pending');
    if (!pending.length) return;
    const timer = window.setTimeout(() => setMeetingNotes(prev => prev.map(n => {
      if(n.minutesStatus !== 'pending') return n;
      try {
        const data = prepareRecordMinutes(n);
        const version = {id:`ver-auto-${n.id}-${n.updatedAt}`,templateId:'tpl-general',templateName:'通用会议模板',createdAt:formatNowFull(),kind:'minutes' as const,...data};
        return {...n, minutesStatus:'completed' as const, generatedVersions:[version,...n.generatedVersions],activeVersionId:version.id};
      } catch { return {...n,minutesStatus:'failed' as const}; }
    })), 600);
    return () => window.clearTimeout(timer);
  }, [meetingNotes, legacyMode]);

  const meetingNotesRef = useRef<MeetingNoteRecord[]>(meetingNotes);
  meetingNotesRef.current = meetingNotes;
  // Older local builds may have imported a newly created collaboration room twice.
  // Keep the stored objects intact, while presenting the original record once.
  const visibleMeetingNotes = useMemo(() => {
    const ids = new Set(meetingNotes.map(n => n.id));
    return meetingNotes.filter(n => !(
      n.id.startsWith('room-record-room-') && ids.has(n.id.slice('room-record-room-'.length))
    ));
  }, [meetingNotes]);
  const [activeMeetingNoteId, setActiveMeetingNoteId] = useState<string | null>(
    () => INITIAL_MEETING_NOTES[0]?.id || null
  );
  const [activeRecordingNoteId, setActiveRecordingNoteId] = useState<string | null>(null);
  const [meetingTemplates, setMeetingTemplates] = useState<MeetingTemplateItem[]>(() =>
    loadStored('vamx_meeting_templates_v1', INITIAL_MEETING_TEMPLATES)
  );
  const [customers] = useState<CustomerKnowledgeRecord[]>(INITIAL_CUSTOMERS);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>(() =>
    loadStored('vamx_calendar_events_v1', INITIAL_CALENDAR_EVENTS)
  );
  const [hardwareDevices, setHardwareDevices] = useState<HardwareDeviceRecord[]>(() =>
    loadStored('vamx_hardware_devices_v1', INITIAL_HARDWARE_DEVICES)
  );
  const [integrations, setIntegrations] = useState<AppIntegrationItem[]>(() =>
    loadStored('vamx_integrations_v1', INITIAL_INTEGRATIONS)
  );
  const [conflicts, setConflicts] = useState<MeetingConflictRecord[]>(() =>
    loadStored('vamx_meeting_conflicts_v1', INITIAL_CONFLICTS)
  );
  const [globalConversations, setGlobalConversations] = useState<GlobalAskConversation[]>(() =>
    loadStored('vamx_global_ask_v1', INITIAL_GLOBAL_ASK_CONVERSATIONS)
  );
  const [activeGlobalConvId, setActiveGlobalConvId] = useState<string | null>(null);
  const [pendingGlobalQuery, setPendingGlobalQuery] = useState<string | null>(null);
  const [pendingGlobalScopeFolder, setPendingGlobalScopeFolder] = useState<{ id: string; name: string } | null>(null);
  const [pendingMediaItemId, setPendingMediaItemId] = useState<string | null>(null);
  const [pendingImportType, setPendingImportType] = useState<'local' | 'link' | null>(null);
  const [selectedMediaFolderId, setSelectedMediaFolderId] = useState<string>('folder-all');
  const [prepLoadingId, setPrepLoadingId] = useState<string | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  // Real audio recording engine & floating widget state (persists across all top-level routes!)
  const [floatingMode, setFloatingMode] = useState<FloatingWidgetMode>('hidden');
  const [audioBars, setAudioBars] = useState<number[]>(() => new Array(8).fill(8));
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [micPermission, setMicPermission] = useState<'granted' | 'denied' | 'prompt' | 'unknown'>('prompt');
  const [systemAudioActive, setSystemAudioActive] = useState(false);
  const [audioWarning, setAudioWarning] = useState<string | undefined>(undefined);
  const [interimText, setInterimText] = useState('');
  const [showDuplicateRecAlert, setShowDuplicateRecAlert] = useState(false);
  const speechRecRef = useRef<LiveSpeechRecognitionHandle | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const activeRecordingIdRef = useRef<string | null>(null);
  activeRecordingIdRef.current = activeRecordingNoteId;

  useEffect(() => {
    window.localStorage.setItem('vamx_rooms_v1', JSON.stringify(rooms));
  }, [rooms]);
  useEffect(() => {
    window.localStorage.setItem('vamx_selected_room_v1', JSON.stringify(selectedRoomId));
  }, [selectedRoomId]);
  useEffect(() => {
    window.localStorage.setItem('vamx_audit_logs_v1', JSON.stringify(auditLogs));
  }, [auditLogs]);
  useEffect(() => {
    window.localStorage.setItem('vamx_quota_v1', JSON.stringify(quota));
  }, [quota]);
  useEffect(() => {
    window.localStorage.setItem('vamx_media_folders_v1', JSON.stringify(mediaFolders));
  }, [mediaFolders]);
  useEffect(() => {
    window.localStorage.setItem('vamx_media_items_v1', JSON.stringify(mediaItems));
  }, [mediaItems]);
  useEffect(() => {
    window.localStorage.setItem('vamx_referrals_v1', JSON.stringify(referralRecords));
  }, [referralRecords]);
  useEffect(() => {
    window.localStorage.setItem('vamx_realtime_sessions_v1', JSON.stringify(realtimeSessions));
  }, [realtimeSessions]);
  useEffect(() => {
    window.localStorage.setItem('vamx_default_line_v1', JSON.stringify(defaultSpeechLineId));
  }, [defaultSpeechLineId]);
  useEffect(() => {
    window.localStorage.setItem('vamx_meeting_notes_v1', JSON.stringify(meetingNotes));
  }, [meetingNotes]);
  useEffect(() => {
    window.localStorage.setItem('vamx_meeting_templates_v1', JSON.stringify(meetingTemplates));
  }, [meetingTemplates]);
  useEffect(() => {
    window.localStorage.setItem('vamx_calendar_events_v1', JSON.stringify(calendarEvents));
  }, [calendarEvents]);

  // Check upcoming calendar events starting within 15 minutes when reminders are enabled
  useEffect(() => {
    if (!meetingReminderEnabled || !Array.isArray(calendarEvents)) return;
    const checkUpcoming = () => {
      try {
        const now = new Date();
        const todayDay = String(now.getDate());
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        for (const ev of calendarEvents) {
          if (!ev || !ev.id || dismissedReminderIdsRef.current.has(ev.id)) continue;
          if (String(ev.day || '').trim() !== todayDay) continue;
          const m = String(ev.timeRange || '').match(/(\d{1,2}):(\d{2})/);
          if (!m) continue;
          const startMinutes = Number(m[1]) * 60 + Number(m[2]);
          const diff = startMinutes - nowMinutes;
          if (diff >= -5 && diff <= 15) {
            setActiveReminder((prev) =>
              prev?.id === ev.id
                ? prev
                : {
                    id: ev.id,
                    title: ev.title || '即将开始的会议',
                    subtitle: `${ev.platform || '会议'} · ${ev.timeRange || ''}`,
                    sourceApp: ev.platform,
                  }
            );
            break;
          }
        }
      } catch {
        // ignore unexpected malformed calendar items
      }
    };
    checkUpcoming();
    const timer = window.setInterval(checkUpcoming, 30000);
    return () => window.clearInterval(timer);
  }, [calendarEvents, meetingReminderEnabled]);
  useEffect(() => {
    window.localStorage.setItem('vamx_hardware_devices_v1', JSON.stringify(hardwareDevices));
  }, [hardwareDevices]);
  useEffect(() => {
    window.localStorage.setItem('vamx_integrations_v1', JSON.stringify(integrations));
  }, [integrations]);
  useEffect(() => {
    window.localStorage.setItem('vamx_meeting_conflicts_v1', JSON.stringify(conflicts));
  }, [conflicts]);
  useEffect(() => {
    window.localStorage.setItem('vamx_global_ask_v1', JSON.stringify(globalConversations));
  }, [globalConversations]);

  // Sync dynamic BillingConfig with server store
  useEffect(() => {
    window.localStorage.setItem('vamx_billing_config_v1', JSON.stringify(billingConfig));
  }, [billingConfig]);

  useEffect(() => {
    fetch('/api/billing/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { config?: BillingConfig } | null) => {
        if (data?.config) setBillingConfig(data.config);
      })
      .catch(() => {});
  }, []);

  const handleSaveBillingConfig = useCallback(async (next: BillingConfig) => {
    setBillingConfig(next);
    try {
      const res = await fetch('/api/billing/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: next }),
      });
      if (res.ok) {
        const data = (await res.json()) as { config?: BillingConfig };
        if (data.config) setBillingConfig(data.config);
      }
    } catch {
      // fallback already saved in localStorage
    }
  }, []);

  // Bootstrap meeting notes with server store
  useEffect(() => {
    fetch('/api/meeting-notes/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: meetingNotesRef.current }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { notes?: MeetingNoteRecord[] } | null) => {
        if (!data?.notes || data.notes.length === 0) return;
        setMeetingNotes((prev) => {
          const map = new Map(prev.map((n) => [n.id, n]));
          let changed = false;
          for (const srv of data.notes!) {
            const loc = map.get(srv.id);
            if (!loc || (srv.updatedAt || 0) > (loc.updatedAt || 0)) {
              map.set(srv.id, normalizeRecord(srv));
              changed = true;
            }
          }
          if (!changed) return prev;
          return Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        });
      })
      .catch(() => {});
  }, []);

  // Warn before accidentally closing tab while recording
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeRecordingNoteId) {
        e.preventDefault();
        e.returnValue = '当前正在记录会议，确定离开吗？';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [activeRecordingNoteId]);

  // Clean up audio capture on unmount
  useEffect(() => {
    return () => {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      speechRecRef.current?.stop();
      meetingAudioCapture.stop();
    };
  }, []);

  const upsertServerRoom = useCallback((incoming: InterpretationRoom) => {
    if (!incoming || !incoming.id) return;
    setRooms((prev) => {
      const idx = prev.findIndex((r) => r.id === incoming.id);
      if (idx >= 0) {
        const existing = prev[idx];
        if ((existing.updatedAt || 0) > (incoming.updatedAt || 0)) {
          return prev;
        }
        if (
          existing.updatedAt === incoming.updatedAt &&
          existing.utterances.length === incoming.utterances.length &&
          existing.status === incoming.status &&
          existing.members.length === incoming.members.length &&
          (existing.speakerRequests?.length || 0) === (incoming.speakerRequests?.length || 0) &&
          existing.activeSpeakerId === incoming.activeSpeakerId &&
          existing.activeInterpreterId === incoming.activeInterpreterId &&
          existing.inTrash === incoming.inTrash
        ) {
          return prev;
        }
        const next = [...prev];
        next[idx] = incoming;
        roomsRef.current = next;
        return next;
      }
      const next = [incoming, ...prev];
      roomsRef.current = next;
      return next;
    });
  }, []);

  const mergeServerRooms = useCallback((serverRooms: InterpretationRoom[]) => {
    if (!Array.isArray(serverRooms) || serverRooms.length === 0) return;
    setRooms((prev) => {
      const map = new Map(prev.map((r) => [r.id, r]));
      let changed = false;
      for (const srv of serverRooms) {
        if (!srv || !srv.id) continue;
        const local = map.get(srv.id);
        if (!local) {
          map.set(srv.id, srv);
          changed = true;
        } else if ((srv.updatedAt || 0) > (local.updatedAt || 0)) {
          map.set(srv.id, srv);
          changed = true;
        }
      }
      if (!changed) return prev;
      const merged = [
        ...serverRooms.filter((s) => !prev.some((p) => p.id === s.id)),
        ...prev.map((p) => map.get(p.id) || p),
      ];
      roomsRef.current = merged;
      return merged;
    });
  }, []);

  const removeServerRoom = useCallback((roomId: string) => {
    setRooms((prev) => {
      if (!prev.some((r) => r.id === roomId)) return prev;
      const next = prev.filter((r) => r.id !== roomId);
      roomsRef.current = next;
      return next;
    });
  }, []);

  const lookupJoinRoomByCode = useCallback(
    async (code: string, roomParam?: string | null): Promise<boolean> => {
      const cleanCode = code.trim();
      if (!cleanCode) return false;
      setActiveJoinCode(cleanCode);
      try {
        const qs = new URLSearchParams({ code: cleanCode });
        if (roomParam) qs.set('room', roomParam);
        const resp = await fetch(`/api/rooms/join?${qs.toString()}`);
        if (resp.ok) {
          const data = (await resp.json()) as { found?: boolean; room?: InterpretationRoom };
          if (data.found && data.room) {
            upsertServerRoom(data.room);
            setSelectedRoomId(data.room.id);
            setJoinLookupState('found');
            return true;
          }
        }
      } catch {
        // fallback to local check below
      }
      const localMatch = roomsRef.current.find(
        (r) => !r.inTrash && r.inviteCode === cleanCode
      );
      if (localMatch) {
        setSelectedRoomId(localMatch.id);
        setJoinLookupState('found');
        return true;
      }
      setJoinLookupState('not_found');
      return false;
    },
    [upsertServerRoom]
  );

  // Sync room updates across browser tabs (same origin)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'vamx_rooms_v1' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as InterpretationRoom[];
          roomsRef.current = parsed;
          setRooms(parsed);
        } catch {
          // ignore invalid JSON
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Cross-device / cross-browser real-time room sync via backend SSE + bootstrap + polling fallback
  useEffect(() => {
    let active = true;

    if (isJoinLinkRoute && initialJoin.joinCode) {
      void lookupJoinRoomByCode(initialJoin.joinCode, initialJoin.roomParam);
    } else {
      fetch('/api/rooms/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rooms: roomsRef.current }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { rooms?: InterpretationRoom[] } | null) => {
          if (active && data?.rooms) {
            mergeServerRooms(data.rooms);
          }
        })
        .catch(() => {
          // ignore network error
        });
    }

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/rooms/events');
      es.onmessage = (ev) => {
        if (!active || !ev.data) return;
        try {
          const payload = JSON.parse(ev.data) as {
            type?: string;
            room?: InterpretationRoom;
            rooms?: InterpretationRoom[];
            roomId?: string;
          };
          if ((payload.type === 'connected' || payload.type === 'sync') && payload.rooms) {
            mergeServerRooms(payload.rooms);
            if (isJoinLinkRoute && activeJoinCode) {
              const hit = payload.rooms.find(
                (r) => !r.inTrash && r.inviteCode === activeJoinCode
              );
              if (hit) {
                setSelectedRoomId(hit.id);
                setJoinLookupState('found');
              }
            }
          } else if (payload.type === 'upsert' && payload.room) {
            upsertServerRoom(payload.room);
            if (
              isJoinLinkRoute &&
              activeJoinCode &&
              !payload.room.inTrash &&
              payload.room.inviteCode === activeJoinCode
            ) {
              setSelectedRoomId(payload.room.id);
              setJoinLookupState('found');
            }
          } else if (payload.type === 'delete' && payload.roomId) {
            removeServerRoom(payload.roomId);
          }
        } catch {
          // ignore invalid SSE payload
        }
      };
    } catch {
      // ignore EventSource errors
    }

    const pollTimer = window.setInterval(() => {
      if (!active) return;
      if (isJoinLinkRoute && activeJoinCode) {
        const qs = new URLSearchParams({ code: activeJoinCode });
        if (initialJoin.roomParam) qs.set('room', initialJoin.roomParam);
        fetch(`/api/rooms/join?${qs.toString()}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { found?: boolean; room?: InterpretationRoom } | null) => {
            if (active && data?.found && data.room) {
              upsertServerRoom(data.room);
              setSelectedRoomId(data.room.id);
              setJoinLookupState('found');
            }
          })
          .catch(() => {});
      } else {
        fetch('/api/rooms')
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { rooms?: InterpretationRoom[] } | null) => {
            if (active && data?.rooms) {
              mergeServerRooms(data.rooms);
            }
          })
          .catch(() => {});
      }
    }, 3500);

    return () => {
      active = false;
      es?.close();
      window.clearInterval(pollTimer);
    };
  }, [
    isJoinLinkRoute,
    initialJoin.joinCode,
    initialJoin.roomParam,
    activeJoinCode,
    lookupJoinRoomByCode,
    mergeServerRooms,
    upsertServerRoom,
    removeServerRoom,
  ]);

  const handleUpdateRoom = (
    roomId: string,
    updater: (prev: InterpretationRoom) => InterpretationRoom
  ) => {
    const base = roomsRef.current.find((r) => r.id === roomId);
    if (!base) return;
    const baseUpdatedAt = base.updatedAt || 0;
    const updatedRaw = updater(base);
    if (updatedRaw === base) return;

    const changedKeys = (Object.keys(updatedRaw) as Array<keyof InterpretationRoom>).filter(
      (k) => k !== 'updatedAt' && updatedRaw[k] !== base[k]
    );
    const removedMemberIds = base.members
      .filter((m) => !updatedRaw.members.some((u) => u.id === m.id))
      .map((m) => m.id);
    const removedRequestIds = (base.speakerRequests || [])
      .filter((r) => !(updatedRaw.speakerRequests || []).some((u) => u.id === r.id))
      .map((r) => r.id);
    const audienceCountDelta =
      (updatedRaw.activeAudienceCount || 0) - (base.activeAudienceCount || 0);

    const updated: InterpretationRoom = {
      ...updatedRaw,
      updatedAt: Math.max(Date.now(), baseUpdatedAt + 1),
    };
    const next = roomsRef.current.map((r) => (r.id === roomId ? updated : r));
    roomsRef.current = next;
    setRooms(next);

    fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room: updated,
        baseUpdatedAt,
        changedKeys,
        removedMemberIds,
        removedRequestIds,
        audienceCountDelta,
      }),
    })
      .then((resp) => {
        if (!resp.ok) {
          notifySyncError('会议房间同步失败，当前改动已暂存在本地');
          return null;
        }
        return resp.json();
      })
      .then((data: { room?: InterpretationRoom } | null) => {
        if (data?.room) {
          upsertServerRoom(data.room);
        }
      })
      .catch(() => {
        notifySyncError('无法连接同步服务，当前改动已暂存在本地');
      });
  };

  const handleCreateRoom = (newRoom: InterpretationRoom) => {
    const roomWithTs: InterpretationRoom = {
      ...newRoom,
      updatedAt: Date.now(),
    };
    const next = [roomWithTs, ...roomsRef.current];
    roomsRef.current = next;
    setRooms(next);

    fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: roomWithTs }),
    })
      .then((resp) => {
        if (!resp.ok) notifySyncError('新建房间未能同步到服务端，已暂存在本地');
      })
      .catch(() => {
        notifySyncError('新建房间未能同步到服务端，已暂存在本地');
      });

    setSelectedRoomId(roomWithTs.id);
    if (activeActorContext === 'guest') {
      setActiveActorContext('org-a-host');
    }
    setActiveSection('workbench');
    setWorkbenchTab('live');
    handleRecordAudit(
      '建房与配置',
      roomWithTs.name,
      `Created (${roomWithTs.sourceLang} → ${roomWithTs.targetLang}), line ${roomWithTs.speechLineName}, code ${roomWithTs.inviteCode}.`
    );
  };

  const handleDeletePermanent = (roomId: string) => {
    const next = roomsRef.current.filter((r) => r.id !== roomId);
    roomsRef.current = next;
    setRooms(next);

    fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: 'DELETE',
    })
      .then((resp) => {
        if (!resp.ok) notifySyncError('删除房间同步失败，请稍后刷新核对');
      })
      .catch(() => {
        notifySyncError('删除房间同步失败，请检查网络连接');
      });
  };

  const handleRecordAudit = (
    actionType: AuditLogEntry['actionType'],
    roomName: string,
    detail: string
  ) => {
    const now = new Date();
    const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: ts,
      orgId: activeActorContext === 'org-b-admin' ? 'org-b' : 'org-a',
      actor:
        activeActorContext === 'org-a-host'
          ? t.header.actorOrgA
          : activeActorContext === 'org-b-admin'
          ? t.header.actorOrgB
          : t.header.actorGuest,
      actionType,
      roomName,
      detail,
    };
    setAuditLogs((prev) => [entry, ...prev]);
  };

  const pendingArchiveCount = useMemo(
    () =>
      activeActorContext === 'org-a-host'
        ? rooms.filter(
            (r) =>
              !r.inTrash &&
              (r.status === '可审阅' || r.status === '已结束') &&
              !(r.minutes && r.minutesReviewed)
          ).length
        : 0,
    [rooms, activeActorContext]
  );

  const formatNow = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
  };

  const quotaSummary = useMemo(
    () => computeBucketSummary(quota, billingConfig),
    [quota, billingConfig]
  );
  const totalAvailableMin = quotaSummary.totalAvailableMin;

  const handleSelectPlan = (tier: PlanTier, billingCycle?: BillingCycle) => {
    setQuota((prev) => {
      const isRenew = tier === 'pro' && prev.planTier === 'pro';
      return applyMembershipChange(
        prev,
        billingConfig,
        tier,
        billingCycle || 'monthly',
        isRenew ? 'renew' : 'purchase'
      );
    });
  };

  const handleSimulateExpire = () => {
    setQuota((prev) => applyMembershipChange(prev, billingConfig, 'free', 'monthly', 'expire'));
  };

  const handleSwitchTestPersona = (persona: TestPersonaKey) => {
    setQuota(buildTestPersonaQuota(persona, billingConfig));
  };

  const handleBuyMinutesPack = (minutes: number, priceLabel: string) => {
    setQuota((prev) => applyTopupPack(prev, billingConfig, minutes, priceLabel));
  };

  const handleDeductServiceMinutes = useCallback(
    (params: {
      serviceKey: MeteredServiceKey;
      rawMinutes: number;
      rawDurationSec: number;
      sessionKey: string;
      title: string;
      detailPrefix?: string;
    }): { ok: boolean; consumedMin: number; breakdownText?: string } => {
      let ok = true;
      let consumedMin = 0;
      let breakdownText = '';
      setQuota((prev) => {
        const res = deductQuotaFifo(prev, billingConfig, params);
        ok = res.ok;
        consumedMin = res.consumedMin;
        breakdownText = res.breakdownText;
        return res.nextState;
      });
      return { ok, consumedMin, breakdownText };
    },
    [billingConfig]
  );

  const handleTranscribeImport = (params: {
    folderId: string;
    fileName: string;
    durationSec: number;
    sourceType: 'local' | 'link' | 'recording';
    sourceUrl?: string;
    linkOptions?: MediaTranscriptItem['linkOptions'];
  }): { ok: boolean; error?: string } => {
    const rawMin = Math.max(1, Math.ceil(params.durationSec / 60));
    const multiplier = billingConfig.multipliers.transcription;
    const billedMinutes = Math.max(0, Math.ceil(rawMin * multiplier));
    if (billedMinutes > totalAvailableMin) {
      return { ok: false, error: t.platform.insufficientTitle };
    }

    const nowTs = formatNow();
    const res = deductQuotaFifo(quota, billingConfig, {
      serviceKey: 'transcription',
      rawMinutes: rawMin,
      rawDurationSec: params.durationSec,
      sessionKey: `media-import-${params.fileName}-${Date.now()}`,
      title: `AI 语音转写 · ${params.fileName}`,
      detailPrefix: `音频时长 ${Math.floor(params.durationSec / 60)}分${params.durationSec % 60}秒`,
    });
    if (!res.ok) {
      return { ok: false, error: res.breakdownText };
    }
    setQuota(res.nextState);

    const newItem: MediaTranscriptItem = {
      id: `media-${Date.now()}`,
      folderId: params.folderId === 'folder-all' ? 'folder-meeting' : params.folderId,
      fileName: params.fileName,
      title: params.fileName.replace(/\.[^.]+$/, ''),
      fileExt: params.fileName.split('.').pop() || 'mp3',
      durationSec: params.durationSec,
      billedMinutes,
      sourceType: params.sourceType,
      sourceUrl: params.sourceUrl,
      linkOptions: params.linkOptions,
      status: '成功',
      createdAt: `${nowTs}:00`,
      transcriptExcerpt: `已完成「${params.fileName}」高精度语音识别与说话人分段，按实际音频时长扣减 ${billedMinutes} 分钟转录额度。`,
      fullTranscript: `已完成「${params.fileName}」高精度语音识别与说话人分段（原音频时长 ${Math.floor(
        params.durationSec / 60
      )} 分 ${params.durationSec % 60} 秒）。系统按 1 分钟转录扣减 1 分钟额度计费，本次共扣减 ${billedMinutes} 分钟。`,
      translatedSummary: `Transcribed ${params.fileName} (${billedMinutes} min billed).`,
    };
    setMediaItems((prev) => [newItem, ...prev]);
    return { ok: true };
  };

  const handleUpdateMediaItem = (itemId: string, patch: Partial<MediaTranscriptItem>) => {
    setMediaItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
    );
  };

  const handleDeleteMediaItem = (itemId: string) => {
    setMediaItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const linkedNoteIds = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    const noteIdSet = new Set(meetingNotes.filter((n) => !n.inTrash).map((n) => n.id));
    for (const item of mediaItems) {
      if (item.linkedNoteId && noteIdSet.has(item.linkedNoteId)) {
        map[item.id] = item.linkedNoteId;
      } else {
        const deterministicId = `note-media-${item.id}`;
        if (noteIdSet.has(deterministicId)) {
          map[item.id] = deterministicId;
        }
      }
    }
    return map;
  }, [mediaItems, meetingNotes]);

  const mediaFolderCounts = useMemo<Record<string, number>>(() => {
    const linkedSet = new Set(Object.values(linkedNoteIds));
    const counts: Record<string, number> = { 'folder-all': 0 };
    mediaItems.forEach((it) => {
      counts['folder-all'] += 1;
      counts[it.folderId] = (counts[it.folderId] || 0) + 1;
    });
    (legacyMode ? meetingNotes : visibleMeetingNotes).forEach((n) => {
      if (n.inTrash) return;
      if (linkedSet.has(n.id)) return;
      if (n.linkedMediaId && mediaItems.some((it) => it.id === n.linkedMediaId)) return;
      counts['folder-all'] += 1;
      counts[n.folderId] = (counts[n.folderId] || 0) + 1;
    });
    return counts;
  }, [mediaItems, meetingNotes, visibleMeetingNotes, legacyMode, linkedNoteIds]);

  const handleAddMediaFolder = (name: string, meta?: { description?: string; icon?: string }) => {
    const newFolder: MediaFolder = {
      id: `folder-${Date.now()}`,
      name,
      description: meta?.description?.trim() || undefined,
      icon: meta?.icon || 'folder',
    };
    setMediaFolders((prev) => [...prev, newFolder]);
  };

  const handleUpdateMediaFolder = (folderId: string, patch: Partial<Pick<MediaFolder, 'name' | 'description' | 'icon'>>) => {
    setMediaFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, ...patch } : f))
    );
  };

  const handleChangeActorContext = (ctx: 'org-a-host' | 'org-b-admin' | 'guest') => {
    setActiveActorContext(ctx);
    setActiveSection(ctx === 'guest' ? 'audience' : 'ai-notes');
  };

  // =========================================================================
  // VAMX AI Meeting Assistant V1.0 handlers (real audio + deduplicated billing)
  // =========================================================================
  const handleUpdateMeetingNote = useCallback(
    (noteId: string, updater: (prev: MeetingNoteRecord) => MeetingNoteRecord) => {
      const base = meetingNotesRef.current.find((n) => n.id === noteId);
      if (!base) return;
      const updated = updater(base);
      if (updated === base) return;
      const next = meetingNotesRef.current.map((n) => (n.id === noteId ? updated : n));
      meetingNotesRef.current = next;
      setMeetingNotes(next);
      fetch(`/api/meeting-notes/${encodeURIComponent(noteId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: updated }),
      })
        .then((resp) => {
          if (!resp.ok) notifySyncError('笔记保存至服务端失败，当前修改已保留在本地');
        })
        .catch(() => {
          notifySyncError('笔记未能同步至服务端，当前修改已保留在本地');
        });
    },
    [notifySyncError]
  );

  const handleDeleteMeetingNotePermanent = useCallback(
    (noteId: string) => {
      const next = meetingNotesRef.current.filter((n) => n.id !== noteId);
      meetingNotesRef.current = next;
      setMeetingNotes(next);
      fetch(`/api/meeting-notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' })
        .then((resp) => {
          if (!resp.ok) notifySyncError('删除记录未能同步到服务端，请稍后核对');
        })
        .catch(() => {
          notifySyncError('删除记录同步失败，请检查网络连接');
        });
    },
    [notifySyncError]
  );

  const handleCreateNewMeetingNote = useCallback(
    (opts?: { pureText?: boolean; autoFocusStart?: boolean; title?: string; folderId?: string }) => {
      detailReturnRef.current = 'home';
      const d = new Date();
      const dateLabel = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
      const timeLabel = formatNowHHMM();
      const resolvedFolderId =
        opts?.folderId && opts.folderId !== 'folder-all' ? opts.folderId : 'folder-meeting';
      const newNote: MeetingNoteRecord = {
        id: `note-${Date.now()}`,
        title: opts?.title || (opts?.pureText ? '新建文字笔记' : `新记录 ${timeLabel}`),
        saveRecording: true,
        autoGenerateMinutes: true,
        minutesStatus: 'idle',
        createdAt: formatNowFull(),
        updatedAt: Date.now(),
        dateLabel,
        timeLabel,
        durationSec: 0,
        billedMinutes: 0,
        billedSessionKeys: [],
        source: opts?.pureText ? 'text-note' : 'pc-meeting',
        sourceLang: 'zh',
        targetLang: 'en',
        enableLiveTranslation: false,
        audioSourceMode: 'mic+system',
        micDeviceName: '默认设备',
        recordingState: 'idle',
        folderId: resolvedFolderId,
        tags: [],
        starred: false,
        inTrash: false,
        isPureTextNote: opts?.pureText,
        manualNotes: '',
        rawTranscript: [],
        highlights: [],
        askHistory: [],
        generatedVersions: [],
        actionItems: [],
        sharedMembers: [],
      };
      const next = [newNote, ...meetingNotesRef.current];
      meetingNotesRef.current = next;
      setMeetingNotes(next);
      fetch('/api/meeting-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: newNote }),
      })
        .then((resp) => {
          if (!resp.ok) notifySyncError('新建记录未能同步到服务端，已暂存在本地');
        })
        .catch(() => {
          notifySyncError('新建记录未能同步到服务端，已暂存在本地');
        });
      setActiveMeetingNoteId(newNote.id);
      setActiveSection('ai-notes');
      setMeetingSubSection('detail');
      return newNote.id;
    },
    [notifySyncError]
  );

  const handleDeductMeetingMinutes = useCallback(
    (noteId: string, minutes: number, sessionKey: string, label: string): boolean => {
      const target = meetingNotesRef.current.find((n) => n.id === noteId);
      if (target?.billedSessionKeys?.includes(sessionKey)) {
        return true; // Deduplicated: never double charge!
      }
      if (minutes <= 0) return true;
      const res = deductQuotaFifo(quota, billingConfig, {
        serviceKey: 'transcription',
        rawMinutes: minutes,
        sessionKey,
        title: label,
        detailPrefix: 'AI 会议记录按实际使用扣减（暂停不计费）',
      });
      if (!res.ok) return false;
      setQuota(res.nextState);
      handleUpdateMeetingNote(noteId, (prev) => ({
        ...prev,
        billedMinutes: (prev.billedMinutes || 0) + res.consumedMin,
        billedSessionKeys: [...(prev.billedSessionKeys || []), sessionKey],
        updatedAt: Date.now(),
      }));
      return true;
    },
    [quota, billingConfig, handleUpdateMeetingNote]
  );

  const handleStartMeetingRecording = useCallback(
    async (noteId: string, mode: AudioSourceMode) => {
      if (activeRecordingIdRef.current && activeRecordingIdRef.current !== noteId) {
        setShowDuplicateRecAlert(true);
        return;
      }

      setAudioWarning(undefined);
      const result = await meetingAudioCapture.start(mode, {
        onLevel: (lvl, bars) => {
          setAudioLevel(lvl);
          setAudioBars(bars);
        },
        onStatusChange: (status) => {
          setMicPermission(status.micPermission);
          setSystemAudioActive(status.systemAudioActive);
          setAudioWarning(status.warning);
        },
        onAudioBlob: (blobUrl) => {
          handleUpdateMeetingNote(noteId, (prev) => ({
            ...prev,
            localAudioUrl: prev.saveRecording === false ? undefined : blobUrl,
            hasLocalAudio: prev.saveRecording !== false,
            updatedAt: Date.now(),
          }));
        },
      }, meetingNotesRef.current.find(n => n.id === noteId)?.microphoneDeviceId, meetingNotesRef.current.find(n => n.id === noteId)?.saveRecording !== false);

      if (!result.ok) {
        setAudioWarning(result.error || '无法启动录音，请检查麦克风或系统音频权限。');
        return;
      }

      setMicPermission(result.micDeviceName === '未连接麦克风' ? 'unknown' : 'granted');
      setSystemAudioActive(result.systemAudioActive);
      setAudioWarning(result.warning);
      setActiveRecordingNoteId(noteId);
      setFloatingMode((prev) => (prev === 'hidden' ? 'controls' : prev));

      handleUpdateMeetingNote(noteId, (prev) => ({
        ...prev,
        recordingState: 'recording',
        audioSourceMode: mode,
        micDeviceName: result.micDeviceName,
        updatedAt: Date.now(),
      }));

      const collaborationRoomId = meetingNotesRef.current.find(n => n.id === noteId)?.linkedRoomId;
      if (collaborationRoomId) handleUpdateRoom(collaborationRoomId, r => ({...r, status:'直播中', startedAt:formatNowFull()}));
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      recTimerRef.current = window.setInterval(() => {
        const rid = activeRecordingIdRef.current;
        if (!rid) return;
        const curr = meetingNotesRef.current.find((n) => n.id === rid);
        if (!curr || curr.recordingState !== 'recording') return;
        handleUpdateMeetingNote(rid, (prev) => ({
          ...prev,
          durationSec: prev.durationSec + 1,
          recoverySavedAt: prev.durationSec % 10 === 0 ? formatNowHHMM() : prev.recoverySavedAt,
        }));
      }, 1000);

      // Start browser SpeechRecognition for real live transcript streaming
      const targetNote = meetingNotesRef.current.find((n) => n.id === noteId);
      speechRecRef.current?.stop();
      speechRecRef.current = startBrowserSpeechRecognition({
        lang: targetNote?.sourceLang || 'zh',
        onInterimText: (txt) => setInterimText(txt),
        onError: () => setAudioWarning('实时转写暂不可用，录音仍在继续。请检查网络和麦克风权限。'),
        onFinalText: async (text) => {
          setInterimText('');
          const rid = activeRecordingIdRef.current;
          if (!rid) return;
          const liveNote = meetingNotesRef.current.find((n) => n.id === rid);
          if (!liveNote || liveNote.recordingState !== 'recording') return;
          const segId = `seg-live-${Date.now()}`;
          const seg: MeetingTranscriptSegment = {
            id: segId,
            speaker: '未知发言人',
            timeLabel: formatNowHHMM(),
            timestampSec: liveNote.durationSec,
            lang: liveNote.sourceLang,
            sourceText: text,
          };
          handleUpdateMeetingNote(rid, (prev) => ({
            ...prev,
            rawTranscript: [...prev.rawTranscript, seg],
            updatedAt: Date.now(),
          }));

          if (liveNote.enableLiveTranslation) {
            const targets = liveNote.translationMode === 'multilingual' ? liveNote.targetLanguages || [liveNote.targetLang] : [liveNote.targetLang];
            const translations: Record<string,string> = {};
            let failed = false;
            handleUpdateMeetingNote(rid, prev => ({...prev,rawTranscript:prev.rawTranscript.map(s=>s.id===segId?{...s,translationStatus:'processing'}:s)}));
            await Promise.all(targets.map(async target => {
              if (target === seg.lang) { translations[target] = text; return; }
              try {
                const resp = await fetch('/api/translate', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,sourceLang:seg.lang,targetLang:target,glossaryHints:liveNote.glossary})});
                const data = await resp.json();
                if (!resp.ok || data.error || !data.translation) { failed = true; return; }
                translations[target] = data.translation;
              } catch { failed = true; }
            }));
            handleUpdateMeetingNote(rid,prev=>({...prev,rawTranscript:prev.rawTranscript.map(s=>s.id===segId?{...s,translations,translatedText:translations[liveNote.targetLang],translationStatus:failed?'failed':'completed'}:s)}));
          }
        },
      });
      if (!speechRecRef.current) setAudioWarning('当前浏览器暂不支持实时转写，录音仍可继续。');
    },
    [handleUpdateMeetingNote]
  );

  useEffect(() => {
    const note = meetingNotes.find(n => n.id === activeMeetingNoteId);
    if (!note?.linkedRoomId) return;
    const room = roomsRef.current.find(r => r.id === note.linkedRoomId);
    if (!room) return;
    const subtitleLanguages = note.enableLiveTranslation ? note.targetLanguages || [note.targetLang] : [note.sourceLang];
    const utterances = note.rawTranscript.map(s => ({id:s.id,timestampSec:s.timestampSec,timeLabel:s.timeLabel,speakerRole:s.speaker,
      interpreterName:'',sourceText:s.sourceText,detectedSourceLang:s.lang,targetLang:note.targetLang,draftTranslation:s.translatedText || '',
      confirmedTranslation:s.translatedText || '',translationsByLang:s.translations,status:s.translationStatus==='failed'?'failed' as const:'confirmed' as const,terminologyMatched:[]}));
    const noteSegmentIds = new Set(utterances.map(u => u.id));
    const roomUtterancesById = new Map((room.utterances || []).map(u=>[u.id,u]));
    const mergedUtterances = [...(room.utterances || []).filter(u => !noteSegmentIds.has(u.id)),...utterances.map(u=>{
      const existing = roomUtterancesById.get(u.id);
      return existing ? {...existing,...u,draftTranslation:u.draftTranslation || existing.draftTranslation,
        confirmedTranslation:u.confirmedTranslation || existing.confirmedTranslation,
        translationsByLang:u.translationsByLang || existing.translationsByLang,
        status:u.draftTranslation?u.status:existing.status,
        terminologyMatched:existing.terminologyMatched} : u;
    })]
      .sort((a,b) => a.timestampSec - b.timestampSec);
    if(room.name === note.title && JSON.stringify(room.utterances) === JSON.stringify(mergedUtterances) && JSON.stringify(room.subtitleLanguages) === JSON.stringify(subtitleLanguages)) return;
    handleUpdateRoom(room.id,r=>({...r,name:note.title,subtitleLanguages,utterances:mergedUtterances,aiEnabled:note.enableLiveTranslation,
      sourceLang:note.sourceLang as InterpretationRoom['sourceLang'],targetLang:note.targetLang as InterpretationRoom['targetLang'],
      inputLanguageMode:note.translationMode==='bilingual'?'bilingual':note.translationMode==='multilingual'?'multilingual':'fixed',
      supportedSpeakerLanguages:note.inputLanguages || [note.sourceLang],bilingualPair:[note.sourceLang,note.targetLang]}));
  }, [meetingNotes, activeMeetingNoteId]);

  const handlePauseMeetingRecording = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (!rid) return;
    meetingAudioCapture.pause();
    speechRecRef.current?.stop();
    speechRecRef.current = null;
    setInterimText('');
    handleUpdateMeetingNote(rid, (prev) => ({
      ...prev,
      recordingState: 'paused',
      updatedAt: Date.now(),
    }));
    const roomId = meetingNotesRef.current.find(n => n.id === rid)?.linkedRoomId;
    if (roomId) handleUpdateRoom(roomId, r => ({...r, status:'暂停'}));
  }, [handleUpdateMeetingNote]);

  const handleResumeMeetingRecording = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (!rid) return;
    meetingAudioCapture.resume();
    handleUpdateMeetingNote(rid, (prev) => ({
      ...prev,
      recordingState: 'recording',
      updatedAt: Date.now(),
    }));
    const roomId = meetingNotesRef.current.find(n => n.id === rid)?.linkedRoomId;
    if (roomId) handleUpdateRoom(roomId, r => ({...r, status:'直播中'}));
    const targetNote = meetingNotesRef.current.find((n) => n.id === rid);
    speechRecRef.current?.stop();
    speechRecRef.current = startBrowserSpeechRecognition({
      lang: targetNote?.sourceLang || 'zh',
      onInterimText: (txt) => setInterimText(txt),
      onError: () => setAudioWarning('实时转写暂不可用，录音仍在继续。请检查网络和麦克风权限。'),
      onFinalText: async (text) => {
        setInterimText('');
        const currId = activeRecordingIdRef.current;
        if (!currId) return;
        const liveNote = meetingNotesRef.current.find((n) => n.id === currId);
        if (!liveNote || liveNote.recordingState !== 'recording') return;
        const segId = `seg-live-${Date.now()}`;
        handleUpdateMeetingNote(currId, (prev) => ({
          ...prev,
          rawTranscript: [
            ...prev.rawTranscript,
            {
              id: segId,
              speaker: '未知发言人',
              timeLabel: formatNowHHMM(),
              timestampSec: liveNote.durationSec,
              lang: liveNote.sourceLang,
              sourceText: text,
            },
          ],
          updatedAt: Date.now(),
        }));
        if (liveNote.enableLiveTranslation) {
          const targets = liveNote.translationMode === 'multilingual' ? liveNote.targetLanguages || [liveNote.targetLang] : [liveNote.targetLang];
          const translations: Record<string,string> = {};
          let failed = false;
          handleUpdateMeetingNote(currId, prev => ({...prev,rawTranscript:prev.rawTranscript.map(s=>s.id===segId?{...s,translationStatus:'processing'}:s)}));
          await Promise.all(targets.map(async target => {
            if (target === liveNote.sourceLang) { translations[target] = text; return; }
            try {
              const resp = await fetch('/api/translate', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,sourceLang:liveNote.sourceLang,targetLang:target,glossaryHints:liveNote.glossary})});
              const data = await resp.json();
              if (!resp.ok || data.error || !data.translation) { failed = true; return; }
              translations[target] = data.translation;
            } catch { failed = true; }
          }));
          handleUpdateMeetingNote(currId, prev => ({...prev,rawTranscript:prev.rawTranscript.map(s=>s.id===segId?{...s,translations,translatedText:translations[liveNote.targetLang],translationStatus:failed?'failed':'completed'}:s)}));
        }
      },
    });
    if (!speechRecRef.current) setAudioWarning('当前浏览器暂不支持实时转写，录音仍可继续。');
  }, [handleUpdateMeetingNote]);

  const handleEndMeetingRecording = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    speechRecRef.current?.stop();
    speechRecRef.current = null;
    setInterimText('');
    const blobUrl = meetingAudioCapture.stop();
    setAudioWarning(undefined);
    setSystemAudioActive(false);

    if (rid) {
      const target = meetingNotesRef.current.find((n) => n.id === rid);
      if (target) {
        const billedMin = target.rawTranscript.length > 0 ? Math.max(1, Math.ceil(target.durationSec / 60)) : 0;
        const sessionKey = `rec-${rid}-${target.durationSec}`;
        if (billedMin > 0) {
          handleDeductMeetingMinutes(rid, billedMin, sessionKey, `AI 会议转写 · ${target.title}`);
        }
        handleUpdateMeetingNote(rid, (prev) => ({
          ...prev,
          recordingState: 'ended',
          localAudioUrl: prev.saveRecording === false ? undefined : blobUrl || prev.localAudioUrl,
          hasLocalAudio: prev.saveRecording !== false && Boolean(blobUrl || prev.localAudioUrl),
          minutesStatus: prev.autoGenerateMinutes === false ? 'idle' : 'pending',
          recoverySavedAt: formatNowHHMM(),
          updatedAt: Date.now(),
        }));

        if (target.linkedRoomId) handleUpdateRoom(target.linkedRoomId, r => ({...r, status:'已结束', entryOpen:false, endedAt:formatNowFull()}));
        // Default rule: keep ended meeting recordings in AI Meeting Notes only (do not duplicate into Media Assistant).
        // If this meeting already shares a linked Media Assistant reference, silently keep it in sync without re-billing.
        const existingMediaId = target.linkedMediaId;
        setMediaItems((prev) => {
          const hasLinked = prev.some(
            (it) => it.linkedNoteId === rid || (existingMediaId && it.id === existingMediaId)
          );
          if (!hasLinked) return prev;
          const fullText = target.rawTranscript
            .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`)
            .join('\n');
          const excerpt = target.rawTranscript
            .slice(0, 3)
            .map((s) => s.sourceText)
            .join(' ')
            .slice(0, 120);
          return prev.map((it) =>
            it.linkedNoteId === rid || (existingMediaId && it.id === existingMediaId)
              ? {
                  ...it,
                  title: target.title,
                  folderId: target.folderId || it.folderId,
                  durationSec: target.durationSec,
                  transcriptExcerpt: excerpt || it.transcriptExcerpt,
                  fullTranscript: fullText || it.fullTranscript,
                }
              : it
          );
        });
      }
    }
    setActiveRecordingNoteId(null);
    setFloatingMode('hidden');
  }, [handleUpdateMeetingNote, handleDeductMeetingMinutes]);

  const handleFloatingHighlight = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (!rid) return;
    const note = meetingNotesRef.current.find((n) => n.id === rid);
    if (!note) return;
    const lastSeg = note.rawTranscript[note.rawTranscript.length - 1];
    handleUpdateMeetingNote(rid, (prev) => ({
      ...prev,
      highlights: [
        {
          id: `hl-${Date.now()}`,
          timestampSec: prev.durationSec,
          timeLabel: formatClockMMSS(prev.durationSec),
          segmentId: lastSeg?.id,
          quote: lastSeg?.sourceText || '',
          note: '悬浮助手一键重点标记',
          createdAt: formatNowFull(),
        },
        ...prev.highlights,
      ],
      rawTranscript: lastSeg
        ? prev.rawTranscript.map((s) => (s.id === lastSeg.id ? { ...s, isHighlight: true } : s))
        : prev.rawTranscript,
      updatedAt: Date.now(),
    }));
  }, [handleUpdateMeetingNote]);

  const handleSyncCrmDraft = useCallback(
    (noteId: string) => {
      handleUpdateMeetingNote(noteId, (prev) =>
        prev.crmDraft
          ? {
              ...prev,
              crmDraft: { ...prev.crmDraft, status: 'synced', syncedAt: formatNowFull() },
              updatedAt: Date.now(),
            }
          : prev
      );
    },
    [handleUpdateMeetingNote]
  );

  const handleSyncDevice = useCallback(
    (deviceId: string) => {
      const dev = hardwareDevices.find((d) => d.id === deviceId);
      if (!dev) return;
      const nowStr = formatNowFull();
      if (dev.pendingFiles > 0) {
        const syncedNote: MeetingNoteRecord = {
          id: `note-sync-${Date.now()}`,
          title: `${dev.name} 同步录音（${formatNowHHMM()}）`,
          createdAt: nowStr,
          updatedAt: Date.now(),
          dateLabel: `${new Date().getFullYear()}年${new Date().getMonth() + 1}月${new Date().getDate()}日`,
          timeLabel: formatNowHHMM(),
          durationSec: 420,
          billedMinutes: 0,
          source: dev.type === 'app' ? 'app-recording' : 'hardware-card',
          sourceLang: 'zh',
          targetLang: 'en',
          enableLiveTranslation: false,
          audioSourceMode: 'hardware',
          micDeviceName: dev.name,
          recordingState: 'ended',
          folderId: 'folder-meeting',
          tags: [dev.type === 'app' ? 'APP同步' : '硬件同步'],
          starred: false,
          inTrash: false,
          manualNotes: `从 ${dev.name} 同步入统一会议知识库，等待点击转写或生成 AI 纪要。`,
          rawTranscript: [],
          highlights: [],
          askHistory: [],
          generatedVersions: [],
          actionItems: [],
          sharedMembers: [],
        };
        setMeetingNotes((prev) => [syncedNote, ...prev]);
      }
      setHardwareDevices((prev) =>
        prev.map((d) =>
          d.id === deviceId
            ? { ...d, pendingFiles: 0, lastSyncedAt: nowStr, connectionStatus: 'connected' }
            : d
        )
      );
    },
    [hardwareDevices]
  );

  const handleResolveConflict = useCallback(
    (conflictId: string, choice: 'local' | 'remote' | 'keep-both') => {
      const conf = conflicts.find((c) => c.id === conflictId);
      if (conf) {
        handleUpdateMeetingNote(conf.meetingId, (prev) => ({
          ...prev,
          manualNotes:
            choice === 'local'
              ? `${prev.manualNotes}\n\n（已保留 PC 端版本）`
              : choice === 'remote'
              ? conf.remotePreview
              : `${prev.manualNotes}\n\n--- APP 端补充版本 ---\n${conf.remotePreview}`,
          updatedAt: Date.now(),
        }));
      }
      setConflicts((prev) => prev.map((c) => (c.id === conflictId ? { ...c, resolved: true } : c)));
    },
    [conflicts, handleUpdateMeetingNote]
  );

  const handleGeneratePrepBrief = useCallback(
    async (event: CalendarEventItem) => {
      setPrepError(null);
      setPrepLoadingId(event.id);
      const relatedText = meetingNotesRef.current
        .filter((n) => event.relatedMeetingIds.includes(n.id))
        .map(
          (n) =>
            `${n.title}（${n.dateLabel}）：${n.manualNotes}\n待办：${n.actionItems
              .map((a) => `${a.task} (${a.owner}/${a.deadline})`)
              .join('；')}`
        )
        .join('\n\n');
      try {
        const resp = await fetch('/api/meeting-notes/prep', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventTitle: event.title,
            attendees: event.attendees,
            relatedMeetingsText: relatedText,
          }),
        });
        const data = (await resp.json()) as { briefMarkdown?: string; error?: string };
        if (!resp.ok || data.error) {
          setPrepError(data.error || '会前简报生成失败，请稍后重试。');
        } else {
          setCalendarEvents((prev) =>
            prev.map((ev) =>
              ev.id === event.id
                ? { ...ev, briefMarkdown: data.briefMarkdown, briefGeneratedAt: formatNowHHMM() }
                : ev
            )
          );
        }
      } catch {
        setPrepError('网络异常，暂时无法生成会前简报。');
      } finally {
        setPrepLoadingId(null);
      }
    },
    []
  );

  const handleOpenMediaInAiNotes = useCallback((item: MediaTranscriptItem) => {
    detailReturnRef.current = 'files';
    const existingId =
      item.linkedNoteId && meetingNotesRef.current.some((n) => n.id === item.linkedNoteId && !n.inTrash)
        ? item.linkedNoteId
        : meetingNotesRef.current.some((n) => n.id === `note-media-${item.id}` && !n.inTrash)
        ? `note-media-${item.id}`
        : null;

    if (existingId) {
      setActiveMeetingNoteId(existingId);
      setActiveSection('ai-notes');
      setMeetingSubSection('detail');
      return;
    }

    const deterministicId = `note-media-${item.id}`;
    const d = new Date();
    const dateLabel = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
    const timeLabel = formatNowHHMM();
    const mappedTranscript: MeetingTranscriptSegment[] =
      item.speakerSegments && item.speakerSegments.length > 0
        ? item.speakerSegments.map((seg, idx) => ({
            id: seg.id || `seg-m-${idx}`,
            speaker: seg.speaker || '发言人',
            timeLabel: seg.time || timeLabel,
            timestampSec: seg.timeSec ?? idx * 10,
            lang: 'zh',
            sourceText: seg.text,
          }))
        : (item.fullTranscript || item.transcriptExcerpt || '')
            .split(/\n+/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, idx) => ({
              id: `seg-m-${Date.now()}-${idx}`,
              speaker: '原文记录',
              timeLabel: formatClockMMSS(idx * 15),
              timestampSec: idx * 15,
              lang: 'zh',
              sourceText: line,
            }));

    const mappedHighlights = (item.highlights || []).map((hl, idx) => ({
      id: `hl-m-${idx}`,
      timestampSec: hl.timeSec ?? idx * 30,
      timeLabel: hl.time || formatClockMMSS(hl.timeSec ?? idx * 30),
      quote: hl.text,
      note: '来自音视频重点',
      createdAt: item.createdAt || formatNowFull(),
    }));

    const newNote: MeetingNoteRecord = {
      id: deterministicId,
      title: item.title || item.fileName.replace(/\.[^.]+$/, ''),
      createdAt: item.createdAt || formatNowFull(),
      updatedAt: Date.now(),
      dateLabel,
      timeLabel,
      durationSec: item.durationSec,
      billedMinutes: item.billedMinutes,
      billedSessionKeys: [],
      source: 'media-import',
      sourceLang: 'zh',
      targetLang: 'en',
      enableLiveTranslation: false,
      audioSourceMode: 'auto',
      micDeviceName: '音视频助手文件',
      recordingState: 'ended',
      folderId: item.folderId === 'folder-all' ? 'folder-meeting' : item.folderId,
      tags: [item.fileExt.toUpperCase()],
      starred: false,
      inTrash: false,
      manualNotes: item.notes || '',
      rawTranscript: mappedTranscript,
      highlights: mappedHighlights,
      askHistory: [],
      generatedVersions: item.polishedArticle
        ? [
            {
              id: `ver-m-${Date.now()}`,
              templateId: 'tpl-general',
              templateName: '音视频书面整理',
              createdAt: item.createdAt || formatNowFull(),
              kind: 'minutes',
              summary: item.transcriptExcerpt || '',
              contentMarkdown: item.polishedArticle,
              topics: [],
              viewpoints: [],
              keyConclusions: [],
              confirmedDecisions: [],
              pendingQuestions: [],
              risks: [],
              actionItems: [],
            },
          ]
        : [],
      activeVersionId: undefined,
      actionItems: [],
      sharedMembers: [],
    };

    const next = [newNote, ...meetingNotesRef.current];
    meetingNotesRef.current = next;
    setMeetingNotes(next);
    fetch('/api/meeting-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: newNote }),
    }).catch(() => {});

    setMediaItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, linkedNoteId: deterministicId } : it))
    );
    setActiveMeetingNoteId(deterministicId);
    setActiveSection('ai-notes');
    setMeetingSubSection('detail');
  }, []);

  // Open a meeting's original recording inside Media Assistant via a shared zero-re-billing reference
  const handleOpenMeetingInMediaAssistant = useCallback(
    (noteId: string) => {
      const note = meetingNotesRef.current.find((n) => n.id === noteId);
      if (!note) return;
      const existing = mediaItems.find(
        (it) => it.linkedNoteId === note.id || (note.linkedMediaId && it.id === note.linkedMediaId)
      );
      if (existing) {
        setPendingMediaItemId(existing.id);
        setActiveSection('media-assistant');
        return;
      }

      const sharedId = `media-note-${note.id}`;
      const fullText = note.rawTranscript
        .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`)
        .join('\n');
      const excerpt = note.rawTranscript
        .slice(0, 3)
        .map((s) => s.sourceText)
        .join(' ')
        .slice(0, 120);
      const activeVer =
        note.generatedVersions.find((v) => v.id === note.activeVersionId) ||
        note.generatedVersions[0];

      const sharedRef: MediaTranscriptItem = {
        id: sharedId,
        folderId: note.folderId === 'folder-all' ? 'folder-meeting' : note.folderId || 'folder-meeting',
        fileName: `${note.title}.wav`,
        title: note.title,
        fileExt: 'wav',
        durationSec: Math.max(1, note.durationSec),
        // Zero extra charge: shares the original meeting recording & already-billed transcript
        billedMinutes: 0,
        sourceType: 'recording',
        status: '成功',
        createdAt: note.createdAt,
        transcriptExcerpt: excerpt || `关联自 AI 会议笔记「${note.title}」（共享底层文件，无重复计费）。`,
        fullTranscript: fullText || note.manualNotes || '',
        notes: note.manualNotes || undefined,
        translatedSummary: activeVer?.summary,
        enhancedMarkdown: activeVer?.contentMarkdown,
        highlights: note.highlights.map((h) => ({
          time: h.timeLabel,
          timeSec: h.timestampSec,
          text: h.quote || h.note,
        })),
        speakerSegments: note.rawTranscript.map((s) => ({
          id: s.id,
          speaker: s.speaker,
          time: s.timeLabel,
          timeSec: s.timestampSec,
          text: s.sourceText,
        })),
        linkedNoteId: note.id,
      };

      setMediaItems((prev) => [sharedRef, ...prev]);
      handleUpdateMeetingNote(note.id, (prev) => ({
        ...prev,
        linkedMediaId: sharedId,
        updatedAt: Date.now(),
      }));
      setPendingMediaItemId(sharedId);
      setActiveSection('media-assistant');
    },
    [mediaItems, handleUpdateMeetingNote]
  );

  const handleAskMediaInGlobalVamx = useCallback((item: MediaTranscriptItem) => {
    const label = item.title || item.fileName;
    setActiveGlobalConvId(null);
    setPendingGlobalScopeFolder(null);
    setPendingGlobalQuery(`请基于音视频文件「${label}」的内容，提炼核心要点、关键结论与待办事项。`);
    setActiveSection('ai-notes');
    setMeetingSubSection('ask');
  }, []);

  const handleAskFolderInGlobalVamx = useCallback((folder: MediaFolder, query: string) => {
    const q = query.trim();
    if (!q) return;
    setActiveGlobalConvId(null);
    setPendingGlobalScopeFolder({ id: folder.id, name: folder.name });
    setPendingGlobalQuery(q);
    setActiveSection('ai-notes');
    setMeetingSubSection('ask');
  }, []);

  const handleStartAiRecordingInFolder = useCallback(
    (folderId: string) => {
      const folderName = mediaFolders.find((f) => f.id === folderId)?.name;
      const newId = handleCreateNewMeetingNote({
        pureText: false,
        autoFocusStart: true,
        folderId: folderId === 'folder-all' ? 'folder-meeting' : folderId,
        title:
          folderName && folderId !== 'folder-all'
            ? `${folderName} · 会议记录 ${formatNowHHMM()}`
            : `新会议记录 ${formatNowHHMM()}`,
      });
      void handleStartMeetingRecording(newId, 'mic+system');
    },
    [mediaFolders, handleCreateNewMeetingNote, handleStartMeetingRecording]
  );

  // Global Cmd+K / Ctrl+K quick search across meetings, media files, and interpretation archives
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveSection('ai-notes');
        setQuickSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (isJoinLinkRoute) {
    if (joinLookupState === 'loading') {
      return (
        <div className="min-h-screen bg-[#F6F8FC] text-[#0F172A] flex items-center justify-center px-4">
          <div className="bg-white rounded-xl border border-slate-200/90 p-8 max-w-sm w-full text-center space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin mx-auto" />
            <div className="text-sm font-semibold text-slate-900">正在连接会议房间...</div>
            <p className="text-xs text-slate-500 font-mono">Code: {activeJoinCode || initialJoin.joinCode}</p>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#F6F8FC] text-[#0F172A]">
        <AudienceExperienceView
          rooms={rooms}
          selectedRoomId={selectedRoomId}
          onSelectRoom={setSelectedRoomId}
          onUpdateRoom={handleUpdateRoom}
          onRecordAudit={handleRecordAudit}
          isDirectGuest
          isStandaloneJoin
          requestedJoinCode={activeJoinCode || initialJoin.joinCode}
          requestedSpeakerName={initialJoin.speakerParam}
          joinNotFoundCode={joinLookupState === 'not_found' ? activeJoinCode || initialJoin.joinCode : null}
          onRetryJoinLookup={(code) => lookupJoinRoomByCode(code, initialJoin.roomParam)}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-white text-[#0F172A]">
      <VamxSidebar
        legacyMode={legacyMode}
        onToggleLegacy={() => { setLegacyMode(v => { window.localStorage.setItem('vamx_legacy_ui', String(!v)); return !v; }); setActiveSection('ai-notes'); setMeetingSubSection('home'); }}
        activeSection={activeSection}
        meetingSubSection={meetingSubSection}
        onSelectSection={setActiveSection}
        onSelectMeetingSub={setMeetingSubSection}
        onOpenAccountTab={(tab) => setAccountTab(tab)}
        onResetWorkbenchTab={() => setWorkbenchTab('live')}
        onOpenCreateRoom={() => setIsCreateModalOpen(true)}
        onQuickNewRecording={() =>
          handleCreateNewMeetingNote({ pureText: false, autoFocusStart: true })
        }
        onCreateTextNote={() =>
          handleCreateNewMeetingNote({ pureText: true })
        }
        onOpenImportModal={(type) => {
          setPendingImportType(type);
          setActiveSection('media-assistant');
        }}
        onOpenQuickSearch={() => {
          setActiveSection('ai-notes');
          setQuickSearchOpen(true);
        }}
        onSelectConversation={setActiveGlobalConvId}
        recentConversations={globalConversations}
        activeConversationId={activeGlobalConvId}
        onTogglePinConversation={(convId) => {
          setGlobalConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, pinned: !c.pinned } : c))
          );
        }}
        onRenameConversation={(convId, newTitle) => {
          setGlobalConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, title: newTitle } : c))
          );
        }}
        onDeleteConversation={(convId) => {
          setGlobalConversations((prev) => prev.filter((c) => c.id !== convId));
          if (activeGlobalConvId === convId) setActiveGlobalConvId(null);
        }}
        mediaCount={mediaFolderCounts['folder-all'] || 0}
        mediaFolders={mediaFolders}
        mediaFolderCounts={mediaFolderCounts}
        selectedMediaFolderId={selectedMediaFolderId}
        onSelectMediaFolder={(folderId) => {
          setSelectedMediaFolderId(folderId);
          setActiveSection('media-assistant');
        }}
        onAddMediaFolder={handleAddMediaFolder}
        activeActorContext={activeActorContext}
        onChangeActorContext={handleChangeActorContext}
        currentOrgId={activeActorContext === 'org-b-admin' ? 'org-b' : 'org-a'}
        quota={quota}
        billingConfig={billingConfig}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        hasActiveRecording={Boolean(activeRecordingNoteId)}
        onStartDemoTutorial={legacyMode ? () => {
          setActiveSection('ai-notes');
          setMeetingSubSection('home');
          setShowDemoTutorial(true);
        } : undefined}
        meetingReminderEnabled={meetingReminderEnabled}
        onToggleMeetingReminder={handleToggleMeetingReminder}
        notificationPerm={notificationPerm}
        onRequestNotificationPerm={() => {
          void handleRequestNotificationPerm();
        }}
        onPreviewMeetingReminder={handlePreviewMeetingReminder}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-[#F7F9FC]">
      {activeSection === 'workbench' && activeActorContext !== 'guest' && (
        <div className="bg-white border-b border-slate-200/80 px-5 xl:px-8">
          <div className="flex items-center gap-6 h-11">
            <button
              type="button"
              onClick={() => setWorkbenchTab('live')}
              className={`relative h-full px-0.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                workbenchTab === 'live'
                  ? 'text-[#2563EB]'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {t.workbench.subNavLive}
              {workbenchTab === 'live' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setWorkbenchTab('archive')}
              className={`relative h-full px-0.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                workbenchTab === 'archive'
                  ? 'text-[#2563EB]'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              {t.workbench.subNavArchive}
              {pendingArchiveCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200/80 tabular-nums">
                  {pendingArchiveCount}
                </span>
              )}
              {workbenchTab === 'archive' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
              )}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {activeActorContext === 'guest' || activeSection === 'audience' ? (
          <AudienceExperienceView
            rooms={rooms}
            selectedRoomId={selectedRoomId}
            onSelectRoom={setSelectedRoomId}
            onUpdateRoom={handleUpdateRoom}
            onRecordAudit={handleRecordAudit}
            isDirectGuest
          />
        ) : activeSection === 'ai-notes' ? (
          <MeetingNotesModule
            legacyMode={legacyMode}
            onEnableCollaboration={(noteId) => {
              const note = meetingNotesRef.current.find(n => n.id === noteId);
              if (!note || note.linkedRoomId) return;
              const room = createRecordRoom(note);
              const next = [...roomsRef.current, room]; roomsRef.current = next; setRooms(next);
              handleUpdateMeetingNote(noteId, prev => ({...prev, linkedRoomId:room.id}));
              fetch('/api/rooms', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room})}).catch(() => notifySyncError('协作房间尚未同步，请稍后重试'));
            }}
            onUpdateRoom={handleUpdateRoom}
            subSection={meetingSubSection}
            onSelectSubSection={setMeetingSubSection}
            notes={legacyMode ? meetingNotes : visibleMeetingNotes}
            activeNoteId={activeMeetingNoteId}
            activeRecordingNoteId={activeRecordingNoteId}
            rooms={rooms}
            mediaItems={mediaItems}
            mediaFolders={mediaFolders}
            customers={customers}
            templates={meetingTemplates}
            calendarEvents={legacyMode ? calendarEvents : []}
            devices={hardwareDevices}
            integrations={integrations}
            conflicts={conflicts}
            conversations={globalConversations}
            activeConversationId={activeGlobalConvId}
            pendingGlobalQuery={pendingGlobalQuery}
            pendingGlobalScopeFolder={pendingGlobalScopeFolder}
            onConsumeGlobalScopeFolder={() => setPendingGlobalScopeFolder(null)}
            availableMinutes={totalAvailableMin}
            audioBars={audioBars}
            audioLevel={audioLevel}
            micPermission={micPermission}
            systemAudioActive={systemAudioActive}
            audioWarning={audioWarning}
            interimText={interimText}
            floatingMode={floatingMode}
            prepLoadingId={prepLoadingId}
            prepError={prepError}
            quickSearchOpen={quickSearchOpen}
            onCloseQuickSearch={() => setQuickSearchOpen(false)}
            onCreateNewNote={handleCreateNewMeetingNote}
            onOpenNote={(nid) => {
              detailReturnRef.current = 'home';
              setActiveMeetingNoteId(nid);
              setMeetingSubSection('detail');
            }}
            onBackFromDetail={() => {
              setMeetingSubSection('home');
              if (detailReturnRef.current === 'files') setActiveSection('media-assistant');
              detailReturnRef.current = 'home';
            }}
            onUpdateNote={handleUpdateMeetingNote}
            onDeleteNotePermanent={handleDeleteMeetingNotePermanent}
            onStartRecording={handleStartMeetingRecording}
            onPauseRecording={handlePauseMeetingRecording}
            onResumeRecording={handleResumeMeetingRecording}
            onEndRecording={handleEndMeetingRecording}
            onOpenFloating={setFloatingMode}
            onCreateCustomTemplate={(tpl) => setMeetingTemplates((prev) => [tpl, ...prev])}
            onSyncCrmDraft={handleSyncCrmDraft}
            onSyncDevice={handleSyncDevice}
            onToggleIntegration={(id) =>
              setIntegrations((prev) =>
                prev.map((x) => (x.id === id ? { ...x, connected: !x.connected } : x))
              )
            }
            onResolveConflict={handleResolveConflict}
            onGeneratePrepBrief={handleGeneratePrepBrief}
            onSelectConversation={setActiveGlobalConvId}
            onSaveConversations={setGlobalConversations}
            onAskGlobal={(q) => {
              setActiveGlobalConvId(null);
              setPendingGlobalQuery(q);
              setMeetingSubSection('ask');
            }}
            onConsumeGlobalQuery={() => setPendingGlobalQuery(null)}
            onOpenMediaAssistant={() => setActiveSection('media-assistant')}
            onOpenMediaItem={(mediaId) => {
              setPendingMediaItemId(mediaId);
              setActiveSection('media-assistant');
            }}
            onOpenInMediaAssistant={handleOpenMeetingInMediaAssistant}
            onOpenMediaInAiNotes={handleOpenMediaInAiNotes}
            linkedNoteIds={linkedNoteIds}
            onOpenWorkbenchArchive={(rid) => {
              setSelectedRoomId(rid);
              setActiveSection('workbench');
              setWorkbenchTab('archive');
            }}
            onDeductMinutes={handleDeductMeetingMinutes}
            onStartDemoTutorial={legacyMode ? () => setShowDemoTutorial(true) : undefined}
            demoTutorialDone={demoTutorialDone}
          />
        ) : activeSection === 'realtime-translate' ? (
          <RealtimeTranslateView
            sessions={realtimeSessions}
            onSaveSession={(sess) => setRealtimeSessions((prev) => [sess, ...prev])}
            onOpenWorkbench={() => setActiveSection('workbench')}
            billingConfig={billingConfig}
            availableMinutes={totalAvailableMin}
            onDeductMinutes={handleDeductServiceMinutes}
            onBuyMinutesPack={handleBuyMinutesPack}
            onGenerateSummaryFromSession={(sess) => {
              const d = new Date();
              const newNote: MeetingNoteRecord = {
                id: `note-rt-${Date.now()}`,
                title: `实时翻译记录 · ${sess.title}`,
                createdAt: formatNowFull(),
                updatedAt: Date.now(),
                dateLabel: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`,
                timeLabel: formatNowHHMM(),
                durationSec: sess.durationSec,
                billedMinutes: 0,
                billedSessionKeys: [`rt-imported-${sess.id}`],
                source: 'pc-meeting',
                sourceLang: sess.sourceLang,
                targetLang: sess.targetLang,
                enableLiveTranslation: true,
                audioSourceMode: 'mic',
                micDeviceName: sess.title,
                recordingState: 'ended',
                folderId: 'folder-meeting',
                tags: ['实时翻译'],
                starred: false,
                inTrash: false,
                manualNotes: '',
                rawTranscript: sess.utterances.map((u, idx) => ({
                  id: u.id || `rt-seg-${idx}`,
                  speaker: '发言人',
                  timeLabel: u.timeLabel,
                  timestampSec: u.timestampSec,
                  lang: u.sourceLang,
                  sourceText: u.sourceText,
                  translatedText: u.translatedText,
                })),
                highlights: [],
                askHistory: [],
                generatedVersions: [],
                actionItems: [],
                sharedMembers: [],
              };
              const next = [newNote, ...meetingNotesRef.current];
              meetingNotesRef.current = next;
              setMeetingNotes(next);
              fetch('/api/meeting-notes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ note: newNote }),
              }).catch(() => {});
              setActiveMeetingNoteId(newNote.id);
              setActiveSection('ai-notes');
              setMeetingSubSection('detail');
            }}
          />
        ) : activeSection === 'media-assistant' ? (
          <MediaAssistantView
            unifiedMode={!legacyMode}
            folders={mediaFolders}
            items={mediaItems}
            meetingNotes={legacyMode ? meetingNotes : visibleMeetingNotes}
            templates={meetingTemplates}
            onCreateCustomTemplate={(tpl) => setMeetingTemplates((prev) => [tpl, ...prev])}
            availableMinutes={totalAvailableMin}
            linkedNoteIds={linkedNoteIds}
            initialSelectedItemId={pendingMediaItemId}
            onConsumeInitialItem={() => setPendingMediaItemId(null)}
            pendingImportType={pendingImportType}
            onConsumePendingImportType={() => setPendingImportType(null)}
            selectedFolderId={selectedMediaFolderId}
            onSelectFolderId={setSelectedMediaFolderId}
            onAddFolder={handleAddMediaFolder}
            onUpdateFolder={handleUpdateMediaFolder}
            onUpdateMediaItem={handleUpdateMediaItem}
            onDeleteMediaItem={handleDeleteMediaItem}
            onUpdateMeetingNoteFolder={(noteId, folderId) => {
              setMeetingNotes((prev) =>
                prev.map((n) => (n.id === noteId ? { ...n, folderId, updatedAt: Date.now() } : n))
              );
            }}
            onDeleteMeetingNote={(noteId) => {
              setMeetingNotes((prev) =>
                prev.map((n) => (n.id === noteId ? { ...n, inTrash: true, updatedAt: Date.now() } : n))
              );
            }}
            onTranscribeImport={handleTranscribeImport}
            onOpenInAiNotes={handleOpenMediaInAiNotes}
            onOpenMeetingNote={(noteId) => {
              detailReturnRef.current = 'files';
              setActiveMeetingNoteId(noteId);
              setActiveSection('ai-notes');
              setMeetingSubSection('detail');
            }}
            onAskInVamx={handleAskMediaInGlobalVamx}
            onAskFolderInVamx={handleAskFolderInGlobalVamx}
            onStartAiRecordingInFolder={handleStartAiRecordingInFolder}
            onGoToPricing={() => setActiveSection('pricing')}
          />
        ) : activeSection === 'pricing' ? (
          <PricingView
            quota={quota}
            billingConfig={billingConfig}
            onSelectPlan={handleSelectPlan}
            onBuyMinutesPack={handleBuyMinutesPack}
            onStartFree={() => setActiveSection('media-assistant')}
            onOpenMyPlan={() => {
              setAccountTab('plan');
              setActiveSection('account');
            }}
          />
        ) : activeSection === 'referral' ? (
          <ReferralCenterView
            quota={quota}
            records={referralRecords}
          />
        ) : activeSection === 'account' ? (
          <AccountPlanView
            quota={quota}
            billingConfig={billingConfig}
            initialTab={accountTab}
            defaultSpeechLineId={defaultSpeechLineId}
            onChangeDefaultSpeechLine={setDefaultSpeechLineId}
            onGoToPricing={() => setActiveSection('pricing')}
            onBuyMinutesPack={handleBuyMinutesPack}
            onSaveBillingConfig={handleSaveBillingConfig}
            onSwitchTestPersona={handleSwitchTestPersona}
            onSimulateExpire={handleSimulateExpire}
          />
        ) : workbenchTab === 'live' ? (
          <WorkbenchView
            rooms={rooms}
            activeActorContext={activeActorContext}
            selectedRoomId={selectedRoomId}
            onSelectRoom={setSelectedRoomId}
            onUpdateRoom={handleUpdateRoom}
            onRecordAudit={handleRecordAudit}
            onGoToArchive={() => setWorkbenchTab('archive')}
            billingConfig={billingConfig}
            availableMinutes={totalAvailableMin}
            onDeductMinutes={handleDeductServiceMinutes}
            onBuyMinutesPack={handleBuyMinutesPack}
          />
        ) : (
          <ArchiveAndMinutesView
            rooms={rooms}
            activeActorContext={activeActorContext}
            selectedRoomId={selectedRoomId}
            onSelectRoom={setSelectedRoomId}
            onUpdateRoom={handleUpdateRoom}
            onDeletePermanent={handleDeletePermanent}
            onRecordAudit={handleRecordAudit}
          />
        )}
      </div>
      </div>

      {/* Top-center floating dark active recording pill when outside the live note editor */}
      {activeRecordingNoteId &&
        !(
          activeSection === 'ai-notes' &&
          meetingSubSection === 'detail' &&
          activeMeetingNoteId === activeRecordingNoteId
        ) &&
        (() => {
          const liveRec = meetingNotes.find((n) => n.id === activeRecordingNoteId);
          if (!liveRec) return null;
          return (
            <TopActiveRecordingPill
              meeting={liveRec}
              audioBars={audioBars}
              onReturn={() => {
                setActiveMeetingNoteId(liveRec.id);
                setActiveSection('ai-notes');
                setMeetingSubSection('detail');
              }}
              onPause={handlePauseMeetingRecording}
              onResume={handleResumeMeetingRecording}
              onEnd={handleEndMeetingRecording}
            />
          );
        })()}

      {/* Persistent Desktop Floating Meeting Assistant (shared session across entire app!) */}
      <FloatingMeetingWidget
        meeting={meetingNotes.find((n) => n.id === (activeRecordingNoteId || activeMeetingNoteId)) || null}
        mode={floatingMode}
        audioBars={audioBars}
        micPermission={micPermission}
        systemAudioActive={systemAudioActive}
        audioWarning={audioWarning}
        interimText={interimText}
        onChangeMode={setFloatingMode}
        onPause={handlePauseMeetingRecording}
        onResume={() => {
          const targetId = activeRecordingNoteId || activeMeetingNoteId;
          if (!targetId) return;
          if (activeRecordingNoteId) {
            handleResumeMeetingRecording();
          } else {
            const note = meetingNotes.find((n) => n.id === targetId);
            if (note) void handleStartMeetingRecording(targetId, note.audioSourceMode);
          }
        }}
        onEnd={handleEndMeetingRecording}
        onMarkHighlight={handleFloatingHighlight}
        onQuickAsk={(query) => {
          setActiveGlobalConvId(null);
          setPendingGlobalQuery(query);
          setActiveSection('ai-notes');
          setMeetingSubSection('ask');
        }}
        onReturnToWorkspace={() => {
          const targetId = activeRecordingNoteId || activeMeetingNoteId;
          if (targetId) {
            setActiveMeetingNoteId(targetId);
            setActiveSection('ai-notes');
            setMeetingSubSection('detail');
          }
        }}
        onCloseWidget={() => setFloatingMode('hidden')}
      />

      {showDuplicateRecAlert && activeRecordingNoteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900">已有正在进行的录音会话</h3>
            <p className="text-slate-600 leading-relaxed">
              为避免音频冲突与重复扣费，同一时间仅支持一个录音会话。是否返回当前正在记录的会议？
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDuplicateRecAlert(false)}
                className="h-8 px-3 rounded-lg border border-slate-200 text-slate-600"
              >
                暂不切换
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDuplicateRecAlert(false);
                  setActiveMeetingNoteId(activeRecordingNoteId);
                  setActiveSection('ai-notes');
                  setMeetingSubSection('detail');
                }}
                className="h-8 px-3 rounded-lg bg-[#2563EB] text-white font-semibold"
              >
                返回已有会话
              </button>
            </div>
          </div>
        </div>
      )}

      <CreateRoomModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        defaultSpeechLineId={defaultSpeechLineId}
        onCreateRoom={handleCreateRoom}
      />

      <DemoMeetingTutorial
        isOpen={showDemoTutorial}
        onClose={() => setShowDemoTutorial(false)}
        onComplete={() => {
          setDemoTutorialDone(true);
          try {
            window.localStorage.setItem('vamx_demo_tutorial_done', '1');
          } catch {
            // ignore storage errors
          }
        }}
        onStartRealMeeting={() => {
          setShowDemoTutorial(false);
          setActiveSection('ai-notes');
          handleCreateNewMeetingNote({ pureText: false, autoFocusStart: true });
        }}
      />

      <MeetingReminderToast
        reminder={activeReminder}
        onStartRecording={(rem) => {
          dismissedReminderIdsRef.current.add(rem.id);
          setActiveReminder(null);
          setActiveSection('ai-notes');
          handleCreateNewMeetingNote({
            pureText: false,
            autoFocusStart: true,
            title: rem.isPreview ? `新会议记录 ${formatNowHHMM()}` : rem.title,
          });
        }}
        onOpenRealtimeTranslate={(rem) => {
          dismissedReminderIdsRef.current.add(rem.id);
          setActiveReminder(null);
          setActiveSection('realtime-translate');
        }}
        onDismiss={(id) => {
          dismissedReminderIdsRef.current.add(id);
          setActiveReminder(null);
        }}
      />

      {syncNotice && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[80] max-w-sm rounded-xl bg-slate-900 text-white shadow-2xl border border-white/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="leading-snug flex-1">{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            aria-label="关闭提示"
            className="text-slate-400 hover:text-white p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <VamxAppContent />
    </I18nProvider>
  );
}
