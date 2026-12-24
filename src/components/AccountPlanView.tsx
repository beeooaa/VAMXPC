import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  FlaskConical,
  KeyRound,
  Radio,
  RotateCcw,
  Save,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { SPEECH_LINES } from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import {
  BillingConfig,
  QuotaState,
  QuotaTransaction,
  TestPersonaKey,
} from '../types/vamx';
import {
  DEFAULT_BILLING_CONFIG,
  computeBucketSummary,
  computeEquivalentDurations,
  formatPriceCny,
} from '../utils/billingEngine';

export type AccountSubTab = 'profile' | 'password' | 'plan' | 'speechline' | 'config';

interface AccountPlanViewProps {
  quota: QuotaState;
  billingConfig?: BillingConfig;
  initialTab?: AccountSubTab;
  defaultSpeechLineId: string;
  onChangeDefaultSpeechLine: (lineId: string) => void;
  onGoToPricing: () => void;
  onBuyMinutesPack?: (minutes: number, priceLabel: string) => void;
  onSaveBillingConfig?: (next: BillingConfig) => Promise<void> | void;
  onSwitchTestPersona?: (persona: TestPersonaKey) => void;
  onSimulateExpire?: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  free: '免费月度',
  membership: '会员月度',
  topup: '充值包',
  referral: '邀请奖励',
  legacy: '历史迁移',
};

const PERSONA_OPTIONS: Array<{ key: TestPersonaKey; label: string }> = [
  { key: 'free', label: '免费用户' },
  { key: 'pro-monthly', label: '月度会员' },
  { key: 'pro-yearly', label: '年度会员' },
  { key: 'topup-only', label: '仅充值用户' },
  { key: 'expired', label: '会员到期' },
  { key: 'exhausted', label: '余额耗尽' },
];

