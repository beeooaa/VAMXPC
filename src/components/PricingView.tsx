import React, { useState } from 'react';
import { Check, Clock, Sparkles, Zap } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { PlanTier, QuotaState } from '../types/vamx';

interface PricingViewProps {
  quota: QuotaState;
  onSelectPlan: (tier: PlanTier) => void;
  onBuyMinutesPack: (minutes: number, priceLabel: string) => void;
  onStartFree: () => void;
}

export const PricingView: React.FC<PricingViewProps> = ({
  quota,
  onSelectPlan,
  onBuyMinutesPack,
  onStartFree,
}) => {
  const { t } = useI18n();
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#F6F8FC]">
      {/* Soft Gradient Hero Band */}
      <div className="bg-gradient-to-b from-[#E6F0FF] via-[#F0F6FF] to-[#F6F8FC] pt-12 pb-28 px-6">
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {t.platform.pricingTitle}
          </h1>
          <p className="text-sm text-slate-500">{t.platform.pricingSubtitle}</p>
        </div>
      </div>

      {/* Pricing Cards Container */}
      <div className="max-w-[1080px] mx-auto px-6 -mt-20 pb-14 space-y-6">
        {toastMsg && (
          <div className="max-w-md mx-auto px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium text-center shadow-xs">
            {toastMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {/* Card 1: Starter Free */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-7 flex flex-col justify-between shadow-xs transition-shadow hover:shadow-md">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t.platform.planFreeTitle}</h2>
                  <p className="text-xs text-slate-500 mt-1">{t.platform.planFreeDesc}</p>
                </div>
                <span className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </span>
              </div>

              <div className="flex items-baseline gap-1 min-h-[40px]">
                <span className="text-3xl font-bold text-[#2563EB] tabular-nums">
                  {t.platform.planFreePrice}
                </span>
                <span className="text-sm text-slate-500">{t.platform.planFreePeriod}</span>
              </div>

              <button
                type="button"
                onClick={onStartFree}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                {t.platform.planFreeBtn}
              </button>

              <ul className="space-y-3 text-xs text-slate-600 pt-1">
                {[
                  '每月赠送 300 分钟转录与翻译额度（按月重置）',
                  '1 分钟音频 = 扣 1 分钟额度，清晰直观',
                  '单个文件上传限制 2 小时或 150MB',
                  '支持本地上传、链接导入与网页录音转录',
                  '支持基础导出与双语字幕查看',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Card 2: Pro Plan */}
          <section
            className={`bg-white rounded-2xl border p-7 flex flex-col justify-between shadow-xs transition-shadow hover:shadow-md ${
              quota.planTier === 'pro'
                ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                : 'border-slate-200/80'
            }`}
          >
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{t.platform.planProTitle}</h2>
                    {quota.planTier === 'pro' && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#EEF4FF] text-[#2563EB]">
                        当前已开通
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{t.platform.planProDesc}</p>
                </div>
                <span className="w-11 h-11 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </span>
              </div>

              <div className="flex items-baseline gap-1 min-h-[40px]">
                <span className="text-3xl font-bold text-[#2563EB] tabular-nums">
                  {t.platform.planProPrice}
                </span>
                <span className="text-sm text-slate-500">{t.platform.planProPeriod}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectPlan('pro');
                  notify(
                    quota.planTier === 'pro'
                      ? '专业版续费成功，会员有效期已顺延 1 个月'
                      : '专业版已生效：每月 1,200 分钟转录与同传额度'
                  );
                }}
                className="w-full h-10 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white transition-colors"
              >
                {quota.planTier === 'pro' ? t.platform.planProBtnActive : t.platform.planProBtnBuy}
              </button>

              <ul className="space-y-3 text-xs text-slate-600 pt-1">
                {[
                  '每月赠送 1,200 分钟转录与实时同传额度',
                  '包含永久免费版的全部功能',
                  '单个文件上传支持 10 小时或 5GB 大文件',
                  'AI 结构化双语纪要、术语热词库与重点溯源',
                  '同传双轨独立录音归档与 7 天回收站保护',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Card 3: Permanent Minute Top-Up (Single ¥9.9 / 300 min pack) */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-7 flex flex-col justify-between shadow-xs transition-shadow hover:shadow-md">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t.platform.planTopupTitle}</h2>
                  <p className="text-xs text-slate-500 mt-1">{t.platform.planTopupDesc}</p>
                </div>
                <span className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5" />
                </span>
              </div>

              <div className="flex items-baseline gap-1 min-h-[40px]">
                <span className="text-3xl font-bold text-[#2563EB] tabular-nums">
                  {t.platform.planTopupPrice}
                </span>
                <span className="text-sm text-slate-500">/300 分钟</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  onBuyMinutesPack(300, '¥9.9');
                  notify('已充值 +300 分钟永久时长包，即时到账');
                }}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors"
              >
                立即充值
              </button>

              <ul className="space-y-3 text-xs text-slate-600 pt-1">
                {[
                  '300 分钟永久转录时长实时到账',
                  '永久有效，不随月底重置清零',
                  '与免费版 / 专业版权益自动叠加',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
