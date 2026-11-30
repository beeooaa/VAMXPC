import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Radio } from 'lucide-react';
import { AccountPlanView, AccountSubTab } from './components/AccountPlanView';
import { ArchiveAndMinutesView } from './components/ArchiveAndMinutesView';
import { AudienceExperienceView } from './components/AudienceExperienceView';
import { CreateRoomModal } from './components/CreateRoomModal';
import { MediaAssistantView } from './components/MediaAssistantView';
import { PricingView } from './components/PricingView';
import { RealtimeTranslateView } from './components/RealtimeTranslateView';
import { ReferralCenterView } from './components/ReferralCenterView';
import { VamxHeader } from './components/VamxHeader';
import { WorkbenchView } from './components/WorkbenchView';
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
  AuditLogEntry,
  InterpretationRoom,
  MediaFolder,
  MediaTranscriptItem,
  PlanTier,
  QuotaState,
  QuotaTransaction,
  RealtimeSession,
  ReferralRecord,
  TopSection,
  WorkbenchTab,
} from './types/vamx';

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
  const { t } = useI18n();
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
    isJoinLinkRoute ? 'audience' : 'workbench'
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
    'org-a-host' | 'org-b-admin' | 'guest'
  >(() => (isJoinLinkRoute ? 'guest' : 'org-a-host'));
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadStored('vamx_audit_logs_v1', INITIAL_AUDIT_LOGS)
  );
  const [quota, setQuota] = useState<QuotaState>(() =>
    loadStored('vamx_quota_v1', INITIAL_QUOTA_STATE)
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
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: { room?: InterpretationRoom } | null) => {
        if (data?.room) {
          upsertServerRoom(data.room);
        }
      })
      .catch(() => {});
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
    }).catch(() => {});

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
    }).catch(() => {});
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

  const monthlyRemainingMin = Math.max(0, quota.monthlyTotalMin - quota.monthlyUsedMin);
  const totalAvailableMin = monthlyRemainingMin + quota.permanentBonusMin;

  const extendOneMonth = (dateStr: string): string => {
    const parsed = new Date(dateStr);
    const base = Number.isNaN(parsed.getTime()) ? new Date('2026-11-23') : parsed;
    const next = new Date(base.getFullYear(), base.getMonth() + 1, base.getDate());
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(
      next.getDate()
    ).padStart(2, '0')}`;
  };

  const handleSelectPlan = (tier: PlanTier) => {
    const nextMonthlyTotal = tier === 'pro' ? 1200 : 300;
    const nowTs = formatNow();
    setQuota((prev) => {
      const isRenewPro = tier === 'pro' && prev.planTier === 'pro';
      const nextUsed = Math.min(prev.monthlyUsedMin, nextMonthlyTotal);
      const nextRemaining = Math.max(0, nextMonthlyTotal - nextUsed) + prev.permanentBonusMin;
      const nextExpiresAt =
        tier === 'pro'
          ? isRenewPro
            ? extendOneMonth(prev.planExpiresAt)
            : '2026-12-23'
          : '永久免费';
      const tx: QuotaTransaction = {
        id: `qt-${Date.now()}`,
        timestamp: nowTs,
        type: 'monthly-grant',
        bucket: 'monthly',
        minutesDelta: isRenewPro ? 0 : nextMonthlyTotal,
        balanceAfterMin: nextRemaining,
        title: isRenewPro ? '专业版续费（+1 个月）' : '升级专业版套餐',
        detail: isRenewPro
          ? `会员有效期顺延至 ${nextExpiresAt}`
          : `本月套餐总额度更新为 ${nextMonthlyTotal} 分钟`,
      };
      return {
        ...prev,
        planTier: tier,
        monthlyTotalMin: nextMonthlyTotal,
        monthlyUsedMin: nextUsed,
        planExpiresAt: nextExpiresAt,
        ledger: [tx, ...prev.ledger],
      };
    });
  };

  const handleBuyMinutesPack = (minutes: number, priceLabel: string) => {
    const nowTs = formatNow();
    setQuota((prev) => {
      const nextBonus = prev.permanentBonusMin + minutes;
      const nextTotalAvail = Math.max(0, prev.monthlyTotalMin - prev.monthlyUsedMin) + nextBonus;
      const tx: QuotaTransaction = {
        id: `qt-${Date.now()}`,
        timestamp: nowTs,
        type: 'topup',
        bucket: 'permanent',
        minutesDelta: minutes,
        balanceAfterMin: nextTotalAvail,
        title: `时长加油包充值（${priceLabel}）`,
        detail: `到账 ${minutes} 分钟永久时长，永不过期`,
      };
      return {
        ...prev,
        permanentBonusMin: nextBonus,
        ledger: [tx, ...prev.ledger],
      };
    });
  };

  const handleTranscribeImport = (params: {
    folderId: string;
    fileName: string;
    durationSec: number;
    sourceType: 'local' | 'link' | 'recording';
    sourceUrl?: string;
  }): { ok: boolean; error?: string } => {
    const billedMinutes = Math.max(1, Math.ceil(params.durationSec / 60));
    if (billedMinutes > totalAvailableMin) {
      return { ok: false, error: t.platform.insufficientTitle };
    }

    const nowTs = formatNow();
    setQuota((prev) => {
      const prevMonthlyRem = Math.max(0, prev.monthlyTotalMin - prev.monthlyUsedMin);
      const deductMonthly = Math.min(prevMonthlyRem, billedMinutes);
      const deductPermanent = billedMinutes - deductMonthly;
      const nextMonthlyUsed = prev.monthlyUsedMin + deductMonthly;
      const nextPermanent = Math.max(0, prev.permanentBonusMin - deductPermanent);
      const nextBalance = Math.max(0, prev.monthlyTotalMin - nextMonthlyUsed) + nextPermanent;
      const bucketLabel =
        deductMonthly > 0 && deductPermanent > 0
          ? `扣本月 ${deductMonthly} 分 + 永久包 ${deductPermanent} 分`
          : deductMonthly > 0
          ? `扣除本月套餐 ${deductMonthly} 分钟`
          : `扣除永久时长包 ${deductPermanent} 分钟`;

      const tx: QuotaTransaction = {
        id: `qt-${Date.now()}`,
        timestamp: nowTs,
        type: 'deduct',
        bucket: deductMonthly > 0 ? 'monthly' : 'permanent',
        minutesDelta: -billedMinutes,
        balanceAfterMin: nextBalance,
        title: `音视频转录 · ${params.fileName}`,
        detail: `音频时长 ${Math.floor(params.durationSec / 60)}分${params.durationSec % 60}秒（${bucketLabel}）`,
      };

      return {
        ...prev,
        monthlyUsedMin: nextMonthlyUsed,
        permanentBonusMin: nextPermanent,
        ledger: [tx, ...prev.ledger],
      };
    });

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

  const handleAddMediaFolder = (name: string) => {
    const newFolder: MediaFolder = {
      id: `folder-${Date.now()}`,
      name,
    };
    setMediaFolders((prev) => [...prev, newFolder]);
  };

  const handleChangeActorContext = (ctx: 'org-a-host' | 'org-b-admin' | 'guest') => {
    setActiveActorContext(ctx);
    setActiveSection(ctx === 'guest' ? 'audience' : 'workbench');
  };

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
    <div className="min-h-screen flex flex-col bg-[#F6F8FC] text-[#0F172A]">
      <VamxHeader
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenAccountTab={(tab) => setAccountTab(tab)}
        onResetWorkbenchTab={() => setWorkbenchTab('live')}
        onOpenCreateRoom={() => setIsCreateModalOpen(true)}
        activeActorContext={activeActorContext}
        onChangeActorContext={handleChangeActorContext}
        currentOrgId={activeActorContext === 'org-b-admin' ? 'org-b' : 'org-a'}
        quota={quota}
      />

      {activeActorContext !== 'guest' && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'realtime-translate', label: t.header.navRealtimeTranslate },
            { id: 'workbench', label: t.header.navWorkbench },
            { id: 'media-assistant', label: t.header.navMediaAssistant },
            { id: 'pricing', label: t.header.navPricing },
            { id: 'referral', label: t.header.navReferral },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id as TopSection)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeSection === item.id
                  ? 'bg-[#EEF4FF] text-[#2563EB]'
                  : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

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
        ) : activeSection === 'realtime-translate' ? (
          <RealtimeTranslateView
            sessions={realtimeSessions}
            onSaveSession={(sess) => setRealtimeSessions((prev) => [sess, ...prev])}
            onOpenWorkbench={() => setActiveSection('workbench')}
          />
        ) : activeSection === 'media-assistant' ? (
          <MediaAssistantView
            folders={mediaFolders}
            items={mediaItems}
            availableMinutes={totalAvailableMin}
            onAddFolder={handleAddMediaFolder}
            onUpdateMediaItem={handleUpdateMediaItem}
            onTranscribeImport={handleTranscribeImport}
            onGoToPricing={() => setActiveSection('pricing')}
          />
        ) : activeSection === 'pricing' ? (
          <PricingView
            quota={quota}
            onSelectPlan={handleSelectPlan}
            onBuyMinutesPack={handleBuyMinutesPack}
            onStartFree={() => setActiveSection('media-assistant')}
          />
        ) : activeSection === 'referral' ? (
          <ReferralCenterView
            quota={quota}
            records={referralRecords}
          />
        ) : activeSection === 'account' ? (
          <AccountPlanView
            quota={quota}
            initialTab={accountTab}
            defaultSpeechLineId={defaultSpeechLineId}
            onChangeDefaultSpeechLine={setDefaultSpeechLineId}
            onGoToPricing={() => setActiveSection('pricing')}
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

      <CreateRoomModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        defaultSpeechLineId={defaultSpeechLineId}
        onCreateRoom={handleCreateRoom}
      />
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
