import {
  BillingConfig,
  BillingCycle,
  MeteredServiceKey,
  PlanTier,
  QuotaBucket,
  QuotaState,
  QuotaTransaction,
  TestPersonaKey,
} from '../types/vamx';

export const DEFAULT_BILLING_CONFIG: BillingConfig = {
  version: '2026.12-dev',
  note: '当前价格、额度及扣费倍率为开发测试配置，正式收费上线前结合千问模型实际调用成本确认。',
  freeMonthlyMin: 300,
  proMonthlyPriceCny: 39,
  proYearlyPriceCny: 299,
  proMonthlyMin: 3000,
  topupValidityMonths: 24,
  topupPacks: [
    { id: 'pack-300', minutes: 300, priceCny: 6.9, label: '300 分钟' },
    { id: 'pack-600', minutes: 600, priceCny: 12.9, label: '600 分钟' },
    { id: 'pack-1200', minutes: 1200, priceCny: 22.9, label: '1,200 分钟' },
    { id: 'pack-3000', minutes: 3000, priceCny: 49.9, label: '3,000 分钟' },
    { id: 'pack-6000', minutes: 6000, priceCny: 89.9, label: '6,000 分钟' },
  ],
  multipliers: {
    transcription: 1,
    realtimeText: 2,
    realtimeVoice: 3,
    interpretation: 3,
    askVamx: 0,
    summaryFirst: 0,
    summaryRegenerate: 0,
  },
  warningThresholdsMin: [30, 10, 5],
};

export function formatDateISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatTimestampNow(): string {
  const d = new Date();
  return `${formatDateISO(d)} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export function addMonthsISO(dateStr: string, months: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00`) : new Date();
  const next = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  return formatDateISO(next);
}

export function nextNaturalMonthResetISO(now = new Date()): string {
  return formatDateISO(new Date(now.getFullYear(), now.getMonth() + 1, 1));
}

export function formatPriceCny(price: number): string {
  return Number.isInteger(price) ? `¥${price}` : `¥${price.toFixed(1)}`;
}

/**
 * Safely migrate legacy QuotaState into FIFO QuotaBucket[] model without clearing
 * existing balances, legacy credits, or transaction history.
 */
export function ensureQuotaBuckets(
  state: QuotaState,
  config: BillingConfig = DEFAULT_BILLING_CONFIG
): QuotaState {
  if (Array.isArray(state.buckets) && state.buckets.length > 0) {
    return state;
  }

  const nowDate = formatDateISO(new Date());
  const buckets: QuotaBucket[] = [];
  const monthlyRemaining = Math.max(0, state.monthlyTotalMin - state.monthlyUsedMin);

  buckets.push({
    id: `bkt-monthly-${state.planTier}`,
    source: state.planTier === 'pro' ? 'membership' : 'free',
    label: state.planTier === 'pro' ? '专业版月度额度' : '免费版月度额度',
    totalMin: state.monthlyTotalMin,
    remainingMin: monthlyRemaining,
    expiresAt: state.monthlyResetDate || nextNaturalMonthResetISO(),
    createdAt: nowDate,
  });

  if (state.permanentBonusMin > 0) {
    const refEarned = state.ledger
      .filter((tx) => tx.type === 'referral' && tx.minutesDelta > 0)
      .reduce((sum, tx) => sum + tx.minutesDelta, 0);
    const refMin = Math.min(state.permanentBonusMin, refEarned);
    const topupMin = Math.max(0, state.permanentBonusMin - refMin);

    if (topupMin > 0) {
      buckets.push({
        id: 'bkt-topup-migrated',
        source: 'topup',
        label: '充值额度（历史保留）',
        totalMin: topupMin,
        remainingMin: topupMin,
        expiresAt: addMonthsISO(nowDate, config.topupValidityMonths),
        createdAt: nowDate,
      });
    }
    if (refMin > 0) {
      buckets.push({
        id: 'bkt-referral-migrated',
        source: 'referral',
        label: '邀请奖励额度',
        totalMin: refMin,
        remainingMin: refMin,
        expiresAt: null,
        createdAt: nowDate,
      });
    }
  }

  return {
    ...state,
    billingCycle: state.billingCycle || (state.planTier === 'pro' ? 'monthly' : undefined),
    buckets,
    processedSessionKeys: state.processedSessionKeys || [],
  };
}

