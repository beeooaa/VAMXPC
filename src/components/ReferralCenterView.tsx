import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode } from 'lucide-react';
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
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showQrPanel, setShowQrPanel] = useState(false);

  const inviteUrl = 'https://www.vamx.ai/codeGn';

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [inviteUrl]);

  const totalEarnedMinutes = records.reduce((acc, r) => acc + r.rewardMinutes, 0);
  const registeredCount = records.length;
  const completedCount = records.filter((r) => r.rewardMinutes > 0).length;
  const monthlyRemaining = Math.max(0, quota.monthlyTotalMin - quota.monthlyUsedMin);
  const totalAvailable = monthlyRemaining + quota.permanentBonusMin;

  const monthlySharePct =
    totalAvailable > 0 ? Math.round((monthlyRemaining / totalAvailable) * 100) : 0;
  const permanentSharePct = totalAvailable > 0 ? Math.max(0, 100 - monthlySharePct) : 0;

  const conversionRate =
    registeredCount > 0 ? Math.round((completedCount / registeredCount) * 100) : 0;

  const handleCopy = () => {
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const metrics = [
    {
      label: t.platform.refStatTotal,
      value: `${registeredCount}`,
      unit: '次',
      note: '通过专属链接访问',
    },
    {
      label: t.platform.refStatRegistered,
      value: `${registeredCount}`,
      unit: '人',
      note: registeredCount > 0 ? '访问转注册 100%' : '待好友完成注册',
    },
    {
      label: t.platform.refStatCompleted,
      value: `${completedCount}`,
      unit: '人',
      note: `注册转开通 ${conversionRate}%`,
    },
    {
      label: t.platform.refStatMinutes,
      value: totalEarnedMinutes.toLocaleString(),
      unit: t.header.minutesUnit,
      note: '永久有效 · 自动入账',
    },
  ];

  const rules = [
    {
      num: '01',
      title: t.platform.refRule1Title,
      desc: t.platform.refRule1Desc,
    },
    {
      num: '02',
      title: t.platform.refRule2Title,
      desc: t.platform.refRule2Desc,
    },
    {
      num: '03',
      title: t.platform.refRule3Title,
      desc: t.platform.refRule3Desc,
    },
  ];

  return (
    <div className="min-h-full w-full bg-white text-slate-900">
      <div className="max-w-[1000px] mx-auto px-6 sm:px-10 py-10 lg:py-14 space-y-12">
        {/* Asymmetric Editorial Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.28fr_0.72fr] gap-10 lg:gap-12 items-end pb-12 border-b border-slate-200/75">
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="text-[12.5px] font-medium text-slate-400">
                邀请计划 · 永久时长奖励
              </div>
              <h1 className="text-[30px] sm:text-[36px] font-semibold text-slate-900 tracking-[-0.025em] leading-[1.16] text-balance">
                {t.platform.referralTitle}
              </h1>
              <p className="text-[14.5px] text-slate-500 max-w-lg leading-relaxed">
                {t.platform.referralSubtitle}
              </p>
            </div>

            {/* Minimal Inline Share Control */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  readOnly
                  value={inviteUrl}
                  aria-label={t.platform.refLinkTitle}
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200/85 text-[13px] font-mono text-slate-700 focus:outline-none focus:border-slate-400 truncate"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 flex-1 sm:flex-initial shadow-[0_6px_18px_-8px_rgba(37,99,235,0.45)]"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? t.platform.refCopied : t.platform.refCopyLink}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrPanel((v) => !v)}
                    aria-expanded={showQrPanel}
                    className={`h-11 px-3.5 rounded-xl border text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      showQrPanel
                        ? 'bg-slate-100 border-slate-300 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span className="hidden sm:inline">二维码</span>
                  </button>
                </div>
              </div>
              <p className="text-[12px] text-slate-400">{t.platform.refLinkHint}</p>
            </div>

            {showQrPanel && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="专属邀请二维码"
                    className="w-24 h-24 rounded-xl bg-white p-1.5 border border-slate-200/80 shrink-0"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-300 shrink-0">
                    <QrCode className="w-7 h-7" />
                  </div>
                )}
                <div className="space-y-2 min-w-0">
                  <div className="text-[13px] font-semibold text-slate-900">专属邀请二维码</div>
                  <p className="text-[12.5px] text-slate-500 leading-relaxed">
                    好友扫码后将直接进入注册页面，并自动绑定你的邀请关系。
                  </p>
                  {qrDataUrl && (
                    <a
                      href={qrDataUrl}
                      download="vamx-invite-qr.png"
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-900 underline underline-offset-4 decoration-slate-300 hover:decoration-slate-900 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>下载 PNG 图片</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Quiet Summary Panel — Single Clean Tonal Surface */}
          <div className="rounded-2xl bg-[#F8FAFC] p-6 sm:p-7 space-y-6">
            <div className="space-y-1.5">
              <div className="text-[12px] text-slate-500">累计获赠永久时长</div>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-[40px] font-semibold tracking-[-0.03em] leading-none text-slate-900">
                  +{totalEarnedMinutes.toLocaleString()}
                </span>
                <span className="text-[13px] text-slate-500">{t.header.minutesUnit}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-slate-200/75">
              <div className="flex items-center justify-between text-[12px] tabular-nums">
                <span className="text-slate-500">当前可用总时长</span>
                <span className="font-semibold text-slate-900">
                  {totalAvailable.toLocaleString()} {t.header.minutesUnit}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/75 overflow-hidden flex">
                {monthlySharePct > 0 && (
                  <span
                    className="h-full bg-[#2563EB] transition-all duration-500"
                    style={{ width: `${monthlySharePct}%` }}
                  />
                )}
                {permanentSharePct > 0 && (
                  <span
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${permanentSharePct}%` }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                  {t.header.monthlyQuotaLabel} {monthlyRemaining.toLocaleString()}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {t.header.permanentQuotaLabel} {quota.permanentBonusMin.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Unboxed 4-Column Typographic Metric Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8">
          {metrics.map((item) => (
            <div key={item.label} className="border-t border-slate-200/80 pt-4 space-y-2">
              <div className="text-[12.5px] text-slate-500">{item.label}</div>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-[30px] font-semibold tracking-[-0.025em] leading-none text-slate-900">
                  {item.value}
                </span>
                <span className="text-[12.5px] text-slate-400">{item.unit}</span>
              </div>
              <div className="text-[11.5px] text-slate-400 tabular-nums">{item.note}</div>
            </div>
          ))}
        </section>

        {/* Editorial 3-Column Rules */}
        <section className="pt-10 border-t border-slate-200/75 space-y-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-slate-900 tracking-tight">
              {t.platform.refRuleTitle}
            </h2>
            <span className="text-[12.5px] text-slate-400">三步完成邀请，奖励自动入账</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {rules.map((step) => (
              <div key={step.num} className="space-y-2.5">
                <div className="font-mono text-[12px] text-slate-400 tabular-nums">
                  {step.num}
                </div>
                <h3 className="text-[14px] font-semibold text-slate-900">{step.title}</h3>
                <p className="text-[13px] text-slate-500 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Open-Air Records & Ledger Section */}
        <section className="pt-10 border-t border-slate-200/75 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/75">
            <div className="flex items-center gap-7">
              <button
                type="button"
                onClick={() => setActiveTab('records')}
                className={`pb-3 text-[14px] font-medium transition-colors relative whitespace-nowrap ${
                  activeTab === 'records'
                    ? 'text-slate-900'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                {t.platform.refTabRecords}
                <span className="ml-1.5 text-[12px] text-slate-400 tabular-nums">
                  {records.length}
                </span>
                {activeTab === 'records' && (
                  <span className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-[#2563EB]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ledger')}
                className={`pb-3 text-[14px] font-medium transition-colors relative whitespace-nowrap ${
                  activeTab === 'ledger'
                    ? 'text-slate-900'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                {t.platform.refTabLedger}
                <span className="ml-1.5 text-[12px] text-slate-400 tabular-nums">
                  {quota.ledger.length}
                </span>
                {activeTab === 'ledger' && (
                  <span className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-[#2563EB]" />
                )}
              </button>
            </div>
            <div className="pb-3 text-[12px] text-slate-400 tabular-nums">
              {activeTab === 'records'
                ? `已发放 ${completedCount} 笔奖励`
                : `共 ${quota.ledger.length} 条流水`}
            </div>
          </div>

          {activeTab === 'records' ? (
            records.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <div className="text-[14px] font-medium text-slate-700">暂无邀请记录</div>
                <p className="text-[12.5px] text-slate-400">
                  复制上方专属链接或二维码分享给好友，注册后即可在此追踪进度。
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="text-[12px] text-slate-400 border-b border-slate-100">
                      <th className="py-3 pr-4 font-medium">{t.platform.refColIdx}</th>
                      <th className="py-3 px-4 font-medium">{t.platform.refColInvitee}</th>
                      <th className="py-3 px-4 font-medium">{t.platform.refColContact}</th>
                      <th className="py-3 px-4 font-medium">{t.platform.refColClick}</th>
                      <th className="py-3 px-4 font-medium">{t.platform.refColReg}</th>
                      <th className="py-3 px-4 font-medium">{t.platform.refColStatus}</th>
                      <th className="py-3 pl-4 font-medium text-right">{t.platform.refColReward}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((rec, idx) => {
                      const isConverted = rec.status === '已开通专业版';
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-4 pr-4 text-slate-400 font-mono text-[12px] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-4 px-4 font-medium text-slate-900">
                            {rec.inviteeName}
                          </td>
                          <td className="py-4 px-4 font-mono text-[12.5px] text-slate-500 tabular-nums">
                            {rec.contactMasked}
                          </td>
                          <td className="py-4 px-4 text-[12.5px] text-slate-500 tabular-nums">
                            {rec.clickedAt}
                          </td>
                          <td className="py-4 px-4 text-[12.5px] text-slate-500 tabular-nums">
                            {rec.registeredAt}
                          </td>
                          <td className="py-4 px-4">
                            <span
                              className={`text-[12.5px] font-medium ${
                                isConverted ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {rec.status}
                            </span>
                          </td>
                          <td className="py-4 pl-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {rec.rewardMinutes > 0
                              ? `+${rec.rewardMinutes.toLocaleString()} ${t.header.minutesUnit}`
                              : `0 ${t.header.minutesUnit}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : quota.ledger.length === 0 ? (
            <div className="py-16 text-center text-[13px] text-slate-400">暂无分钟变动记录</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {quota.ledger.map((tx) => (
                <div
                  key={tx.id}
                  className="py-4 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-medium text-slate-900 truncate">{tx.title}</div>
                    <div className="text-[12px] text-slate-400 tabular-nums">
                      {tx.timestamp}
                      {tx.detail ? ` · ${tx.detail}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-6 shrink-0 tabular-nums">
                    <span
                      className={`font-mono font-semibold ${
                        tx.minutesDelta >= 0 ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {tx.minutesDelta >= 0 ? `+${tx.minutesDelta}` : tx.minutesDelta}{' '}
                      {t.header.minutesUnit}
                    </span>
                    <span className="text-[12px] text-slate-400 font-mono min-w-[96px] text-right">
                      余 {tx.balanceAfterMin.toLocaleString()} {t.header.minutesUnit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
