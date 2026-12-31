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
  X,
} from 'lucide-react';
import referralHeroImg from '../assets/images/referral_hero_illustration_1798531621678.jpg';
import { useI18n } from '../i18n/I18nContext';
import { UiLocale } from '../i18n/translations';
import { QuotaState, ReferralRecord } from '../types/vamx';

interface ReferralCenterViewProps {
  quota: QuotaState;
  records: ReferralRecord[];
}

const REF_COPY: Record<
  UiLocale,
  {
    eyebrow: string;
    titleSuffix: string;
    subtitle: string;
    earnedPrefix: string;
    earnedSuffix: string;
    invitedPrefix: string;
    invitedSuffix: string;
    linkTitle: string;
    linkHint: string;
    copyBtn: string;
    copiedBtn: string;
    qrBtn: string;
    qrBadgeTitle: string;
    qrBadgeSub: string;
    qrModalTitle: string;
    qrModalSub: string;
    qrDownload: string;
    qrDownloaded: string;
    qrAlt: string;
    stepLabel: (n: string) => string;
    stat1Title: string;
    stat1Unit: string;
    stat1Note: string;
    stat2Title: string;
    stat2Unit: string;
    stat2NoteEmpty: string;
    stat2NoteActive: (rate: number) => string;
    stat3Title: string;
    stat3Unit: string;
    stat3Note: (rate: number) => string;
    stat4Title: string;
    stat4Unit: string;
    stat4Note: string;
    rulesTitle: string;
    rulesSubtitle: string;
    rule1Title: string;
    rule1Desc: string;
    rule2Title: string;
    rule2Desc: string;
    rule3Title: string;
    rule3Desc: string;
    tableTitle: string;
    tableSub: (recCount: number, rewardCount: number) => string;
    tabRecords: string;
    tabLedger: string;
    emptyRecords: string;
    emptyLedger: string;
    balancePrefix: string;
    footerTotalLabel: string;
    footerMonthlyLabel: string;
    footerPermanentLabel: string;
    toastLinkCopied: string;
    toastQrDownloaded: string;
    close: string;
  }
