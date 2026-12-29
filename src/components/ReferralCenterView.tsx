import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Download,
  Gift,
  Link2,
  MousePointerClick,
  QrCode,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import referralHeroImg from '../assets/images/referral_hero_illustration_1798531621678.jpg';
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showQrPreview, setShowQrPreview] = useState(false);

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

  const funnelSteps = [
    {
      step: '01',
      label: t.platform.refStatTotal,
      value: `${registeredCount}`,
      unit: '次',
      sub: '通过专属链接访问',
      pct: registeredCount > 0 ? 100 : 0,
      barColor: 'bg-slate-400',
      icon: <MousePointerClick className="w-4 h-4 text-slate-600" />,
      iconBg: 'bg-slate-100',
    },
    {
      step: '02',
      label: t.platform.refStatRegistered,
      value: `${registeredCount}`,
      unit: '人',
      sub: registeredCount > 0 ? '转化率 100%' : '待好友完成注册',
      pct: registeredCount > 0 ? 100 : 0,
      barColor: 'bg-sky-500',
      icon: <UserPlus className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
    },
    {
      step: '03',
      label: t.platform.refStatCompleted,
      value: `${completedCount}`,
      unit: '人',
      sub: `注册转开通 ${conversionRate}%`,
      pct: registeredCount > 0 ? conversionRate : 0,
      barColor: 'bg-emerald-500',
      icon: <UserCheck className="w-4 h-4 text-emerald-600" />,
      iconBg: 'bg-emerald-50',
    },
    {
      step: '04',
      label: t.platform.refStatMinutes,
      value: `${totalEarnedMinutes.toLocaleString()}`,
      unit: t.header.minutesUnit,
      sub: '永久有效 · 自动入账',
      pct: totalEarnedMinutes > 0 ? 100 : 0,
      barColor: 'bg-[#2563EB]',
      icon: <Award className="w-4 h-4 text-[#2563EB]" />,
      iconBg: 'bg-[#EEF4FF]',
      highlight: true,
    },
  ];

  const ruleSteps = [
    {
      num: '01',
      title: t.platform.refRule1Title,
      desc: t.platform.refRule1Desc,
      icon: <Link2 className="w-4 h-4" />,
    },
    {
      num: '02',
      title: t.platform.refRule2Title,
      desc: t.platform.refRule2Desc,
      icon: <Users className="w-4 h-4" />,
    },
    {
      num: '03',
      title: t.platform.refRule3Title,
      desc: t.platform.refRule3Desc,
      icon: <Gift className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F9FC]">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 py-8 lg:py-10 space-y-6">
        {/* Hero Split Banner */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-[1.22fr_0.78fr] items-stretch">
            {/* Left Content & Invite Controls */}
            <div className="p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563EB]">
                  <Gift className="w-4 h-4" />
                  <span>邀请有礼 · 永久时长奖励</span>
                </div>
                <h1 className="text-[26px] sm:text-[30px] font-bold text-[#0F172A] tracking-tight leading-tight">
                  {t.platform.referralTitle}
                </h1>
                <p className="text-sm text-slate-500 max-w-xl leading-relaxed">
                  {t.platform.referralSubtitle}
                </p>

                <div className="pt-1 flex flex-wrap items-baseline gap-x-6 gap-y-2 tabular-nums">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs text-slate-400">累计获赠</span>
                    <span className="text-2xl font-bold font-mono text-[#2563EB]">
                      +{totalEarnedMinutes.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-500">{t.header.minutesUnit}永久时长</span>
                  </div>
                  <div className="flex items-baseline gap-1.5 text-xs text-slate-500">
                    <span>成功邀请</span>
                    <strong className="font-mono font-semibold text-slate-900">
                      {completedCount}
                    </strong>
                    <span>人 · 无奖励上限</span>
                  </div>
                </div>
              </div>

              {/* Invite Link + QR Action Bar */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">{t.platform.refLinkTitle}</span>
                  <span className="text-[11px] text-slate-400">{t.platform.refLinkHint}</span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="flex-1 h-11 px-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/90 flex items-center gap-2.5 min-w-0">
                    <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      readOnly
                      value={inviteUrl}
                      aria-label={t.platform.refLinkTitle}
                      className="w-full bg-transparent text-xs font-mono text-slate-700 focus:outline-none truncate"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm shadow-blue-600/15 transition-colors flex-1 sm:flex-initial"
                    >
                      {copied ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{copied ? t.platform.refCopied : t.platform.refCopyLink}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQrPreview((v) => !v)}
                      className={`h-11 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                        showQrPreview
                          ? 'bg-[#EEF4FF] border-[#2563EB]/30 text-[#2563EB]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                      aria-expanded={showQrPreview}
                    >
                      <QrCode className="w-4 h-4" />
                      <span className="hidden sm:inline">二维码</span>
                    </button>
                  </div>
                </div>

                {/* Expandable Real Scannable QR Code Strip */}
                {showQrPreview && (
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/75">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="专属邀请二维码"
                        className="w-24 h-24 rounded-lg bg-white p-1.5 border border-slate-200/80 shrink-0"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                        <QrCode className="w-6 h-6" />
                      </div>
                    )}
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[#0F172A]">专属扫码邀请海报</div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        使用手机扫码直接进入 VAMX 注册页，系统将自动绑定您的专属邀请关系。
                      </p>
                      {qrDataUrl && (
                        <a
                          href={qrDataUrl}
                          download="vamx-invite-qr.png"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] pt-0.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>下载 PNG 二维码</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Visual Illustration */}
            <div className="relative bg-[#F1F6FD] min-h-[220px] lg:min-h-full overflow-hidden border-t lg:border-t-0 lg:border-l border-slate-100 flex items-center justify-center">
              {!heroImgFailed ? (
                <img
                  src={referralHeroImg}
                  alt="好友邀请与永久时长奖励插画"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full p-8 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_30%_25%,#DBEAFE_0%,#EFF6FF_48%,#F8FAFC_100%)] text-center gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-white/90 shadow-sm flex items-center justify-center text-[#2563EB]">
                    <Gift className="w-8 h-8" />
                  </div>
                  <p className="text-xs font-medium text-slate-600">
                    每邀请 1 位好友开通 · 双方享永久时长
                  </p>
                </div>
              )}
              {qrDataUrl && !showQrPreview && (
                <button
                  type="button"
                  onClick={() => setShowQrPreview(true)}
                  className="hidden sm:flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/90 backdrop-blur-sm border border-slate-200/80 shadow-sm hover:bg-white transition-colors absolute bottom-4 right-4"
                >
                  <img
                    src={qrDataUrl}
                    alt="邀请码预览"
                    className="w-9 h-9 rounded bg-white"
                  />
                  <div className="text-left">
                    <div className="text-[11px] font-semibold text-[#0F172A] leading-tight">
                      扫码分享
                    </div>
                    <div className="text-[10px] text-slate-500 leading-tight">点击放大下载</div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 4-Step Horizontal Conversion Funnel */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {funnelSteps.map((item, idx) => (
            <div
              key={item.step}
              className="relative bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(15,23,42,0.02)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${item.iconBg}`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-slate-400">STEP {item.step}</div>
                    <div className="text-xs font-medium text-slate-600 truncate">{item.label}</div>
                  </div>
                </div>
                {idx < funnelSteps.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 hidden lg:block shrink-0 mt-1" />
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-baseline gap-1 tabular-nums">
                  <span
                    className={`text-[26px] font-bold font-mono leading-none tracking-tight ${
                      item.highlight ? 'text-[#2563EB]' : 'text-[#0F172A]'
                    }`}
                  >
                    {item.value}
                  </span>
                  <span className="text-xs text-slate-500">{item.unit}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${item.barColor}`}
                    style={{ width: `${Math.max(item.pct > 0 ? 6 : 0, item.pct)}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">{item.sub}</div>
              </div>
            </div>
          ))}
        </section>

        {/* 3-Step Visual Reward Rules */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.02)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2 className="text-sm font-bold text-[#0F172A]">{t.platform.refRuleTitle}</h2>
            <span className="text-xs text-slate-400">三步完成邀请，奖励实时计入永久额度</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-0 md:divide-x md:divide-slate-100">
            {ruleSteps.map((step, idx) => (
              <div
                key={step.num}
                className={`flex flex-col gap-2.5 ${
                  idx === 0 ? 'md:pr-6' : idx === 1 ? 'md:px-6' : 'md:pl-6'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-[#EEF4FF] text-[#2563EB] inline-flex items-center justify-center shrink-0">
                      {step.icon}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-400">
                      {step.num}
                    </span>
                  </div>
                  {idx < ruleSteps.length - 1 && (
                    <ArrowRight className="w-4 h-4 text-slate-300 hidden md:block" />
                  )}
                </div>
                <h3 className="text-[13px] font-bold text-[#0F172A]">{step.title}</h3>
                <p className="text-xs text-slate-500 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Records & Ledger Card */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.02)] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">邀请追踪与流水明细</h2>
              <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {activeTab === 'records'
                  ? `共 ${records.length} 条邀请记录 · 已发放 ${completedCount} 笔奖励`
                  : `共 ${quota.ledger.length} 条分钟变动记录`}
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100/85">
              <button
                type="button"
                onClick={() => setActiveTab('records')}
                className={`h-8 px-4 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === 'records'
                    ? 'bg-white text-[#2563EB] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.platform.refTabRecords}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ledger')}
                className={`h-8 px-4 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === 'ledger'
                    ? 'bg-white text-[#2563EB] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.platform.refTabLedger}
              </button>
            </div>
          </div>

          {activeTab === 'records' ? (
            records.length === 0 ? (
              <div className="px-6 py-14 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-[#EEF4FF] text-[#2563EB] mx-auto flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div className="text-sm font-medium text-slate-700">暂无邀请记录</div>
                <p className="text-xs text-slate-400">
                  复制上方专属链接或下载二维码分享给好友，注册后即可在此实时追踪进度。
                </p>
              </div>
            ) : (
              <div className="max-h-[min(55vh,480px)] overflow-auto projection-scroll">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="bg-slate-50 text-slate-500">
                      <th className="py-3 px-5 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColIdx}</th>
                      <th className="py-3 px-4 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColInvitee}</th>
                      <th className="py-3 px-4 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColContact}</th>
                      <th className="py-3 px-4 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColClick}</th>
                      <th className="py-3 px-4 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColReg}</th>
                      <th className="py-3 px-4 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColStatus}</th>
                      <th className="py-3 px-5 font-medium text-right bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">{t.platform.refColReward}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((rec, idx) => {
                      const isConverted = rec.status === '已开通专业版';
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-5 text-slate-400 font-mono tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-[#0F172A]">
                            {rec.inviteeName}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-600 tabular-nums">
                            {rec.contactMasked}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 tabular-nums">
                            {rec.clickedAt}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 tabular-nums">
                            {rec.registeredAt}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isConverted ? 'bg-emerald-500' : 'bg-amber-400'
                                }`}
                              />
                              <span className={isConverted ? 'text-emerald-700' : 'text-amber-700'}>
                                {rec.status}
                              </span>
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#2563EB] tabular-nums">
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
            <div className="px-6 py-12 text-center text-xs text-slate-400">暂无分钟变动记录</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[min(55vh,480px)] overflow-y-auto projection-scroll">
              {quota.ledger.map((tx) => (
                <div
                  key={tx.id}
                  className="px-6 py-3.5 hover:bg-slate-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-medium text-[#0F172A] truncate">{tx.title}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {tx.timestamp}
                      {tx.detail ? ` · ${tx.detail}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-5 shrink-0 tabular-nums">
                    <span
                      className={`font-mono font-semibold ${
                        tx.minutesDelta >= 0 ? 'text-emerald-600' : 'text-slate-700'
                      }`}
                    >
                      {tx.minutesDelta >= 0 ? `+${tx.minutesDelta}` : tx.minutesDelta}{' '}
                      {t.header.minutesUnit}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono min-w-[96px] text-right">
                      余 {tx.balanceAfterMin.toLocaleString()} {t.header.minutesUnit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Stacked Quota Composition Footer */}
          <div className="px-6 py-4 border-t border-slate-100 bg-[#F8FAFC]/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <div className="flex items-baseline gap-2">
                <span className="text-slate-500">当前可用总时长</span>
                <strong className="font-mono text-sm font-bold text-[#0F172A]">
                  {totalAvailable.toLocaleString()} {t.header.minutesUnit}
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                  <span>
                    {t.header.monthlyQuotaLabel}{' '}
                    <strong className="font-mono text-slate-800 font-semibold">
                      {monthlyRemaining.toLocaleString()}
                    </strong>
                    （{monthlySharePct}%）
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>
                    {t.header.permanentQuotaLabel}{' '}
                    <strong className="font-mono text-slate-800 font-semibold">
                      {quota.permanentBonusMin.toLocaleString()}
                    </strong>
                    （{permanentSharePct}%）
                  </span>
                </span>
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden flex">
              <div
                className="h-full bg-[#2563EB] transition-all duration-500"
                style={{ width: `${monthlySharePct}%` }}
              />
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${permanentSharePct}%` }}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