export function isBucketExpired(bucket: QuotaBucket, todayISO = formatDateISO(new Date())): boolean {
  if (!bucket.expiresAt) return false;
  return bucket.expiresAt < todayISO;
}

/**
 * Sort active buckets in FIFO consumption order:
 * 1) Non-expired buckets with earliest expiresAt first
 * 2) Permanent buckets (expiresAt === null) last
 */
export function sortBucketsFifo(buckets: QuotaBucket[]): QuotaBucket[] {
  return [...buckets].sort((a, b) => {
    if (a.expiresAt === null && b.expiresAt === null) return a.createdAt.localeCompare(b.createdAt);
    if (a.expiresAt === null) return 1;
    if (b.expiresAt === null) return -1;
    return a.expiresAt.localeCompare(b.expiresAt);
  });
}

export interface BucketSummary {
  totalAvailableMin: number;
  monthlyTotalMin: number;
  monthlyUsedMin: number;
  monthlyRemainingMin: number;
  extraRemainingMin: number;
  topupRemainingMin: number;
  referralRemainingMin: number;
  legacyRemainingMin: number;
  sortedActiveBuckets: QuotaBucket[];
}

export function computeBucketSummary(
  state: QuotaState,
  config: BillingConfig = DEFAULT_BILLING_CONFIG
): BucketSummary {
  const normalized = ensureQuotaBuckets(state, config);
  const todayISO = formatDateISO(new Date());
  const buckets = normalized.buckets || [];

  const active = sortBucketsFifo(buckets.filter((b) => !isBucketExpired(b, todayISO)));

  const monthlyBuckets = active.filter((b) => b.source === 'free' || b.source === 'membership');
  const topupRemainingMin = active
    .filter((b) => b.source === 'topup')
    .reduce((s, b) => s + Math.max(0, b.remainingMin), 0);
  const referralRemainingMin = active
    .filter((b) => b.source === 'referral')
    .reduce((s, b) => s + Math.max(0, b.remainingMin), 0);
  const legacyRemainingMin = active
    .filter((b) => b.source === 'legacy')
    .reduce((s, b) => s + Math.max(0, b.remainingMin), 0);

  const monthlyTotalMin =
    monthlyBuckets.length > 0
      ? monthlyBuckets.reduce((s, b) => s + Math.max(0, b.totalMin), 0)
      : state.monthlyTotalMin;
  const monthlyRemainingMin =
    monthlyBuckets.length > 0
      ? monthlyBuckets.reduce((s, b) => s + Math.max(0, b.remainingMin), 0)
      : Math.max(0, state.monthlyTotalMin - state.monthlyUsedMin);
  const monthlyUsedMin = Math.max(0, monthlyTotalMin - monthlyRemainingMin);
  const extraRemainingMin = topupRemainingMin + referralRemainingMin + legacyRemainingMin;
  const totalAvailableMin = monthlyRemainingMin + extraRemainingMin;

  return {
    totalAvailableMin,
    monthlyTotalMin,
    monthlyUsedMin,
    monthlyRemainingMin,
    extraRemainingMin,
    topupRemainingMin,
    referralRemainingMin,
    legacyRemainingMin,
    sortedActiveBuckets: active,
  };
}

export function syncSummaryFields(state: QuotaState, config: BillingConfig): QuotaState {
  const summary = computeBucketSummary(state, config);
  return {
    ...state,
    monthlyTotalMin: summary.monthlyTotalMin,
    monthlyUsedMin: summary.monthlyUsedMin,
    permanentBonusMin: summary.extraRemainingMin,
  };
}

export interface DeductQuotaParams {
  serviceKey: MeteredServiceKey;
  rawMinutes: number; // actual elapsed/audio minutes (>= 0)
  rawDurationSec?: number;
  sessionKey: string; // idempotency key so retries never double charge
  title: string;
  detailPrefix?: string;
}

