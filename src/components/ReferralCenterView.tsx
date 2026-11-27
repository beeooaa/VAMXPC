import React, { useState } from 'react';
import { Award, Check, Copy, MousePointerClick, UserPlus } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { QuotaState, ReferralRecord } from '../types/vamx';

interface ReferralCenterViewProps {
  quota: QuotaState;
  records: ReferralRecord[];
}

export const ReferralCenterView: React.FC<ReferralCenterViewProps> = ({
  quota,
  records,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'records' | 'ledger'>('records');
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=vamx2026`
      : 'https://www.vamx.ai/?ref=vamx2026';

  const totalEarnedMinutes = records.reduce((acc, r) => acc + r.rewardMinutes, 0);
  const completedCount = records.filter((r) => r.rewardMinutes > 0).length;
  const monthlyRemaining = Math.max(0, quota.monthlyTotalMin - quota.monthlyUsedMin);
  const totalAvailable = monthlyRemaining + quota.permanentBonusMin;

  const handleCopy = () => {
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-[1040px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="text-center space-y-1.5">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {t.platform.referralTitle}
        </h1>
        <p className="text-xs text-slate-500">{t.platform.referralSubtitle}</p>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5 text-center space-y-1">
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{records.length}</div>
          <div className="text-xs text-slate-500">{t.platform.refStatTotal}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5 text-center space-y-1">
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{records.length}</div>
          <div className="text-xs text-slate-500">{t.platform.refStatRegistered}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5 text-center space-y-1">
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{completedCount}</div>
          <div className="text-xs text-slate-500">{t.platform.refStatCompleted}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5 text-center space-y-1">
          <div className="text-2xl font-bold text-[#2563EB] tabular-nums">
            {totalEarnedMinutes} {t.header.minutesUnit}
          </div>
          <div className="text-xs text-slate-500">{t.platform.refStatMinutes}</div>
        </div>
      </div>

      {/* Exclusive Invite Link */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-1 h-4 bg-[#2563EB] rounded-full" />
          <h2 className="text-sm font-bold text-slate-900">{t.platform.refLinkTitle}</h2>
        </div>

        <p className="text-xs text-slate-500">{t.platform.refLinkHint}</p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            className="flex-1 h-10 px-3.5 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="h-10 px-5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? t.platform.refCopied : t.platform.refCopyLink}
          </button>
        </div>
      </section>

      {/* Records & Minute Ledger Tabs */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100/80 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('records')}
            className={`h-9 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'records'
                ? 'bg-[#2563EB] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.platform.refTabRecords}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`h-9 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'ledger'
                ? 'bg-[#2563EB] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.platform.refTabLedger}
          </button>
        </div>

        {activeTab === 'records' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2.5 px-3 font-medium">{t.platform.refColIdx}</th>
                  <th className="py-2.5 px-3 font-medium">{t.platform.refColInvitee}</th>
                  <th className="py-2.5 px-3 font-medium">{t.platform.refColContact}</th>
                  <th className="py-2.5 px-3 font-medium">{t.platform.refColClick}</th>
                  <th className="py-2.5 px-3 font-medium">{t.platform.refColReg}</th>
                  <th className="py-2.5 px-3 font-medium">{t.platform.refColStatus}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{t.platform.refColReward}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec, idx) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-3 font-medium text-slate-900">{rec.inviteeName}</td>
                    <td className="py-3 px-3 font-mono text-slate-600">{rec.contactMasked}</td>
                    <td className="py-3 px-3 text-slate-500 tabular-nums">{rec.clickedAt}</td>
                    <td className="py-3 px-3 text-slate-500 tabular-nums">{rec.registeredAt}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          rec.status === '已开通专业版'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-[#2563EB] tabular-nums">
                      +{rec.rewardMinutes} {t.header.minutesUnit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {quota.ledger.map((tx) => (
              <div
                key={tx.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900">{tx.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {tx.timestamp}
                    {tx.detail ? ` · ${tx.detail}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0 tabular-nums">
                  <span
                    className={`font-mono font-semibold ${
                      tx.minutesDelta >= 0 ? 'text-emerald-700' : 'text-slate-700'
                    }`}
                  >
                    {tx.minutesDelta >= 0 ? `+${tx.minutesDelta}` : tx.minutesDelta}{' '}
                    {t.header.minutesUnit}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    余额 {tx.balanceAfterMin} {t.header.minutesUnit}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
          <span>
            当前可用总时长：
            <strong className="text-[#2563EB] font-semibold">
              {totalAvailable} {t.header.minutesUnit}
            </strong>{' '}
            （{t.header.monthlyQuotaLabel} {monthlyRemaining} + {t.header.permanentQuotaLabel}{' '}
            {quota.permanentBonusMin}）
          </span>
        </div>
      </section>

      {/* Reward Rules */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <span className="w-1 h-4 bg-[#2563EB] rounded-full" />
          <h2 className="text-sm font-bold text-slate-900">{t.platform.refRuleTitle}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/60 text-center space-y-2">
            <span className="w-9 h-9 rounded-full bg-[#EEF4FF] text-[#2563EB] inline-flex items-center justify-center">
              <MousePointerClick className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-bold text-slate-900">{t.platform.refRule1Title}</h3>
            <p className="text-[11px] text-slate-500 leading-relaxed">{t.platform.refRule1Desc}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/60 text-center space-y-2">
            <span className="w-9 h-9 rounded-full bg-[#EEF4FF] text-[#2563EB] inline-flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-bold text-slate-900">{t.platform.refRule2Title}</h3>
            <p className="text-[11px] text-slate-500 leading-relaxed">{t.platform.refRule2Desc}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/60 text-center space-y-2">
            <span className="w-9 h-9 rounded-full bg-[#EEF4FF] text-[#2563EB] inline-flex items-center justify-center">
              <Award className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-bold text-slate-900">{t.platform.refRule3Title}</h3>
            <p className="text-[11px] text-slate-500 leading-relaxed">{t.platform.refRule3Desc}</p>
          </div>
        </div>
      </section>
    </div>
  );
};
