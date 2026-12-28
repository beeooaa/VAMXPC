import React, { useState } from 'react';
import { Check, Crown, ShieldCheck } from 'lucide-react';
import { BillingConfig, BillingCycle, PlanTier, QuotaState } from '../types/vamx';
import { DEFAULT_BILLING_CONFIG, formatPriceCny } from '../utils/billingEngine';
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
    className="w-[76px] h-[76px] shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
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
    className="w-[76px] h-[76px] shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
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
    className="w-[76px] h-[76px] shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5"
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const yearlySaving = Math.max(
    0,
    Math.round(billingConfig.proMonthlyPriceCny * 12 - billingConfig.proYearlyPriceCny)
  );
  const minPackPrice = Math.min(...billingConfig.topupPacks.map((p) => p.priceCny));
  const minPackMin = Math.min(...billingConfig.topupPacks.map((p) => p.minutes));
  const maxPackMin = Math.max(...billingConfig.topupPacks.map((p) => p.minutes));
  const m = billingConfig.multipliers;

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col">
      {/* Soft Pastel Diagonal Light-Streak Hero Band */}
      <div className="relative overflow-hidden pt-16 pb-40 px-6 bg-[linear-gradient(115deg,#F2F9F6_0%,#EEF4FF_36%,#F6F5FF_62%,#EAF2FF_100%)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-[10%] w-[520px] h-[260px] -rotate-[12deg] bg-white/55 blur-3xl rounded-full"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 right-[12%] w-[480px] h-[240px] rotate-[10deg] bg-[#DCEAFE]/60 blur-3xl rounded-full"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[720px] h-[160px] bg-gradient-to-t from-[#F7F9FC] to-transparent"
        />

        <div className="relative max-w-2xl mx-auto text-center space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-blue-200/70 text-[11px] font-medium text-[#2563EB]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>全功能开放 · 仅按统一 AI 服务分钟与购买价格区分</span>
          </div>
          <h1 className="text-[28px] sm:text-[34px] font-bold text-[#0F172A] tracking-tight leading-tight">
            选择最合适的方案
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-500">
            免费版与付费会员均享有全部已上线功能；需要更多服务分钟时按需充值或订阅
          </p>
          {onOpenMyPlan && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenMyPlan}
                className="h-9 px-4 rounded-full bg-white/85 hover:bg-white border border-slate-200/90 shadow-2xs text-xs font-medium text-slate-700 hover:text-[#2563EB] inline-flex items-center gap-1.5 transition-colors"
              >
                <Crown className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>我的套餐 · 查看余额、等效时长与明细</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Three Overlapping Pricing Cards */}
      <div className="relative z-10 max-w-[1140px] w-full mx-auto px-6 -mt-28 pb-16 space-y-8">
        {toastMsg && (
          <div className="max-w-lg mx-auto px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium text-center shadow-xs">
            {toastMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {/* Card 1: 免费版 */}
          <section className="group bg-white rounded-2xl border border-slate-200/75 p-7 sm:p-8 flex flex-col justify-between shadow-[0_12px_40px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_48px_rgba(15,23,42,0.09)] transition-shadow">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-bold text-[#0F172A] tracking-tight">免费版</h2>
                  <p className="text-xs text-slate-500 mt-1.5">基础使用免费 · 全功能开放</p>
                </div>
                <SilverDiamondEmblem />
              </div>

              <div className="pt-9 flex items-baseline gap-1 min-h-[76px]">
                <span className="text-[36px] font-bold text-[#2563EB] tracking-tight tabular-nums leading-none">
                  ¥0
                </span>
                <span className="text-sm text-slate-500">/月</span>
              </div>

              <button
                type="button"
                onClick={onStartFree}
                className="w-full h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 transition-colors"
              >
                免费开始使用
              </button>

              <ul className="space-y-3 text-[13px] text-slate-700 pt-1">
                {[
                  `每月 ${billingConfig.freeMonthlyMin.toLocaleString()} AI 服务分钟（自然月刷新）`,
                  '开放转写、总结、导图、10,000+模板、Ask VAMX',
                  '开放实时文字/语音翻译与会议同声传译',
                  '未用月度额度不结转，可直接购买充值包',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Card 2: 专业版 */}
          <section className="group bg-white rounded-2xl border border-blue-200/90 p-7 sm:p-8 flex flex-col justify-between shadow-[0_14px_44px_rgba(37,99,235,0.1)] hover:shadow-[0_18px_52px_rgba(37,99,235,0.14)] transition-shadow">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-bold text-[#0F172A] tracking-tight">专业版</h2>
                  <p className="text-xs text-slate-500 mt-1.5">高频使用订阅 · 更低分钟单价</p>
                </div>
                <BlueDiamondEmblem />
              </div>

              <div className="space-y-3 min-h-[76px]">
                <div className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`h-7 px-3.5 rounded-full text-xs font-medium transition-all ${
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
                    className={`h-7 px-3.5 rounded-full text-xs font-medium transition-all whitespace-nowrap ${
                      billingCycle === 'yearly'
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    年付 · 省 ¥{yearlySaving}
                  </button>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-[36px] font-bold text-[#2563EB] tracking-tight tabular-nums leading-none">
                    {billingCycle === 'monthly'
                      ? formatPriceCny(billingConfig.proMonthlyPriceCny)
                      : formatPriceCny(billingConfig.proYearlyPriceCny)}
                  </span>
                  <span className="text-sm text-slate-500">
                    {billingCycle === 'monthly' ? '/月' : '/年'}
                  </span>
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
                className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition-colors"
              >
                {quota.planTier === 'pro' ? '续订 / 切换周期' : '开通专业版'}
              </button>

              <ul className="space-y-3 text-[13px] text-slate-700 pt-1">
                {[
                  `每月 ${billingConfig.proMonthlyMin.toLocaleString()} AI 服务分钟（${billingCycle === 'yearly' ? `全年 ${(billingConfig.proMonthlyMin * 12).toLocaleString()} 分钟按月发放` : '订阅周期刷新'}）`,
                  '与免费版共享全部已上线功能，不设权限锁',
                  '月度总额度不叠加免费额度，未用不结转',
                  '购买立即生效，不清除已有充值与奖励余额',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Card 3: 分钟充值 */}
          <section className="group bg-white rounded-2xl border border-slate-200/75 p-7 sm:p-8 flex flex-col justify-between shadow-[0_12px_40px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_48px_rgba(15,23,42,0.09)] transition-shadow">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-bold text-[#0F172A] tracking-tight">分钟充值</h2>
                  <p className="text-xs text-slate-500 mt-1.5">无需开通会员 · 按需购买</p>
                </div>
                <GoldHexEmblem />
              </div>

              <div className="pt-9 flex items-baseline gap-1 min-h-[76px]">
                <span className="text-[36px] font-bold text-[#2563EB] tracking-tight tabular-nums leading-none">
                  {formatPriceCny(minPackPrice)}
                </span>
                <span className="text-sm text-slate-500">起/次</span>
              </div>

              <button
                type="button"
                onClick={() => setShowTopupModal(true)}
                className="w-full h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 transition-colors"
              >
                选择充值包
              </button>

              <ul className="space-y-3 text-[13px] text-slate-700 pt-1">
                {[
                  `${minPackMin.toLocaleString()} 至 ${maxPackMin.toLocaleString()} 分钟多档可选，所有用户直购`,
                  `到账起 ${billingConfig.topupValidityMonths} 个月有效，支持多次累计`,
                  '不受会员到期影响，最早到期额度优先扣减',
                  '失败不扣费，系统自动重试不重复扣费',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-snug">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* Unified AI Service Minute Billing Rules Table (driven by BillingConfig!) */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">统一 AI 服务分钟扣费规则</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                所有计费功能共用一个 AI 服务分钟账户，优先消耗最早到期额度，永久额度最后使用
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-200/70">
              配置版本 {billingConfig.version}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/70 space-y-1">
              <div className="text-slate-500">AI 语音转写</div>
              <div className="text-base font-bold text-[#0F172A] tabular-nums">{m.transcription}x 扣费</div>
              <div className="text-[11px] text-slate-400">含首次 AI 总结与思维导图</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/70 space-y-1">
              <div className="text-slate-500">实时文字翻译</div>
              <div className="text-base font-bold text-[#0F172A] tabular-nums">{m.realtimeText}x 扣费</div>
              <div className="text-[11px] text-slate-400">每运行 1 分钟扣 {m.realtimeText} 分钟</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/70 space-y-1">
              <div className="text-slate-500">实时语音翻译</div>
              <div className="text-base font-bold text-[#0F172A] tabular-nums">{m.realtimeVoice}x 扣费</div>
              <div className="text-[11px] text-slate-400">含实时语音合成播报</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#EEF4FF]/60 border border-blue-200/70 space-y-1">
              <div className="text-[#2563EB] font-medium">会议同声传译</div>
              <div className="text-base font-bold text-[#2563EB] tabular-nums">{m.interpretation}x / 分钟</div>
              <div className="text-[11px] text-slate-500">按实际开启时长计费，不按人数/语言数叠加</div>
            </div>
          </div>

          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1">
            <span>· 模板选择、自定义模板、历史查看/编辑/复制/导出免费</span>
            <span>· 切换同传语言不额外扣费，暂停或结束即停</span>
            <span>· Ask VAMX 与重复生成总结全开放（不额外扣时长）</span>
          </div>
        </section>

        <p className="text-center text-xs text-slate-400">{billingConfig.note}</p>
      </div>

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
