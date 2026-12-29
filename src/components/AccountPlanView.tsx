import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  FileAudio,
  FlaskConical,
  HelpCircle,
  KeyRound,
  Languages,
  Lock,
  Mail,
  MapPin,
  Mic,
  Phone,
  Radio,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  User,
  Zap,
} from 'lucide-react';
import planQuotaArt from '../assets/images/plan_quota_hero_art_1798531620880.jpg';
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

interface ProfileData {
  name: string;
  birthday: string;
  gender: 'unset' | 'male' | 'female' | 'other';
  email: string;
  phone: string;
  workAddress: string;
  homeAddress: string;
  avatarUrl: string;
  passwordUpdatedAt: string;
}

const PROFILE_STORAGE_KEY = 'vamx_account_profile_v1';

const DEFAULT_PROFILE: ProfileData = {
  name: '张明',
  birthday: '',
  gender: 'unset',
  email: 'oaoemin@gmail.com',
  phone: '17621682128',
  workAddress: '',
  homeAddress: '',
  avatarUrl: '',
  passwordUpdatedAt: '2025-06-26 09:28:15',
};

const GENDER_LABELS: Record<ProfileData['gender'], string> = {
  unset: '未设置',
  male: '男',
  female: '女',
  other: '保密',
};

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

type EditableProfileField =
  | 'name'
  | 'birthday'
  | 'gender'
  | 'email'
  | 'phone'
  | 'workAddress'
  | 'homeAddress';

