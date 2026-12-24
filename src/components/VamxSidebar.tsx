import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Database,
  FileAudio,
  Gift,
  Home,
  KeyRound,
  Languages,
  Menu,
  MessageSquare,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radio,
  Search,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { UI_LOCALE_OPTIONS, UiLocale } from '../i18n/translations';
import {
  GlobalAskConversation,
  MeetingNoteSubSection,
} from '../types/meetingNotes';
import { BillingConfig, OrgId, QuotaState, TopSection } from '../types/vamx';
import { DEFAULT_BILLING_CONFIG, computeBucketSummary, computeEquivalentDurations } from '../utils/billingEngine';
import { AccountSubTab } from './AccountPlanView';

interface VamxSidebarProps {
  activeSection: TopSection;
  meetingSubSection: MeetingNoteSubSection;
  onSelectSection: (section: TopSection) => void;
  onSelectMeetingSub: (sub: MeetingNoteSubSection) => void;
  onOpenAccountTab?: (tab: AccountSubTab) => void;
  onResetWorkbenchTab?: () => void;
  onOpenCreateRoom: () => void;
  onQuickNewRecording: () => void;
  onOpenQuickSearch: () => void;
  onSelectConversation: (convId: string | null) => void;
  recentConversations: GlobalAskConversation[];
  activeConversationId: string | null;
  mediaCount: number;
  activeActorContext: 'org-a-host' | 'org-b-admin' | 'guest';
  onChangeActorContext: (ctx: 'org-a-host' | 'org-b-admin' | 'guest') => void;
  currentOrgId: OrgId;
  quota: QuotaState;
  billingConfig?: BillingConfig;
  collapsed: boolean;
  onToggleCollapse: () => void;
  hasActiveRecording?: boolean;
}