> = {
  zh: {
    eyebrow: '邀请有礼 · 永久时长奖励',
    titleSuffix: '邀请奖励中心',
    subtitle: '邀请好友使用 VAMX，好友注册或开通套餐即可获赠永久转录分钟',
    earnedPrefix: '累计获赠',
    earnedSuffix: '分钟永久时长',
    invitedPrefix: '成功邀请',
    invitedSuffix: '人 · 无奖励上限',
    linkTitle: '专属邀请链接',
    linkHint: '分享下方链接邀请好友，好友注册即可获得永久转录时长奖励',
    copyBtn: '复制邀请链接',
    copiedBtn: '已复制链接',
    qrBtn: '二维码',
    qrBadgeTitle: '扫码分享',
    qrBadgeSub: '点击放大下载',
    qrModalTitle: '专属邀请二维码',
    qrModalSub: '使用手机扫码直达注册页，自动绑定邀请关系',
    qrDownload: '下载 PNG 图片',
    qrDownloaded: '已开始下载',
    qrAlt: 'VAMX 专属邀请二维码',
    stepLabel: (n) => `STEP ${n}`,
    stat1Title: '总邀请数',
    stat1Unit: '次',
    stat1Note: '通过专属链接访问',
    stat2Title: '成功注册',
    stat2Unit: '人',
    stat2NoteEmpty: '待好友完成注册',
    stat2NoteActive: (rate) => `访问转注册 ${rate}%`,
    stat3Title: '已完成奖励',
    stat3Unit: '人',
    stat3Note: (rate) => `注册转开通 ${rate}%`,
    stat4Title: '累计获赠时长（分钟）',
    stat4Unit: '分钟',
    stat4Note: '永久有效 · 自动入账',
    rulesTitle: '奖励规则说明',
    rulesSubtitle: '三步完成邀请，奖励实时计入永久额度',
    rule1Title: '点击跟踪',
    rule1Desc: '系统精确记录每位好友点击您邀请链接的时间与来源状态。',
    rule2Title: '注册奖励（+60 分钟）',
    rule2Desc: '被邀请人成功注册后，双方立即各获赠 60 分钟永久转录时长。',
    rule3Title: '首单奖励（+300 分钟）',
    rule3Desc: '好友首次开通专业版，您立即获赠 300 分钟永久转录时长，永不过期。',
    tableTitle: '邀请追踪与流水明细',
    tableSub: (recCount, rewardCount) =>
      `共 ${recCount} 条邀请记录 · 已发放 ${rewardCount} 笔奖励`,
    tabRecords: '邀请记录',
    tabLedger: '时长明细',
    emptyRecords: '暂无邀请记录',
    emptyLedger: '暂无时长变动记录',
    balancePrefix: '余',
    footerTotalLabel: '当前可用总时长',
    footerMonthlyLabel: '本月套餐额度',
    footerPermanentLabel: '永久时长包',
    toastLinkCopied: '专属邀请链接已复制',
    toastQrDownloaded: '二维码 PNG 已生成并开始下载',
    close: '关闭',
  },
  en: {
    eyebrow: 'Invite & Earn · Permanent Minutes',
    titleSuffix: 'Referral Center',
    subtitle: 'Invite friends to VAMX and earn permanent transcription minutes on sign-up or upgrade',
    earnedPrefix: 'Earned',
    earnedSuffix: 'permanent minutes',
    invitedPrefix: 'Invited',
    invitedSuffix: 'friends · Unlimited',
    linkTitle: 'Personal Invite Link',
    linkHint: 'Share the link below to invite friends and earn permanent transcription minutes',
    copyBtn: 'Copy invite link',
    copiedBtn: 'Link copied',
    qrBtn: 'QR Code',
    qrBadgeTitle: 'Scan to share',
    qrBadgeSub: 'Click to enlarge',
    qrModalTitle: 'Personal Invite QR Code',
    qrModalSub: 'Friends can scan to open your referral sign-up link directly',
    qrDownload: 'Download PNG',
    qrDownloaded: 'Download started',
    qrAlt: 'VAMX referral QR code',
    stepLabel: (n) => `STEP ${n}`,
    stat1Title: 'Total Invites',
    stat1Unit: '',
    stat1Note: 'Visits via personal link',
    stat2Title: 'Signed Up',
    stat2Unit: '',
    stat2NoteEmpty: 'Waiting for sign-ups',
    stat2NoteActive: (rate) => `${rate}% conversion`,
    stat3Title: 'Rewarded Pro',
    stat3Unit: '',
    stat3Note: (rate) => `${rate}% upgraded`,
    stat4Title: 'Total Earned (min)',
    stat4Unit: 'min',
    stat4Note: 'Never expires · Auto credit',
    rulesTitle: 'How Rewards Work',
    rulesSubtitle: 'Complete three steps to credit permanent minutes in real time',
    rule1Title: 'Click Tracking',
    rule1Desc: 'Every visit through your invite link is tracked with timestamp and status.',
    rule2Title: 'Sign-Up Bonus (+60 min)',
    rule2Desc: 'Both you and your friend receive 60 permanent minutes upon sign-up.',
    rule3Title: 'First Order (+300 min)',
    rule3Desc: 'Earn 300 extra permanent minutes when your friend first upgrades to Pro.',
    tableTitle: 'Tracking & Ledger',
    tableSub: (recCount, rewardCount) =>
      `${recCount} invitations · ${rewardCount} rewards issued`,
    tabRecords: 'Invitations',
    tabLedger: 'Minute Ledger',
    emptyRecords: 'No invitations yet',
    emptyLedger: 'No minute transactions yet',
    balancePrefix: 'Bal',
    footerTotalLabel: 'Total Available Balance',
    footerMonthlyLabel: 'Monthly Plan Quota',
    footerPermanentLabel: 'Permanent Bonus',
    toastLinkCopied: 'Personal invite link copied',
    toastQrDownloaded: 'QR code PNG download started',
    close: 'Close',
  },
  vi: {
    eyebrow: 'Mời bạn nhận quà · Phút vĩnh viễn',
    titleSuffix: 'Trung tâm thưởng giới thiệu',
    subtitle: 'Mời bạn bè dùng VAMX để nhận phút chép lời vĩnh viễn khi đăng ký hoặc nâng cấp',
    earnedPrefix: 'Đã nhận',
    earnedSuffix: 'phút vĩnh viễn',
    invitedPrefix: 'Đã mời',
    invitedSuffix: 'người · Không giới hạn',
    linkTitle: 'Liên kết giới thiệu riêng',
    linkHint: 'Chia sẻ liên kết bên dưới để mời bạn bè và nhận thưởng phút vĩnh viễn',
    copyBtn: 'Sao chép liên kết',
    copiedBtn: 'Đã sao chép',
    qrBtn: 'Mã QR',
    qrBadgeTitle: 'Quét chia sẻ',
    qrBadgeSub: 'Nhấn để phóng to',
    qrModalTitle: 'Mã QR giới thiệu riêng',
    qrModalSub: 'Quét mã để mở trang đăng ký và tự động gắn người giới thiệu',
    qrDownload: 'Tải ảnh PNG',
    qrDownloaded: 'Đang tải xuống',
    qrAlt: 'Mã QR giới thiệu VAMX',
    stepLabel: (n) => `STEP ${n}`,
    stat1Title: 'Tổng lượt mời',
    stat1Unit: 'lượt',
    stat1Note: 'Truy cập qua liên kết',
    stat2Title: 'Đăng ký thành công',
    stat2Unit: 'người',
    stat2NoteEmpty: 'Chờ bạn bè đăng ký',
    stat2NoteActive: (rate) => `Chuyển đổi ${rate}%`,
    stat3Title: 'Hoàn tất thưởng',
    stat3Unit: 'người',
    stat3Note: (rate) => `Nâng cấp ${rate}%`,
    stat4Title: 'Tổng phút thưởng',
    stat4Unit: 'phút',
    stat4Note: 'Vĩnh viễn · Cộng tự động',
    rulesTitle: 'Thể lệ nhận thưởng',
    rulesSubtitle: 'Ba bước hoàn tất, thưởng cộng ngay vào ví vĩnh viễn',
    rule1Title: 'Theo dõi lượt nhấp',
    rule1Desc: 'Hệ thống ghi nhận chính xác thời gian và trạng thái từng lượt nhấp.',
    rule2Title: 'Thưởng đăng ký (+60 phút)',
    rule2Desc: 'Khi đăng ký thành công, cả hai nhận ngay 60 phút chép lời vĩnh viễn.',
    rule3Title: 'Thưởng đơn đầu (+300 phút)',
    rule3Desc: 'Nhận thêm 300 phút vĩnh viễn khi bạn bè lần đầu nâng cấp gói Pro.',
    tableTitle: 'Theo dõi & biến động phút',
    tableSub: (recCount, rewardCount) =>
      `${recCount} lượt mời · ${rewardCount} lần trả thưởng`,
    tabRecords: 'Lịch sử mời',
    tabLedger: 'Biến động phút',
    emptyRecords: 'Chưa có lịch sử mời',
    emptyLedger: 'Chưa có biến động số phút',
    balancePrefix: 'Còn',
    footerTotalLabel: 'Tổng thời lượng khả dụng',
    footerMonthlyLabel: 'Hạn mức tháng',
    footerPermanentLabel: 'Gói vĩnh viễn',
    toastLinkCopied: 'Đã sao chép liên kết giới thiệu',
    toastQrDownloaded: 'Đang tải xuống ảnh QR PNG',
    close: 'Đóng',
  },
};