export interface DeductQuotaResult {
  ok: boolean;
  deduplicated?: boolean;
  consumedMin: number;
  shortfallMin: number;
  multiplier: number;
  breakdownText: string;
  nextState: QuotaState;
}

/**
 * Strictly idempotent FIFO deduction engine.
 * - Never charges negative or pushes balance below 0
 * - Never double-charges the same sessionKey
 * - Consumes earliest-expiring non-expired bucket first; permanent buckets last
 */
export function deductQuotaFifo(
  state: QuotaState,
  config: BillingConfig,
  params: DeductQuotaParams
): DeductQuotaResult {
  const normalized = ensureQuotaBuckets(state, config);
  const existingKeys = normalized.processedSessionKeys || [];

  if (params.sessionKey && existingKeys.includes(params.sessionKey)) {
    return {
      ok: true,
      deduplicated: true,
      consumedMin: 0,
      shortfallMin: 0,
      multiplier: config.multipliers[params.serviceKey] ?? 1,
      breakdownText: '已幂等去重，本次未重复扣费',
      nextState: normalized,
    };
  }

  const multiplier = Math.max(0, Number(config.multipliers[params.serviceKey] ?? 1));
  const requiredMin = Math.max(0, Math.ceil(Math.max(0, params.rawMinutes) * multiplier));

  if (requiredMin === 0) {
    return {
      ok: true,
      consumedMin: 0,
      shortfallMin: 0,
      multiplier,
      breakdownText: '当前功能免费/包含在服务中（0 分钟扣减）',
      nextState: {
        ...normalized,
        processedSessionKeys: params.sessionKey
          ? [...existingKeys, params.sessionKey].slice(-200)
          : existingKeys,
      },
    };
  }

  const todayISO = formatDateISO(new Date());
  const allBuckets = normalized.buckets || [];
  const availableTotal = allBuckets
    .filter((b) => !isBucketExpired(b, todayISO))
    .reduce((sum, b) => sum + Math.max(0, b.remainingMin), 0);

  if (requiredMin > availableTotal) {
    return {
      ok: false,
      consumedMin: 0,
      shortfallMin: requiredMin - availableTotal,
      multiplier,
      breakdownText: `余额不足，需 ${requiredMin} 分钟，当前可用 ${availableTotal} 分钟`,
      nextState: normalized,
    };
  }

  // Clone and deduct in FIFO expiry order
  const sortedIds = sortBucketsFifo(
    allBuckets.filter((b) => !isBucketExpired(b, todayISO) && b.remainingMin > 0)
  ).map((b) => b.id);

  let remainingToDeduct = requiredMin;
  const bucketMap = new Map(allBuckets.map((b) => [b.id, { ...b }]));
  const parts: string[] = [];
  let primaryBucketType: QuotaTransaction['bucket'] = 'monthly';

  for (const id of sortedIds) {
    if (remainingToDeduct <= 0) break;
    const bkt = bucketMap.get(id);
    if (!bkt || bkt.remainingMin <= 0) continue;
    const take = Math.min(bkt.remainingMin, remainingToDeduct);
    bkt.remainingMin -= take;
    remainingToDeduct -= take;
    parts.push(`${bkt.label} -${take}分`);
    if (parts.length === 1) {
      primaryBucketType =
        bkt.source === 'topup'
          ? 'topup'
          : bkt.source === 'legacy'
          ? 'legacy'
          : bkt.source === 'referral'
          ? 'permanent'
          : 'monthly';
    }
  }

  const nextBuckets = Array.from(bucketMap.values());
  const withBuckets = syncSummaryFields(
    {
      ...normalized,
      buckets: nextBuckets,
      processedSessionKeys: params.sessionKey
        ? [...existingKeys, params.sessionKey].slice(-200)
        : existingKeys,
    },
    config
  );
  const nextAvail = computeBucketSummary(withBuckets, config).totalAvailableMin;
  const breakdownText = parts.join('、');
  const rateDetail = multiplier > 1 ? ` · 倍率 ${multiplier}x` : '';
  const tx: QuotaTransaction = {
    id: `qt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatTimestampNow(),
    type: 'deduct',
    bucket: primaryBucketType,
    minutesDelta: -requiredMin,
    balanceAfterMin: nextAvail,
    title: params.title,
    detail: `${params.detailPrefix ? `${params.detailPrefix} · ` : ''}${breakdownText}${rateDetail}`,
    serviceKey: params.serviceKey,
    rawDurationSec: params.rawDurationSec,
    multiplier,
    sessionKey: params.sessionKey,
  };

  return {
    ok: true,
    consumedMin: requiredMin,
    shortfallMin: 0,
    multiplier,
    breakdownText,
    nextState: {
      ...withBuckets,
      ledger: [tx, ...withBuckets.ledger],
    },
  };
}

/**
 * Upgrade / renew / downgrade membership immediately without clearing topup/referral/legacy buckets.
 * Monthly quota is replaced (not stacked with free tier).
 */
export function applyMembershipChange(
  state: QuotaState,
  config: BillingConfig,
  tier: PlanTier,
  billingCycle: BillingCycle = 'monthly',
  reason: 'purchase' | 'renew' | 'expire' = 'purchase'
): QuotaState {
  const normalized = ensureQuotaBuckets(state, config);
  const todayISO = formatDateISO(new Date());
  const nextReset = nextNaturalMonthResetISO();

  const nonMonthlyBuckets = (normalized.buckets || []).filter(
    (b) => b.source !== 'free' && b.source !== 'membership'
  );

  const newMonthlyTotal = tier === 'pro' ? config.proMonthlyMin : config.freeMonthlyMin;
  const newExpiresAt =
    tier === 'pro'
      ? reason === 'renew'
        ? addMonthsISO(
            normalized.planTier === 'pro' && /^\d{4}-\d{2}-\d{2}$/.test(normalized.planExpiresAt)
              ? normalized.planExpiresAt
              : todayISO,
            billingCycle === 'yearly' ? 12 : 1
          )
        : addMonthsISO(todayISO, billingCycle === 'yearly' ? 12 : 1)
      : '永久免费';

  const newMonthlyBucket: QuotaBucket = {
    id: `bkt-${tier}-${Date.now()}`,
    source: tier === 'pro' ? 'membership' : 'free',
    label:
      tier === 'pro'
        ? billingCycle === 'yearly'
          ? '专业年度版月度额度'
          : '专业月度版月度额度'
        : '免费版月度额度',
    totalMin: newMonthlyTotal,
    remainingMin: newMonthlyTotal,
    expiresAt: nextReset,
    createdAt: todayISO,
  };

  const withBuckets = syncSummaryFields(
    {
      ...normalized,
      planTier: tier,
      billingCycle: tier === 'pro' ? billingCycle : undefined,
      monthlyResetDate: nextReset,
      planExpiresAt: newExpiresAt,
      buckets: [newMonthlyBucket, ...nonMonthlyBuckets],
    },
    config
  );
  const nextAvail = computeBucketSummary(withBuckets, config).totalAvailableMin;

  const tx: QuotaTransaction = {
    id: `qt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatTimestampNow(),
    type: reason === 'expire' ? 'expire' : reason === 'renew' ? 'upgrade' : 'monthly-grant',
    bucket: 'monthly',
    minutesDelta: newMonthlyTotal,
    balanceAfterMin: nextAvail,
    title:
      reason === 'expire'
        ? '会员到期，已自动恢复免费版'
        : tier === 'pro'
        ? reason === 'renew'
          ? billingCycle === 'yearly'
            ? `专业年度版续订（${formatPriceCny(config.proYearlyPriceCny)}/年）`
            : `专业月度版续订（${formatPriceCny(config.proMonthlyPriceCny)}/月）`
          : billingCycle === 'yearly'
          ? `开通专业年度版（${formatPriceCny(config.proYearlyPriceCny)}/年）`
          : `开通专业月度版（${formatPriceCny(config.proMonthlyPriceCny)}/月）`
        : '恢复免费版月度额度',
    detail:
      reason === 'expire'
        ? `全功能继续开放；已恢复每月 ${newMonthlyTotal.toLocaleString()} 分钟免费额度，未过期充值额度继续有效`
        : `立即生效：本月总额度更新为 ${newMonthlyTotal.toLocaleString()} 分钟（不叠加免费额度，不清除已有充值余额）`,
  };

  return {
    ...withBuckets,
    ledger: [tx, ...withBuckets.ledger],
  };
}

