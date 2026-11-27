import { useEffect, useMemo, useState } from 'react';
import { Archive, Radio } from 'lucide-react';
import { AccountPlanView, AccountSubTab } from './components/AccountPlanView';
import { ArchiveAndMinutesView } from './components/ArchiveAndMinutesView';
import { AudienceExperienceView } from './components/AudienceExperienceView';
import { CreateRoomModal } from './components/CreateRoomModal';
import { MediaAssistantView } from './components/MediaAssistantView';
import { PricingView } from './components/PricingView';
import { ReferralCenterView } from './components/ReferralCenterView';
import { VamxHeader } from './components/VamxHeader';
import { WorkbenchView } from './components/WorkbenchView';
import {
  INITIAL_MEDIA_FOLDERS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_QUOTA_STATE,
  INITIAL_REFERRAL_RECORDS,
} from './data/quotaSpec';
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
    return updated;
  } catch {
    // ignore storage errors
  }
  return stored;
}

function getInitialJoinIntent(): { joinCode: string | null; roomParam: string | null } {
  if (typeof window === 'undefined') return { joinCode: null, roomParam: null };
  const params = new URLSearchParams(window.location.search);
  const joinCode = params.get('join') || params.get('code');
  const roomParam = params.get('room');
  return {
    joinCode: joinCode ? joinCode.trim() : null,
    roomParam: roomParam ? roomParam.trim() : null,
  };
}

function VamxAppContent() {
  const { t } = useI18n();
  const initialJoin = useMemo(() => getInitialJoinIntent(), []);
  const isJoinLinkRoute = Boolean(initialJoin.joinCode);

  const [rooms, setRooms] = useState<InterpretationRoom[]>(() => loadStoredRooms());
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
    window.localStorage.setItem('vamx_default_line_v1', JSON.stringify(defaultSpeechLineId));
  }, [defaultSpeechLineId]);

  // Sync room updates across browser tabs (so opened Audience Verification tab stays live)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'vamx_rooms_v1' && e.newValue) {
        try {
          setRooms(JSON.parse(e.newValue) as InterpretationRoom[]);
        } catch {
          // ignore invalid JSON
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleUpdateRoom = (
    roomId: string,
    updater: (prev: InterpretationRoom) => InterpretationRoom
  ) => {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? updater(r) : r)));
  };

  const handleCreateRoom = (newRoom: InterpretationRoom) => {
    setRooms((prev) => [newRoom, ...prev]);
    setSelectedRoomId(newRoom.id);
    if (activeActorContext === 'guest') {
      setActiveActorContext('org-a-host');
    }
    setActiveSection('workbench');
    setWorkbenchTab('live');
    handleRecordAudit(
      '建房与配置',
      newRoom.name,
      `Created (${newRoom.sourceLang} → ${newRoom.targetLang}), line ${newRoom.speechLineName}, code ${newRoom.inviteCode}.`
    );
  };

  const handleDeletePermanent = (roomId: string) => {
    setRooms((prev) => prev.filter((r) => r.id !== roomId));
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
          requestedJoinCode={initialJoin.joinCode}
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