export const ReferralCenterView: React.FC<ReferralCenterViewProps> = ({
  quota,
  records,
}) => {
  const { locale, t } = useI18n();
  const copy = REF_COPY[locale] || REF_COPY.zh;

  const [activeTab, setActiveTab] = useState<'records' | 'ledger'>('records');
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDownloaded, setQrDownloaded] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showQrModal, setShowQrModal] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const inviteUrl = 'https://www.vamx.ai/codeGn';

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 320,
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

  useEffect(() => {
    if (!showQrModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowQrModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQrModal]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const totalEarnedMinutes = records.reduce((acc, r) => acc + r.rewardMinutes, 0);
  const registeredCount = records.length;
  const completedCount = records.filter((r) => r.status === '已开通专业版').length;
  const monthlyRemaining = Math.max(0, quota.monthlyTotalMin - quota.monthlyUsedMin);
  const totalAvailable = monthlyRemaining + quota.permanentBonusMin;

  const monthlySharePct =
    totalAvailable > 0 ? Math.round((monthlyRemaining / totalAvailable) * 100) : 0;
  const permanentSharePct = totalAvailable > 0 ? Math.max(0, 100 - monthlySharePct) : 0;
  const conversionRate =
    registeredCount > 0 ? Math.round((completedCount / registeredCount) * 100) : 0;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopiedLink(true);
    showToast(copy.toastLinkCopied);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleQrDownload = () => {
    setQrDownloaded(true);
    showToast(copy.toastQrDownloaded);
    window.setTimeout(() => setQrDownloaded(false), 1800);
  };

  const statCards = [
    {
      step: '01',
      title: copy.stat1Title,
      value: registeredCount.toLocaleString(),
      unit: copy.stat1Unit,
      note: copy.stat1Note,
      icon: MousePointerClick,
      iconWrap: 'bg-slate-100 text-slate-600',
      valueClass: 'text-[#0F172A]',
      barColor: 'bg-slate-400',
      barPct: registeredCount > 0 ? 100 : 0,
    },
    {
      step: '02',
      title: copy.stat2Title,
      value: registeredCount.toLocaleString(),
      unit: copy.stat2Unit,
      note:
        registeredCount > 0
          ? copy.stat2NoteActive(100)
          : copy.stat2NoteEmpty,
      icon: UserPlus,
      iconWrap: 'bg-[#EEF4FF] text-[#2563EB]',
      valueClass: 'text-[#0F172A]',
      barColor: 'bg-[#2563EB]',
      barPct: registeredCount > 0 ? 100 : 0,
    },
    {
      step: '03',
      title: copy.stat3Title,
      value: completedCount.toLocaleString(),
      unit: copy.stat3Unit,
      note: copy.stat3Note(conversionRate),
      icon: UserCheck,
      iconWrap: 'bg-emerald-50 text-emerald-600',
      valueClass: 'text-[#0F172A]',
      barColor: 'bg-emerald-500',
      barPct: registeredCount > 0 ? conversionRate : 0,
    },
    {
      step: '04',
      title: copy.stat4Title,
      value: totalEarnedMinutes.toLocaleString(),
      unit: copy.stat4Unit,
      note: copy.stat4Note,
      icon: Award,
      iconWrap: 'bg-[#EEF4FF] text-[#2563EB]',
      valueClass: 'text-[#2563EB]',
      barColor: 'bg-[#2563EB]',
      barPct: totalEarnedMinutes > 0 ? 100 : 0,
    },
  ];

  const rules = [
    {
      num: '01',
      icon: Link2,
      title: copy.rule1Title,
      desc: copy.rule1Desc,
    },
    {
      num: '02',
      icon: Users,
      title: copy.rule2Title,
      desc: copy.rule2Desc,
    },
    {
      num: '03',
      icon: Gift,
      title: copy.rule3Title,
      desc: copy.rule3Desc,
    },
  ];

  return (
    <div className="min-h-full w-full bg-[#F7F9FC] text-[#0F172A]">
      {/* Subtle Top Feedback Toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 rounded-full bg-white border border-emerald-200/90 text-emerald-700 text-xs font-medium shadow-[0_12px_32px_rgba(15,23,42,0.12)] inline-flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      <div className="max-w-[1120px] mx-auto px-5 sm:px-8 lg:px-10 py-7 lg:py-8 space-y-5">
        {/* 1. Split Hero Banner Card with 3D Gift Artwork & Floating QR Badge */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden grid grid-cols-1 lg:grid-cols-[1.58fr_1fr]">
          <div className="p-6 sm:p-8 flex flex-col justify-between gap-6 min-w-0">
            <div className="space-y-3.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                <Gift className="w-3.5 h-3.5 shrink-0" />
                <span>{copy.eyebrow}</span>
              </div>

              <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[28px] sm:text-[32px] font-bold text-[#0F172A] tracking-tight leading-tight">
                <img
                  src="/assets/aistudio/image_2b016d2a.png"
                  alt="VAMX"
                  className="h-[28px] sm:h-[31px] w-auto object-contain select-none shrink-0"
                />
                <span>{copy.titleSuffix}</span>
              </h1>

              <p className="text-[13px] text-slate-500 leading-relaxed">{copy.subtitle}</p>

              <div className="pt-1 flex flex-wrap items-baseline gap-x-4 gap-y-2 tabular-nums">
                <div className="inline-flex items-baseline gap-1.5">
                  <span className="text-xs text-slate-500">{copy.earnedPrefix}</span>
                  <span className="text-[26px] sm:text-[28px] font-bold font-mono text-[#2563EB] tracking-tight leading-none">
                    +{totalEarnedMinutes.toLocaleString()}
                  </span>
                  <span className="text-xs text-slate-500">{copy.earnedSuffix}</span>
                </div>
                <div className="inline-flex items-baseline gap-1 text-xs text-slate-500">
                  <span>{copy.invitedPrefix}</span>
                  <strong className="font-mono font-bold text-[#0F172A] text-[13px]">
                    {registeredCount}
                  </strong>
                  <span>{copy.invitedSuffix}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F172A]">{copy.linkTitle}</span>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  {copy.linkHint}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-white border border-slate-200 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15 flex items-center gap-2 transition-colors">
                  <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    aria-label={copy.linkTitle}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full min-w-0 bg-transparent text-xs font-mono text-slate-700 focus:outline-none truncate"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 flex-1 sm:flex-initial transition-all cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{copiedLink ? copy.copiedBtn : copy.copyBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrModal(true)}
                    className="h-10 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{copy.qrBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="relative min-h-[220px] lg:min-h-full bg-[linear-gradient(135deg,#EEF4FF_0%,#DCE8FF_100%)] overflow-hidden">
            {!heroImgFailed && (
              <img
                src={referralHeroImg}
                alt=""
                aria-hidden="true"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover object-center select-none"
              />
            )}

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="absolute bottom-3.5 right-3.5 rounded-xl bg-white/95 hover:bg-white backdrop-blur-md border border-white shadow-[0_8px_24px_rgba(15,23,42,0.12)] p-2 flex items-center gap-2.5 text-left transition-all cursor-pointer"
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={copy.qrAlt}
                  className="w-11 h-11 rounded-md bg-white shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-md bg-slate-50 flex items-center justify-center text-slate-300 shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
              )}
              <div className="pr-1.5 leading-tight">
                <div className="text-[11.5px] font-bold text-[#0F172A]">
                  {copy.qrBadgeTitle}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">{copy.qrBadgeSub}</div>
              </div>
            </button>
          </div>
        </section>

        {/* 2. 4-Column Step Metric Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.step}
                className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconWrap}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="text-[10px] font-mono text-slate-400 tracking-wide">
                      {copy.stepLabel(card.step)}
                    </div>
                    <div className="text-xs font-medium text-slate-700 truncate mt-0.5">
                      {card.title}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0 mt-1" />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-baseline gap-1 tabular-nums">
                    <span
                      className={`text-[24px] font-bold font-mono tracking-tight leading-none ${card.valueClass}`}
                    >
                      {card.value}
                    </span>
                    {card.unit && (
                      <span className="text-xs text-slate-400">{card.unit}</span>
                    )}
                  </div>

                  <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                    {card.barPct > 0 && (
                      <span
                        className={`block h-full rounded-full transition-all duration-500 ${card.barColor}`}
                        style={{ width: `${Math.min(100, card.barPct)}%` }}
                      />
                    )}
                  </div>

                  <div className="text-[11px] text-slate-400 tabular-nums">{card.note}</div>
                </div>
              </div>
            );
          })}
        </section>

        {/* 3. Reward Rules Card */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F172A]">{copy.rulesTitle}</h2>
            <span className="text-xs text-slate-400">{copy.rulesSubtitle}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
            {rules.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      {step.num}
                    </span>
                    {idx < rules.length - 1 && (
                      <ArrowRight className="hidden md:block w-3.5 h-3.5 text-slate-300 ml-auto shrink-0" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[13px] font-bold text-[#0F172A]">{step.title}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Tracking & Minute Ledger Card with Available Balance Footer */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">{copy.tableTitle}</h2>
              <p className="text-[11.5px] text-slate-400 mt-0.5 tabular-nums">
                {copy.tableSub(records.length, completedCount)}
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/60 gap-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('records')}
                className={`h-7 px-3.5 rounded-lg text-xs whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === 'records'
                    ? 'bg-white text-[#2563EB] font-semibold shadow-2xs'
                    : 'text-slate-500 font-medium hover:text-slate-800'
                }`}
              >
                {copy.tabRecords}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ledger')}
                className={`h-7 px-3.5 rounded-lg text-xs whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === 'ledger'
                    ? 'bg-white text-[#2563EB] font-semibold shadow-2xs'
                    : 'text-slate-500 font-medium hover:text-slate-800'
                }`}
              >
                {copy.tabLedger}
              </button>
            </div>
          </div>

          {activeTab === 'records' ? (
            records.length === 0 ? (
              <div className="py-16 px-6 text-center text-xs text-slate-400">
                {copy.emptyRecords}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-100 bg-slate-50/50">
                      <th className="py-2.5 pl-6 pr-4 font-medium w-14">{t.platform.refColIdx}</th>
                      <th className="py-2.5 px-4 font-medium">{t.platform.refColInvitee}</th>
                      <th className="py-2.5 px-4 font-medium">{t.platform.refColContact}</th>
                      <th className="py-2.5 px-4 font-medium">{t.platform.refColClick}</th>
                      <th className="py-2.5 px-4 font-medium">{t.platform.refColReg}</th>
                      <th className="py-2.5 px-4 font-medium">{t.platform.refColStatus}</th>
                      <th className="py-2.5 pl-4 pr-6 font-medium text-right">
                        {t.platform.refColReward}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((rec, idx) => {
                      const isPro = rec.status === '已开通专业版';
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 pl-6 pr-4 text-slate-400 font-mono text-[11px] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-[#0F172A]">
                            {rec.inviteeName}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-500 tabular-nums">
                            {rec.contactMasked}
                          </td>
                          <td className="py-3.5 px-4 text-[11px] font-mono text-slate-400 tabular-nums">
                            {rec.clickedAt}
                          </td>
                          <td className="py-3.5 px-4 text-[11px] font-mono text-slate-400 tabular-nums">
                            {rec.registeredAt}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                isPro ? 'text-emerald-700' : 'text-slate-600'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isPro ? 'bg-emerald-500' : 'bg-slate-300'
                                }`}
                                aria-hidden="true"
                              />
                              {rec.status}
                            </span>
                          </td>
                          <td
                            className={`py-3.5 pl-4 pr-6 text-right font-mono font-semibold tabular-nums ${
                              rec.rewardMinutes > 0 ? 'text-emerald-600' : 'text-slate-400'
                            }`}
                          >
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
            <div className="py-16 px-6 text-center text-xs text-slate-400">
              {copy.emptyLedger}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {quota.ledger.map((tx) => (
                <div
                  key={tx.id}
                  className="px-6 py-3.5 hover:bg-slate-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-medium text-[#0F172A] truncate">{tx.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {tx.timestamp}
                      {tx.detail ? ` · ${tx.detail}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-6 shrink-0 tabular-nums">
                    <span
                      className={`font-mono font-semibold ${
                        tx.minutesDelta >= 0 ? 'text-emerald-600' : 'text-slate-800'
                      }`}
                    >
                      {tx.minutesDelta >= 0 ? `+${tx.minutesDelta}` : tx.minutesDelta}{' '}
                      {t.header.minutesUnit}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono min-w-[100px] text-right">
                      {copy.balancePrefix} {tx.balanceAfterMin.toLocaleString()}{' '}
                      {t.header.minutesUnit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Available Total Balance Footer Bar */}
          <div className="px-6 py-3.5 bg-slate-50/40 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs tabular-nums">
              <span className="text-slate-500 font-medium">{copy.footerTotalLabel}</span>
              <span className="text-[15px] font-bold font-mono text-[#0F172A]">
                {totalAvailable.toLocaleString()} {t.header.minutesUnit}
              </span>
              <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#2563EB]" aria-hidden="true" />
                  <span>{copy.footerMonthlyLabel}</span>
                  <strong className="font-mono font-semibold text-slate-800">
                    {monthlyRemaining.toLocaleString()}
                  </strong>
                  <span className="text-slate-400">({monthlySharePct}%)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span>{copy.footerPermanentLabel}</span>
                  <strong className="font-mono font-semibold text-slate-800">
                    {quota.permanentBonusMin.toLocaleString()}
                  </strong>
                  <span className="text-slate-400">({permanentSharePct}%)</span>
                </span>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden flex">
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
          </div>
        </section>
      </div>

      {/* QR Code Lightbox Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="referral-qr-modal-title"
        >
          <div
            className="w-full max-w-xs bg-white rounded-2xl border border-slate-200/80 shadow-[0_24px_64px_rgba(15,23,42,0.16)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2
                id="referral-qr-modal-title"
                className="text-sm font-bold text-[#0F172A]"
              >
                {copy.qrModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                aria-label={copy.close}
                className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 flex flex-col items-center text-center space-y-4">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={copy.qrAlt}
                  className="w-48 h-48 rounded-xl border border-slate-200/80 p-2 bg-white"
                />
              ) : (
                <div className="w-48 h-48 rounded-xl border border-slate-200/80 bg-slate-50 flex items-center justify-center text-slate-300">
                  <QrCode className="w-10 h-10" />
                </div>
              )}
              <div className="space-y-1">
                <p className="text-xs text-slate-500">{copy.qrModalSub}</p>
                <p className="text-[11px] font-mono text-slate-400 break-all">{inviteUrl}</p>
              </div>
              <div className="w-full flex items-center gap-2 pt-1">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download="vamx-invite-qr.png"
                    onClick={handleQrDownload}
                    className="flex-1 h-9 px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {qrDownloaded ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Download className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{qrDownloaded ? copy.qrDownloaded : copy.qrDownload}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{copiedLink ? copy.copiedBtn : copy.copyBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