/**
 * Add a top-up minute pack valid for config.topupValidityMonths months,
 * cumulative and unaffected by membership expiry.
 */
export function applyTopupPack(
  state: QuotaState,
  config: BillingConfig,
  minutes: number,
  priceLabel: string
): QuotaState {
  const normalized = ensureQuotaBuckets(state, config);
  const todayISO = formatDateISO(new Date());
  const expiryISO = addMonthsISO(todayISO, config.topupValidityMonths);

  const newBucket: QuotaBucket = {
    id: `bkt-topup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    source: 'topup',
    label: `充值包（${minutes.toLocaleString()}分）`,
    totalMin: minutes,
    remainingMin: minutes,
    expiresAt: expiryISO,
    createdAt: todayISO,
  };

  const withBuckets = syncSummaryFields(
    {
      ...normalized,
      buckets: [...(normalized.buckets || []), newBucket],
    },
    config
  );
  const nextAvail = computeBucketSummary(withBuckets, config).totalAvailableMin;

  const tx: QuotaTransaction = {
    id: `qt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formatTimestampNow(),
    type: 'topup',
    bucket: 'topup',
    minutesDelta: minutes,
    balanceAfterMin: nextAvail,
    title: `分钟充值包（${priceLabel}）`,
    detail: `到账 ${minutes.toLocaleString()} 分钟，有效期 ${config.topupValidityMonths} 个月（至 ${expiryISO}），不受会员到期影响`,
  };

  return {
    ...withBuckets,
    ledger: [tx, ...withBuckets.ledger],
  };
}