function loadProfile(): ProfileData {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<ProfileData>;
    return { ...DEFAULT_PROFILE, ...parsed };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function formatNowDateTime(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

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
  const [toast, setToast] = useState<{ msg: string; tone?: 'success' | 'error' } | null>(null);

  // Plan tab state
  const [selectedPackMin, setSelectedPackMin] = useState<number>(
    billingConfig.topupPacks[2]?.minutes || 1200
  );
  const [ledgerPageSize, setLedgerPageSize] = useState<number>(10);
  const [ledgerPage, setLedgerPage] = useState<number>(1);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | QuotaTransaction['type']>('all');
  const [showFifoBuckets, setShowFifoBuckets] = useState(false);
  const [showDeductionRules, setShowDeductionRules] = useState(false);
  const [heroArtFailed, setHeroArtFailed] = useState(false);

  // Admin billing config draft state
  const [configDraft, setConfigDraft] = useState<BillingConfig>(billingConfig);
  const [configSaving, setConfigSaving] = useState(false);

  // Profile state
  const [profile, setProfile] = useState<ProfileData>(() => loadProfile());
  const [editingField, setEditingField] = useState<EditableProfileField | null>(null);
  const [fieldDraft, setFieldDraft] = useState<string>('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Password state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwdChars, setShowPwdChars] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Speech line draft state
  const [draftLineId, setDraftLineId] = useState<string>(defaultSpeechLineId);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setConfigDraft(billingConfig);
  }, [billingConfig]);

  useEffect(() => {
    setDraftLineId(defaultSpeechLineId);
  }, [defaultSpeechLineId]);

  useEffect(() => {
    setLedgerPage(1);
  }, [ledgerFilter, ledgerPageSize]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota issues
    }
  }, [profile]);

  const flashNotice = (msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3000);
  };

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
  const totalPages = Math.max(1, Math.ceil(filteredLedger.length / ledgerPageSize));
  const safePage = Math.min(ledgerPage, totalPages);
  const visibleLedger = filteredLedger.slice(
    (safePage - 1) * ledgerPageSize,
    safePage * ledgerPageSize
  );

  const navItems: Array<{ id: AccountSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'plan', label: '我的套餐', icon: <Crown className="w-4 h-4" /> },
    { id: 'speechline', label: t.header.speechLineMenu, icon: <Radio className="w-4 h-4" /> },
    { id: 'profile', label: t.header.profileMenu, icon: <User className="w-4 h-4" /> },
    { id: 'password', label: '密码与安全', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'config', label: '计费后台配置', icon: <SlidersHorizontal className="w-4 h-4" /> },
  ];

  const handleScrollToRecharge = () => {
    const el = document.getElementById('vamx-minute-recharge');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else onGoToPricing();
  };

  const handleSaveConfig = async () => {
    setConfigSaving(true);
    try {
      await onSaveBillingConfig?.(configDraft);
      flashNotice('后台计费配置已保存并全端生效');
    } finally {
      setConfigSaving(false);
    }
  };

  const beginEditField = (field: EditableProfileField) => {
    setEditingField(field);
    setFieldDraft(profile[field] || '');
  };

  const cancelEditField = () => {
    setEditingField(null);
    setFieldDraft('');
  };

  const commitEditField = (field: EditableProfileField) => {
    const trimmed = fieldDraft.trim();
    if (field === 'name' && !trimmed) {
      flashNotice('姓名不能为空', 'error');
      return;
    }
    if (field === 'email' && trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      flashNotice('请输入有效的邮箱地址', 'error');
      return;
    }
    setProfile((prev) => ({
      ...prev,
      [field]: field === 'gender' ? (trimmed as ProfileData['gender']) : trimmed,
    }));
    setEditingField(null);
    setFieldDraft('');
    flashNotice('个人资料已保存');
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      flashNotice('请选择图片文件', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfile((prev) => ({ ...prev, avatarUrl: reader.result as string }));
        flashNotice('头像已更新');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (!oldPassword.trim()) {
      setPwdError('请输入当前密码');
      return;
    }
    if (newPassword.length < 8) {
      setPwdError('新密码长度至少为 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('两次输入的新密码不一致');
      return;
    }
    setProfile((prev) => ({ ...prev, passwordUpdatedAt: formatNowDateTime() }));
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswordForm(false);
    flashNotice('登录密码已更新');
  };

  const handleSaveSpeechLine = () => {
    if (draftLineId === defaultSpeechLineId) return;
    onChangeDefaultSpeechLine(draftLineId);
    const chosen = SPEECH_LINES.find((l) => l.id === draftLineId);
    flashNotice(`已将「${chosen?.name || draftLineId}」设为默认翻译线路`);
  };

  const tierTitle =
    quota.planTier === 'pro'
      ? quota.billingCycle === 'yearly'
        ? '专业年度版'
        : '专业月度版'
      : '免费版';

  const initials = (profile.name.trim()[0] || 'V').toUpperCase();

  const renderProfileRow = (opts: {
    field: EditableProfileField;
    label: string;
    valueDisplay: string;
    isPlaceholder?: boolean;
    inputType?: 'text' | 'date' | 'email' | 'tel' | 'select';
    placeholder?: string;
    mono?: boolean;
  }) => {
    const isEditing = editingField === opts.field;
    return (
      <div className="px-6 py-4 transition-colors hover:bg-slate-50/60">
        {!isEditing ? (
          <button
            type="button"
            onClick={() => beginEditField(opts.field)}
            className="w-full flex items-center justify-between gap-4 text-left group"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-6 min-w-0 flex-1">
              <span className="text-xs font-medium text-slate-500 sm:w-28 shrink-0">
                {opts.label}
              </span>
              <span
                className={`text-sm truncate ${
                  opts.isPlaceholder
                    ? 'text-slate-400'
                    : opts.mono
                    ? 'font-mono text-slate-800'
                    : 'font-medium text-slate-900'
                }`}
              >
                {opts.valueDisplay}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 shrink-0 transition-colors" />
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-xs font-medium text-slate-500 sm:w-28 shrink-0">
              {opts.label}
            </span>
            <div className="flex-1 flex flex-wrap items-center gap-2">
              {opts.inputType === 'select' ? (
                <select
                  value={fieldDraft}
                  onChange={(e) => setFieldDraft(e.target.value)}
                  autoFocus
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 min-w-[160px]"
                >
                  <option value="unset">未设置</option>
                  <option value="male">男</option>
                  <option value="female">女</option>
                  <option value="other">保密</option>
                </select>
              ) : (
                <input
                  type={opts.inputType || 'text'}
                  value={fieldDraft}
                  onChange={(e) => setFieldDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEditField(opts.field);
                    if (e.key === 'Escape') cancelEditField();
                  }}
                  placeholder={opts.placeholder}
                  autoFocus
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 flex-1 min-w-[200px]"
                />
              )}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => commitEditField(opts.field)}
                  className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
                >
                  保存
                </button>
                <button
                  type="button"
                  onClick={cancelEditField}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium transition-colors"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col lg:flex-row">
      {/* Left Settings Sidebar */}
      <aside className="w-full lg:w-[228px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 px-3 py-5 lg:py-7">
        <div className="px-3 mb-3 text-[11px] font-semibold tracking-wider text-slate-400 hidden lg:block">
          账号与设置
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
          {navItems.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`shrink-0 lg:w-full px-3 py-2.5 rounded-xl text-[13px] font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className={active ? 'text-[#2563EB]' : 'text-slate-400'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main
        className={`flex-1 px-5 sm:px-8 lg:px-10 py-8 lg:py-10 mx-auto w-full space-y-6 ${
          subTab === 'plan' ? 'max-w-[1120px]' : 'max-w-[900px]'
        }`}
      >
        {toast && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 shadow-sm ${
              toast.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.msg}</span>
          </div>
        )}

        {/* ==================== PLAN ==================== */}
        {subTab === 'plan' && (() => {
          const totalPool = Math.max(0, summary.totalAvailableMin);
          const segments = [
            {
              key: 'monthly',
              label: '月度剩余',
              value: summary.monthlyRemainingMin,
              color: '#2563EB',
              dotClass: 'bg-[#2563EB]',
              textClass: 'text-[#2563EB]',
            },
            {
              key: 'topup',
              label: '购买充值',
              value: summary.topupRemainingMin,
              color: '#0EA5E9',
              dotClass: 'bg-sky-500',
              textClass: 'text-sky-700',
            },
            {
              key: 'referral',
              label: '邀请奖励',
              value: summary.referralRemainingMin,
              color: '#10B981',
              dotClass: 'bg-emerald-500',
              textClass: 'text-emerald-700',
            },
            {
              key: 'legacy',
              label: '历史迁移',
              value: summary.legacyRemainingMin,
              color: '#F59E0B',
              dotClass: 'bg-amber-500',
              textClass: 'text-amber-700',
            },
          ];

          const ringSize = 104;
          const ringStroke = 9;
          const ringRadius = (ringSize - ringStroke) / 2;
          const ringCircumference = 2 * Math.PI * ringRadius;
          const ringOffset = ringCircumference * (1 - monthlyPct / 100);

          const equivRows = [
            {
              label: '音视频转写',
              sub: '含首次 AI 总结与思维导图',
              rate: `${billingConfig.multipliers.transcription}x`,
              value: equiv.transcriptionMin,
              barClass: 'bg-[#2563EB]',
              iconBg: 'bg-[#EEF4FF] text-[#2563EB]',
              icon: <FileAudio className="w-4 h-4" />,
            },
            {
              label: '实时文字翻译',
              sub: '跨语种实时双语字幕',
              rate: `${billingConfig.multipliers.realtimeText}x`,
              value: equiv.realtimeTextMin,
              barClass: 'bg-sky-500',
              iconBg: 'bg-sky-50 text-sky-600',
              icon: <Languages className="w-4 h-4" />,
            },
            {
              label: '实时语音翻译',
              sub: '含实时语音合成播报',
              rate: `${billingConfig.multipliers.realtimeVoice}x`,
              value: equiv.realtimeVoiceMin,
              barClass: 'bg-indigo-500',
              iconBg: 'bg-indigo-50 text-indigo-600',
              icon: <Mic className="w-4 h-4" />,
            },
            {
              label: '会议同声传译',
              sub: '不按参会人数与语种数叠加',
              rate: `${billingConfig.multipliers.interpretation}x`,
              value: equiv.interpretationMin,
              barClass: 'bg-[#1D4ED8]',
              iconBg: 'bg-[#EEF4FF] text-[#1D4ED8]',
              icon: <AudioLines className="w-4 h-4" />,
            },
          ];
          const maxEquiv = Math.max(
            1,
            ...equivRows.map((item) => item.value)
          );

          const recentChartTx = filteredLedger.slice(0, 14).reverse();
          const maxChartDelta = Math.max(
            10,
            ...recentChartTx.map((tx) => Math.abs(tx.minutesDelta))
          );
          const totalInflow = filteredLedger
            .filter((tx) => tx.minutesDelta > 0)
            .reduce((acc, tx) => acc + tx.minutesDelta, 0);
          const totalOutflow = filteredLedger
            .filter((tx) => tx.minutesDelta < 0)
            .reduce((acc, tx) => acc + Math.abs(tx.minutesDelta), 0);

          const sourceBarClass = (source: string) => {
            if (source === 'membership' || source === 'free') return 'bg-[#2563EB]';
            if (source === 'topup') return 'bg-sky-500';
            if (source === 'referral') return 'bg-emerald-500';
            return 'bg-amber-500';
          };

          return (
            <>
              <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">我的套餐</h1>
                  <p className="text-sm text-slate-500 mt-1 tabular-nums">
                    {tierTitle} · 每月 {summary.monthlyTotalMin.toLocaleString()} 分钟 · 全功能已开放
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoToPricing}
                  className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:border-[#2563EB]/40 hover:text-[#2563EB] text-xs font-medium text-slate-700 inline-flex items-center gap-1 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
                >
                  <span>查看套餐定价</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </header>

              {/* Hero Asset Overview Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_6px_28px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-[1.28fr_0.72fr] items-stretch">
                  {/* Left: Ring Gauge + Balance + Composition */}
                  <div className="p-6 sm:p-7 space-y-6 flex flex-col justify-between">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg font-bold text-[#0F172A]">{tierTitle}</span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            生效中
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {quota.planTier === 'pro'
                            ? `按月发放 ${billingConfig.proMonthlyMin.toLocaleString()} 分钟 · 到期时间 ${quota.planExpiresAt}`
                            : `自然月刷新 ${billingConfig.freeMonthlyMin.toLocaleString()} 分钟 · 永久免费`}
                          {` · 下次刷新 ${quota.monthlyResetDate}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleScrollToRecharge}
                        className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors shadow-sm shadow-blue-600/15 shrink-0"
                      >
                        购买时长包
                      </button>
                    </div>

                    {/* Ring Gauge + Total Available */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                      <div className="relative w-[104px] h-[104px] shrink-0">
                        <svg
                          width={ringSize}
                          height={ringSize}
                          viewBox={`0 0 ${ringSize} ${ringSize}`}
                          className="-rotate-90"
                          aria-label={`月度剩余 ${monthlyPct}%`}
                        >
                          <circle
                            cx={ringSize / 2}
                            cy={ringSize / 2}
                            r={ringRadius}
                            fill="none"
                            stroke="#E2E8F0"
                            strokeWidth={ringStroke}
                          />
                          <circle
                            cx={ringSize / 2}
                            cy={ringSize / 2}
                            r={ringRadius}
                            fill="none"
                            stroke="#2563EB"
                            strokeWidth={ringStroke}
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringOffset}
                            className="transition-all duration-700"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                          <span className="text-lg font-bold font-mono text-[#0F172A] leading-none">
                            {monthlyPct}%
                          </span>
                          <span className="text-[10px] text-slate-400 mt-1">月度剩余</span>
                        </div>
                      </div>

                      <div className="space-y-3 flex-1 min-w-0">
                        <div>
                          <div className="text-xs text-slate-400 font-medium">当前总可用余额</div>
                          <div className="flex items-baseline gap-2 mt-0.5 tabular-nums">
                            <span className="text-[32px] font-bold font-mono text-[#0F172A] tracking-tight leading-none">
                              {summary.totalAvailableMin.toLocaleString()}
                            </span>
                            <span className="text-xs font-medium text-slate-500">分钟</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 tabular-nums">
                          <span>
                            本期剩余{' '}
                            <strong className="font-mono font-semibold text-[#2563EB]">
                              {summary.monthlyRemainingMin.toLocaleString()}
                            </strong>{' '}
                            / {summary.monthlyTotalMin.toLocaleString()} 分
                          </span>
                          <span>
                            额外余额{' '}
                            <strong className="font-mono font-semibold text-emerald-700">
                              {summary.extraRemainingMin.toLocaleString()}
                            </strong>{' '}
                            分
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Stacked Quota Composition Bar */}
                    <div className="space-y-2.5 pt-4 border-t border-slate-100">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">额度来源构成</span>
                        <span className="text-[11px] text-slate-400">
                          充值包 {billingConfig.topupValidityMonths} 个月有效 · 邀请奖励永久有效
                        </span>
                      </div>

                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
                        {totalPool > 0 &&
                          segments.map((seg) => {
                            if (seg.value <= 0) return null;
                            const pct = (seg.value / totalPool) * 100;
                            return (
                              <div
                                key={seg.key}
                                title={`${seg.label}: ${seg.value.toLocaleString()} 分钟`}
                                className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: seg.color,
                                }}
                              />
                            );
                          })}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 pt-0.5">
                        {segments.map((seg) => {
                          const share =
                            totalPool > 0 ? Math.round((seg.value / totalPool) * 100) : 0;
                          return (
                            <div key={seg.key} className="space-y-0.5 tabular-nums">
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${seg.dotClass}`} />
                                <span>{seg.label}</span>
                              </div>
                              <div className="text-xs font-mono font-semibold text-[#0F172A] pl-3.5">
                                {seg.value.toLocaleString()}
                                <span className="font-sans font-normal text-slate-400 ml-1">
                                  分 · {share}%
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Right: Sculptural Frosted Art */}
                  <div className="relative bg-[#F1F6FD] min-h-[210px] lg:min-h-full overflow-hidden border-t lg:border-t-0 lg:border-l border-slate-100">
                    {!heroArtFailed ? (
                      <img
                        src={planQuotaArt}
                        alt="统一 AI 服务分钟池视觉插画"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroArtFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full p-8 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_35%_30%,#DBEAFE_0%,#EFF6FF_50%,#F8FAFC_100%)] text-center gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-white/90 shadow-sm flex items-center justify-center text-[#2563EB]">
                          <Crown className="w-7 h-7" />
                        </div>
                        <span className="text-xs font-medium text-slate-600">{tierTitle}</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-slate-900/45 via-slate-900/15 to-transparent">
                      <div className="text-xs font-semibold text-white">统一 AI 服务分钟池</div>
                      <div className="text-[11px] text-white/85 mt-0.5">
                        优先扣减最早到期额度，永久奖励最后使用
                      </div>
                    </div>
                  </div>
                </div>

                {/* Collapsible FIFO Expiry Order Timeline */}
                <div className="border-t border-slate-100 bg-slate-50/45">
                  <button
                    type="button"
                    onClick={() => setShowFifoBuckets((v) => !v)}
                    className="w-full px-6 py-3.5 flex items-center justify-between text-xs text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    <span className="font-medium">
                      额度扣减顺序时间轴（共 {summary.sortedActiveBuckets.length} 个有效额度包）
                    </span>
                    <div className="flex items-center gap-3">
                      {quota.planTier === 'pro' && onSimulateExpire && (
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSimulateExpire();
                            flashNotice('已模拟会员到期：自动恢复免费版且充值余额保留');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              onSimulateExpire();
                              flashNotice('已模拟会员到期：自动恢复免费版且充值余额保留');
                            }
                          }}
                          className="text-[11px] text-slate-400 hover:text-rose-600 underline"
                        >
                          模拟到期
                        </span>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          showFifoBuckets ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>
                  {showFifoBuckets && (
                    <div className="px-6 pb-5 pt-1 space-y-2">
                      {summary.sortedActiveBuckets.map((bkt, idx) => {
                        const baseTotal = Math.max(bkt.totalMin || 0, bkt.remainingMin, 1);
                        const fillPct = Math.min(
                          100,
                          Math.round((bkt.remainingMin / baseTotal) * 100)
                        );
                        return (
                          <div
                            key={bkt.id}
                            className="px-4 py-3 rounded-xl bg-white border border-slate-200/70 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-mono font-semibold flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <span className="text-[11px] text-slate-400 shrink-0">
                                  {SOURCE_LABELS[bkt.source] || bkt.source}
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className="font-medium text-[#0F172A] truncate">
                                  {bkt.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 tabular-nums text-[11px]">
                                <span className="text-slate-400">
                                  {bkt.expiresAt ? `${bkt.expiresAt} 到期` : '永久有效'}
                                </span>
                                <span className="font-mono font-semibold text-[#0F172A]">
                                  余 {bkt.remainingMin.toLocaleString()} / {baseTotal.toLocaleString()} 分
                                </span>
                              </div>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${sourceBarClass(
                                  bkt.source
                                )}`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Equivalent Usable Duration Horizontal Bar Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.02)] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">预计可用时长对比</h2>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      若将当前 {summary.totalAvailableMin.toLocaleString()} 分钟全部用于单项能力时的折算时长
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                  {equivRows.map((item) => {
                    const barPct = Math.round((item.value / maxEquiv) * 100);
                    const hoursText =
                      item.value >= 60 ? `约 ${(item.value / 60).toFixed(1)} 小时` : '';
                    return (
                      <div key={item.label} className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${item.iconBg}`}
                            >
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                                <span>{item.label}</span>
                                <span className="font-mono text-[10px] font-medium text-slate-400">
                                  {item.rate}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">{item.sub}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-sm font-mono font-bold text-[#0F172A]">
                              {item.value.toLocaleString()}
                              <span className="font-sans font-normal text-[11px] text-slate-400 ml-1">
                                分钟
                              </span>
                            </div>
                            {hoursText && (
                              <div className="text-[10px] text-slate-400">{hoursText}</div>
                            )}
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${item.barClass}`}
                            style={{ width: `${Math.max(item.value > 0 ? 4 : 0, barPct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Inline Minute Recharge Card */}
              <section
                id="vamx-minute-recharge"
                className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.02)] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">分钟充值</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      所有用户均可直接充值，到账起 {billingConfig.topupValidityMonths} 个月有效，会员到期后仍可使用。
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {billingConfig.topupPacks.map((pack, idx) => {
                    const active = pack.minutes === selectedPack?.minutes;
                    const isPopular = idx === 2;
                    const unitPer100 = (pack.priceCny / Math.max(1, pack.minutes)) * 100;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => setSelectedPackMin(pack.minutes)}
                        className={`relative text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          active
                            ? 'border-[#2563EB] bg-[#EEF4FF]/55 ring-1 ring-[#2563EB]/20 shadow-sm'
                            : 'border-slate-200/85 bg-white hover:border-slate-300 hover:bg-slate-50/40'
                        }`}
                      >
                        {isPopular && (
                          <span className="absolute -top-2 right-2.5 px-1.5 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-medium leading-none">
                            推荐
                          </span>
                        )}
                        <div
                          className={`text-xs font-semibold ${
                            active ? 'text-[#2563EB]' : 'text-slate-700'
                          }`}
                        >
                          {pack.label}
                        </div>
                        <div className="space-y-1 tabular-nums">
                          <div
                            className={`text-xl font-bold font-mono leading-none ${
                              active ? 'text-[#2563EB]' : 'text-[#0F172A]'
                            }`}
                          >
                            {formatPriceCny(pack.priceCny)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            约 ¥{unitPer100.toFixed(2)} / 百分钟
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 tabular-nums">
                    已选{' '}
                    <strong className="font-semibold text-[#0F172A]">{selectedPack?.label}</strong>
                    {' · '}
                    <span className="font-mono font-medium text-slate-700">
                      {selectedPack ? formatPriceCny(selectedPack.priceCny) : ''}
                    </span>
                    {selectedPack && (
                      <span className="text-slate-400 ml-2">
                        （约 ¥
                        {((selectedPack.priceCny / Math.max(1, selectedPack.minutes)) * 60).toFixed(
                          2
                        )}{' '}
                        / 小时转写）
                      </span>
                    )}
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
                    className="h-9 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors shadow-sm shadow-blue-600/15"
                  >
                    立即充值
                  </button>
                </div>
              </section>

              {/* Usage & Purchase Ledger with Mini Bar Chart */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.02)] overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">时长变动明细</h2>
                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      共 {filteredLedger.length} 条记录，按最新时间排列
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100/80">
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
                          className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                            ledgerFilter === key
                              ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <select
                      value={ledgerPageSize}
                      onChange={(e) => setLedgerPageSize(Number(e.target.value))}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600 focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value={5}>5 条/页</option>
                      <option value={10}>10 条/页</option>
                      <option value={20}>20 条/页</option>
                    </select>
                  </div>
                </div>

                {/* Compact SVG Mini Inflow vs Deduction Chart */}
                {recentChartTx.length > 0 && (
                  <div className="px-6 py-4 bg-[#F8FAFC]/70 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 shrink-0">
                      <div className="text-[11px] font-semibold text-slate-600">
                        近 {recentChartTx.length} 笔变动趋势
                      </div>
                      <div className="flex items-center gap-4 text-[11px] tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                          入账 +{totalInflow.toLocaleString()} 分
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                          <span className="w-2 h-2 rounded-xs bg-[#2563EB]" />
                          消耗 -{totalOutflow.toLocaleString()} 分
                        </span>
                      </div>
                    </div>
                    <div className="flex-1 max-w-[440px]">
                      <svg
                        viewBox={`0 0 ${Math.max(1, recentChartTx.length) * 28} 56`}
                        className="w-full h-14 overflow-visible"
                        role="img"
                        aria-label="时长入账与消耗柱状趋势"
                      >
                        <line
                          x1="0"
                          y1="28"
                          x2={Math.max(1, recentChartTx.length) * 28}
                          y2="28"
                          stroke="#CBD5E1"
                          strokeWidth="1"
                          strokeDasharray="2 2"
                        />
                        {recentChartTx.map((tx, idx) => {
                          const ratio = Math.abs(tx.minutesDelta) / maxChartDelta;
                          const h = Math.max(4, Math.round(ratio * 24));
                          const isPos = tx.minutesDelta >= 0;
                          const x = idx * 28 + 6;
                          const y = isPos ? 28 - h : 28;
                          return (
                            <rect
                              key={tx.id}
                              x={x}
                              y={y}
                              width="14"
                              height={h}
                              rx="3"
                              fill={isPos ? '#10B981' : '#2563EB'}
                              opacity={isPos ? 0.88 : 0.78}
                            >
                              <title>
                                {tx.title}: {isPos ? `+${tx.minutesDelta}` : tx.minutesDelta} 分钟
                              </title>
                            </rect>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                )}

                {visibleLedger.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-2.5">
                    <div className="text-xs text-slate-400">当前筛选条件下暂无变动记录</div>
                    {ledgerFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setLedgerFilter('all')}
                        className="h-8 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors"
                      >
                        重置筛选
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-400 bg-white">
                          <th className="py-2.5 px-6 font-medium whitespace-nowrap">时间</th>
                          <th className="py-2.5 px-4 font-medium">变动项目与说明</th>
                          <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">
                            变动分钟
                          </th>
                          <th className="py-2.5 px-6 font-medium text-right whitespace-nowrap">
                            变动后余额
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleLedger.map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3.5 px-6 text-[11px] font-mono text-slate-400 whitespace-nowrap tabular-nums">
                              {tx.timestamp}
                            </td>
                            <td className="py-3.5 px-4 min-w-[200px]">
                              <div className="font-medium text-[#0F172A]">{tx.title}</div>
                              {tx.detail && (
                                <div className="text-[11px] text-slate-400 mt-0.5">{tx.detail}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                              <span
                                className={`font-mono font-semibold ${
                                  tx.minutesDelta >= 0 ? 'text-emerald-600' : 'text-slate-800'
                                }`}
                              >
                                {tx.minutesDelta >= 0 ? `+${tx.minutesDelta}` : tx.minutesDelta}{' '}
                                分钟
                              </span>
                            </td>
                            <td className="py-3.5 px-6 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                              {tx.balanceAfterMin.toLocaleString()} 分钟
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {totalPages > 1 && (
                  <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between text-xs text-slate-500">
                    <span className="tabular-nums">
                      第 {safePage} / {totalPages} 页
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                        className="h-7 w-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        aria-label="上一页"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => i + 1)
                        .filter(
                          (p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1
                        )
                        .map((p, idx, arr) => {
                          const prev = arr[idx - 1];
                          return (
                            <React.Fragment key={p}>
                              {prev && p - prev > 1 && (
                                <span className="px-1 text-slate-400">…</span>
                              )}
                              <button
                                type="button"
                                onClick={() => setLedgerPage(p)}
                                className={`h-7 min-w-[28px] px-2 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                                  p === safePage
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {p}
                              </button>
                            </React.Fragment>
                          );
                        })}
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setLedgerPage((p) => Math.min(totalPages, p + 1))}
                        className="h-7 w-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        aria-label="下一页"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Collapsible Billing Deduction Rules */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.02)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDeductionRules((v) => !v)}
                  className="w-full px-6 py-4 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50/50 transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-slate-400" />
                    <span>分钟如何扣除</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      showDeductionRules ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {showDeductionRules && (
                  <div className="px-6 pb-5 pt-2 text-xs text-slate-500 space-y-2 border-t border-slate-100 leading-relaxed">
                    <p>
                      1. 统一按 AI 服务分钟计量：音视频转写 {billingConfig.multipliers.transcription}x，
                      实时文字翻译 {billingConfig.multipliers.realtimeText}x，实时语音翻译{' '}
                      {billingConfig.multipliers.realtimeVoice}x，会议同声传译每种语言{' '}
                      {billingConfig.multipliers.interpretation}x。
                    </p>
                    <p>
                      2. 优先扣减最早到期的额度包（月度赠送 → 临期充值包 → 长期充值包 → 永久邀请奖励）。
                    </p>
                    <p>
                      3. 会员到期后自动恢复为免费版，已购买的分钟充值包与邀请奖励永久保留，不受影响。
                    </p>
                  </div>
                )}
              </section>

              {/* QA / Acceptance Test Persona Switcher */}
              {onSwitchTestPersona && (
                <section className="bg-white/75 rounded-2xl border border-dashed border-slate-200 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <FlaskConical className="w-4 h-4 text-[#2563EB]" />
                    <span>计费验收测试视角</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PERSONA_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          onSwitchTestPersona(opt.key);
                          flashNotice(`已切换为「${opt.label}」验收视角`);
                        }}
                        className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-[#EEF4FF] hover:border-blue-300 hover:text-[#2563EB] text-xs font-medium text-slate-600 transition-colors"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          );
        })()}

        {/* ==================== SPEECH LINE ==================== */}
        {subTab === 'speechline' && (
          <>
            <header>
              <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">翻译线路</h1>
              <p className="text-sm text-slate-500 mt-1">
                仅对当前账号后续新建的翻译会话生效，进行中的房间保持原线路锁定不变。
              </p>
            </header>

            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#0F172A]">选择默认线路</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  根据所在地区与语种需求选择最适合的实时转译集群
                </p>
              </div>

              <div className="p-6 space-y-3">
                {SPEECH_LINES.map((line, index) => {
                  const isDraftSelected = line.id === draftLineId;
                  const isCurrentActive = line.id === defaultSpeechLineId;
                  const unavailable = line.status !== '可用';
                  const isFast = line.avgLatencyMs <= 800;

                  return (
                    <button
                      key={line.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setDraftLineId(line.id)}
                      className={`w-full text-left px-4 py-4 rounded-xl border transition-all flex items-start sm:items-center justify-between gap-4 ${
                        unavailable
                          ? 'bg-slate-50 border-slate-200/70 opacity-60 cursor-not-allowed'
                          : isDraftSelected
                          ? 'bg-[#EEF4FF]/45 border-[#2563EB] ring-1 ring-[#2563EB]/15'
                          : 'bg-white border-slate-200/85 hover:border-slate-300 hover:bg-slate-50/40'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`mt-0.5 w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            isDraftSelected
                              ? 'border-[#2563EB]'
                              : 'border-slate-300'
                          }`}
                        >
                          {isDraftSelected && (
                            <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                          )}
                        </span>
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#0F172A]">
                              {line.name}
                            </span>
                            {index === 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                推荐
                              </span>
                            )}
                            {isCurrentActive && (
                              <span className="px-1.5 py-0.5 rounded bg-[#EEF4FF] text-[#2563EB] text-[10px] font-semibold">
                                当前使用
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{line.provider}</div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {line.supportedPairs.map((pair) => (
                              <span
                                key={pair}
                                className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200/70 text-[10px] font-mono text-slate-500"
                              >
                                {pair}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {unavailable ? (
                          <span className="text-xs text-slate-400 font-medium">暂不可用</span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-medium tabular-nums ${
                              isFast
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Zap className="w-3 h-3" />
                            {line.avgLatencyMs}ms
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  {draftLineId === defaultSpeechLineId
                    ? '当前已是最新默认配置'
                    : '有未保存的线路更改'}
                </span>
                <button
                  type="button"
                  disabled={draftLineId === defaultSpeechLineId}
                  onClick={handleSaveSpeechLine}
                  className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  保存
                </button>
              </div>
            </section>
          </>
        )}

        {/* ==================== PROFILE ==================== */}
        {subTab === 'profile' && (
          <>
            <header>
              <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">个人信息</h1>
              <p className="text-sm text-slate-500 mt-1">
                管理您在各种 VAMX 服务中的个人资料、联系方式与偏好设置。
              </p>
            </header>

            {/* Basic Info Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#0F172A]">基本信息</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  使用 VAMX 协作服务的其他成员可能会看到您的头像与姓名
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {/* Avatar Row */}
                <div className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-6 min-w-0">
                    <span className="text-xs font-medium text-slate-500 sm:w-28 shrink-0">
                      个人头像
                    </span>
                    <span className="text-xs text-slate-400">
                      添加个人资料照片以个性化您的账号
                    </span>
                  </div>
                  <div className="shrink-0">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarChange}
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      title="更换头像"
                      className="relative group w-12 h-12 rounded-full overflow-hidden border border-slate-200 bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center font-bold text-base shrink-0"
                    >
                      {profile.avatarUrl ? (
                        <img
                          src={profile.avatarUrl}
                          alt={profile.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                      <span className="absolute inset-0 bg-slate-900/45 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Camera className="w-4 h-4" />
                      </span>
                    </button>
                  </div>
                </div>

                {renderProfileRow({
                  field: 'name',
                  label: '姓名',
                  valueDisplay: profile.name || '添加姓名',
                  isPlaceholder: !profile.name,
                  placeholder: '输入您的姓名或昵称',
                })}
                {renderProfileRow({
                  field: 'birthday',
                  label: '生日',
                  valueDisplay: profile.birthday || '选择出生日期',
                  isPlaceholder: !profile.birthday,
                  inputType: 'date',
                  mono: true,
                })}
                {renderProfileRow({
                  field: 'gender',
                  label: '性别',
                  valueDisplay: GENDER_LABELS[profile.gender],
                  isPlaceholder: profile.gender === 'unset',
                  inputType: 'select',
                })}
              </div>
            </section>

            {/* Contact Info Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-400" />
                <h2 className="text-sm font-bold text-[#0F172A]">联系信息</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {renderProfileRow({
                  field: 'email',
                  label: '绑定邮箱',
                  valueDisplay: profile.email || '添加邮箱',
                  isPlaceholder: !profile.email,
                  inputType: 'email',
                  placeholder: 'name@example.com',
                  mono: true,
                })}
                {renderProfileRow({
                  field: 'phone',
                  label: '手机号',
                  valueDisplay: profile.phone || '添加手机号',
                  isPlaceholder: !profile.phone,
                  inputType: 'tel',
                  placeholder: '请输入手机号',
                  mono: true,
                })}
              </div>
            </section>

            {/* Address Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-slate-400" />
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">常用地址</h2>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {renderProfileRow({
                  field: 'workAddress',
                  label: '工作地址',
                  valueDisplay: profile.workAddress || '添加工作地址',
                  isPlaceholder: !profile.workAddress,
                  placeholder: '填写公司或常用办公地址',
                })}
                {renderProfileRow({
                  field: 'homeAddress',
                  label: '家庭地址',
                  valueDisplay: profile.homeAddress || '添加家庭地址',
                  isPlaceholder: !profile.homeAddress,
                  placeholder: '填写常用家庭地址',
                })}
              </div>
            </section>
          </>
        )}

        {/* ==================== PASSWORD & SECURITY ==================== */}
        {subTab === 'password' && (
          <>
            <header>
              <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">密码与安全</h1>
              <p className="text-sm text-slate-500 mt-1">
                管理用于验证身份的登录密码与账号安全保护设置。
              </p>
            </header>

            {/* Password Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#0F172A]">登录密码</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  建议使用包含字母、数字的 8 位以上强密码
                </p>
              </div>

              {!showPasswordForm ? (
                <div className="px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-sm font-mono tracking-widest text-slate-800 leading-none">
                        ••••••••••
                      </div>
                      <div className="text-xs text-slate-400 mt-1.5 tabular-nums">
                        上次修改：{profile.passwordUpdatedAt}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        flashNotice(`密码重置邮件已发送至 ${profile.email || '绑定邮箱'}`);
                      }}
                      className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
                    >
                      发送重置邮件
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPwdError(null);
                        setShowPasswordForm(true);
                      }}
                      className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                    >
                      修改密码
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitPassword} className="p-6 space-y-4">
                  <div className="grid grid-cols-1 gap-3.5 max-w-md">
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-slate-600">当前密码</span>
                      <div className="relative">
                        <input
                          type={showPwdChars ? 'text' : 'password'}
                          value={oldPassword}
                          onChange={(e) => setOldPassword(e.target.value)}
                          placeholder="请输入当前密码"
                          className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwdChars((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label={showPwdChars ? '隐藏密码' : '显示密码'}
                        >
                          {showPwdChars ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-slate-600">新密码</span>
                      <input
                        type={showPwdChars ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="至少 8 位字符"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-medium text-slate-600">确认新密码</span>
                      <input
                        type={showPwdChars ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="再次输入新密码"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                      />
                    </label>
                  </div>

                  {pwdError && <div className="text-xs text-rose-600 font-medium">{pwdError}</div>}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                    >
                      保存新密码
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasswordForm(false);
                        setPwdError(null);
                        setOldPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                      }}
                      className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium transition-colors"
                    >
                      取消
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Account Protection Status */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#0F172A]">账号保护状态</h2>
              </div>
              <div className="divide-y divide-slate-100">
                <div className="px-6 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900">安全邮箱验证</div>
                      <div className="text-xs text-slate-400 font-mono truncate mt-0.5">
                        {profile.email || '尚未绑定邮箱'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                      profile.email
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {profile.email ? '已验证' : '未绑定'}
                  </span>
                </div>

                <div className="px-6 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900">手机号码绑定</div>
                      <div className="text-xs text-slate-400 font-mono truncate mt-0.5">
                        {profile.phone || '尚未绑定手机号'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                      profile.phone
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {profile.phone ? '已绑定' : '未绑定'}
                  </span>
                </div>

                <div className="px-6 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
                    <div>
                      <div className="text-sm font-medium text-slate-900">传输与会话加密</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        所有会议录音、转写与账号会话均已启用端到端加密保护
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#2563EB] text-[11px] font-medium shrink-0">
                    已开启
                  </span>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ==================== ADMIN BILLING CONFIG ==================== */}
        {subTab === 'config' && (
          <>
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">计费后台配置</h1>
                <p className="text-sm text-slate-500 mt-1">
                  价格、月度额度、充值档位、扣费倍率与低余额提醒均由此统一驱动，保存后立即全端同步。
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfigDraft(DEFAULT_BILLING_CONFIG)}
                  className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  恢复默认
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveConfig()}
                  disabled={configSaving}
                  className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {configSaving ? '保存中...' : '保存并生效'}
                </button>
              </div>
            </header>

            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1.5">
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
                <label className="space-y-1.5">
                  <span className="text-slate-600 font-medium">专业月度版价格（¥/月）</span>
                  <input
                    type="number"
                    min={1}
                    step="0.1"
                    value={configDraft.proMonthlyPriceCny}
                    onChange={(e) =>
                      setConfigDraft((p) => ({
                        ...p,
                        proMonthlyPriceCny: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-slate-600 font-medium">专业年度版价格（¥/年）</span>
                  <input
                    type="number"
                    min={1}
                    step="0.1"
                    value={configDraft.proYearlyPriceCny}
                    onChange={(e) =>
                      setConfigDraft((p) => ({
                        ...p,
                        proYearlyPriceCny: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                  />
                </label>
                <label className="space-y-1.5">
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
                <label className="space-y-1.5">
                  <span className="text-slate-600 font-medium">充值包有效期（个月）</span>
                  <input
                    type="number"
                    min={1}
                    value={configDraft.topupValidityMonths}
                    onChange={(e) =>
                      setConfigDraft((p) => ({
                        ...p,
                        topupValidityMonths: Number(e.target.value) || 24,
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono focus:outline-none focus:border-[#2563EB]"
                  />
                </label>
              </div>

              <div className="pt-5 border-t border-slate-100 space-y-3">
                <h2 className="text-xs font-bold text-slate-700">
                  服务扣费倍率（每运行 1 分钟扣除的 AI 服务分钟数）
                </h2>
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

              <div className="pt-5 border-t border-slate-100 space-y-3">
                <h2 className="text-xs font-bold text-slate-700">充值档位配置</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  {configDraft.topupPacks.map((pack, idx) => (
                    <div
                      key={pack.id}
                      className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/75 space-y-2"
                    >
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
                                i === idx
                                  ? { ...x, minutes: mins, label: `${mins.toLocaleString()} 分钟` }
                                  : x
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

              <div className="pt-5 border-t border-slate-100 space-y-2 text-xs">
                <span className="text-slate-600 font-medium">
                  低余额非阻断提醒阈值（分钟，预计剩余）
                </span>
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
                          const next: [number, number, number] = [
                            ...p.warningThresholdsMin,
                          ] as [number, number, number];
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
          </>
        )}
      </main>
    </div>
  );
};
