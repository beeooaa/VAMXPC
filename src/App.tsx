import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Archive, Radio, X } from 'lucide-react';
import { AccountPlanView, AccountSubTab } from './components/AccountPlanView';
import { ArchiveAndMinutesView } from './components/ArchiveAndMinutesView';
import { AudienceExperienceView } from './components/AudienceExperienceView';
import { AuthPageView } from './components/AuthPageView';
import { CreateRoomModal } from './components/CreateRoomModal';
import { MediaAssistantView } from './components/MediaAssistantView';
import { FloatingMeetingWidget } from './components/meetingNotes/FloatingMeetingWidget';
import { DemoMeetingTutorial } from './components/meetingNotes/DemoMeetingTutorial';
import { MeetingNotesModule } from './components/meetingNotes/MeetingNotesModule';
import {
  MeetingReminderPayload,
  MeetingReminderToast,
  getBrowserNotificationPermission,
  sendBrowserMeetingNotification,
} from './components/MeetingReminderToast';
import { GlobalSelectEnhancer } from './components/GlobalSelectEnhancer';
import { PricingView } from './components/PricingView';
import { RealtimeTranslateView } from './components/RealtimeTranslateView';
import { ReferralCenterView } from './components/ReferralCenterView';
import { StandaloneGuestShell } from './components/StandaloneGuestShell';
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
  GeneratedNoteVersion,
  GlobalAskConversation,
  HardwareDeviceRecord,
  MeetingConflictRecord,
  MeetingNoteRecord,
  MeetingNoteSubSection,
  MeetingTemplateItem,
  MeetingTranscriptSegment,
} from './types/meetingNotes';
import {
  isBlankMeetingRecord,
  loadSavedLanguagePrefs,
  suggestAutoMeetingTitle,
} from './utils/meetingDraft';
import {
  AuditLogEntry,
  BillingConfig,
  BillingCycle,
  InterpretationRoom,
  LangCode,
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

const CLEAN_RESET_FLAG = 'vamx_clean_reset_v4_20261228';
const LEGACY_DATA_KEYS = [
  'vamx_rooms_v1',
  'vamx_selected_room_v1',
  'vamx_audit_logs_v1',
  'vamx_quota_v1',
  'vamx_media_folders_v1',
  'vamx_media_items_v1',
  'vamx_referrals_v1',
  'vamx_realtime_sessions_v1',
  'vamx_default_line_v1',
  'vamx_meeting_notes_v1',
  'vamx_dismissed_shared_invites_v1',
  'vamx_meeting_templates_v1',
  'vamx_calendar_events_v1',
  'vamx_hardware_devices_v1',
  'vamx_integrations_v1',
  'vamx_meeting_conflicts_v1',
  'vamx_global_ask_v1',
  'vamx_billing_config_v1',
  'vamx_seed_v2_merged',
  'vamx_no_app_web_v1',
  'vamx_unified_workbench_v1',
  'vamx_scenario_presets_seeded_v1',
  'vamx_scenario_presets_seeded_v2-reset',
];

let cleanResetExecuted = false;
function ensureCleanDatasetReset() {
  if (cleanResetExecuted || typeof window === 'undefined') return;
  cleanResetExecuted = true;
  try {
    if (window.localStorage.getItem(CLEAN_RESET_FLAG) === '1') return;
    LEGACY_DATA_KEYS.forEach((k) => window.localStorage.removeItem(k));
    window.localStorage.setItem(CLEAN_RESET_FLAG, '1');
  } catch {
    // ignore storage quota errors
  }
}

function loadStored<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  ensureCleanDatasetReset();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadStoredRooms(): InterpretationRoom[] {
  return loadStored('vamx_rooms_v1', INITIAL_ROOMS);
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
  const [isJoinLinkRoute, setIsJoinLinkRoute] = useState<boolean>(() =>
    Boolean(initialJoin.joinCode)
  );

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
    isJoinLinkRoute ? 'audience' : 'media-assistant'
  );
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
    'org-a-host' | 'interpreter' | 'guest'
  >(() => (isJoinLinkRoute ? 'guest' : 'org-a-host'));
  const prevSectionBeforePreviewRef = useRef<TopSection>('workbench');
  const currentUserName =
    activeActorContext === 'interpreter' ? '人工译员' : 'Min';
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showRecorderFloat, setShowRecorderFloat] = useState(false);
  const [showSubtitleFloat, setShowSubtitleFloat] = useState(false);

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
  const [showDemoTutorial, setShowDemoTutorial] = useState(false);
  const [showAuthPreview, setShowAuthPreview] = useState(false);
  const [demoTutorialDone, setDemoTutorialDone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('vamx_demo_tutorial_done') === '1';
    } catch {
      return false;
    }
  });
  const [firstUseTutorialDismissed, setFirstUseTutorialDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('vamx_first_use_tutorial_dismissed') === '1';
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

  const hasActiveRecordingNow = useCallback(() => {
    if (activeRecordingIdRef.current) return true;
    return meetingNotesRef.current.some(
      (n) => !n.inTrash && (n.recordingState === 'recording' || n.recordingState === 'paused')
    );
  }, []);

  const handlePreviewMeetingReminder = useCallback(() => {
    if (hasActiveRecordingNow()) {
      notifySyncError('当前已有正在进行的记录，不再重复弹出开会提醒');
      return;
    }
    const payload: MeetingReminderPayload = {
      id: `preview-${Date.now()}`,
      title: '检测到正在开会 · 腾讯会议',
      subtitle: '点击后将进入统一记录页面（不会自动启动录音）',
      sourceApp: '腾讯会议',
      isPreview: true,
    };
    setActiveReminder(payload);
    sendBrowserMeetingNotification(payload.title, payload.subtitle, () => {
      setActiveSection('media-assistant');
    });
  }, [hasActiveRecordingNow, notifySyncError]);

  // Desktop-only automatic meeting detection (腾讯会议 / Zoom / Teams / 飞书).
  // Web browsers do not force third-party software detection.
  useEffect(() => {
    if (typeof window === 'undefined' || !meetingReminderEnabled) return;
    const win = window as unknown as {
      vamxDesktop?: {
        onMeetingDetected?: (
          cb: (info: { id?: string; appName: string; title?: string }) => void
        ) => (() => void) | void;
      };
    };
    if (!win.vamxDesktop?.onMeetingDetected) return;

    const cleanup = win.vamxDesktop.onMeetingDetected((info) => {
      if (!meetingReminderEnabled || hasActiveRecordingNow()) return;
      const appName = info.appName || '会议软件';
      const reminderId = info.id || `desktop-${appName}-${Date.now()}`;
      if (dismissedReminderIdsRef.current.has(reminderId)) return;
      const payload: MeetingReminderPayload = {
        id: reminderId,
        title: `检测到正在开会 · ${appName}`,
        subtitle: info.title || '是否进入 VAMX 统一记录页面？（不自动启动录音）',
        sourceApp: appName,
      };
      setActiveReminder(payload);
      sendBrowserMeetingNotification(payload.title, payload.subtitle, () => {
        setActiveSection('ai-notes');
      });
    });
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }, [meetingReminderEnabled, hasActiveRecordingNow]);

  const [meetingNotes, setMeetingNotes] = useState<MeetingNoteRecord[]>(() =>
    loadStored<MeetingNoteRecord[]>('vamx_meeting_notes_v1', INITIAL_MEETING_NOTES)
  );
  const [dismissedInviteNoticeIds, setDismissedInviteNoticeIds] = useState<Record<string, boolean>>(() =>
    loadStored<Record<string, boolean>>('vamx_dismissed_shared_invites_v1', {})
  );
  const unreadSharedInvites = useMemo(
    () =>
      meetingNotes
        .filter((n) => !n.inTrash && n.sharedWithMe && !dismissedInviteNoticeIds[n.id])
        .map((n) => ({ id: n.id, title: n.title, sharedOwner: n.sharedOwner })),
    [meetingNotes, dismissedInviteNoticeIds]
  );
  const handleDismissSharedInvite = useCallback((noteId: string) => {
    setDismissedInviteNoticeIds((prev) => (prev[noteId] ? prev : { ...prev, [noteId]: true }));
  }, []);
  const handleDismissAllSharedInvites = useCallback((noteIds: string[]) => {
    if (noteIds.length === 0) return;
    setDismissedInviteNoticeIds((prev) => {
      const next = { ...prev };
      noteIds.forEach((id) => {
        next[id] = true;
      });
      return next;
    });
  }, []);
  const meetingNotesRef = useRef<MeetingNoteRecord[]>(meetingNotes);
  meetingNotesRef.current = meetingNotes;
  const [activeMeetingNoteId, setActiveMeetingNoteId] = useState<string | null>(
    () => INITIAL_MEETING_NOTES[0]?.id || null
  );
  const [activeRecordingNoteId, setActiveRecordingNoteId] = useState<string | null>(() => {
    const liveNote = meetingNotes.find(
      (n) => !n.inTrash && (n.recordingState === 'recording' || n.recordingState === 'paused')
    );
    return liveNote?.id || null;
  });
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
  const lastSpeechLangRef = useRef<string | null>(null);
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
    window.localStorage.setItem(
      'vamx_dismissed_shared_invites_v1',
      JSON.stringify(dismissedInviteNoticeIds)
    );
  }, [dismissedInviteNoticeIds]);
  useEffect(() => {
    window.localStorage.setItem('vamx_meeting_templates_v1', JSON.stringify(meetingTemplates));
  }, [meetingTemplates]);
  useEffect(() => {
    window.localStorage.setItem('vamx_calendar_events_v1', JSON.stringify(calendarEvents));
  }, [calendarEvents]);

  // No pre-meeting countdown reminders: desktop client prompts only when an active meeting / mic usage is detected.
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
              map.set(srv.id, srv);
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
    if (activeActorContext === 'guest' || activeActorContext === 'interpreter') {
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
      orgId: 'org-a',
      actor:
        activeActorContext === 'org-a-host'
          ? t.header.actorOrgA
          : activeActorContext === 'interpreter'
          ? t.header.actorInterpreter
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
    sourceType: 'local' | 'link' | 'recording' | 'comment';
    sourceUrl?: string;
    comments?: MediaTranscriptItem['comments'];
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
      folderId: params.folderId || 'folder-all',
      fileName: params.fileName,
      title: params.fileName.replace(/\.[^.]+$/, ''),
      fileExt: params.fileName.split('.').pop() || 'mp3',
      durationSec: params.durationSec,
      billedMinutes,
      sourceType: params.sourceType,
      sourceUrl: params.sourceUrl,
      comments: params.comments,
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
      if (it.folderId && it.folderId !== 'folder-all') {
        counts[it.folderId] = (counts[it.folderId] || 0) + 1;
      }
    });
    meetingNotes.forEach((n) => {
      if (n.inTrash || isBlankMeetingRecord(n)) return;
      if (linkedSet.has(n.id)) return;
      if (n.linkedMediaId && mediaItems.some((it) => it.id === n.linkedMediaId)) return;
      counts['folder-all'] += 1;
      if (n.folderId && n.folderId !== 'folder-all') {
        counts[n.folderId] = (counts[n.folderId] || 0) + 1;
      }
    });
    return counts;
  }, [mediaItems, meetingNotes, linkedNoteIds]);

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

  const handleChangeActorContext = (ctx: 'org-a-host' | 'interpreter' | 'guest') => {
    const enteringPreview = ctx === 'guest' || ctx === 'interpreter';
    const leavingPreview =
      (activeActorContext === 'guest' || activeActorContext === 'interpreter') &&
      !enteringPreview;
    if (enteringPreview && activeSection !== 'audience') {
      prevSectionBeforePreviewRef.current = activeSection;
    }
    setActiveActorContext(ctx);
    setActiveSection(
      enteringPreview
        ? 'audience'
        : leavingPreview
        ? prevSectionBeforePreviewRef.current || 'workbench'
        : 'ai-notes'
    );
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
    (opts?: {
      pureText?: boolean;
      autoFocusStart?: boolean;
      title?: string;
      folderId?: string;
      enableLiveTranslation?: boolean;
    }) => {
      if (!opts?.pureText) {
        const ongoingNote =
          (activeRecordingIdRef.current
            ? meetingNotesRef.current.find((n) => n.id === activeRecordingIdRef.current)
            : undefined) ||
          meetingNotesRef.current.find(
            (n) => !n.inTrash && (n.recordingState === 'recording' || n.recordingState === 'paused')
          );
        if (ongoingNote) {
          setShowDuplicateRecAlert(true);
          return ongoingNote.id;
        }
      }

      const d = new Date();
      const dateLabel = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
      const timeLabel = formatNowHHMM();
      // Default to 全部文件 ('folder-all') when no specific folder is requested
      const resolvedFolderId = opts?.folderId && opts.folderId !== 'folder-all' ? opts.folderId : 'folder-all';
      const prefs = loadSavedLanguagePrefs();
      const resolvedTranslationMode = opts?.enableLiveTranslation ? 'fixed' : 'transcribe-only';
      const newNote: MeetingNoteRecord = {
        id: `note-${Date.now()}`,
        title: opts?.title || (opts?.pureText ? '新建文字笔记' : `新会议记录 ${timeLabel}`),
        titleManuallyEdited: Boolean(opts?.title),
        createdAt: formatNowFull(),
        updatedAt: Date.now(),
        dateLabel,
        timeLabel,
        durationSec: 0,
        billedMinutes: 0,
        billedSessionKeys: [],
        source: opts?.pureText ? 'text-note' : 'pc-meeting',
        sourceLang: prefs.sourceLang || 'auto',
        targetLang: prefs.targetLang || 'zh',
        enableLiveTranslation: Boolean(opts?.enableLiveTranslation),
        translationMode: resolvedTranslationMode,
        bilingualPair: prefs.bilingualPair,
        multiInputLangs: prefs.multiInputLangs,
        multiOutputLayout: prefs.multiOutputLayout,
        perSourceTargets: prefs.perSourceTargets,
        fallbackTargetLangs: prefs.fallbackTargetLangs,
        onlySelectedInputLangs: prefs.onlySelectedInputLangs,
        targetLangs: prefs.targetLangs,
        autoReadTts: prefs.autoReadTts,
        ttsRate: prefs.ttsRate,
        glossaryHints: prefs.glossaryHints,
        audioSourceMode: 'mic+system',
        micDeviceName: '默认设备',
        saveAudioEnabled: true,
        recordingState: 'idle',
        aiStatus: 'pending',
        isDraft: !opts?.title,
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
      // Do not persist unstarted empty drafts to backend until user starts recording or writes content
      const next = [newNote, ...meetingNotesRef.current];
      meetingNotesRef.current = next;
      setMeetingNotes(next);
      setActiveMeetingNoteId(newNote.id);
      setActiveSection('ai-notes');
      setMeetingSubSection('detail');
      return newNote.id;
    },
    []
  );

  const handleExitMeetingDetail = useCallback((noteId: string) => {
    const target = meetingNotesRef.current.find((n) => n.id === noteId);
    if (target && isBlankMeetingRecord(target)) {
      const next = meetingNotesRef.current.filter((n) => n.id !== noteId);
      meetingNotesRef.current = next;
      setMeetingNotes(next);
      if (activeMeetingNoteId === noteId) {
        setActiveMeetingNoteId(null);
      }
    }
    setActiveSection('media-assistant');
  }, [activeMeetingNoteId]);

  const handleEnableCollaboration = useCallback(
    (
      noteId: string,
      mode: 'ai-caption' | 'human-interpretation',
      options?: { aiVoiceBroadcastEnabled?: boolean }
    ) => {
      const target = meetingNotesRef.current.find((n) => n.id === noteId);
      if (!target) return;

      const toRoomLang = (code?: string): LangCode =>
        code === 'zh' || code === 'en' || code === 'vi' ? code : 'zh';
      const voiceBroadcast =
        mode === 'ai-caption' ? Boolean(options?.aiVoiceBroadcastEnabled) : false;

      if (target.linkedRoomId) {
        handleUpdateRoom(target.linkedRoomId, (prev) => ({
          ...prev,
          status: '直播中',
          entryOpen: true,
          humanInterpretationEnabled: mode === 'human-interpretation',
          aiVoiceBroadcastEnabled: voiceBroadcast,
          updatedAt: Date.now(),
        }));
        handleUpdateMeetingNote(noteId, (prev) => ({
          ...prev,
          collaborationEnabled: true,
          humanInterpretationEnabled: mode === 'human-interpretation',
          isDraft: false,
          updatedAt: Date.now(),
        }));
        return;
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      const roomId = `room-collab-${Date.now()}`;
      const speechLine = SPEECH_LINES[0];
      const orgId = 'org-a';
      const hostMemberId = `host-${Date.now()}`;
      const srcLang = toRoomLang(target.sourceLang);
      const trgLang = toRoomLang(target.targetLang || (srcLang === 'zh' ? 'en' : 'zh'));
      const resolvedInputMode =
        target.translationMode === 'bilingual'
          ? 'bilingual'
          : target.translationMode === 'multilingual'
          ? 'multilingual'
          : target.sourceLang === 'auto'
          ? 'auto'
          : 'fixed';
      const subtitleLangs =
        target.translationMode === 'bilingual' && target.bilingualPair
          ? Array.from(target.bilingualPair)
          : target.translationMode === 'multilingual' && target.targetLangs?.length
          ? Array.from(new Set([srcLang, ...(target.multiInputLangs || []), ...target.targetLangs]))
          : target.targetLang
          ? [target.targetLang]
          : [srcLang];
      const supportedSpeakerLangs =
        target.translationMode === 'multilingual' && target.multiInputLangs?.length
          ? Array.from(new Set(target.multiInputLangs))
          : target.translationMode === 'bilingual' && target.bilingualPair
          ? Array.from(target.bilingualPair)
          : [srcLang];

      const newRoom: InterpretationRoom = {
        id: roomId,
        orgId,
        creatorName: '我',
        name: target.title || '协作会议',
        status: '直播中',
        entryOpen: true,
        audienceCaptionsEnabled: true,
        aiEnabled: true,
        aiFaultSimulated: false,
        humanInterpretationEnabled: mode === 'human-interpretation',
        aiVoiceBroadcastEnabled: voiceBroadcast,
        inputLanguageMode: resolvedInputMode,
        bilingualPair: target.bilingualPair,
        supportedSpeakerLanguages: supportedSpeakerLangs,
        outputDecidedByAudience: resolvedInputMode === 'multilingual',
        sourceLang: srcLang,
        targetLang: trgLang,
        subtitleLanguages: subtitleLangs,
        inviteCode: code,
        shareShortCode: code.slice(-4),
        speechLineId: speechLine.id,
        speechLineName: speechLine.name,
        glossaryHints: target.glossaryHints ? [...target.glossaryHints] : [],
        notes: '',
        maxSeats: 100,
        activeAudienceCount: 0,
        createdAt: formatNowFull(),
        startedAt: formatNowFull(),
        updatedAt: Date.now(),
        inTrash: false,
        recordingNoticeRequired: false,
        recordingEnabled: target.saveAudioEnabled !== false,
        accessPolicy: '公开邀请',
        activeSpeakerId: hostMemberId,
        activeInterpreterId: '',
        members: [
          {
            id: hostMemberId,
            name: '主持人',
            role: '主持人',
            orgId,
            online: true,
            micReady: true,
            network: 'Wi-Fi',
            device: '桌面端',
          },
        ],
        preflight: [],
        utterances: target.rawTranscript.map((s, idx) => ({
          id: s.id,
          timestampSec: idx * 5,
          timeLabel: s.timeLabel,
          speakerRole: s.speaker || '发言人',
          interpreterName: mode === 'human-interpretation' ? '待指派' : 'AI 实时字幕',
          sourceText: s.sourceText,
          detectedSourceLang: s.lang || target.sourceLang,
          targetLang: target.targetLang,
          draftTranslation: s.translatedText || '',
          confirmedTranslation: s.translatedText || '',
          translationsByLang: s.translations,
          status: 'confirmed',
          terminologyMatched: [],
        })),
        tracks: {
          original: {
            trackType: 'original',
            lang: srcLang,
            label: '原声轨',
            durationSec: target.durationSec || 0,
            segments: [],
          },
          interpreted: {
            trackType: 'interpreted',
            lang: trgLang,
            label: '译声轨',
            durationSec: target.durationSec || 0,
            segments: [],
          },
        },
      };

      const nextRooms = [newRoom, ...roomsRef.current];
      roomsRef.current = nextRooms;
      setRooms(nextRooms);
      fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: newRoom }),
      }).catch(() => {});

      handleUpdateMeetingNote(noteId, (prev) => ({
        ...prev,
        collaborationEnabled: true,
        humanInterpretationEnabled: mode === 'human-interpretation',
        linkedRoomId: roomId,
        isDraft: false,
        updatedAt: Date.now(),
      }));
    },
    [activeActorContext, handleUpdateMeetingNote]
  );

  const handleEndCollaboration = useCallback(
    (noteId: string) => {
      const target = meetingNotesRef.current.find((n) => n.id === noteId);
      if (!target) return;
      if (target.linkedRoomId) {
        handleUpdateRoom(target.linkedRoomId, (prev) => ({
          ...prev,
          status: '已结束',
          entryOpen: false,
          endedAt: formatNowFull(),
          updatedAt: Date.now(),
        }));
      }
      handleUpdateMeetingNote(noteId, (prev) => ({
        ...prev,
        collaborationEnabled: false,
        updatedAt: Date.now(),
      }));
    },
    [handleUpdateMeetingNote]
  );

  // Sync remote voice/text utterances from linked collaboration rooms into the primary MeetingNoteRecord
  useEffect(() => {
    const linkedNotes = meetingNotesRef.current.filter((n) => n.linkedRoomId);
    if (linkedNotes.length === 0) return;

    for (const note of linkedNotes) {
      const room = rooms.find((r) => r.id === note.linkedRoomId);
      if (!room || room.utterances.length === 0) continue;

      const isHumanSession = Boolean(room.humanInterpretationEnabled);
      const existingById = new Map(note.rawTranscript.map((s) => [s.id, s]));
      let changed = false;
      const merged = [...note.rawTranscript];

      for (const u of room.utterances) {
        const transText = u.confirmedTranslation || u.draftTranslation || '';
        const isHumanUtt = Boolean(
          isHumanSession &&
            u.interpreterName &&
            !u.interpreterName.includes('AI') &&
            u.interpreterName !== '待指派'
        );
        const existing = existingById.get(u.id);
        if (!existing) {
          changed = true;
          merged.push({
            id: u.id,
            speaker: u.speakerRole || '参会成员',
            speakerSource: 'manual',
            timeLabel: u.timeLabel,
            timestampSec: u.timestampSec,
            lang: u.detectedSourceLang || room.sourceLang || 'zh',
            sourceText: u.sourceText,
            translatedText: transText || undefined,
            translations: u.translationsByLang,
            isHumanInterpreted: isHumanUtt,
            interpreterName: isHumanUtt ? u.interpreterName : undefined,
          });
        } else {
          const nextTrans = transText || existing.translatedText;
          const nextTranslations = u.translationsByLang
            ? { ...(existing.translations || {}), ...u.translationsByLang }
            : existing.translations;
          if (
            nextTrans !== existing.translatedText ||
            (u.translationsByLang &&
              Object.keys(u.translationsByLang).length > Object.keys(existing.translations || {}).length) ||
            (isHumanUtt && !existing.isHumanInterpreted)
          ) {
            changed = true;
            const idx = merged.findIndex((s) => s.id === u.id);
            if (idx >= 0) {
              merged[idx] = {
                ...merged[idx],
                translatedText: nextTrans,
                translations: nextTranslations,
                isHumanInterpreted: isHumanUtt || merged[idx].isHumanInterpreted,
                interpreterName: isHumanUtt ? u.interpreterName : merged[idx].interpreterName,
              };
            }
          }
        }
      }

      if (changed) {
        handleUpdateMeetingNote(note.id, (prev) => ({
          ...prev,
          humanInterpretationEnabled: prev.humanInterpretationEnabled || isHumanSession,
          rawTranscript: merged,
          updatedAt: Date.now(),
        }));
      }
    }
  }, [rooms, handleUpdateMeetingNote]);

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

  const startSpeechStreamForActiveNote = useCallback(
    (noteId: string) => {
      const targetNote = meetingNotesRef.current.find((n) => n.id === noteId);
      const speechLang = targetNote?.sourceLang || 'auto';
      lastSpeechLangRef.current = speechLang;
      speechRecRef.current?.stop();
      speechRecRef.current = startBrowserSpeechRecognition({
        lang: speechLang,
        onInterimText: (txt) => setInterimText(txt),
        onFinalText: async (text) => {
          setInterimText('');
          const rid = activeRecordingIdRef.current;
          if (!rid) return;
          const liveNote = meetingNotesRef.current.find((n) => n.id === rid);
          if (!liveNote || liveNote.recordingState !== 'recording') return;
          const segId = `seg-live-${Date.now()}`;
          const isSystemOnly = liveNote.audioSourceMode === 'system';
          const unknownNums = liveNote.rawTranscript
            .map((s) => s.speaker.match(/^未知发言人\s*(\d+)$/)?.[1])
            .filter(Boolean)
            .map(Number);
          const remoteLabel =
            unknownNums.length > 0 ? `未知发言人 ${unknownNums[0]}` : '未知发言人 1';
          const seg: MeetingTranscriptSegment = {
            id: segId,
            speaker: isSystemOnly ? remoteLabel : currentUserName,
            speakerId: isSystemOnly ? `remote-${unknownNums[0] || 1}` : 'self-mic',
            speakerSource: isSystemOnly ? 'system-audio' : 'my-mic',
            speakerConfirmed: !isSystemOnly,
            timeLabel: formatNowHHMM(),
            timestampSec: liveNote.durationSec,
            lang: liveNote.sourceLang,
            sourceText: text,
          };
          handleUpdateMeetingNote(rid, (prev) => {
            const nextTranscript = [...prev.rawTranscript, seg];
            const draftWithSeg = { ...prev, rawTranscript: nextTranscript };
            const autoTitle = !prev.titleManuallyEdited
              ? suggestAutoMeetingTitle(draftWithSeg)
              : null;
            return {
              ...prev,
              title: autoTitle || prev.title,
              isDraft: false,
              rawTranscript: nextTranscript,
              updatedAt: Date.now(),
            };
          });

          const modeNow = liveNote.translationMode || (liveNote.enableLiveTranslation ? 'fixed' : 'transcribe-only');
          if (modeNow === 'transcribe-only' || !liveNote.enableLiveTranslation) return;

          const targetsToTranslate: string[] =
            modeNow === 'bilingual'
              ? Array.from(new Set(liveNote.bilingualPair || ['zh', 'en']))
              : modeNow === 'multilingual'
              ? Array.from(new Set(liveNote.targetLangs || [liveNote.targetLang || 'en']))
              : [liveNote.targetLang || 'en'];

          for (const targetLang of targetsToTranslate) {
            if (!targetLang || targetLang === liveNote.sourceLang) continue;
            try {
              const resp = await fetch('/api/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  text,
                  sourceLang: liveNote.sourceLang,
                  targetLang,
                }),
              });
              if (resp.ok) {
                const data = (await resp.json()) as { translation?: string };
                if (data.translation) {
                  handleUpdateMeetingNote(rid, (prev) => ({
                    ...prev,
                    rawTranscript: prev.rawTranscript.map((s) =>
                      s.id === segId
                        ? {
                            ...s,
                            translatedText: s.translatedText || data.translation,
                            translations: {
                              ...(s.translations || {}),
                              [targetLang]: data.translation as string,
                            },
                          }
                        : s
                    ),
                    updatedAt: Date.now(),
                  }));
                }
              }
            } catch {
              // ignore translation failure
            }
          }
        },
      });
    },
    [handleUpdateMeetingNote, currentUserName]
  );

  // Seamlessly restart ONLY speech recognition when user switches source language mid-recording
  const activeRecordingSourceLang = activeRecordingNoteId
    ? meetingNotes.find((n) => n.id === activeRecordingNoteId)?.sourceLang
    : undefined;
  const activeRecordingLiveState = activeRecordingNoteId
    ? meetingNotes.find((n) => n.id === activeRecordingNoteId)?.recordingState
    : undefined;

  useEffect(() => {
    if (
      !activeRecordingNoteId ||
      activeRecordingLiveState !== 'recording' ||
      !activeRecordingSourceLang
    ) {
      return;
    }
    if (
      lastSpeechLangRef.current &&
      lastSpeechLangRef.current !== activeRecordingSourceLang
    ) {
      startSpeechStreamForActiveNote(activeRecordingNoteId);
    }
  }, [
    activeRecordingNoteId,
    activeRecordingLiveState,
    activeRecordingSourceLang,
    startSpeechStreamForActiveNote,
  ]);

  const handleStartMeetingRecording = useCallback(
    async (noteId: string, mode: AudioSourceMode) => {
      const targetNote = meetingNotesRef.current.find((n) => n.id === noteId);
      if (!targetNote || targetNote.recordingState === 'ended') {
        notifySyncError('该记录已结束，无法再次开启录音，请新建记录');
        return;
      }

      if (activeRecordingIdRef.current && activeRecordingIdRef.current !== noteId) {
        setShowDuplicateRecAlert(true);
        return;
      }

      setAudioWarning(undefined);
      const linkedRoomObj = targetNote.linkedRoomId
        ? roomsRef.current.find((r) => r.id === targetNote.linkedRoomId)
        : undefined;
      const shouldCaptureDualTrack = Boolean(
        targetNote.humanInterpretationEnabled || linkedRoomObj?.humanInterpretationEnabled
      );
      const result = await meetingAudioCapture.start(
        mode,
        {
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
              localAudioUrl: blobUrl,
              hasLocalAudio: true,
              updatedAt: Date.now(),
            }));
          },
          onDualTrackBlobs: (dt) => {
            handleUpdateMeetingNote(noteId, (prev) => {
              const keepAudio = prev.saveAudioEnabled !== false;
              return {
                ...prev,
                humanInterpretationEnabled: true,
                originalAudioUrl: keepAudio ? dt.originalBlobUrl || prev.originalAudioUrl : undefined,
                interpretedAudioUrl: keepAudio ? dt.interpretedBlobUrl || prev.interpretedAudioUrl : undefined,
                dualTrackStatus: keepAudio ? dt.status : 'unavailable',
                dualTrackNote: keepAudio ? dt.note : '已关闭录音保存',
                updatedAt: Date.now(),
              };
            });
            if (targetNote.linkedRoomId && targetNote.saveAudioEnabled !== false) {
              handleUpdateRoom(targetNote.linkedRoomId, (prev) => ({
                ...prev,
                tracks: {
                  original: {
                    ...prev.tracks.original,
                    audioUrl: dt.originalBlobUrl || prev.tracks.original.audioUrl,
                  },
                  interpreted: {
                    ...prev.tracks.interpreted,
                    audioUrl: dt.interpretedBlobUrl || prev.tracks.interpreted.audioUrl,
                  },
                },
              }));
            }
          },
        },
        { dualTrack: shouldCaptureDualTrack }
      );

      if (!result.ok) {
        setAudioWarning(result.error || '无法启动录音，请检查麦克风或系统音频权限。');
        return;
      }

      setMicPermission('granted');
      setSystemAudioActive(result.systemAudioActive);
      setAudioWarning(result.warning);
      setActiveRecordingNoteId(noteId);
      setFloatingMode((prev) => (prev === 'hidden' ? 'controls' : prev));

      handleUpdateMeetingNote(noteId, (prev) => ({
        ...prev,
        recordingState: 'recording',
        isDraft: false,
        audioSourceMode: mode,
        micDeviceName: result.micDeviceName,
        updatedAt: Date.now(),
      }));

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

      startSpeechStreamForActiveNote(noteId);
    },
    [handleUpdateMeetingNote, notifySyncError, startSpeechStreamForActiveNote]
  );

  const handlePauseMeetingRecording = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (!rid) return;
    meetingAudioCapture.pause();
    speechRecRef.current?.stop();
    speechRecRef.current = null;
    lastSpeechLangRef.current = null;
    setInterimText('');
    handleUpdateMeetingNote(rid, (prev) => ({
      ...prev,
      recordingState: 'paused',
      updatedAt: Date.now(),
    }));
  }, [handleUpdateMeetingNote]);

  const handleResumeMeetingRecording = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (!rid) return;
    const target = meetingNotesRef.current.find((n) => n.id === rid);
    if (!target || target.recordingState === 'ended') {
      notifySyncError('该记录已结束，无法再次开启录音，请新建记录');
      return;
    }
    meetingAudioCapture.resume();
    handleUpdateMeetingNote(rid, (prev) => ({
      ...prev,
      recordingState: 'recording',
      updatedAt: Date.now(),
    }));
    startSpeechStreamForActiveNote(rid);
  }, [handleUpdateMeetingNote, notifySyncError, startSpeechStreamForActiveNote]);

  const handleEndMeetingRecording = useCallback(() => {
    const rid = activeRecordingIdRef.current;
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    speechRecRef.current?.stop();
    speechRecRef.current = null;
    lastSpeechLangRef.current = null;
    setInterimText('');
    const blobUrl = meetingAudioCapture.stop({ keepSystemStream: true });
    setAudioWarning(undefined);
    setSystemAudioActive(meetingAudioCapture.hasReusableSystemAudio());

    if (rid) {
      const target = meetingNotesRef.current.find((n) => n.id === rid);
      if (target) {
        const billedMin = target.rawTranscript.length > 0 ? Math.max(1, Math.ceil(target.durationSec / 60)) : 0;
        const sessionKey = `rec-${rid}-${target.durationSec}`;
        if (billedMin > 0) {
          handleDeductMeetingMinutes(rid, billedMin, sessionKey, `AI 会议转写 · ${target.title}`);
        }
        const autoTitle = suggestAutoMeetingTitle(target);
        const keepAudio = target.saveAudioEnabled !== false;
        const hasContentForMinutes =
          target.rawTranscript.length > 0 || target.manualNotes.trim().length > 0;
        const resolvedTitle = autoTitle || target.title;
        handleUpdateMeetingNote(rid, (prev) => ({
          ...prev,
          title: autoTitle || prev.title,
          recordingState: 'ended',
          isDraft: false,
          aiStatus: hasContentForMinutes ? 'generating-minutes' : prev.aiStatus || 'pending',
          aiStatusError: undefined,
          localAudioUrl: keepAudio ? blobUrl || prev.localAudioUrl : undefined,
          hasLocalAudio: keepAudio ? Boolean(blobUrl || prev.localAudioUrl) : false,
          recoverySavedAt: formatNowHHMM(),
          updatedAt: Date.now(),
        }));

        if (hasContentForMinutes) {
          const transcriptText = target.rawTranscript
            .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`)
            .join('\n');
          const highlightsText = target.highlights
            .map((h) => `[${h.timeLabel}] ${h.note}${h.quote ? `（原话：${h.quote}）` : ''}`)
            .join('\n');
          const askSummaryText = target.askHistory
            .filter((m) => m.role === 'assistant' && !m.error)
            .slice(-3)
            .map((m) => m.content)
            .join('\n');

          void fetch('/api/meeting-notes/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'minutes',
              meetingTitle: resolvedTitle,
              dateLabel: `${target.dateLabel} ${target.timeLabel}`,
              manualNotes: target.manualNotes,
              transcriptText,
              highlightsText,
              askSummaryText,
            }),
          })
            .then(async (resp) => {
              const data = await resp.json();
              if (!resp.ok || data.error) {
                throw new Error(data.error || '生成失败');
              }
              const actions = Array.isArray(data.actionItems)
                ? data.actionItems.map(
                    (
                      a: {
                        task: string;
                        owner?: string;
                        deadline?: string;
                        sourceTimestamp?: string;
                        sourceQuote?: string;
                      },
                      idx: number
                    ) => ({
                      id: `act-${Date.now()}-${idx}`,
                      task: a.task || '',
                      owner: a.owner || '待确认',
                      deadline: a.deadline || '待确认',
                      status: '待处理' as const,
                      sourceTimestamp: a.sourceTimestamp,
                      sourceQuote: a.sourceQuote,
                      sourceMeetingId: rid,
                      sourceMeetingTitle: resolvedTitle,
                    })
                  )
                : [];
              const newVer = {
                id: `ver-${Date.now()}`,
                templateId: 'tpl-general',
                templateName: '通用会议模板',
                createdAt: formatNowFull(),
                kind: 'minutes' as const,
                contentMarkdown: data.contentMarkdown || '',
                summary: data.summary || '',
                goal: data.goal,
                topics: Array.isArray(data.topics) ? data.topics : [],
                viewpoints: Array.isArray(data.viewpoints) ? data.viewpoints : [],
                keyConclusions: Array.isArray(data.keyConclusions) ? data.keyConclusions : [],
                confirmedDecisions: Array.isArray(data.confirmedDecisions)
                  ? data.confirmedDecisions
                  : [],
                pendingQuestions: Array.isArray(data.pendingQuestions) ? data.pendingQuestions : [],
                risks: Array.isArray(data.risks) ? data.risks : [],
                actionItems: actions,
                mindMap: data.mindMap,
              };
              handleUpdateMeetingNote(rid, (prev) => ({
                ...prev,
                generatedVersions: [newVer, ...prev.generatedVersions],
                activeVersionId: newVer.id,
                actionItems: actions.length > 0 ? actions : prev.actionItems,
                mindMap: data.mindMap || prev.mindMap,
                aiStatus: 'minutes-ready',
                aiStatusError: undefined,
                updatedAt: Date.now(),
              }));
            })
            .catch(() => {
              handleUpdateMeetingNote(rid, (prev) => ({
                ...prev,
                aiStatus: 'failed',
                aiStatusError: '自动生成 AI 纪要失败，原始记录已完整保留，可稍后点击重试。',
                updatedAt: Date.now(),
              }));
            });
        }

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
                  title: resolvedTitle,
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
          folderId: 'folder-all',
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
    const existingId =
      item.linkedNoteId && meetingNotesRef.current.some((n) => n.id === item.linkedNoteId && !n.inTrash)
        ? item.linkedNoteId
        : meetingNotesRef.current.some((n) => n.id === `note-media-${item.id}` && !n.inTrash)
        ? `note-media-${item.id}`
        : null;

    if (existingId) {
      // Ensure linked note retains latest sourceUrl / mediaComments / mindMap / linkedMediaId
      const existingNote = meetingNotesRef.current.find((n) => n.id === existingId);
      if (
        existingNote &&
        ((!existingNote.sourceUrl && item.sourceUrl) ||
          ((!existingNote.mediaComments || existingNote.mediaComments.length === 0) &&
            item.comments &&
            item.comments.length > 0) ||
          (!existingNote.mindMap && item.mindMap) ||
          !existingNote.linkedMediaId)
      ) {
        const patched: MeetingNoteRecord = {
          ...existingNote,
          linkedMediaId: existingNote.linkedMediaId || item.id,
          sourceUrl: existingNote.sourceUrl || item.sourceUrl,
          mediaComments:
            existingNote.mediaComments && existingNote.mediaComments.length > 0
              ? existingNote.mediaComments
              : item.comments,
          mindMap: existingNote.mindMap || item.mindMap,
        };
        const nextList = meetingNotesRef.current.map((n) => (n.id === existingId ? patched : n));
        meetingNotesRef.current = nextList;
        setMeetingNotes(nextList);
      }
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

    const mappedVersions: GeneratedNoteVersion[] = [];
    if (item.enhancedMarkdown || item.polishedArticle) {
      mappedVersions.push({
        id: `ver-m-${Date.now()}`,
        templateId: item.appliedTemplateId || 'tpl-general',
        templateName: item.appliedTemplateName || (item.enhancedMarkdown ? 'AI 智能纪要' : '音视频书面整理'),
        createdAt: item.createdAt || formatNowFull(),
        kind: item.enhancedMarkdown ? 'enhanced' : 'minutes',
        summary: item.translatedSummary || item.transcriptExcerpt || '',
        contentMarkdown: item.enhancedMarkdown || item.polishedArticle || '',
        topics: [],
        viewpoints: (item.speakerSummaries || []).map((s) => `${s.speaker}：${s.summary}`),
        keyConclusions: [],
        confirmedDecisions: [],
        pendingQuestions: [],
        risks: [],
        actionItems: [],
      });
    }

    const newNote: MeetingNoteRecord = {
      id: deterministicId,
      title: item.title || item.fileName.replace(/\.[^.]+$/, ''),
      titleManuallyEdited: true,
      createdAt: item.createdAt || formatNowFull(),
      updatedAt: Date.now(),
      dateLabel,
      timeLabel,
      durationSec: item.durationSec,
      billedMinutes: item.billedMinutes,
      billedSessionKeys: [],
      source: 'media-import',
      sourceLang: 'zh',
      targetLang: item.linkOptions?.targetLang || 'en',
      enableLiveTranslation: false,
      translationMode: 'transcribe-only',
      audioSourceMode: 'auto',
      micDeviceName: item.sourceType === 'comment' ? 'YouTube 评论导入' : '音视频助手文件',
      recordingState: 'ended',
      aiStatus: mappedVersions.length > 0 ? 'minutes-ready' : mappedTranscript.length > 0 ? 'transcribed' : 'pending',
      folderId: item.folderId || 'folder-all',
      tags: [
        item.fileExt.toUpperCase(),
        ...(item.sourceType === 'comment' ? ['来源评论'] : item.sourceType === 'link' ? ['在线链接'] : []),
      ],
      starred: false,
      inTrash: false,
      manualNotes: item.notes || '',
      rawTranscript: mappedTranscript,
      highlights: mappedHighlights,
      askHistory: (item.askHistory || []).map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt,
        scope: 'current' as const,
        citations: m.citations?.map((c) => ({
          sourceType: 'media-file' as const,
          sourceId: item.id,
          sourceTitle: c.sourceTitle,
          timestamp: c.timestamp,
          quote: c.quote,
        })),
        suggestedFollowUps: m.suggestedFollowUps,
      })),
      generatedVersions: mappedVersions,
      activeVersionId: mappedVersions[0]?.id,
      actionItems: [],
      mindMap: item.mindMap,
      sharedMembers: [],
      linkedMediaId: item.id,
      sourceUrl: item.sourceUrl,
      mediaComments: item.comments,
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

  const handleOpenRoomInUnifiedDetail = useCallback((room: InterpretationRoom) => {
    const existing = meetingNotesRef.current.find(
      (n) => !n.inTrash && (n.linkedRoomId === room.id || n.id === `note-room-${room.id}`)
    );
    const mappedTranscript: MeetingTranscriptSegment[] = room.utterances.map((u) => {
      const isHumanUtt = Boolean(
        u.interpreterName &&
          !u.interpreterName.includes('AI') &&
          u.interpreterName !== '待指派'
      );
      return {
        id: u.id,
        speaker: u.speakerRole || '发言人',
        timeLabel: u.timeLabel,
        timestampSec: u.timestampSec,
        lang: u.detectedSourceLang || room.sourceLang,
        sourceText: u.sourceText,
        translatedText: u.confirmedTranslation || u.draftTranslation || undefined,
        targetLang: u.targetLang || room.targetLang,
        translationsByLang: u.translationsByLang,
        isHumanInterpreted: isHumanUtt,
        interpreterName: isHumanUtt ? u.interpreterName : undefined,
      };
    });

    if (existing) {
      const updated: MeetingNoteRecord = {
        ...existing,
        humanInterpretationEnabled: Boolean(room.humanInterpretationEnabled),
        originalAudioUrl: existing.originalAudioUrl || room.tracks?.original?.audioUrl,
        interpretedAudioUrl: existing.interpretedAudioUrl || room.tracks?.interpreted?.audioUrl,
        rawTranscript: mappedTranscript.length > 0 ? mappedTranscript : existing.rawTranscript,
      };
      const nextList = meetingNotesRef.current.map((n) => (n.id === existing.id ? updated : n));
      meetingNotesRef.current = nextList;
      setMeetingNotes(nextList);
      setActiveMeetingNoteId(existing.id);
      setActiveSection('ai-notes');
      setMeetingSubSection('detail');
      return;
    }

    const deterministicId = `note-room-${room.id}`;
    const maxSec = Math.max(
      room.tracks?.original?.durationSec || 0,
      room.tracks?.interpreted?.durationSec || 0,
      ...room.utterances.map((u) => u.timestampSec),
      0
    );
    const minutesVer: GeneratedNoteVersion[] = room.minutes
      ? [
          {
            id: `ver-room-${Date.now()}`,
            templateId: 'tpl-general',
            templateName: '同传归档纪要',
            createdAt: room.createdAt || formatNowFull(),
            kind: 'minutes',
            summary: room.minutes.summary || '',
            contentMarkdown: room.minutes.summary || '',
            topics: room.minutes.topics || [],
            viewpoints: [],
            keyConclusions: (room.minutes.keyConclusions || []).map((k) => ({
              text: k.conclusion,
              timestamp: k.sourceTimestamp,
            })),
            confirmedDecisions: (room.minutes.keyConclusions || []).map((k) => k.conclusion),
            pendingQuestions: [],
            risks: room.minutes.risksAndOpenQuestions || [],
            actionItems: (room.minutes.actionItems || []).map((a, idx) => ({
              id: `act-r-${idx}`,
              task: a.task,
              owner: a.owner,
              deadline: a.deadline,
              status: '待处理' as const,
            })),
          },
        ]
      : [];

    const newNote: MeetingNoteRecord = {
      id: deterministicId,
      title: room.name,
      titleManuallyEdited: true,
      createdAt: room.createdAt || formatNowFull(),
      updatedAt: Date.now(),
      dateLabel: (room.createdAt || formatNowFull()).slice(0, 10),
      timeLabel: (room.createdAt || formatNowFull()).slice(11, 16) || formatNowHHMM(),
      durationSec: maxSec,
      billedMinutes: Math.max(0, Math.ceil(maxSec / 60)),
      billedSessionKeys: [],
      source: 'pc-meeting',
      sourceLang: room.sourceLang,
      targetLang: room.targetLang,
      enableLiveTranslation: true,
      translationMode: room.inputLanguageMode === 'transcribe-only'
        ? 'transcribe-only'
        : room.inputLanguageMode === 'bilingual'
        ? 'bilingual'
        : room.inputLanguageMode === 'multilingual'
        ? 'multilingual'
        : 'fixed',
      bilingualPair: room.bilingualPair,
      multiInputLangs: room.supportedSpeakerLanguages,
      audioSourceMode: 'mic+system',
      micDeviceName: room.humanInterpretationEnabled ? '人工同传双音轨' : '实时同传工作台',
      recordingState: 'ended',
      aiStatus: minutesVer.length > 0 ? 'minutes-ready' : mappedTranscript.length > 0 ? 'transcribed' : 'pending',
      collaborationEnabled: true,
      linkedRoomId: room.id,
      humanInterpretationEnabled: Boolean(room.humanInterpretationEnabled),
      originalAudioUrl: room.tracks?.original?.audioUrl,
      interpretedAudioUrl: room.tracks?.interpreted?.audioUrl,
      folderId: 'folder-all',
      tags: [room.humanInterpretationEnabled ? '人工同传' : '同传归档'],
      starred: false,
      inTrash: false,
      manualNotes: room.notes || '',
      rawTranscript: mappedTranscript,
      highlights: [],
      askHistory: [],
      generatedVersions: minutesVer,
      activeVersionId: minutesVer[0]?.id,
      actionItems: minutesVer[0]?.actionItems || [],
      sharedMembers: [],
    };

    const nextList = [newNote, ...meetingNotesRef.current];
    meetingNotesRef.current = nextList;
    setMeetingNotes(nextList);
    fetch('/api/meeting-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: newNote }),
    }).catch(() => {});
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
        folderId: note.folderId || 'folder-all',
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
    (folderId?: string) => {
      handleCreateNewMeetingNote({
        pureText: false,
        autoFocusStart: false,
        folderId,
      });
    },
    [handleCreateNewMeetingNote]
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
    const handleExitStandaloneJoin = () => {
      if (typeof window !== 'undefined') {
        const cleanUrl = window.location.pathname || '/';
        window.history.replaceState({}, '', cleanUrl);
      }
      setIsJoinLinkRoute(false);
      setActiveJoinCode(null);
      setJoinLookupState('idle');
      setActiveActorContext('org-a-host');
      setActiveSection('workbench');
      setWorkbenchTab('live');
    };

    if (joinLookupState === 'loading') {
      return (
        <StandaloneGuestShell>
          <div className="w-full max-w-[400px] mx-auto bg-white rounded-[20px] border border-slate-200/70 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.10)] p-10 text-center space-y-4">
            <div className="w-8 h-8 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin mx-auto" />
            <div className="space-y-1">
              <div className="text-[15px] font-medium text-slate-900">正在打开会议...</div>
              <p className="text-xs text-slate-400 font-mono tabular-nums tracking-[0.2em]">
                {activeJoinCode || initialJoin.joinCode}
              </p>
            </div>
          </div>
        </StandaloneGuestShell>
      );
    }

    const activeStandaloneRoom = rooms.find((r) => !r.inTrash && r.id === selectedRoomId);
    const guestShellSubtitle =
      joinLookupState !== 'not_found' && activeStandaloneRoom?.humanInterpretationEnabled
        ? locale === 'en'
          ? 'Simultaneous Interpretation'
          : locale === 'vi'
          ? 'Phòng phiên dịch song song'
          : '同声传译室'
        : undefined;

    return (
      <StandaloneGuestShell subtitle={guestShellSubtitle}>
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
          onReturnHome={handleExitStandaloneJoin}
        />
      </StandaloneGuestShell>
    );
  }

  return (
    <div className="h-dvh overflow-hidden flex flex-col md:flex-row bg-white text-[#0F172A]">
      <VamxSidebar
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
        currentOrgId="org-a"
        quota={quota}
        billingConfig={billingConfig}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        hasActiveRecording={Boolean(activeRecordingNoteId)}
        onStartDemoTutorial={() => {
          setShowDemoTutorial(true);
        }}
        demoTutorialDone={demoTutorialDone}
        meetingReminderEnabled={meetingReminderEnabled}
        onToggleMeetingReminder={handleToggleMeetingReminder}
        notificationPerm={notificationPerm}
        onRequestNotificationPerm={() => {
          void handleRequestNotificationPerm();
        }}
        onPreviewMeetingReminder={handlePreviewMeetingReminder}
        onOpenAuthPreview={() => setShowAuthPreview(true)}
        unreadSharedInvites={unreadSharedInvites}
        onOpenSharedNote={(noteId) => {
          handleDismissSharedInvite(noteId);
          setActiveMeetingNoteId(noteId);
          setActiveSection('ai-notes');
          setMeetingSubSection('detail');
        }}
        onDismissAllSharedInvites={handleDismissAllSharedInvites}
      />

      <div
        data-app-scroll-container
        className="flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden bg-[#F7F9FC]"
      >
      {activeSection === 'workbench' && activeActorContext !== 'guest' && activeActorContext !== 'interpreter' && (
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

      <div className="flex-1 shrink-0 flex flex-col">
        {activeActorContext === 'guest' || activeActorContext === 'interpreter' || activeSection === 'audience' ? (
          <AudienceExperienceView
            key={activeActorContext}
            rooms={rooms}
            selectedRoomId={selectedRoomId}
            onSelectRoom={setSelectedRoomId}
            onUpdateRoom={handleUpdateRoom}
            onRecordAudit={handleRecordAudit}
            isDirectGuest
            previewAsInterpreter={activeActorContext === 'interpreter'}
            onExitPreview={
              activeActorContext === 'guest' || activeActorContext === 'interpreter'
                ? () => handleChangeActorContext('org-a-host')
                : undefined
            }
          />
        ) : activeSection === 'ai-notes' ? (
          <MeetingNotesModule
            subSection={meetingSubSection}
            onSelectSubSection={setMeetingSubSection}
            currentUserName={currentUserName}
            notes={meetingNotes}
            activeNoteId={activeMeetingNoteId}
            activeRecordingNoteId={activeRecordingNoteId}
            rooms={rooms}
            mediaItems={mediaItems}
            mediaFolders={mediaFolders}
            customers={customers}
            templates={meetingTemplates}
            calendarEvents={calendarEvents}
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
            showRecorderFloat={showRecorderFloat}
            showSubtitleFloat={showSubtitleFloat}
            prepLoadingId={prepLoadingId}
            prepError={prepError}
            quickSearchOpen={quickSearchOpen}
            onCloseQuickSearch={() => setQuickSearchOpen(false)}
            onCreateNewNote={handleCreateNewMeetingNote}
            onOpenNote={(nid) => {
              handleDismissSharedInvite(nid);
              setActiveMeetingNoteId(nid);
              setMeetingSubSection('detail');
            }}
            onUpdateNote={handleUpdateMeetingNote}
            onDeleteNotePermanent={handleDeleteMeetingNotePermanent}
            onStartRecording={handleStartMeetingRecording}
            onPauseRecording={handlePauseMeetingRecording}
            onResumeRecording={handleResumeMeetingRecording}
            onEndRecording={handleEndMeetingRecording}
            onOpenFloating={setFloatingMode}
            onToggleRecorderFloat={setShowRecorderFloat}
            onToggleSubtitleFloat={setShowSubtitleFloat}
            onEnableCollaboration={handleEnableCollaboration}
            onUpdateRoom={handleUpdateRoom}
            onEndCollaboration={handleEndCollaboration}
            onOpenFullBooth={(roomId) => {
              setSelectedRoomId(roomId);
              setActiveSection('workbench');
              setWorkbenchTab('live');
            }}
            onExitDetail={handleExitMeetingDetail}
            onCreateCustomTemplate={(tpl) => setMeetingTemplates((prev) => [tpl, ...prev])}
            onUpdateCustomTemplate={(tpl) =>
              setMeetingTemplates((prev) => prev.map((x) => (x.id === tpl.id ? tpl : x)))
            }
            onDeleteCustomTemplate={(tplId) =>
              setMeetingTemplates((prev) => prev.filter((x) => x.id !== tplId))
            }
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
            onStartDemoTutorial={() => setShowDemoTutorial(true)}
            demoTutorialDone={demoTutorialDone}
            dismissedInviteNoticeIds={dismissedInviteNoticeIds}
            onDismissInviteNotice={handleDismissSharedInvite}
            onDismissAllInviteNotices={handleDismissAllSharedInvites}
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
                folderId: 'folder-all',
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
            folders={mediaFolders}
            items={mediaItems}
            meetingNotes={meetingNotes}
            activeRecordingNoteId={activeRecordingNoteId}
            templates={meetingTemplates}
            onCreateCustomTemplate={(tpl) => setMeetingTemplates((prev) => [tpl, ...prev])}
            onUpdateCustomTemplate={(tpl) =>
              setMeetingTemplates((prev) => prev.map((x) => (x.id === tpl.id ? tpl : x)))
            }
            onDeleteCustomTemplate={(tplId) =>
              setMeetingTemplates((prev) => prev.filter((x) => x.id !== tplId))
            }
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
            onOpenInUnifiedDetail={handleOpenRoomInUnifiedDetail}
          />
        )}
      </div>
      </div>

      {/* Persistent Desktop Floating Meeting Assistant (single unified window & minimized ball across entire app) */}
      {(() => {
        const isViewingActiveRecordingDetail =
          Boolean(activeRecordingNoteId) &&
          activeActorContext !== 'guest' &&
          activeActorContext !== 'interpreter' &&
          activeSection === 'ai-notes' &&
          meetingSubSection === 'detail' &&
          activeMeetingNoteId === activeRecordingNoteId;

        const effectiveFloatingMode: FloatingWidgetMode =
          floatingMode === 'hidden' &&
          !showRecorderFloat &&
          !showSubtitleFloat &&
          Boolean(activeRecordingNoteId) &&
          !isViewingActiveRecordingDetail
            ? 'collapsed'
            : floatingMode;

        return (
          <FloatingMeetingWidget
            meeting={meetingNotes.find((n) => n.id === (activeRecordingNoteId || activeMeetingNoteId)) || null}
            mode={effectiveFloatingMode}
            showRecorderFloat={showRecorderFloat}
            showSubtitleFloat={showSubtitleFloat}
            audioBars={audioBars}
        micPermission={micPermission}
        systemAudioActive={systemAudioActive}
        audioWarning={audioWarning}
        interimText={interimText}
        onChangeMode={setFloatingMode}
        onToggleRecorderFloat={setShowRecorderFloat}
        onToggleSubtitleFloat={setShowSubtitleFloat}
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
          if (activeActorContext === 'guest' || activeActorContext === 'interpreter') {
            setActiveActorContext('org-a-host');
          }
          const targetId = activeRecordingNoteId || activeMeetingNoteId;
          setActiveSection('ai-notes');
          if (targetId && meetingNotes.some((n) => n.id === targetId && !n.inTrash)) {
            setActiveMeetingNoteId(targetId);
            setMeetingSubSection('detail');
          } else {
            setMeetingSubSection('home');
          }
          document
            .querySelector('[data-app-scroll-container]')
            ?.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onCloseWidget={() => {
          setFloatingMode('hidden');
          setShowRecorderFloat(false);
          setShowSubtitleFloat(false);
        }}
      />
        );
      })()}

      {showDuplicateRecAlert && (() => {
        const ongoingNote =
          (activeRecordingNoteId
            ? meetingNotes.find((n) => n.id === activeRecordingNoteId)
            : undefined) ||
          meetingNotes.find(
            (n) => !n.inTrash && (n.recordingState === 'recording' || n.recordingState === 'paused')
          );
        if (!ongoingNote) return null;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_rgba(15,23,42,0.16)] max-w-sm w-full p-6 space-y-4 text-xs">
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-[#0F172A]">已有正在进行的记录</h3>
                <p className="text-slate-600 leading-relaxed">
                  当前正在记录「<strong className="text-[#0F172A]">{ongoingNote.title}</strong>
                  」（{ongoingNote.recordingState === 'paused' ? '已暂停' : '录音中'}
                  ）。同一时间仅支持一条进行中的记录，请先返回当前记录继续或结束。
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDuplicateRecAlert(false)}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-medium transition-colors"
                >
                  暂不切换
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDuplicateRecAlert(false);
                    setActiveMeetingNoteId(ongoingNote.id);
                    setActiveSection('ai-notes');
                    setMeetingSubSection('detail');
                  }}
                  className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold transition-colors"
                >
                  返回当前记录
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <CreateRoomModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        defaultSpeechLineId={defaultSpeechLineId}
        onCreateRoom={handleCreateRoom}
      />

      <AuthPageView
        isOpen={showAuthPreview}
        onClose={() => setShowAuthPreview(false)}
      />

      {!demoTutorialDone &&
        !firstUseTutorialDismissed &&
        !showDemoTutorial &&
        activeActorContext === 'org-a-host' && (
          <div
            className={`fixed bottom-16 left-4 ${
              sidebarCollapsed ? 'md:left-[84px]' : 'md:left-[264px]'
            } z-40 max-w-[300px] rounded-2xl bg-white border border-blue-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.12)] p-3.5 flex items-start gap-3`}
          >
            <div className="w-8 h-8 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <div className="text-xs font-bold text-slate-900">首次使用 VAMX？</div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  用两分钟互动教程快速体验新建、实时翻译、协作与 AI 纪要。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDemoTutorial(true)}
                  className="h-7 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold transition-colors"
                >
                  开始教程
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFirstUseTutorialDismissed(true);
                    try {
                      window.localStorage.setItem('vamx_first_use_tutorial_dismissed', '1');
                    } catch {
                      // ignore
                    }
                  }}
                  className="h-7 px-2 rounded-lg text-[11px] text-slate-500 hover:bg-slate-100 transition-colors"
                >
                  稍后再看
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFirstUseTutorialDismissed(true);
                try {
                  window.localStorage.setItem('vamx_first_use_tutorial_dismissed', '1');
                } catch {
                  // ignore
                }
              }}
              aria-label="关闭教程提示"
              className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      <DemoMeetingTutorial
        isOpen={showDemoTutorial}
        currentUserName={currentUserName}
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
          handleCreateNewMeetingNote({ pureText: false, autoFocusStart: false });
        }}
        onOpenAllFiles={() => {
          setShowDemoTutorial(false);
          setSelectedMediaFolderId('folder-all');
          setActiveSection('media-assistant');
        }}
      />

      <GlobalSelectEnhancer />

      <MeetingReminderToast
        reminder={activeReminder}
        onStartRecording={(rem) => {
          dismissedReminderIdsRef.current.add(rem.id);
          setActiveReminder(null);
          setActiveSection('ai-notes');
          handleCreateNewMeetingNote({
            pureText: false,
            autoFocusStart: false,
            title: rem.isPreview ? undefined : rem.title,
          });
        }}
        onOpenRealtimeTranslate={(rem) => {
          dismissedReminderIdsRef.current.add(rem.id);
          setActiveReminder(null);
          setActiveSection('ai-notes');
          handleCreateNewMeetingNote({
            pureText: false,
            autoFocusStart: false,
            enableLiveTranslation: true,
            title: rem.isPreview ? undefined : rem.title,
          });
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
