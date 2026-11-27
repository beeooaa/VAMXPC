import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, KeyRound, Radio, User } from 'lucide-react';
import { SPEECH_LINES } from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import { QuotaState } from '../types/vamx';

export type AccountSubTab = 'profile' | 'password' | 'plan' | 'speechline';

interface AccountPlanViewProps {
  quota: QuotaState;
  initialTab?: AccountSubTab;
  defaultSpeechLineId: string;
  onChangeDefaultSpeechLine: (lineId: string) => void;
  onGoToPricing: () => void;
}

export const AccountPlanView: React.FC<AccountPlanViewProps> = ({
  quota,
  initialTab = 'plan',
  defaultSpeechLineId,
  onChangeDefaultSpeechLine,
  onGoToPricing,
}) => {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<AccountSubTab>(initialTab);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const monthlyRemaining = Math.max(0, quota.monthlyTotalMin - quota.monthlyUsedMin);
  const monthlyPct =
    quota.monthlyTotalMin > 0
      ? Math.min(100, Math.round((monthlyRemaining / quota.monthlyTotalMin) * 100))
      : 0;
  const totalAvailable = monthlyRemaining + quota.permanentBonusMin;

  const navItems: Array<{ id: AccountSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: t.header.profileMenu, icon: <User className="w-4 h-4" /> },
    { id: 'password', label: t.header.passwordMenu, icon: <KeyRound className="w-4 h-4" /> },
    { id: 'plan', label: t.header.myPlanMenu, icon: <Crown className="w-4 h-4" /> },
    { id: 'speechline', label: t.header.speechLineMenu, icon: <Radio className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[calc(100vh-56px)] flex flex-col lg:flex-row">
      {/* Left Settings Sidebar */}
      <aside className="w-full lg:w-[236px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 p-4 space-y-1">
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
      <main className="flex-1 px-6 lg:px-10 py-8 max-w-[900px] mx-auto w-full space-y-6">
        {subTab === 'plan' && (
          <>
            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-slate-900">{t.header.myPlanMenu}</h1>
              <p className="text-xs text-slate-500">
                {quota.planTier === 'pro' ? t.platform.accountTierPro : t.platform.accountTierFree}
              </p>
            </div>

            {/* Active Plan Summary Card */}
            <section className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-lg font-bold text-slate-900">
                    {quota.planTier === 'pro' ? t.platform.planProTitle : t.platform.planFreeTitle}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {quota.planTier === 'pro'
                      ? t.platform.planProDesc
                      : t.platform.planFreeDesc}
                  </div>
                </div>
                <span className="w-11 h-11 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5" />
                </span>
              </div>

              {/* Monthly + Permanent Dual Quota Breakdown */}
              <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {t.platform.accountMonthlyRemaining}
                    </span>
                    <span className="tabular-nums font-mono font-semibold text-slate-900">
                      <span className="text-[#2563EB]">{monthlyRemaining}</span> /{' '}
                      {quota.monthlyTotalMin} {t.header.minutesUnit}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] rounded-full transition-all"
                      style={{ width: `${monthlyPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>当月按自然月重置，未用完部分不滚存</span>
                    <span>
                      {t.header.resetOnLabel}: {quota.monthlyResetDate}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700">
                      {t.platform.accountPermanentWallet}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      来自充值时长包与邀请好友奖励，{t.header.neverExpires}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-base font-bold font-mono text-emerald-700 tabular-nums">
                      {quota.permanentBonusMin} {t.header.minutesUnit}
                    </span>
                    <button
                      type="button"
                      onClick={onGoToPricing}
                      className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                    >
                      {t.header.buyMinutesBtn}
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                  <span className="text-slate-600">{t.platform.accountExpireTime}</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {quota.planTier === 'pro' ? quota.planExpiresAt : '永久免费'}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                  <span className="text-slate-600">当前合计可用时长</span>
                  <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                    {totalAvailable} {t.header.minutesUnit}
                  </span>
                </div>
              </div>
            </section>

            {/* Usage & Top-up Ledger */}
            <section className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">{t.platform.accountLedgerTitle}</h2>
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
            </section>
          </>
        )}

        {subTab === 'profile' && (
          <section className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-4">
            <h1 className="text-lg font-bold text-slate-900">{t.header.profileMenu}</h1>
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
          <section className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-4">
            <h1 className="text-lg font-bold text-slate-900">{t.header.passwordMenu}</h1>
            <p className="text-xs text-slate-500">
              当前账号已启用邮箱验证码与会话加密保护。
            </p>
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
          <section className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-4">
            <div>
              <h1 className="text-lg font-bold text-slate-900">{t.header.speechLineMenu}</h1>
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
                      selected
                        ? 'bg-[#EEF4FF]/60 border-[#2563EB]'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{line.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {line.provider} · 平均延迟 {line.avgLatencyMs}ms · 支持 {line.supportedPairs.join(' / ')}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        selected ? 'text-[#2563EB]' : 'text-slate-400'
                      }`}
                    >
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