export const AccountPlanView: React.FC<AccountPlanViewProps> = ({
  quota,
  billingConfig = DEFAULT_BILLING_CONFIG,
  initialTab = 'plan',
  defaultSpeechLineId,
  onChangeDefaultSpeechLine,
  onGoToPricing,
  onBuyMinutesPack,
  onSaveBillingConfig,
  onSwitchTestPersona,
  onSimulateExpire,
}) => {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<AccountSubTab>(initialTab);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [selectedPackMin, setSelectedPackMin] = useState<number>(
    billingConfig.topupPacks[2]?.minutes || 1200
  );
  const [ledgerPageSize, setLedgerPageSize] = useState<number>(10);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | QuotaTransaction['type']>('all');
  const [rechargeToast, setRechargeToast] = useState<string | null>(null);

  // Admin billing config draft state
  const [configDraft, setConfigDraft] = useState<BillingConfig>(billingConfig);
  const [configSaving, setConfigSaving] = useState(false);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setConfigDraft(billingConfig);
  }, [billingConfig]);

  const summary = useMemo(
    () => computeBucketSummary(quota, billingConfig),
    [quota, billingConfig]
  );
  const equiv = useMemo(
    () => computeEquivalentDurations(summary.totalAvailableMin, billingConfig),
    [summary.totalAvailableMin, billingConfig]
  );

  const monthlyPct =
    summary.monthlyTotalMin > 0
      ? Math.min(100, Math.round((summary.monthlyRemainingMin / summary.monthlyTotalMin) * 100))
      : 0;

  const selectedPack =
    billingConfig.topupPacks.find((p) => p.minutes === selectedPackMin) ||
    billingConfig.topupPacks[0];

  const filteredLedger = quota.ledger.filter((tx) =>
    ledgerFilter === 'all' ? true : tx.type === ledgerFilter
  );
  const visibleLedger = filteredLedger.slice(0, ledgerPageSize);

  const navItems: Array<{ id: AccountSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'plan', label: '我的套餐', icon: <Crown className="w-4 h-4" /> },
    { id: 'config', label: '计费后台配置', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'speechline', label: t.header.speechLineMenu, icon: <Radio className="w-4 h-4" /> },
    { id: 'profile', label: t.header.profileMenu, icon: <User className="w-4 h-4" /> },
    { id: 'password', label: t.header.passwordMenu, icon: <KeyRound className="w-4 h-4" /> },
  ];

  const handleScrollToRecharge = () => {
    const el = document.getElementById('vamx-minute-recharge');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else onGoToPricing();
  };

  const flashNotice = (msg: string) => {
    setRechargeToast(msg);
    window.setTimeout(() => setRechargeToast((p) => (p === msg ? null : p)), 3000);
  };

  const handleSaveConfig = async () => {
    setConfigSaving(true);
    try {
      await onSaveBillingConfig?.(configDraft);
      flashNotice('后台计费配置已保存并全端生效（无需修改代码）');
    } finally {
      setConfigSaving(false);
    }
  };

  const tierTitle =
    quota.planTier === 'pro'
      ? quota.billingCycle === 'yearly'
        ? '专业年度版'
        : '专业月度版'
      : '免费版';

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col lg:flex-row">
      {/* Left Settings Sidebar */}
      <aside className="w-full lg:w-[220px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 p-4 space-y-1">
        {navItems.map((item) => {
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                active
                  ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Main Panel */}
      <main className="flex-1 px-6 lg:px-10 py-10 max-w-[960px] mx-auto w-full space-y-6">
        {rechargeToast && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium text-center">
            {rechargeToast}
          </div>
        )}

        {subTab === 'plan' && (
          <>
            <div className="space-y-2">
              <div className="text-center space-y-1">
                <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">我的套餐</h1>
                <p className="text-xs text-slate-500">
                  {tierTitle}（每月 {summary.monthlyTotalMin.toLocaleString()} AI 服务分钟）· 全功能已开放
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-400">
                  优先扣减最早到期额度，永久额度最后使用
                </span>
                <button
                  type="button"
                  onClick={onGoToPricing}
                  className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline underline-offset-4 transition-colors"
                >
                  查看套餐定价 →
                </button>
              </div>
            </div>

            {/* Active Plan Summary + Equivalent Usable Duration */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-lg font-bold text-[#0F172A]">{tierTitle}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {quota.planTier === 'pro'
                      ? `订阅期内按月发放 ${billingConfig.proMonthlyMin.toLocaleString()} 分钟，不清除已有充值余额`
                      : `自然月刷新 ${billingConfig.freeMonthlyMin.toLocaleString()} 分钟，所有功能均开放使用`}
                  </div>
                </div>
                <span className="w-11 h-11 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5" />
                </span>
              </div>

              {/* Total Available + Equivalent Service Durations */}
              <div className="rounded-xl bg-[#EEF4FF]/55 border border-blue-200/70 p-4 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">当前统一 AI 服务分钟余额</span>
                  <span className="text-2xl font-bold font-mono text-[#2563EB] tabular-nums">
                    {summary.totalAvailableMin.toLocaleString()} 分钟
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-white rounded-lg border border-blue-100 p-2.5">
                    <div className="text-[11px] text-slate-400">可转写时长 ({billingConfig.multipliers.transcription}x)</div>
                    <div className="font-mono font-bold text-[#0F172A] mt-0.5 tabular-nums">
                      ≈ {equiv.transcriptionMin.toLocaleString()} 分
                    </div>
                  </div>
                  <div className="bg-white rounded-lg border border-blue-100 p-2.5">
                    <div className="text-[11px] text-slate-400">实时文字翻译 ({billingConfig.multipliers.realtimeText}x)</div>
                    <div className="font-mono font-bold text-[#0F172A] mt-0.5 tabular-nums">
                      ≈ {equiv.realtimeTextMin.toLocaleString()} 分
                    </div>
                  </div>
                  <div className="bg-white rounded-lg border border-blue-100 p-2.5">
                    <div className="text-[11px] text-slate-400">实时语音翻译 ({billingConfig.multipliers.realtimeVoice}x)</div>
                    <div className="font-mono font-bold text-[#0F172A] mt-0.5 tabular-nums">
                      ≈ {equiv.realtimeVoiceMin.toLocaleString()} 分
                    </div>
                  </div>
                  <div className="bg-white rounded-lg border border-blue-100 p-2.5">
                    <div className="text-[11px] text-slate-400">会议同声传译 ({billingConfig.multipliers.interpretation}x)</div>
                    <div className="font-mono font-bold text-[#2563EB] mt-0.5 tabular-nums">
                      ≈ {equiv.interpretationMin.toLocaleString()} 分
                    </div>
                  </div>
                </div>
              </div>

              {/* Dual Quota Breakdown */}
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/75 p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">本月套餐额度</span>
                    <span className="tabular-nums font-mono font-semibold text-[#0F172A]">
                      <span className="text-[#2563EB]">{summary.monthlyRemainingMin.toLocaleString()}</span> /{' '}
                      {summary.monthlyTotalMin.toLocaleString()} 分钟
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200/90 overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] rounded-full transition-all"
                      style={{ width: `${monthlyPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                    <span>未用完部分不结转</span>
                    <span>下次刷新: {quota.monthlyResetDate}</span>
                  </div>
                </div>

                {/* Extra Minutes Breakdown */}
                <div className="pt-3.5 border-t border-slate-200/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-700">额外分钟余额</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        充值包有效期 {billingConfig.topupValidityMonths} 个月，不受会员到期影响
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-base font-bold font-mono text-emerald-700 tabular-nums">
                        {summary.extraRemainingMin.toLocaleString()} 分钟
                      </span>
                      <button
                        type="button"
                        onClick={handleScrollToRecharge}
                        className="h-8 px-3.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                      >
                        购买时长包
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="h-9 px-3.5 rounded-lg bg-white border border-slate-200/75 flex items-center justify-between text-xs">
                      <span className="text-slate-500">购买充值</span>
                      <span className="font-semibold text-[#0F172A] tabular-nums">
                        {summary.topupRemainingMin} 分钟
                      </span>
                    </div>
                    <div className="h-9 px-3.5 rounded-lg bg-white border border-slate-200/75 flex items-center justify-between text-xs">
                      <span className="text-slate-500">邀请奖励</span>
                      <span className="font-semibold text-[#2563EB] tabular-nums">
                        {summary.referralRemainingMin} 分钟
                      </span>
                    </div>
                    <div className="h-9 px-3.5 rounded-lg bg-white border border-slate-200/75 flex items-center justify-between text-xs">
                      <span className="text-slate-500">历史迁移保留</span>
                      <span className="font-semibold text-amber-700 tabular-nums">
                        {summary.legacyRemainingMin} 分钟
                      </span>
                    </div>
                  </div>
                </div>

                {/* FIFO Expiry Order Buckets Table */}
                <div className="pt-3 border-t border-slate-200/80 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-500">
                    额度扣减顺序（FIFO · 最早到期优先，永久额度最后）
                  </div>
                  <div className="space-y-1.5">
                    {summary.sortedActiveBuckets.map((bkt, idx) => (
                      <div
                        key={bkt.id}
                        className="px-3 py-2 rounded-lg bg-white border border-slate-200/70 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-mono flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] shrink-0">
                            {SOURCE_LABELS[bkt.source] || bkt.source}
                          </span>
                          <span className="font-medium text-slate-800 truncate">{bkt.label}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 tabular-nums text-[11px]">
                          <span className="text-slate-400">
                            {bkt.expiresAt ? `${bkt.expiresAt} 到期` : '永久有效'}
                          </span>
                          <span className="font-mono font-semibold text-[#0F172A]">
                            余 {bkt.remainingMin} 分
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                  <span className="text-slate-500">会员到期时间</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                      {quota.planTier === 'pro' ? quota.planExpiresAt : '永久免费'}
                    </span>
                    {quota.planTier === 'pro' && onSimulateExpire && (
                      <button
                        type="button"
                        onClick={() => {
                          onSimulateExpire();
                          flashNotice('已模拟会员到期：自动恢复免费版，全功能继续开放且充值余额保留');
                        }}
                        className="text-[11px] text-slate-400 hover:text-rose-600 underline"
                      >
                        模拟到期
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Inline Minute Recharge Card */}
            <section
              id="vamx-minute-recharge"
              className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 space-y-4"
            >
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">分钟充值</h2>
                <p className="text-xs text-slate-400 mt-1">
                  所有用户可直接购买，无需先开通会员；到账起 {billingConfig.topupValidityMonths} 个月有效，不受会员到期影响。
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {billingConfig.topupPacks.map((pack) => {
                  const active = pack.minutes === selectedPack?.minutes;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setSelectedPackMin(pack.minutes)}
                      className={`text-left p-4 rounded-xl border transition-all ${
                        active
                          ? 'border-[#2563EB] bg-[#EEF4FF]/65 ring-1 ring-[#2563EB]/25'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className={`text-xs font-medium ${active ? 'text-[#2563EB]' : 'text-slate-700'}`}>
                        {pack.label}
                      </div>
                      <div className={`text-base font-bold mt-2 tabular-nums ${active ? 'text-[#2563EB]' : 'text-[#0F172A]'}`}>
                        {formatPriceCny(pack.priceCny)}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-500 tabular-nums">
                  已选 <span className="font-semibold text-[#0F172A]">{selectedPack?.label}</span> ·{' '}
                  <span className="font-medium text-slate-700">
                    {selectedPack ? formatPriceCny(selectedPack.priceCny) : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onBuyMinutesPack && selectedPack) {
                      onBuyMinutesPack(selectedPack.minutes, formatPriceCny(selectedPack.priceCny));
                      flashNotice(
                        `已充值 +${selectedPack.label}，有效期 ${billingConfig.topupValidityMonths} 个月`
                      );
                    } else {
                      onGoToPricing();
                    }
                  }}
                  className="h-9 px-6 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                >
                  立即充值
                </button>
              </div>
            </section>

            {/* QA / Acceptance Test Persona Switcher */}
            {onSwitchTestPersona && (
              <section className="bg-white rounded-2xl border border-dashed border-slate-300 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <FlaskConical className="w-4 h-4 text-[#2563EB]" />
                  <span>计费验收测试视角（一键验证全功能无锁与各类余额状态）</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PERSONA_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        onSwitchTestPersona(opt.key);
                        flashNotice(`已切换为「${opt.label}」验收视角，全部已上线功能仍保持开放`);
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-[#EEF4FF] hover:border-blue-300 hover:text-[#2563EB] text-xs font-medium text-slate-700 transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Usage & Purchase Ledger */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">时长变动明细（扣减与到账）</h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    共 {filteredLedger.length} 条记录，按最新时间排列
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                  {(
                    [
                      ['all', '全部'],
                      ['deduct', '扣费'],
                      ['topup', '充值'],
                      ['monthly-grant', '会员'],
                      ['referral', '邀请'],
                      ['legacy-migrate', '迁移'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLedgerFilter(key)}
                      className={`h-7 px-2.5 rounded-md border text-[11px] font-medium transition-colors ${
                        ledgerFilter === key
                          ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <select
                    value={ledgerPageSize}
                    onChange={(e) => setLedgerPageSize(Number(e.target.value))}
                    className="h-7 px-2 rounded-md border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value={5}>5 条/页</option>
                    <option value={10}>10 条/页</option>
                    <option value={20}>20 条/页</option>
                  </select>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {visibleLedger.map((tx) => (
                  <div
                    key={tx.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[#0F172A]">{tx.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {tx.timestamp}
                        {tx.detail ? ` · ${tx.detail}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-5 shrink-0 tabular-nums">
                      <span
                        className={`font-mono font-semibold ${
                          tx.minutesDelta >= 0 ? 'text-emerald-700' : 'text-slate-700'
                        }`}
                      >
                        {tx.minutesDelta >= 0 ? `+${tx.minutesDelta}` : tx.minutesDelta} 分钟
                      </span>
                      <span className="text-[11px] text-slate-400 min-w-[78px] text-right">
                        余额 {tx.balanceAfterMin} 分钟
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {subTab === 'config' && (
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.03)] p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-[#0F172A]">计费后台统一配置</h1>
                <p className="text-xs text-slate-500 mt-1">
                  所有价格、月度额度、充值档位、有效期、扣费倍率与低余额提醒阈值均由服务端配置驱动，保存后立即全端同步。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfigDraft(DEFAULT_BILLING_CONFIG)}
                  className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  恢复默认测试值
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveConfig()}
                  disabled={configSaving}
                  className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {configSaving ? '保存中...' : '保存并全端生效'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600 font-medium">免费版月度额度（分钟）</span>
                <input
                  type="number"
                  min={0}
                  value={configDraft.freeMonthlyMin}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, freeMonthlyMin: Number(e.target.value) || 0 }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 font-medium">专业月度版价格（¥/月）</span>
                <input
                  type="number"
                  min={1}
                  step="0.1"
                  value={configDraft.proMonthlyPriceCny}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, proMonthlyPriceCny: Number(e.target.value) || 1 }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 font-medium">专业年度版价格（¥/年）</span>
                <input
                  type="number"
                  min={1}
                  step="0.1"
                  value={configDraft.proYearlyPriceCny}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, proYearlyPriceCny: Number(e.target.value) || 1 }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 font-medium">专业版月度额度（分钟/月）</span>
                <input
                  type="number"
                  min={100}
                  value={configDraft.proMonthlyMin}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, proMonthlyMin: Number(e.target.value) || 100 }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 font-medium">充值包有效期（个月）</span>
                <input
                  type="number"
                  min={1}
                  value={configDraft.topupValidityMonths}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, topupValidityMonths: Number(e.target.value) || 24 }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h2 className="text-xs font-bold text-slate-700">服务扣费倍率（每运行 1 分钟扣除的 AI 服务分钟数）</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {(
                  [
                    ['transcription', 'AI 语音转写'],
                    ['realtimeText', '实时文字翻译'],
                    ['realtimeVoice', '实时语音翻译'],
                    ['interpretation', '会议同声传译'],
                    ['askVamx', 'Ask VAMX（0=免费）'],
                    ['summaryFirst', '首次总结/导图'],
                    ['summaryRegenerate', '重复生成总结'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-slate-500">{label}</span>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={configDraft.multipliers[key]}
                      onChange={(e) =>
                        setConfigDraft((p) => ({
                          ...p,
                          multipliers: {
                            ...p.multipliers,
                            [key]: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h2 className="text-xs font-bold text-slate-700">充值档位配置</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                {configDraft.topupPacks.map((pack, idx) => (
                  <div key={pack.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">分钟数</span>
                      <input
                        type="number"
                        min={1}
                        value={pack.minutes}
                        onChange={(e) => {
                          const mins = Math.max(1, Math.round(Number(e.target.value) || 300));
                          setConfigDraft((p) => ({
                            ...p,
                            topupPacks: p.topupPacks.map((x, i) =>
                              i === idx ? { ...x, minutes: mins, label: `${mins.toLocaleString()} 分钟` } : x
                            ),
                          }));
                        }}
                        className="w-full h-8 px-2 rounded-md border border-slate-200 bg-white font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">售价（¥）</span>
                      <input
                        type="number"
                        min={0.1}
                        step="0.1"
                        value={pack.priceCny}
                        onChange={(e) => {
                          const price = Math.max(0.1, Number(e.target.value) || 0.1);
                          setConfigDraft((p) => ({
                            ...p,
                            topupPacks: p.topupPacks.map((x, i) =>
                              i === idx ? { ...x, priceCny: price } : x
                            ),
                          }));
                        }}
                        className="w-full h-8 px-2 rounded-md border border-slate-200 bg-white font-mono"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
              <span className="text-slate-600 font-medium">低余额非阻断提醒阈值（分钟，预计剩余）</span>
              <div className="grid grid-cols-3 gap-3 max-w-sm">
                {[0, 1, 2].map((i) => (
                  <input
                    key={i}
                    type="number"
                    min={1}
                    value={configDraft.warningThresholdsMin[i]}
                    onChange={(e) => {
                      const val = Math.max(1, Math.round(Number(e.target.value) || 5));
                      setConfigDraft((p) => {
                        const next: [number, number, number] = [...p.warningThresholdsMin] as [number, number, number];
                        next[i] = val;
                        return { ...p, warningThresholdsMin: next };
                      });
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 font-mono"
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {subTab === 'profile' && (
          <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <h1 className="text-lg font-bold text-[#0F172A]">{t.header.profileMenu}</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500 mb-1">姓名 / 昵称</div>
                <div className="h-9 px-3 flex items-center bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-800">
                  张明（组织 A 创建人 / 主持人）
                </div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">绑定邮箱</div>
                <div className="h-9 px-3 flex items-center bg-slate-50 border border-slate-200 rounded-lg font-mono text-slate-800">
                  oaoemin@gmail.com
                </div>
              </div>
            </div>
          </section>
        )}

        {subTab === 'password' && (
          <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <h1 className="text-lg font-bold text-[#0F172A]">{t.header.passwordMenu}</h1>
            <p className="text-xs text-slate-500">当前账号已启用邮箱验证码与会话加密保护。</p>
            <button
              type="button"
              onClick={() => {
                setSavedNotice('密码重置邮件已发送至绑定邮箱');
                window.setTimeout(() => setSavedNotice(null), 2400);
              }}
              className="h-9 px-4 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
            >
              发送密码重置验证
            </button>
            {savedNotice && (
              <div className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1.5 ml-3">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {savedNotice}
              </div>
            )}
          </section>
        )}

        {subTab === 'speechline' && (
          <section className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">{t.header.speechLineMenu}</h1>
              <p className="text-xs text-slate-500 mt-1">
                默认用于新建同传房间与音视频助手转录的翻译引擎线路（已建房间保持独立锁定）。
              </p>
            </div>
            <div className="space-y-2.5">
              {SPEECH_LINES.map((line) => {
                const selected = line.id === defaultSpeechLineId;
                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => onChangeDefaultSpeechLine(line.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                      selected ? 'bg-[#EEF4FF]/60 border-[#2563EB]' : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#0F172A]">{line.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {line.provider} · 平均延迟 {line.avgLatencyMs}ms · 支持 {line.supportedPairs.join(' / ')}
                      </div>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${selected ? 'text-[#2563EB]' : 'text-slate-400'}`}>
                      {selected ? '当前默认' : '设为默认'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