export function computeEquivalentDurations(totalAvailableMin: number, config: BillingConfig) {
  const safe = Math.max(0, totalAvailableMin);
  const m = config.multipliers;
  return {
    transcriptionMin: m.transcription > 0 ? Math.floor(safe / m.transcription) : safe,
    realtimeTextMin: m.realtimeText > 0 ? Math.floor(safe / m.realtimeText) : safe,
    realtimeVoiceMin: m.realtimeVoice > 0 ? Math.floor(safe / m.realtimeVoice) : safe,
    interpretationMin: m.interpretation > 0 ? Math.floor(safe / m.interpretation) : safe,
  };
}

export function getThresholdAlertLevel(
  estimatedRemainingMin: number,
  thresholds: [number, number, number] = [30, 10, 5]
): 30 | 10 | 5 | null {
  const sorted = [...thresholds].sort((a, b) => a - b); // [5, 10, 30]
  if (estimatedRemainingMin <= sorted[0]) return 5;
  if (estimatedRemainingMin <= sorted[1]) return 10;
  if (estimatedRemainingMin <= sorted[2]) return 30;
  return null;
}

/**
 * Generate clean QA / acceptance test personas while retaining legacy migration examples.
 */
export function buildTestPersonaQuota(
  persona: TestPersonaKey,
  config: BillingConfig
): QuotaState {
  const todayISO = formatDateISO(new Date());
  const nextReset = nextNaturalMonthResetISO();
  const topupExpiry = addMonthsISO(todayISO, config.topupValidityMonths);
  const nowTs = formatTimestampNow();

  const legacyBucket: QuotaBucket = {
    id: 'bkt-legacy-demo',
    source: 'legacy',
    label: '历史积分迁移额度',
    totalMin: 120,
    remainingMin: 120,
    expiresAt: null,
    createdAt: '2026-06-01',
  };

  if (persona === 'free') {
    const base: QuotaState = {
      planTier: 'free',
      monthlyTotalMin: config.freeMonthlyMin,
      monthlyUsedMin: 40,
      monthlyResetDate: nextReset,
      planExpiresAt: '永久免费',
      permanentBonusMin: 120,
      legacyPoints: 1200,
      legacyNote: '老用户历史积分已保留，待迁移方案确认后统一结算。',
      buckets: [
        {
          id: 'bkt-free-qa',
          source: 'free',
          label: '免费版月度额度',
          totalMin: config.freeMonthlyMin,
          remainingMin: Math.max(0, config.freeMonthlyMin - 40),
          expiresAt: nextReset,
          createdAt: todayISO,
        },
        legacyBucket,
      ],
      processedSessionKeys: [],
      ledger: [
        {
          id: 'qa-free-1',
          timestamp: nowTs,
          type: 'monthly-grant',
          bucket: 'monthly',
          minutesDelta: config.freeMonthlyMin,
          balanceAfterMin: config.freeMonthlyMin + 120,
          title: '切换为验收视角：免费版用户',
          detail: `全功能开放，每月 ${config.freeMonthlyMin} 分钟自然月刷新`,
        },
      ],
    };
    return syncSummaryFields(base, config);
  }

  if (persona === 'pro-monthly') {
    const base: QuotaState = {
      planTier: 'pro',
      billingCycle: 'monthly',
      monthlyTotalMin: config.proMonthlyMin,
      monthlyUsedMin: 120,
      monthlyResetDate: nextReset,
      planExpiresAt: addMonthsISO(todayISO, 1),
      permanentBonusMin: 420,
      legacyPoints: 1200,
      buckets: [
        {
          id: 'bkt-pro-m-qa',
          source: 'membership',
          label: '专业月度版月度额度',
          totalMin: config.proMonthlyMin,
          remainingMin: Math.max(0, config.proMonthlyMin - 120),
          expiresAt: nextReset,
          createdAt: todayISO,
        },
        {
          id: 'bkt-topup-qa',
          source: 'topup',
          label: '充值包（300分）',
          totalMin: 300,
          remainingMin: 300,
          expiresAt: topupExpiry,
          createdAt: todayISO,
        },
        legacyBucket,
      ],
      processedSessionKeys: [],
      ledger: [
        {
          id: 'qa-pm-1',
          timestamp: nowTs,
          type: 'monthly-grant',
          bucket: 'monthly',
          minutesDelta: config.proMonthlyMin,
          balanceAfterMin: Math.max(0, config.proMonthlyMin - 120) + 420,
          title: `切换为验收视角：专业月度会员（${formatPriceCny(config.proMonthlyPriceCny)}/月）`,
          detail: `每月 ${config.proMonthlyMin.toLocaleString()} 分钟，不叠加免费额度`,
        },
      ],
    };
    return syncSummaryFields(base, config);
  }

  if (persona === 'pro-yearly') {
    const base: QuotaState = {
      planTier: 'pro',
      billingCycle: 'yearly',
      monthlyTotalMin: config.proMonthlyMin,
      monthlyUsedMin: 0,
      monthlyResetDate: nextReset,
      planExpiresAt: addMonthsISO(todayISO, 12),
      permanentBonusMin: 600,
      legacyPoints: 2400,
      buckets: [
        {
          id: 'bkt-pro-y-qa',
          source: 'membership',
          label: '专业年度版月度额度',
          totalMin: config.proMonthlyMin,
          remainingMin: config.proMonthlyMin,
          expiresAt: nextReset,
          createdAt: todayISO,
        },
        {
          id: 'bkt-topup-y-qa',
          source: 'topup',
          label: '充值包（600分）',
          totalMin: 600,
          remainingMin: 600,
          expiresAt: topupExpiry,
          createdAt: todayISO,
        },
      ],
      processedSessionKeys: [],
      ledger: [
        {
          id: 'qa-py-1',
          timestamp: nowTs,
          type: 'monthly-grant',
          bucket: 'monthly',
          minutesDelta: config.proMonthlyMin,
          balanceAfterMin: config.proMonthlyMin + 600,
          title: `切换为验收视角：专业年度会员（${formatPriceCny(config.proYearlyPriceCny)}/年）`,
          detail: `全年 ${(config.proMonthlyMin * 12).toLocaleString()} 分钟，按月发放 ${config.proMonthlyMin.toLocaleString()} 分钟/月`,
        },
      ],
    };
    return syncSummaryFields(base, config);
  }

  if (persona === 'topup-only') {
    const base: QuotaState = {
      planTier: 'free',
      monthlyTotalMin: config.freeMonthlyMin,
      monthlyUsedMin: config.freeMonthlyMin,
      monthlyResetDate: nextReset,
      planExpiresAt: '永久免费',
      permanentBonusMin: 1200,
      buckets: [
        {
          id: 'bkt-free-empty',
          source: 'free',
          label: '免费版月度额度（已用完）',
          totalMin: config.freeMonthlyMin,
          remainingMin: 0,
          expiresAt: nextReset,
          createdAt: todayISO,
        },
        {
          id: 'bkt-topup-only-qa',
          source: 'topup',
          label: '充值包（1,200分）',
          totalMin: 1200,
          remainingMin: 1200,
          expiresAt: topupExpiry,
          createdAt: todayISO,
        },
      ],
      processedSessionKeys: [],
      ledger: [
        {
          id: 'qa-to-1',
          timestamp: nowTs,
          type: 'topup',
          bucket: 'topup',
          minutesDelta: 1200,
          balanceAfterMin: 1200,
          title: '切换为验收视角：仅充值用户（未开会员）',
          detail: `所有功能开放，可直接购买与消耗 24 个月有效充值包`,
        },
      ],
    };
    return syncSummaryFields(base, config);
  }

  if (persona === 'expired') {
    const base: QuotaState = {
      planTier: 'free',
      monthlyTotalMin: config.freeMonthlyMin,
      monthlyUsedMin: 0,
      monthlyResetDate: nextReset,
      planExpiresAt: '已到期（自动恢复免费版）',
      permanentBonusMin: 240,
      buckets: [
        {
          id: 'bkt-free-exp',
          source: 'free',
          label: '免费版月度额度',
          totalMin: config.freeMonthlyMin,
          remainingMin: config.freeMonthlyMin,
          expiresAt: nextReset,
          createdAt: todayISO,
        },
        {
          id: 'bkt-topup-exp',
          source: 'topup',
          label: '充值包（240分·继续有效）',
          totalMin: 240,
          remainingMin: 240,
          expiresAt: topupExpiry,
          createdAt: '2026-10-01',
        },
      ],
      processedSessionKeys: [],
      ledger: [
        {
          id: 'qa-exp-1',
          timestamp: nowTs,
          type: 'expire',
          bucket: 'monthly',
          minutesDelta: config.freeMonthlyMin,
          balanceAfterMin: config.freeMonthlyMin + 240,
          title: '切换为验收视角：会员到期用户',
          detail: '会员到期自动恢复免费版，所有功能继续开放，未过期充值包 240 分钟继续有效',
        },
      ],
    };
    return syncSummaryFields(base, config);
  }

  // exhausted
  const base: QuotaState = {
    planTier: 'free',
    monthlyTotalMin: config.freeMonthlyMin,
    monthlyUsedMin: config.freeMonthlyMin,
    monthlyResetDate: nextReset,
    planExpiresAt: '永久免费',
    permanentBonusMin: 0,
    buckets: [
      {
        id: 'bkt-free-zero',
        source: 'free',
        label: '免费版月度额度',
        totalMin: config.freeMonthlyMin,
        remainingMin: 0,
        expiresAt: nextReset,
        createdAt: todayISO,
      },
    ],
    processedSessionKeys: [],
    ledger: [
      {
        id: 'qa-zero-1',
        timestamp: nowTs,
        type: 'deduct',
        bucket: 'monthly',
        minutesDelta: -config.freeMonthlyMin,
        balanceAfterMin: 0,
        title: '切换为验收视角：余额耗尽用户',
        detail: '仅暂停需消耗额度的 AI 服务，历史录音/转写查看、编辑与导出不受影响',
      },
    ],
  };
  return syncSummaryFields(base, config);
}
