import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Crown,
  Info,
  ShieldCheck,
  X,
} from 'lucide-react';
import pricingHeroBg from '../assets/images/pricing_hero_banner_1798531620341.jpg';
import { BillingConfig, BillingCycle, PlanTier, QuotaState } from '../types/vamx';
import {
  DEFAULT_BILLING_CONFIG,
  computeBucketSummary,
  formatPriceCny,
} from '../utils/billingEngine';
import { QuickRechargeModal } from './QuickRechargeModal';

export const MINUTE_PACKS = DEFAULT_BILLING_CONFIG.topupPacks.map((p) => ({
  minutes: p.minutes,
  price: formatPriceCny(p.priceCny),
  label: p.label,
}));

interface PricingViewProps {
  quota: QuotaState;
  billingConfig?: BillingConfig;
  onSelectPlan: (tier: PlanTier, billingCycle?: BillingCycle) => void;
  onBuyMinutesPack: (minutes: number, priceLabel: string) => void;
  onStartFree: () => void;
  onOpenMyPlan?: () => void;
}

const SilverDiamondEmblem: React.FC = () => (
  <svg
    viewBox="0 0 84 84"
    className="w-[96px] h-[96px] -my-2 -mr-1 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sCrownL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F1F5F9" />
        <stop offset="100%" stopColor="#CBD5E1" />
      </linearGradient>
      <linearGradient id="sCrownTL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#E2E8F0" />
      </linearGradient>
      <linearGradient id="sCrownTC" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#CBD5E1" />
      </linearGradient>
      <linearGradient id="sCrownTR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
      <linearGradient id="sCrownR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <linearGradient id="sPavL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#94A3B8" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <linearGradient id="sPavC" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <linearGradient id="sPavR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#64748B" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
      <linearGradient id="sMark" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#F1F5F9" />
      </linearGradient>
      <filter id="sMarkShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="1.5" stdDeviation="1.6" floodColor="#334155" floodOpacity="0.28" />
      </filter>
    </defs>
    {/* Soft ground shadow */}
    <ellipse cx="42" cy="74" rx="18" ry="3.2" fill="#64748B" opacity="0.16" />
    {/* Faceted platinum diamond */}
    <g strokeLinejoin="round">
      <polygon points="10,32 23,16 29,32" fill="url(#sCrownL)" />
      <polygon points="23,16 42,16 29,32" fill="url(#sCrownTL)" />
      <polygon points="42,16 55,32 29,32" fill="url(#sCrownTC)" />
      <polygon points="42,16 61,16 55,32" fill="url(#sCrownTR)" />
      <polygon points="61,16 74,32 55,32" fill="url(#sCrownR)" />
      <polygon points="10,32 29,32 42,67" fill="url(#sPavL)" />
      <polygon points="29,32 55,32 42,67" fill="url(#sPavC)" />
      <polygon points="55,32 74,32 42,67" fill="url(#sPavR)" />
      {/* Subtle crisp highlight edges */}
      <path
        d="M10,32 L23,16 L61,16 L74,32 L42,67 Z"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      <path
        d="M10,32 L74,32 M23,16 L29,32 L42,16 L55,32 L61,16 M29,32 L42,67 L55,32"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.32"
        strokeWidth="0.9"
      />
    </g>
    {/* Crisp brand V monogram */}
    <path
      d="M31.2 31.2 L42 52.8 L52.8 31.2"
      fill="none"
      stroke="url(#sMark)"
      strokeWidth="5.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      filter="url(#sMarkShadow)"
    />
  </svg>
);

const BlueDiamondEmblem: React.FC = () => (
  <svg
    viewBox="0 0 84 84"
    className="w-[96px] h-[96px] -my-2 -mr-1 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="bAura" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="bCrownL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#93C5FD" />
        <stop offset="100%" stopColor="#3B82F6" />
      </linearGradient>
      <linearGradient id="bCrownTL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#DBEAFE" />
        <stop offset="100%" stopColor="#60A5FA" />
      </linearGradient>
      <linearGradient id="bCrownTC" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#BFDBFE" />
        <stop offset="100%" stopColor="#3B82F6" />
      </linearGradient>
      <linearGradient id="bCrownTR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="bCrownR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="bPavL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#1E40AF" />
      </linearGradient>
      <linearGradient id="bPavC" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="bPavR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1D4ED8" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </linearGradient>
      <linearGradient id="bMark" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#DBEAFE" />
      </linearGradient>
      <filter id="bMarkShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="1.8" stdDeviation="2" floodColor="#1E3A8A" floodOpacity="0.42" />
      </filter>
    </defs>
    {/* Subtle cobalt glow + ground shadow */}
    <circle cx="42" cy="40" r="36" fill="url(#bAura)" />
    <ellipse cx="42" cy="74" rx="19" ry="3.4" fill="#2563EB" opacity="0.22" />
    {/* Faceted cobalt diamond aligned with #2563EB brand palette */}
    <g strokeLinejoin="round">
      <polygon points="10,32 23,16 29,32" fill="url(#bCrownL)" />
      <polygon points="23,16 42,16 29,32" fill="url(#bCrownTL)" />
      <polygon points="42,16 55,32 29,32" fill="url(#bCrownTC)" />
      <polygon points="42,16 61,16 55,32" fill="url(#bCrownTR)" />
      <polygon points="61,16 74,32 55,32" fill="url(#bCrownR)" />
      <polygon points="10,32 29,32 42,67" fill="url(#bPavL)" />
      <polygon points="29,32 55,32 42,67" fill="url(#bPavC)" />
      <polygon points="55,32 74,32 42,67" fill="url(#bPavR)" />
      <path
        d="M10,32 L23,16 L61,16 L74,32 L42,67 Z"
        fill="none"
        stroke="#EFF6FF"
        strokeOpacity="0.62"
        strokeWidth="1.2"
      />
      <path
        d="M10,32 L74,32 M23,16 L29,32 L42,16 L55,32 L61,16 M29,32 L42,67 L55,32"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.34"
        strokeWidth="0.9"
      />
    </g>
    {/* Crisp brand V monogram */}
    <path
      d="M31.2 31.2 L42 52.8 L52.8 31.2"
      fill="none"
      stroke="url(#bMark)"
      strokeWidth="5.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      filter="url(#bMarkShadow)"
    />
    {/* Refined subtle sparkle dot */}
    <path
      d="M66.5 11.5 L67.6 14.6 L70.7 15.7 L67.6 16.8 L66.5 19.9 L65.4 16.8 L62.3 15.7 L65.4 14.6 Z"
      fill="#3B82F6"
      opacity="0.82"
    />
  </svg>
);

const GoldHexEmblem: React.FC = () => (
  <svg
    viewBox="0 0 84 84"
    className="w-[96px] h-[96px] -my-2 -mr-1 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="gAura" cx="50%" cy="46%" r="46%">
        <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="gBevel" x1="12%" y1="6%" x2="88%" y2="94%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="48%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="gInner" x1="15%" y1="10%" x2="85%" y2="90%">
        <stop offset="0%" stopColor="#FCD34D" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id="gFacetTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="gBolt" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#FEF3C7" />
      </linearGradient>
      <filter id="gBoltShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="1.8" stdDeviation="1.8" floodColor="#92400E" floodOpacity="0.32" />
      </filter>
    </defs>
    {/* Subtle amber glow + ground shadow */}
    <circle cx="42" cy="40" r="35" fill="url(#gAura)" />
    <ellipse cx="42" cy="74" rx="18" ry="3.2" fill="#D97706" opacity="0.2" />
    {/* Sculpted amber-gold rounded hexagon */}
    <g strokeLinejoin="round">
      <path
        d="M39 12.6 C40.9 11.5 43.1 11.5 45 12.6 L65.5 24.4 C67.4 25.5 68.5 27.5 68.5 29.6 V52.4 C68.5 54.5 67.4 56.5 65.5 57.6 L45 69.4 C43.1 70.5 40.9 70.5 39 69.4 L18.5 57.6 C16.6 56.5 15.5 54.5 15.5 52.4 V29.6 C15.5 27.5 16.6 25.5 18.5 24.4 Z"
        fill="url(#gBevel)"
      />
      <path
        d="M40 18.6 C41.2 17.9 42.8 17.9 44 18.6 L60.2 28 C61.4 28.7 62.2 30 62.2 31.4 V50.6 C62.2 52 61.4 53.3 60.2 54 L44 63.4 C42.8 64.1 41.2 64.1 40 63.4 L23.8 54 C22.6 53.3 21.8 52 21.8 50.6 V31.4 C21.8 30 22.6 28.7 23.8 28 Z"
        fill="url(#gInner)"
        stroke="#FEF9C3"
        strokeOpacity="0.6"
        strokeWidth="1.2"
      />
      {/* Clean geometric top gloss */}
      <path
        d="M42 18.2 L61.6 29.5 L42 41 L22.4 29.5 Z"
        fill="url(#gFacetTop)"
      />
    </g>
    {/* Crisp sculpted energy bolt (AI service minutes) */}
    <path
      d="M44.6 25.8 L32.2 42.4 H40.8 L39.2 56.2 L52 39.2 H43.4 Z"
      fill="url(#gBolt)"
      stroke="#FFFFFF"
      strokeWidth="0.9"
      strokeLinejoin="round"
      filter="url(#gBoltShadow)"
    />
    {/* Refined subtle sparkle dot matching Pro diamond */}
    <path
      d="M66.5 11.5 L67.6 14.6 L70.7 15.7 L67.6 16.8 L66.5 19.9 L65.4 16.8 L62.3 15.7 L65.4 14.6 Z"
      fill="#F59E0B"
      opacity="0.82"
    />
  </svg>
);

export const PricingView: React.FC<PricingViewProps> = ({
  quota,
  billingConfig = DEFAULT_BILLING_CONFIG,
  onSelectPlan,
  onBuyMinutesPack,
  onStartFree,
  onOpenMyPlan,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [infoModal, setInfoModal] = useState<'minutes' | 'validity' | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    if (!infoModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [infoModal]);

  const summary = useMemo(
    () => computeBucketSummary(quota, billingConfig),
    [quota, billingConfig]
  );

  const currentTierTitle =
    quota.planTier === 'pro'
      ? quota.billingCycle === 'yearly'
        ? '专业年度版'
        : '专业月度版'
      : '免费版';

  const yearlySaving = Math.max(
    0,
    Math.round(billingConfig.proMonthlyPriceCny * 12 - billingConfig.proYearlyPriceCny)
  );
  const minPackPrice = Math.min(...billingConfig.topupPacks.map((p) => p.priceCny));
  const minPackMin = Math.min(...billingConfig.topupPacks.map((p) => p.minutes));
  const maxPackMin = Math.max(...billingConfig.topupPacks.map((p) => p.minutes));
  const bestPackUnitPerHour = Math.min(
    ...billingConfig.topupPacks.map((p) => (p.priceCny / Math.max(1, p.minutes)) * 60)
  );
  const proMonthlyPerHour =
    (billingConfig.proMonthlyPriceCny / Math.max(1, billingConfig.proMonthlyMin)) * 60;
  const proYearlyMonthlyAvg = billingConfig.proYearlyPriceCny / 12;
  const proYearlyPerHour =
    (billingConfig.proYearlyPriceCny / Math.max(1, billingConfig.proMonthlyMin * 12)) * 60;
  const m = billingConfig.multipliers;

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  return (
    <div className="min-h-full bg-[#F7F9FC] flex flex-col">
      {toastMsg && (
        <div
          role="status"
          className="fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 rounded-full bg-white border border-emerald-200/90 text-emerald-700 text-xs font-medium shadow-[0_12px_32px_rgba(15,23,42,0.12)]"
        >
          {toastMsg}
        </div>
      )}

      {/* Atmospheric Frosted-Glass Hero Band */}
      <div className="relative overflow-hidden shrink-0 pt-7 sm:pt-9 pb-24 sm:pb-28 px-6 bg-[linear-gradient(125deg,#F2F7FF_0%,#EEF4FF_42%,#F7F9FC_100%)]">
        {!heroImgFailed && (
          <img
            src={pricingHeroBg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-75"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/35 via-white/15 to-[#F7F9FC]"
        />

        <div className="relative max-w-2xl mx-auto text-center space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>全功能开放 · 仅按统一 AI 服务分钟与购买价格区分</span>
          </div>
          <h1 className="text-[26px] sm:text-[30px] font-bold text-[#0F172A] tracking-tight leading-tight">
            选择最合适的方案
          </h1>
          <p className="text-[13px] sm:text-sm text-slate-600 max-w-xl mx-auto leading-snug">
            免费版与付费会员均享有全部已上线功能；需要更多服务分钟时按需充值或订阅
          </p>
          <div className="pt-1 flex justify-center">
            {onOpenMyPlan ? (
              <button
                type="button"
                onClick={onOpenMyPlan}
                className="h-8 px-3.5 rounded-xl bg-white/90 hover:bg-white border border-slate-200/90 shadow-xs text-xs font-medium text-slate-700 hover:text-[#2563EB] inline-flex items-center gap-2 transition-colors tabular-nums"
              >
                <Crown className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>当前套餐：{currentTierTitle}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">
                  剩余{' '}
                  <strong className="font-mono font-semibold text-[#0F172A]">
                    {summary.totalAvailableMin.toLocaleString()}
                  </strong>{' '}
                  分钟
                </span>
              </button>
            ) : (
              <div className="h-8 px-3.5 rounded-xl bg-white/90 border border-slate-200/90 shadow-xs text-xs font-medium text-slate-700 inline-flex items-center gap-2 tabular-nums">
                <Crown className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>当前套餐：{currentTierTitle}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">
                  剩余{' '}
                  <strong className="font-mono font-semibold text-[#0F172A]">
                    {summary.totalAvailableMin.toLocaleString()}
                  </strong>{' '}
                  分钟
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Three Overlapping Pricing Cards */}
      <div className="relative z-10 flex-1 max-w-[1120px] w-full mx-auto px-6 -mt-20 pb-5 sm:pb-6 flex flex-col justify-between gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {/* Card 1: 免费版 */}
          <section className="group bg-white rounded-2xl border border-slate-200/75 p-5 sm:p-6 flex flex-col justify-between shadow-[0_12px_36px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_44px_rgba(15,23,42,0.09)] transition-shadow">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#0F172A] tracking-tight">免费版</h2>
                  <p className="text-xs text-slate-500 mt-1">基础使用免费 · 全功能开放</p>
                </div>
                <SilverDiamondEmblem />
              </div>

              <div className="pt-7 space-y-1.5 min-h-[88px]">
                <div className="flex items-baseline gap-1">
                  <span className="text-[32px] font-bold text-[#0F172A] tracking-tight tabular-nums leading-none">
                    ¥0
                  </span>
                  <span className="text-xs text-slate-500">/月</span>
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  自然月自动刷新 {billingConfig.freeMonthlyMin.toLocaleString()} 分钟
                </div>
              </div>

              <button
                type="button"
                onClick={onStartFree}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[13.5px] font-medium text-slate-800 transition-colors"
              >
                免费开始使用
              </button>

              <ul className="space-y-2 text-[12.5px] text-slate-700 pt-0.5">
                {[
                  `每月 ${billingConfig.freeMonthlyMin.toLocaleString()} AI 服务分钟（自然月刷新）`,
                  '开放转写、总结、导图、10,000+模板、Ask VAMX',
                  '开放实时文字/语音翻译与会议同声传译',
                  '未用月度额度不结转，可直接购买充值包',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Card 2: 专业版 */}
          <section className="group bg-white rounded-2xl border border-blue-200/90 p-5 sm:p-6 flex flex-col justify-between shadow-[0_14px_40px_rgba(37,99,235,0.1)] hover:shadow-[0_18px_48px_rgba(37,99,235,0.14)] transition-shadow">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#0F172A] tracking-tight">专业版</h2>
                  <p className="text-xs text-slate-500 mt-1">高频使用订阅 · 更低分钟单价</p>
                </div>
                <BlueDiamondEmblem />
              </div>

              <div className="space-y-1.5 min-h-[88px]">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`h-6 px-3 rounded-md text-xs font-medium transition-all ${
                      billingCycle === 'monthly'
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    月付
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`h-6 px-3 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                      billingCycle === 'yearly'
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    年付 · 省 ¥{yearlySaving}
                  </button>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-[32px] font-bold text-[#2563EB] tracking-tight tabular-nums leading-none">
                    {billingCycle === 'monthly'
                      ? formatPriceCny(billingConfig.proMonthlyPriceCny)
                      : formatPriceCny(billingConfig.proYearlyPriceCny)}
                  </span>
                  <span className="text-xs text-slate-500">
                    {billingCycle === 'monthly' ? '/月' : '/年'}
                  </span>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {billingCycle === 'monthly'
                    ? `约 ¥${proMonthlyPerHour.toFixed(2)} / 小时转写`
                    : `折合 ¥${proYearlyMonthlyAvg.toFixed(1)}/月 · 约 ¥${proYearlyPerHour.toFixed(2)} / 小时转写`}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectPlan('pro', billingCycle);
                  notify(
                    billingCycle === 'yearly'
                      ? `专业年度版已生效：每月 ${billingConfig.proMonthlyMin.toLocaleString()} 分钟（全年 ${(billingConfig.proMonthlyMin * 12).toLocaleString()} 分钟按月发放），不清除已有充值余额`
                      : `专业月度版已生效：每月 ${billingConfig.proMonthlyMin.toLocaleString()} 分钟，立即生效且不清除已有充值余额`
                  );
                }}
                className="w-full h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[13.5px] font-semibold text-white shadow-sm shadow-blue-600/20 transition-colors"
              >
                {quota.planTier === 'pro' ? '续订 / 切换周期' : '开通专业版'}
              </button>

              <ul className="space-y-2 text-[12.5px] text-slate-700 pt-0.5">
                {[
                  `每月 ${billingConfig.proMonthlyMin.toLocaleString()} AI 服务分钟（${billingCycle === 'yearly' ? `全年 ${(billingConfig.proMonthlyMin * 12).toLocaleString()} 分钟按月发放` : '订阅周期刷新'}）`,
                  '与免费版共享全部已上线功能，不设权限锁',
                  '月度总额度不叠加免费额度，未用不结转',
                  '购买立即生效，不清除已有充值与奖励余额',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Card 3: 分钟充值 */}
          <section className="group bg-white rounded-2xl border border-slate-200/75 p-5 sm:p-6 flex flex-col justify-between shadow-[0_12px_36px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_44px_rgba(15,23,42,0.09)] transition-shadow">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#0F172A] tracking-tight">分钟充值</h2>
                  <p className="text-xs text-slate-500 mt-1">无需开通会员 · 按需购买</p>
                </div>
                <GoldHexEmblem />
              </div>

              <div className="pt-7 space-y-1.5 min-h-[88px]">
                <div className="flex items-baseline gap-1">
                  <span className="text-[32px] font-bold text-[#0F172A] tracking-tight tabular-nums leading-none">
                    {formatPriceCny(minPackPrice)}
                  </span>
                  <span className="text-xs text-slate-500">起/次</span>
                </div>
                <div className="text-xs text-amber-700/90 tabular-nums">
                  大包低至 ¥{bestPackUnitPerHour.toFixed(2)} / 小时转写
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowTopupModal(true)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[13.5px] font-medium text-slate-800 transition-colors"
              >
                选择充值包
              </button>

              <ul className="space-y-2 text-[12.5px] text-slate-700 pt-0.5">
                {[
                  `${minPackMin.toLocaleString()} 至 ${maxPackMin.toLocaleString()} 分钟多档可选，所有用户直购`,
                  `到账起 ${billingConfig.topupValidityMonths} 个月有效，支持多次累计`,
                  '不受会员到期影响，最早到期额度优先扣减',
                  '失败不扣费，系统自动重试不重复扣费',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* Bottom Compact Explanation Entries */}
        <div className="pt-1 flex flex-col items-center gap-1.5 shrink-0">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs">
            <button
              type="button"
              onClick={() => setInfoModal('minutes')}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#2563EB] font-medium transition-colors"
            >
              <Info className="w-3.5 h-3.5 text-slate-400" />
              <span>AI服务分钟说明</span>
            </button>
            <span className="text-slate-300 hidden sm:inline">·</span>
            <button
              type="button"
              onClick={() => setInfoModal('validity')}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#2563EB] font-medium transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>额度及有效期说明</span>
            </button>
          </div>
          <p className="text-center text-[11.5px] text-slate-400">{billingConfig.note}</p>
        </div>
      </div>

      {/* Info Explanation Modal */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pricing-info-modal-title"
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_rgba(15,23,42,0.16)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {infoModal === 'minutes' ? (
                  <Info className="w-4 h-4 text-[#2563EB]" />
                ) : (
                  <Clock className="w-4 h-4 text-[#2563EB]" />
                )}
                <h2
                  id="pricing-info-modal-title"
                  className="text-sm font-bold text-[#0F172A]"
                >
                  {infoModal === 'minutes' ? 'AI服务分钟说明' : '额度及有效期说明'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 inline-flex items-center justify-center transition-colors"
                aria-label="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-600 leading-relaxed">
              {infoModal === 'minutes' ? (
                <>
                  <p className="text-slate-500">
                    VAMX 实行全功能开放模式，所有计费能力共用一个 AI 服务分钟账户，不同功能的扣费倍率如下：
                  </p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
                    {[
                      {
                        label: 'AI 语音转写',
                        note: '含首次 AI 总结与思维导图',
                        rate: `${m.transcription}x`,
                      },
                      {
                        label: '实时文字翻译',
                        note: `每运行 1 分钟扣 ${m.realtimeText} 分钟`,
                        rate: `${m.realtimeText}x`,
                      },
                      {
                        label: '实时语音翻译',
                        note: '含实时语音合成播报',
                        rate: `${m.realtimeVoice}x`,
                      },
                      {
                        label: '会议同声传译',
                        note: '按实际开启时长计费，不按人数/语言数叠加',
                        rate: `${m.interpretation}x`,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="px-4 py-3 flex items-center justify-between gap-4 bg-white"
                      >
                        <div>
                          <div className="font-semibold text-[#0F172A]">{item.label}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{item.note}</div>
                        </div>
                        <span className="font-mono font-bold text-[#2563EB] tabular-nums shrink-0">
                          {item.rate} / 分钟
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5 text-[11px] text-slate-500 pt-1">
                    <p>· 模板选择、自定义模板、历史查看/编辑/复制/导出免费</p>
                    <p>· 切换同传语言不额外扣费，暂停或结束即停止计时</p>
                    <p>· Ask VAMX 与重复生成总结全开放，不额外扣减服务分钟</p>
                    <p>· 任务失败不扣费，系统自动重试不会重复计费</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
                    {[
                      {
                        title: '免费版月度额度',
                        desc: `每月自动刷新 ${billingConfig.freeMonthlyMin.toLocaleString()} 分钟，当月自然月内有效，未用完部分不结转至下月。`,
                      },
                      {
                        title: '专业版月度额度',
                        desc: `每月发放 ${billingConfig.proMonthlyMin.toLocaleString()} 分钟（年付按月发放），不与免费额度叠加，当期订阅月内有效，未用不结转。`,
                      },
                      {
                        title: '分钟充值包',
                        desc: `到账起 ${billingConfig.topupValidityMonths} 个月有效，支持多次购买累加；不受会员到期影响，会员恢复免费版后仍可继续使用。`,
                      },
                      {
                        title: '邀请奖励额度',
                        desc: '通过专属邀请活动获得的奖励分钟永久有效，与充值包及会员额度相互独立保留。',
                      },
                    ].map((row) => (
                      <div key={row.title} className="px-4 py-3 bg-white space-y-1">
                        <div className="font-semibold text-[#0F172A]">{row.title}</div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">{row.desc}</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5 text-[11px] text-slate-500 pt-1">
                    <p>· 扣减优先级：优先消耗最早到期的额度包，永久奖励额度最后使用</p>
                    <p>· 订阅专业版立即生效，不会清除您已有的充值包与邀请奖励余额</p>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickRechargeModal
        isOpen={showTopupModal}
        config={billingConfig}
        onClose={() => setShowTopupModal(false)}
        onBuyPack={(mins, price) => {
          onBuyMinutesPack(mins, price);
          notify(
            `已充值 +${mins.toLocaleString()} 分钟（${price}），到账起 ${billingConfig.topupValidityMonths} 个月有效`
          );
        }}
      />
    </div>
  );
};
