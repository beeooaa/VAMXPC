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
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
    <defs>
      <linearGradient id="silverTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F8FAFC" />
        <stop offset="50%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#CBD5E1" />
      </linearGradient>
      <linearGradient id="silverLeft" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#94A3B8" />
      </linearGradient>
      <linearGradient id="silverRight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
    </defs>
    <g filter="drop-shadow(0 8px 12px rgba(100,116,139,0.22))">
      <polygon points="32,8 52,20 32,32 12,20" fill="url(#silverTop)" />
      <polygon points="12,20 32,32 32,56 12,44" fill="url(#silverLeft)" />
      <polygon points="52,20 32,32 32,56 52,44" fill="url(#silverRight)" />
      <path
        d="M23 23 L32 41 L41 23"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.92"
      />
    </g>
  </svg>
);

const BlueDiamondEmblem: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
    <defs>
      <radialGradient id="blueGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.32" />
        <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="blueTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#93C5FD" />
        <stop offset="50%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="blueLeft" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="blueRight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#1E40AF" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="34" r="28" fill="url(#blueGlow)" />
    <g filter="drop-shadow(0 8px 14px rgba(37,99,235,0.34))">
      <polygon points="32,8 52,20 32,32 12,20" fill="url(#blueTop)" />
      <polygon points="12,20 32,32 32,56 12,44" fill="url(#blueLeft)" />
      <polygon points="52,20 32,32 32,56 52,44" fill="url(#blueRight)" />
      <path
        d="M23 23 L32 41 L41 23"
        fill="none"
        stroke="#EFF6FF"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  </svg>
);

const GoldHexEmblem: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
    <defs>
      <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.26" />
        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="goldFace" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="45%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="goldInner" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF3C7" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="34" r="26" fill="url(#goldGlow)" />
    <g filter="drop-shadow(0 8px 14px rgba(217,119,6,0.28))">
      <polygon points="32,7 53,19 53,45 32,57 11,45 11,19" fill="url(#goldFace)" />
      <polygon
        points="32,12 48,21.5 48,42.5 32,52 16,42.5 16,21.5"
        fill="none"
        stroke="#FEF3C7"
        strokeWidth="1.8"
        opacity="0.7"
      />
      <path
        d="M32 20 L35.2 28.8 L44 32 L35.2 35.2 L32 44 L28.8 35.2 L20 32 L28.8 28.8 Z"
        fill="url(#goldInner)"
      />
    </g>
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
          <section className="bg-white rounded-2xl border border-slate-200/75 p-7 sm:p-8 flex flex-col justify-between shadow-[0_12px_40px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_48px_rgba(15,23,42,0.09)] transition-shadow">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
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
          <section className="bg-white rounded-2xl border border-blue-200/90 p-7 sm:p-8 flex flex-col justify-between shadow-[0_14px_44px_rgba(37,99,235,0.1)] hover:shadow-[0_18px_52px_rgba(37,99,235,0.14)] transition-shadow">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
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
          <section className="bg-white rounded-2xl border border-slate-200/75 p-7 sm:p-8 flex flex-col justify-between shadow-[0_12px_40px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_48px_rgba(15,23,42,0.09)] transition-shadow">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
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
            <span>· Ask VAMX 与重复生成总结全开放（当前测试倍率：{m.askVamx}x）</span>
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
