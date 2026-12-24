import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  KeyRound,
  Languages,
  Plus,
  Radio,
  User,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { UI_LOCALE_OPTIONS, UiLocale } from '../i18n/translations';
import { OrgId, QuotaState, TopSection } from '../types/vamx';
import { AccountSubTab } from './AccountPlanView';

interface VamxHeaderProps {
  activeSection: TopSection;
  onSelectSection: (section: TopSection) => void;
  onOpenAccountTab?: (tab: AccountSubTab) => void;
  onResetWorkbenchTab?: () => void;
  onOpenCreateRoom: () => void;
  activeActorContext: 'org-a-host' | 'org-b-admin' | 'guest';
  onChangeActorContext: (ctx: 'org-a-host' | 'org-b-admin' | 'guest') => void;
  currentOrgId: OrgId;
  quota: QuotaState;
}

export const VamxHeader: React.FC<VamxHeaderProps> = ({
  activeSection,
  onSelectSection,
  onOpenAccountTab,
  onResetWorkbenchTab,
  onOpenCreateRoom,
  activeActorContext,
  onChangeActorContext,
  quota,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [showQuotaPopover, setShowQuotaPopover] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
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

  const monthlyRemaining = Math.max(0, quota.monthlyTotalMin - quota.monthlyUsedMin);
  const totalAvailableMin = monthlyRemaining + quota.permanentBonusMin;

  const navAiNotesLabel =
    locale === 'en' ? 'AI Notes' : locale === 'vi' ? 'Ghi chú AI' : 'AI会议笔记';

  const navItems: Array<{ id: TopSection; label: string }> = [
    { id: 'ai-notes', label: navAiNotesLabel },
    { id: 'realtime-translate', label: t.header.navRealtimeTranslate },
    { id: 'workbench', label: t.header.navWorkbench },
    { id: 'media-assistant', label: t.header.navMediaAssistant },
    { id: 'pricing', label: t.header.navPricing },
    { id: 'referral', label: t.header.navReferral },
  ];

  const handleOpenAccount = (tab: AccountSubTab) => {
    setShowQuotaPopover(false);
    setShowUserMenu(false);
    onSelectSection('account');
    onOpenAccountTab?.(tab);
  };

  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 xl:px-7 flex items-center justify-between gap-4">
      {/* Zone 1: Brand + Primary Nav */}
      <div className="flex items-center gap-6 min-w-0">
        <button
          type="button"
          onClick={() => {
            onSelectSection('workbench');
            onResetWorkbenchTab?.();
          }}
          className="flex items-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md py-1"
          aria-label="VAMX"
        >
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-7 w-auto object-contain select-none"
          />
        </button>

        {activeActorContext !== 'guest' && (
          <nav className="hidden md:flex items-center gap-5 h-14">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    if (item.id === 'workbench') onResetWorkbenchTab?.();
                  }}
                  className={`relative h-full px-0.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none ${
                    isActive ? 'text-[#2563EB]' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Zone 2: Language, Minute Balance, Avatar, Create CTA */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative hidden sm:flex items-center">
          <Languages className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
          <select
            aria-label={t.header.uiLangLabel}
            value={locale}
            onChange={(e) => setLocale(e.target.value as UiLocale)}
            className="h-9 pl-8 pr-2 text-xs font-medium text-slate-600 bg-transparent hover:bg-slate-50 border border-slate-200/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {UI_LOCALE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {activeActorContext === 'guest' && (
          <button
            type="button"
            onClick={() => onChangeActorContext('org-a-host')}
            className="h-9 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100/80 rounded-lg whitespace-nowrap shrink-0 transition-colors"
          >
            返回主持人工作台
          </button>
        )}

        {/* Transcription Minutes Balance Badge + Breakdown Popover */}
        {activeActorContext === 'org-a-host' && (
          <div className="relative" ref={quotaRef}>
            <button
              type="button"
              onClick={() => {
                setShowQuotaPopover((v) => !v);
                setShowUserMenu(false);
              }}
              className="h-9 px-3 rounded-lg bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors tabular-nums"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t.header.minutesRemainingPrefix} {totalAvailableMin.toLocaleString()}{' '}
                {t.header.minutesUnit}
              </span>
            </button>

            {showQuotaPopover && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-slate-200 shadow-xl p-4 space-y-3 z-40">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {quota.planTier === 'pro' ? t.platform.planProTitle : t.platform.planFreeTitle}
                  </span>
                  <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                    {totalAvailableMin} {t.header.minutesUnit}
                  </span>
                </div>

                <div className="space-y-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200/70">
                  <div className="flex items-center justify-between tabular-nums">
                    <span className="text-slate-600">{t.header.monthlyQuotaLabel}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {monthlyRemaining} / {quota.monthlyTotalMin} {t.header.minutesUnit}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {t.header.resetOnLabel}: {quota.monthlyResetDate}
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between tabular-nums">
                    <span className="text-slate-600">{t.header.permanentQuotaLabel}</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {quota.permanentBonusMin} {t.header.minutesUnit}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{t.header.neverExpires}</div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAccount('plan')}
                    className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    {t.header.myPlanMenu}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuotaPopover(false);
                      onSelectSection('pricing');
                    }}
                    className="h-8 px-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    {t.header.buyMinutesBtn}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Profile / Account Menu */}
        {activeActorContext !== 'guest' && (
          <div className="relative" ref={userRef}>
            <button
              type="button"
              onClick={() => {
                setShowUserMenu((v) => !v);
                setShowQuotaPopover(false);
              }}
              className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center hover:bg-slate-800 transition-colors shrink-0"
              aria-label={t.header.myPlanMenu}
            >
              {activeActorContext === 'org-b-admin' ? '管' : '张'}
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 text-xs">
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
                <div className="px-3.5 py-1 text-[11px] font-medium text-slate-400">
                  体验视角切换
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
                      onChangeActorContext(opt.id);
                    }}
                    className={`w-full px-3.5 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 ${
                      activeActorContext === opt.id
                        ? 'text-[#2563EB] font-semibold'
                        : 'text-slate-600'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {activeActorContext === opt.id && <span className="text-[10px]">当前</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Global Create Room CTA */}
        {activeActorContext === 'org-a-host' && (
          <button
            type="button"
            onClick={onOpenCreateRoom}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.header.createRoom}</span>
          </button>
        )}
      </div>
    </header>
  );
};
