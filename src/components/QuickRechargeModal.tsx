import React, { useState } from 'react';
import { X } from 'lucide-react';
import { BillingConfig } from '../types/vamx';
import { formatPriceCny } from '../utils/billingEngine';

interface QuickRechargeModalProps {
  isOpen: boolean;
  config: BillingConfig;
  contextHint?: string;
  onClose: () => void;
  onBuyPack: (minutes: number, priceLabel: string) => void;
}

export const QuickRechargeModal: React.FC<QuickRechargeModalProps> = ({
  isOpen,
  config,
  contextHint,
  onClose,
  onBuyPack,
}) => {
  const defaultPack = config.topupPacks[2] || config.topupPacks[0];
  const [selectedPackMin, setSelectedPackMin] = useState<number>(defaultPack?.minutes || 1200);

  if (!isOpen) return null;

  const selectedPack =
    config.topupPacks.find((p) => p.minutes === selectedPackMin) || defaultPack;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">分钟充值</h3>
            <p className="text-xs text-slate-500 mt-1">
              {contextHint ||
                `所有用户可直接购买，无需开通会员。到账起 ${config.topupValidityMonths} 个月有效，不受会员到期影响。`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {config.topupPacks.map((pack) => {
            const active = pack.minutes === selectedPack?.minutes;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => setSelectedPackMin(pack.minutes)}
                className={`text-left p-4 rounded-xl border transition-all ${
                  active
                    ? 'border-[#2563EB] bg-[#EEF4FF]/65 ring-1 ring-[#2563EB]/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`text-xs font-medium ${
                    active ? 'text-[#2563EB]' : 'text-slate-700'
                  }`}
                >
                  {pack.label}
                </div>
                <div
                  className={`text-lg font-bold mt-1.5 tabular-nums ${
                    active ? 'text-[#2563EB]' : 'text-[#0F172A]'
                  }`}
                >
                  {formatPriceCny(pack.priceCny)}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-600 tabular-nums">
            已选{' '}
            <span className="font-semibold text-[#0F172A]">{selectedPack.label}</span> ·{' '}
            <span className="font-semibold text-[#2563EB]">
              {formatPriceCny(selectedPack.priceCny)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onBuyPack(selectedPack.minutes, formatPriceCny(selectedPack.priceCny));
              onClose();
            }}
            className="h-10 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
          >
            立即充值（不中断当前会话）
          </button>
        </div>
      </div>
    </div>
  );
};