export const VamxSidebar: React.FC<VamxSidebarProps> = ({
  activeSection,
  meetingSubSection,
  onSelectSection,
  onSelectMeetingSub,
  onOpenAccountTab,
  onResetWorkbenchTab,
  onOpenCreateRoom,
  onQuickNewRecording,
  onOpenQuickSearch,
  onSelectConversation,
  recentConversations,
  activeConversationId,
  mediaCount,
  activeActorContext,
  onChangeActorContext,
  quota,
  billingConfig = DEFAULT_BILLING_CONFIG,
  collapsed,
  onToggleCollapse,
  hasActiveRecording,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [showQuotaPopover, setShowQuotaPopover] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const quotaRef = useRef<HTMLDivElement | null>(null);
  const userRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (quotaRef.current && !quotaRef.current.contains(e.target as Node)) {
        setShowQuotaPopover(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const quotaSummary = computeBucketSummary(quota, billingConfig);
  const monthlyRemaining = quotaSummary.monthlyRemainingMin;
  const totalAvailableMin = quotaSummary.totalAvailableMin;
  const equiv = computeEquivalentDurations(totalAvailableMin, billingConfig);

  const handleOpenAccount = (tab: AccountSubTab) => {
    setShowQuotaPopover(false);
    setShowUserMenu(false);
    setMobileOpen(false);
    onSelectSection('account');
    onOpenAccountTab?.(tab);
  };

  const navItemClass = (active: boolean, isCollapsed: boolean) =>
    `w-full h-8 rounded-lg text-[13px] font-medium flex items-center transition-colors ${
      isCollapsed ? 'justify-center px-0' : 'px-2.5 gap-2.5'
    } ${
      active
        ? 'bg-[#EEF4FF] text-[#2563EB]'
        : 'text-slate-600 hover:bg-slate-200/55 hover:text-slate-900'
    }`;

  const goMeetingSub = (sub: MeetingNoteSubSection) => {
    onSelectSection('ai-notes');
    onSelectMeetingSub(sub);
    setMobileOpen(false);
  };

  const goSection = (sec: TopSection) => {
    onSelectSection(sec);
    if (sec === 'workbench') onResetWorkbenchTab?.();
    setMobileOpen(false);
  };

  // Guest minimal bar
  if (activeActorContext === 'guest') {
    return (
      <header className="sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-5 flex items-center justify-between">
        <img
          src="/assets/aistudio/image_2b016d2a.png"
          alt="VAMX"
          className="h-6 w-auto object-contain select-none"
        />
        <button
          type="button"
          onClick={() => onChangeActorContext('org-a-host')}
          className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100/80 rounded-lg transition-colors"
        >
          返回主持人工作台
        </button>
      </header>
    );
  }

  const renderSidebarContent = (isCollapsed: boolean, isMobileDrawer = false) => (
    <div className="flex flex-col h-full select-none">
      {/* Top Row: Brand Logo + Collapse / Close + Quick Search */}
      <div
        className={`px-3 pt-3 pb-2.5 flex items-center ${
          isCollapsed ? 'flex-col gap-2' : 'justify-between gap-2'
        }`}
      >
        <button
          type="button"
          onClick={() => goMeetingSub('home')}
          className={`flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            isCollapsed ? 'justify-center' : 'px-1'
          }`}
          aria-label="VAMX"
        >
          {isCollapsed ? (
            <span className="w-7 h-7 rounded-lg bg-[#2563EB] text-white text-xs font-black flex items-center justify-center">
              V
            </span>
          ) : (
            <img
              src="/assets/aistudio/image_2b016d2a.png"
              alt="VAMX"
              className="h-6 w-auto object-contain select-none"
            />
          )}
        </button>

        <div className={`flex items-center ${isCollapsed ? 'flex-col gap-1' : 'gap-0.5'}`}>
          <button
            type="button"
            onClick={() => {
              onOpenQuickSearch();
              if (isMobileDrawer) setMobileOpen(false);
            }}
            title="搜索会议与音视频 (⌘K)"
            className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 flex items-center justify-center"
              aria-label="关闭菜单"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? '展开侧栏' : '收起侧栏'}
              className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Primary Quick Record Action (Desktop AI Recorder Feel) */}
      <div className="px-2.5 pb-3">
        <button
          type="button"
          onClick={() => {
            onQuickNewRecording();
            if (isMobileDrawer) setMobileOpen(false);
          }}
          title="新建会议记录"
          className={`w-full h-8 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition-colors ${
            isCollapsed ? 'px-0' : 'px-3'
          }`}
        >
          <Mic className={`w-3.5 h-3.5 shrink-0 ${hasActiveRecording ? 'animate-pulse' : ''}`} />
          {!isCollapsed && <span>新建记录</span>}
        </button>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-2.5 space-y-0.5">
        <button
          type="button"
          onClick={() => goMeetingSub('home')}
          title="首页"
          className={navItemClass(
            activeSection === 'ai-notes' &&
              (meetingSubSection === 'home' || meetingSubSection === 'detail'),
            isCollapsed
          )}
        >
          <Home className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">首页</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectConversation(null);
            goMeetingSub('ask');
          }}
          title="Ask VAMX"
          className={navItemClass(
            activeSection === 'ai-notes' && meetingSubSection === 'ask' && !activeConversationId,
            isCollapsed
          )}
        >
          <MessageSquare className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">Ask VAMX</span>}
        </button>

        {/* Subtle Nested Recent Conversations (Granola Desktop Feel) */}
        {!isCollapsed && recentConversations.length > 0 && (
          <div className="pl-7 pr-1 py-0.5 space-y-0.5">
            {recentConversations.slice(0, 3).map((conv) => {
              const active =
                activeSection === 'ai-notes' &&
                meetingSubSection === 'ask' &&
                activeConversationId === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    goMeetingSub('ask');
                  }}
                  className={`w-full text-left px-2 py-1 rounded-md text-xs truncate transition-colors ${
                    active
                      ? 'bg-[#EEF4FF] text-[#2563EB] font-medium'
                      : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200/45'
                  }`}
                >
                  {conv.title}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => goSection('media-assistant')}
          title="全部文件（统一汇总会议记录、导入音视频、APP与硬件录音）"
          className={`${navItemClass(
            activeSection === 'media-assistant' ||
              (activeSection === 'ai-notes' && meetingSubSection === 'library'),
            isCollapsed
          )} ${!isCollapsed ? 'justify-between' : ''}`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Database className="w-4 h-4 shrink-0 opacity-85" />
            {!isCollapsed && <span className="truncate">全部文件</span>}
          </span>
          {!isCollapsed && (
            <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
              {mediaCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => goMeetingSub('shared')}
          title="共享笔记"
          className={navItemClass(
            activeSection === 'ai-notes' && meetingSubSection === 'shared',
            isCollapsed
          )}
        >
          <Users className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">共享笔记</span>}
        </button>

        {/* Secondary Live Tools */}
        {!isCollapsed ? (
          <div className="pt-5 pb-1 px-2.5 text-[11px] font-medium text-slate-400">
            实时工具
          </div>
        ) : (
          <div className="my-2.5 mx-1.5 border-t border-slate-200/80" />
        )}

        <button
          type="button"
          onClick={() => goSection('realtime-translate')}
          title={t.header.navRealtimeTranslate}
          className={navItemClass(activeSection === 'realtime-translate', isCollapsed)}
        >
          <Languages className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">{t.header.navRealtimeTranslate}</span>}
        </button>

        <div className="group relative flex items-center">
          <button
            type="button"
            onClick={() => goSection('workbench')}
            title={t.header.navWorkbench}
            className={`${navItemClass(activeSection === 'workbench', isCollapsed)} ${
              !isCollapsed ? 'pr-8' : ''
            }`}
          >
            <Radio className="w-4 h-4 shrink-0 opacity-85" />
            {!isCollapsed && <span className="truncate">{t.header.navWorkbench}</span>}
          </button>
          {!isCollapsed && activeActorContext === 'org-a-host' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCreateRoom();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title={t.header.createRoom}
              className="absolute right-1.5 h-6 w-6 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-white/90 flex items-center justify-center opacity-60 group-hover:opacity-100 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </nav>

      {/* Bottom Compact Utility Footer: Quiet Quota Progress Bar + User Profile */}
      <div className="px-2.5 pt-2.5 pb-2.5 border-t border-slate-200/80 space-y-1.5">
        {/* Quota Balance Row with Subtle Progress Bar + Popover */}
        {activeActorContext === 'org-a-host' && (
          <div className="relative" ref={isMobileDrawer ? undefined : quotaRef}>
            {(() => {
              const monthlyPct = quotaSummary.monthlyTotalMin > 0
                ? Math.min(100, Math.max(0, Math.round((monthlyRemaining / quotaSummary.monthlyTotalMin) * 100)))
                : 0;
              const isLow = totalAvailableMin <= 30;
              return (
                <button
                  type="button"
                  onClick={() => {
                    setShowQuotaPopover((v) => !v);
                    setShowUserMenu(false);
                  }}
                  title={`${t.header.minutesRemainingPrefix} ${totalAvailableMin.toLocaleString()} ${t.header.minutesUnit}`}
                  className={`w-full rounded-lg hover:bg-slate-200/55 transition-colors ${
                    isCollapsed ? 'h-8 flex items-center justify-center px-0' : 'px-2.5 py-2 text-left space-y-1.5'
                  }`}
                >
                  {isCollapsed ? (
                    <Clock className={`w-3.5 h-3.5 shrink-0 ${isLow ? 'text-amber-600' : 'text-slate-500'}`} />
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span className="text-slate-500 font-medium">剩余额度</span>
                        <span className={`font-mono font-semibold ${isLow ? 'text-amber-600' : 'text-slate-700'}`}>
                          {totalAvailableMin.toLocaleString()} 分
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-opacity ${
                            isLow ? 'bg-amber-500' : 'bg-[#2563EB]'
                          }`}
                          style={{ width: `${Math.max(monthlyPct, totalAvailableMin > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </>
                  )}
                </button>
              );
            })()}

            {showQuotaPopover && (
              <div className="fixed md:absolute left-3 md:left-full bottom-20 md:bottom-0 md:ml-2 w-80 bg-white rounded-xl border border-slate-200 shadow-2xl p-4 space-y-3 z-50">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {quota.planTier === 'pro'
                      ? quota.billingCycle === 'yearly'
                        ? '专业年度版'
                        : '专业月度版'
                      : '免费版'}
                    <span className="ml-1.5 text-[10px] font-normal text-slate-400">全功能开放</span>
                  </span>
                  <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                    {totalAvailableMin.toLocaleString()} 分钟
                  </span>
                </div>

                {/* Equivalent service durations */}
                <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                  <div className="rounded-lg bg-[#EEF4FF]/60 py-1.5 px-1">
                    <div className="text-slate-500">转写 {billingConfig.multipliers.transcription}x</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      ≈{equiv.transcriptionMin}分
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#EEF4FF]/60 py-1.5 px-1">
                    <div className="text-slate-500">文字译 {billingConfig.multipliers.realtimeText}x</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      ≈{equiv.realtimeTextMin}分
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#EEF4FF]/60 py-1.5 px-1">
                    <div className="text-slate-500">同传 {billingConfig.multipliers.interpretation}x</div>
                    <div className="font-mono font-semibold text-[#2563EB] tabular-nums">
                      ≈{equiv.interpretationMin}分
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200/70">
                  <div>
                    <div className="flex items-center justify-between tabular-nums">
                      <span className="text-slate-600">本月套餐额度</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {monthlyRemaining.toLocaleString()} / {quotaSummary.monthlyTotalMin.toLocaleString()} 分钟
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      刷新日: {quota.monthlyResetDate}（未用不结转）
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 space-y-1">
                    <div className="flex items-center justify-between tabular-nums">
                      <span className="text-slate-600">额外分钟（最早到期优先）</span>
                      <span className="font-mono font-semibold text-emerald-700">
                        {quotaSummary.extraRemainingMin.toLocaleString()} 分钟
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5 tabular-nums">
                      <span>充值 <strong className="text-slate-700 font-medium">{quotaSummary.topupRemainingMin}分</strong></span>
                      <span>奖励 <strong className="text-slate-700 font-medium">{quotaSummary.referralRemainingMin}分</strong></span>
                      <span>迁移 <strong className="text-slate-700 font-medium">{quotaSummary.legacyRemainingMin}分</strong></span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAccount('plan')}
                    className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    我的套餐
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuotaPopover(false);
                      goSection('pricing');
                    }}
                    className="h-8 px-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    购买时长包
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Profile Row + Account Menu */}
        <div className="relative" ref={isMobileDrawer ? undefined : userRef}>
          <button
            type="button"
            onClick={() => {
              setShowUserMenu((v) => !v);
              setShowQuotaPopover(false);
            }}
            className={`w-full h-9 rounded-lg hover:bg-slate-200/55 flex items-center transition-colors ${
              isCollapsed ? 'justify-center px-0' : 'px-2 gap-2.5'
            }`}
          >
            <div className="w-6 h-6 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {activeActorContext === 'org-b-admin' ? '管' : '张'}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 text-left flex-1">
                <div className="text-xs font-medium text-slate-800 truncate">
                  {activeActorContext === 'org-b-admin' ? '管理员视角' : 'VAMX 工作空间'}
                </div>
              </div>
            )}
          </button>

          {showUserMenu && (
            <div className="fixed md:absolute left-3 md:left-full bottom-14 md:bottom-0 md:ml-2 w-56 bg-white rounded-xl border border-slate-200 shadow-2xl py-1.5 z-50 text-xs">
              <button
                type="button"
                onClick={() => handleOpenAccount('profile')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <User className="w-3.5 h-3.5 text-slate-400" />
                {t.header.profileMenu}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('password')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                {t.header.passwordMenu}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('plan')}
                className="w-full px-3.5 py-2 text-left text-[#2563EB] font-medium hover:bg-[#EEF4FF]/60 flex items-center gap-2"
              >
                <Crown className="w-3.5 h-3.5" />
                {t.header.myPlanMenu}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('speechline')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Radio className="w-3.5 h-3.5 text-slate-400" />
                {t.header.speechLineMenu}
              </button>

              <div className="my-1.5 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  goSection('pricing');
                }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                {t.header.navPricing}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  goSection('referral');
                }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Gift className="w-3.5 h-3.5 text-slate-400" />
                {t.header.navReferral}
              </button>

              <div className="my-1.5 border-t border-slate-100" />
              <div className="px-3.5 py-1 text-[11px] font-medium text-slate-400">
                {t.header.uiLangLabel}
              </div>
              <div className="px-3 pb-1">
                <select
                  aria-label={t.header.uiLangLabel}
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as UiLocale)}
                  className="w-full h-8 px-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                >
                  {UI_LOCALE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="my-1.5 border-t border-slate-100" />
              <div className="px-3.5 py-1 text-[10px] font-medium text-slate-400">
                演示视角切换
              </div>
              {(
                [
                  { id: 'org-a-host', label: t.header.actorOrgA },
                  { id: 'org-b-admin', label: t.header.actorOrgB },
                  { id: 'guest', label: t.header.actorGuest },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setShowUserMenu(false);
                    setMobileOpen(false);
                    onChangeActorContext(opt.id);
                  }}
                  className={`w-full px-3.5 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 text-[11px] ${
                    activeActorContext === opt.id
                      ? 'text-[#2563EB] font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {activeActorContext === opt.id && <span className="text-[10px]">当前</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Unified Left App Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#F8FAFC] border-r border-slate-200/80 transition-all duration-200 sticky top-0 h-screen z-30 ${
          collapsed ? 'w-[60px]' : 'w-[224px]'
        }`}
      >
        {renderSidebarContent(collapsed, false)}
      </aside>

      {/* Mobile Compact App Header */}
      <header className="md:hidden sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-600 flex items-center justify-center"
            aria-label="打开菜单"
          >
            <Menu className="w-4 h-4" />
          </button>
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-5 w-auto object-contain select-none"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenQuickSearch}
            className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center"
            aria-label="搜索"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onQuickNewRecording}
            className="h-8 px-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            <Mic className="w-3.5 h-3.5" />
            记录
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-[248px] max-w-[82vw] h-full bg-[#F8FAFC] shadow-2xl border-r border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}
    </>
  );
};
