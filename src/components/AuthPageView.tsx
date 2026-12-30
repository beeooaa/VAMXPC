import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Eye, EyeOff, Globe, Loader2, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { UI_LOCALE_OPTIONS, UiLocale } from '../i18n/translations';

interface AuthPageViewProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated?: (accountLabel: string) => void;
  initialMode?: 'login' | 'register';
}

type AuthMode = 'login' | 'register' | 'forgot';
type LoginTab = 'password' | 'code';
type IdentifierType = 'phone' | 'email';

const DIAL_CODES = [
  { code: '+86', label: '中国 +86' },
  { code: '+84', label: '越南 +84' },
  { code: '+1', label: '美国/加拿大 +1' },
  { code: '+65', label: '新加坡 +65' },
  { code: '+81', label: '日本 +81' },
  { code: '+82', label: '韩国 +82' },
  { code: '+44', label: '英国 +44' },
];

// Seamless periodic harmonic wave paths across x=0..1200 (period 300/600)
const WAVE_PRIMARY =
  'M0,120 C75,68 225,68 300,120 C375,172 525,172 600,120 C675,68 825,68 900,120 C975,172 1125,172 1200,120';
const WAVE_SECONDARY =
  'M0,120 C50,86 100,86 150,120 C200,154 250,154 300,120 C350,86 400,86 450,120 C500,154 550,154 600,120 C650,86 700,86 750,120 C800,154 850,154 900,120 C950,86 1000,86 1050,120 C1100,154 1150,154 1200,120';
const WAVE_WIDE =
  'M0,120 C100,184 200,184 300,120 C400,56 500,56 600,120 C700,184 800,184 900,120 C1000,56 1100,56 1200,120';
const WAVE_FINE =
  'M0,120 C37.5,98 112.5,98 150,120 C187.5,142 262.5,142 300,120 C337.5,98 412.5,98 450,120 C487.5,142 562.5,142 600,120 C637.5,98 712.5,98 750,120 C787.5,142 862.5,142 900,120 C937.5,98 1012.5,98 1050,120 C1087.5,142 1162.5,142 1200,120';
const WAVE_ECHO =
  'M0,120 C75,156 225,156 300,120 C375,84 525,84 600,120 C675,156 825,156 900,120 C975,84 1125,84 1200,120';

const WaveLayer: React.FC<{
  d: string;
  stroke: string;
  strokeWidth: number;
  className: string;
}> = ({ d, stroke, strokeWidth, className }) => (
  <div className={`absolute inset-0 flex w-[200%] pointer-events-none ${className}`}>
    <svg
      viewBox="0 0 1200 240"
      preserveAspectRatio="none"
      className="w-1/2 h-full shrink-0"
      aria-hidden="true"
    >
      <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
    <svg
      viewBox="0 0 1200 240"
      preserveAspectRatio="none"
      className="w-1/2 h-full shrink-0"
      aria-hidden="true"
    >
      <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  </div>
);

export const AuthPageView: React.FC<AuthPageViewProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
  initialMode = 'login',
}) => {
  const { locale, setLocale } = useI18n();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [loginTab, setLoginTab] = useState<LoginTab>('password');
  const [identifierType, setIdentifierType] = useState<IdentifierType>('phone');
  const [dialCode, setDialCode] = useState('+86');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg(null);
      setNoticeMsg(null);
      setIsSubmitting(false);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (!showLangMenu) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setShowLangMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showLangMenu]);

  if (!isOpen) return null;

  const activeIdentifier = identifierType === 'phone' ? phone.trim() : email.trim();
  const hasMinLen = password.length >= 8;
  const hasLetterAndNum = /[A-Za-z]/.test(password) && /\d/.test(password);
  const isPasswordStrong = hasMinLen && hasLetterAndNum;

  const resetMessages = () => {
    setErrorMsg(null);
    setNoticeMsg(null);
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setPassword('');
    setCode('');
    setShowPassword(false);
    resetMessages();
    if (next === 'register') {
      setIdentifierType('email');
    }
  };

  const handleToggleIdentifier = () => {
    setIdentifierType((prev) => (prev === 'phone' ? 'email' : 'phone'));
    setCode('');
    resetMessages();
  };

  const validateIdentifier = (): boolean => {
    if (identifierType === 'phone') {
      if (!/^\d{6,15}$/.test(phone.trim())) {
        setErrorMsg('请输入有效的手机号');
        return false;
      }
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('请输入有效的邮箱地址');
      return false;
    }
    return true;
  };

  const handleSendCode = () => {
    resetMessages();
    if (!validateIdentifier()) return;
    setCountdown(60);
    setNoticeMsg(
      identifierType === 'phone'
        ? `验证码已发送至 ${dialCode} ${phone.trim()}（演示环境可输入任意 6 位数字）`
        : `验证码已发送至 ${email.trim()}（演示环境可输入任意 6 位数字）`
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!validateIdentifier()) return;

    if (mode === 'login') {
      if (loginTab === 'password') {
        if (!password.trim()) {
          setErrorMsg('请输入登录密码');
          return;
        }
      } else if (!/^\d{4,8}$/.test(code.trim())) {
        setErrorMsg('请输入正确的验证码');
        return;
      }
      if (!agreed) {
        setErrorMsg('请先阅读并勾选《用户协议》和《隐私条款》');
        return;
      }
      const label =
        identifierType === 'phone' ? `${dialCode} ${phone.trim()}` : email.trim();
      setIsSubmitting(true);
      setNoticeMsg('登录成功，正在进入工作台…');
      window.setTimeout(() => {
        setIsSubmitting(false);
        onAuthenticated?.(label);
        onClose();
      }, 500);
      return;
    }

    if (mode === 'register') {
      if (!/^\d{4,8}$/.test(code.trim())) {
        setErrorMsg('请输入验证码');
        return;
      }
      if (!isPasswordStrong) {
        setErrorMsg('密码需至少 8 位，并同时包含字母和数字');
        return;
      }
      if (!agreed) {
        setErrorMsg('请先阅读并勾选《用户协议》和《隐私条款》');
        return;
      }
      const label =
        identifierType === 'phone' ? `${dialCode} ${phone.trim()}` : email.trim();
      setIsSubmitting(true);
      setNoticeMsg('注册成功，正在为你创建工作空间…');
      window.setTimeout(() => {
        setIsSubmitting(false);
        onAuthenticated?.(label);
        onClose();
      }, 550);
      return;
    }

    if (!/^\d{4,8}$/.test(code.trim())) {
      setErrorMsg('请输入验证码');
      return;
    }
    if (!isPasswordStrong) {
      setErrorMsg('新密码需至少 8 位，并同时包含字母和数字');
      return;
    }
    setIsSubmitting(true);
    setNoticeMsg('密码已重置，请使用新密码登录。');
    window.setTimeout(() => {
      setIsSubmitting(false);
      setMode('login');
      setLoginTab('password');
      setPassword('');
      setCode('');
    }, 900);
  };

  const currentLocaleLabel =
    UI_LOCALE_OPTIONS.find((opt) => opt.code === locale)?.label || '简体中文';

  // Light, soft-tinted, airy input style without rigid admin-panel boxes
  const fieldFrameClass =
    'h-12 w-full bg-[#F5F7FA] border border-transparent rounded-xl hover:bg-[#EFF2F7] focus-within:bg-white focus-within:border-[#2563EB]/45 focus-within:ring-4 focus-within:ring-[#2563EB]/[0.07] transition-all';

  const singleInputClass =
    'h-12 w-full px-4 text-[14.5px] text-slate-900 placeholder:text-slate-400 bg-[#F5F7FA] border border-transparent rounded-xl hover:bg-[#EFF2F7] focus:bg-white focus:border-[#2563EB]/45 focus:outline-none focus:ring-4 focus:ring-[#2563EB]/[0.07] transition-all';

  const renderIdentifierField = (switchLabel: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={identifierType === 'phone' ? 'auth-phone' : 'auth-email'}
          className="text-[13px] font-medium text-slate-600"
        >
          {identifierType === 'phone' ? '手机号' : '邮箱'}
        </label>
        <button
          type="button"
          onClick={handleToggleIdentifier}
          className="text-[12.5px] text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {switchLabel}
        </button>
      </div>

      {identifierType === 'phone' ? (
        <div className={`${fieldFrameClass} flex items-center`}>
          <div className="relative flex items-center shrink-0 h-full">
            <select
              data-native-select="true"
              value={dialCode}
              onChange={(e) => setDialCode(e.target.value)}
              aria-label="国家或地区区号"
              className="h-full pl-4 pr-6 bg-transparent text-[14.5px] font-medium text-slate-700 tabular-nums appearance-none focus:outline-none cursor-pointer"
            >
              {DIAL_CODES.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1.5"
              aria-hidden="true"
            />
          </div>
          <input
            id="auth-phone"
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value.replace(/[^\d]/g, ''));
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="请输入手机号"
            autoComplete="tel"
            className="flex-1 min-w-0 h-full pl-2.5 pr-4 bg-transparent text-[14.5px] text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none"
          />
        </div>
      ) : (
        <input
          id="auth-email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="name@company.com"
          autoComplete="email"
          className={singleInputClass}
        />
      )}
    </div>
  );

  const renderCodeField = () => (
    <div className="space-y-2">
      <label htmlFor="auth-code" className="block text-[13px] font-medium text-slate-600">
        验证码
      </label>
      <div className={`${fieldFrameClass} flex items-center`}>
        <input
          id="auth-code"
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/[^\d]/g, ''));
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="6 位数字"
          className="flex-1 min-w-0 h-full px-4 bg-transparent text-[14.5px] text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSendCode}
          disabled={countdown > 0}
          className={`h-full px-4 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
            countdown > 0
              ? 'text-slate-400 cursor-not-allowed tabular-nums'
              : activeIdentifier
              ? 'text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer'
              : 'text-slate-500 hover:text-slate-900 cursor-pointer'
          }`}
        >
          {countdown > 0 ? `${countdown}s` : '获取验证码'}
        </button>
      </div>
    </div>
  );

  const renderPasswordField = (
    label: string,
    placeholder: string,
    showForgotLink: boolean,
    showRules: boolean
  ) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="auth-password" className="text-[13px] font-medium text-slate-600">
          {label}
        </label>
        {showForgotLink && (
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className="text-[12.5px] text-slate-400 hover:text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            忘记密码？
          </button>
        )}
      </div>
      <div className={`${fieldFrameClass} flex items-center`}>
        <input
          id="auth-password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder={placeholder}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          className="flex-1 min-w-0 h-full px-4 bg-transparent text-[14.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? '隐藏密码' : '显示密码'}
          className="h-full px-3.5 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors shrink-0 cursor-pointer"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {showRules && (
        <div className="flex items-center gap-4 pt-1 text-[12px]">
          <span
            className={`inline-flex items-center gap-1 transition-colors ${
              hasMinLen ? 'text-emerald-600 font-medium' : 'text-slate-400'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            至少 8 位
          </span>
          <span
            className={`inline-flex items-center gap-1 transition-colors ${
              hasLetterAndNum ? 'text-emerald-600 font-medium' : 'text-slate-400'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            含字母与数字
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 h-dvh w-full bg-white grid grid-cols-1 lg:grid-cols-[45%_55%] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="登录或注册 VAMX"
    >
      {/* Left Light Brand Canvas (45%) — Only VAMX Logo, Flowing Acoustic Wave & One Tagline */}
      <aside className="hidden lg:flex flex-col justify-between bg-[#F5F8FC] py-11 xl:py-14 overflow-hidden select-none">
        {/* Official VAMX Logo — No Box or Container */}
        <div className="px-11 xl:px-14 shrink-0">
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-6 w-auto object-contain shrink-0"
          />
        </div>

        {/* Sculptural Minimal Animated Harmonic Soundwave */}
        <div
          className="relative w-full h-56 xl:h-64 my-auto overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_15%,black_85%,transparent_100%)]"
          aria-hidden="true"
        >
          <div className="relative w-full h-full vamx-wave-breathe">
            <WaveLayer
              d={WAVE_ECHO}
              stroke="rgba(100, 116, 139, 0.14)"
              strokeWidth={1}
              className="vamx-wave-drift-ultra"
            />
            <WaveLayer
              d={WAVE_WIDE}
              stroke="rgba(37, 99, 235, 0.16)"
              strokeWidth={1.15}
              className="vamx-wave-drift-slow"
            />
            <WaveLayer
              d={WAVE_SECONDARY}
              stroke="rgba(59, 130, 246, 0.28)"
              strokeWidth={1.25}
              className="vamx-wave-drift-fast"
            />
            <WaveLayer
              d={WAVE_FINE}
              stroke="rgba(37, 99, 235, 0.22)"
              strokeWidth={1}
              className="vamx-wave-drift-ultra"
            />
            <WaveLayer
              d={WAVE_PRIMARY}
              stroke="rgba(37, 99, 235, 0.72)"
              strokeWidth={1.6}
              className="vamx-wave-drift-mid"
            />
          </div>
        </div>

        {/* Single Calm Brand Tagline */}
        <div className="px-11 xl:px-14 shrink-0">
          <h2 className="text-[26px] xl:text-[30px] font-medium tracking-[-0.025em] leading-[1.35] text-slate-900">
            让每一场对话，
            <br />
            清晰跨语言。
          </h2>
        </div>
      </aside>

      {/* Right Authentication Canvas (55%) — Airy Pure White, Generous Whitespace */}
      <main className="flex flex-col h-dvh bg-white overflow-y-auto px-7 sm:px-12 lg:px-16 py-7">
        {/* Whisper-Minimal Top Bar */}
        <header className="flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-[13px] text-slate-400 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>返回</span>
            </button>
            <img
              src="/assets/aistudio/image_2b016d2a.png"
              alt="VAMX"
              className="lg:hidden h-5 w-auto object-contain shrink-0 select-none ml-2"
            />
          </div>

          <div className="relative shrink-0" ref={langMenuRef}>
            <button
              type="button"
              onClick={() => setShowLangMenu((v) => !v)}
              className="h-8 px-2 rounded-lg text-[12.5px] text-slate-500 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-expanded={showLangMenu}
              aria-haspopup="listbox"
            >
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentLocaleLabel}</span>
            </button>
            {showLangMenu && (
              <div
                role="listbox"
                className="absolute right-0 top-9 w-36 rounded-xl bg-white border border-slate-100 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.12)] py-1.5 z-20 text-[13px]"
              >
                {UI_LOCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={locale === opt.code}
                    onClick={() => {
                      setLocale(opt.code as UiLocale);
                      setShowLangMenu(false);
                    }}
                    className={`w-full px-3.5 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                      locale === opt.code
                        ? 'text-[#2563EB] font-medium'
                        : 'text-slate-600'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {locale === opt.code && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        {/* Calm Centered Form with Generous Breathing Room */}
        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-[392px] space-y-8 vamx-auth-enter">
            {/* Concise Heading */}
            {mode === 'forgot' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-[12.5px] text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回登录</span>
                </button>
                <h1 className="text-[28px] sm:text-[30px] font-semibold tracking-[-0.03em] text-slate-900 leading-tight">
                  重设密码
                </h1>
              </div>
            ) : (
              <div className="space-y-2">
                <h1 className="text-[28px] sm:text-[30px] font-semibold tracking-[-0.03em] text-slate-900 leading-tight">
                  {mode === 'login' ? '欢迎回来' : '创建账号'}
                </h1>
                <p className="text-[14px] text-slate-400">
                  {mode === 'login' ? '登录你的 VAMX 账号' : '开启你的 VAMX 工作空间'}
                </p>
              </div>
            )}

            {/* Borderless Minimal Text Tabs (No Heavy Divider Line) */}
            {mode === 'login' && (
              <div
                className="flex items-center gap-6"
                role="tablist"
                aria-label="登录方式"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginTab === 'password'}
                  onClick={() => {
                    setLoginTab('password');
                    resetMessages();
                  }}
                  className={`relative pb-2 text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    loginTab === 'password'
                      ? 'text-slate-900'
                      : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  密码登录
                  {loginTab === 'password' && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#2563EB]" />
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginTab === 'code'}
                  onClick={() => {
                    setLoginTab('code');
                    resetMessages();
                  }}
                  className={`relative pb-2 text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    loginTab === 'code'
                      ? 'text-slate-900'
                      : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  验证码登录
                  {loginTab === 'code' && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#2563EB]" />
                  )}
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {renderIdentifierField(
                mode === 'register'
                  ? identifierType === 'phone'
                    ? '改用邮箱'
                    : '改用手机号'
                  : identifierType === 'phone'
                  ? '改用邮箱'
                  : '改用手机号'
              )}

              {mode === 'login' &&
                loginTab === 'password' &&
                renderPasswordField('密码', '请输入密码', true, false)}

              {mode === 'login' && loginTab === 'code' && renderCodeField()}

              {mode === 'register' && (
                <>
                  {renderCodeField()}
                  {renderPasswordField('设置密码', '至少 8 位，含字母与数字', false, true)}
                </>
              )}

              {mode === 'forgot' && (
                <>
                  {renderCodeField()}
                  {renderPasswordField('新密码', '请输入新密码', false, true)}
                </>
              )}

              {mode !== 'forgot' && (
                <label className="flex items-start gap-2.5 text-[12.5px] text-slate-400 leading-relaxed cursor-pointer pt-1 select-none">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="mt-0.5 w-3.5 h-3.5 rounded-[4px] border border-slate-300 accent-[#2563EB] cursor-pointer shrink-0"
                  />
                  <span>
                    同意
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalDoc('terms');
                      }}
                      className="text-slate-600 hover:text-[#2563EB] hover:underline underline-offset-2 mx-1 transition-colors cursor-pointer"
                    >
                      用户协议
                    </button>
                    与
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalDoc('privacy');
                      }}
                      className="text-slate-600 hover:text-[#2563EB] hover:underline underline-offset-2 ml-1 transition-colors cursor-pointer"
                    >
                      隐私条款
                    </button>
                  </span>
                </label>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="px-4 py-2.5 rounded-xl bg-rose-50/80 text-[13px] text-rose-600"
                >
                  {errorMsg}
                </div>
              )}

              {noticeMsg && (
                <div
                  role="status"
                  className="px-4 py-2.5 rounded-xl bg-emerald-50/80 text-[13px] text-emerald-700"
                >
                  {noticeMsg}
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-12 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:bg-[#2563EB]/80 disabled:cursor-not-allowed text-white text-[14.5px] font-medium transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                  <span>
                    {isSubmitting
                      ? mode === 'login'
                        ? '正在登录…'
                        : mode === 'register'
                        ? '正在创建…'
                        : '正在提交…'
                      : mode === 'login'
                      ? '登录'
                      : mode === 'register'
                      ? '注册并继续'
                      : '确认重置密码'}
                  </span>
                </button>
              </div>
            </form>

            {/* Open Footer Switch (No Divider Line) */}
            {mode !== 'forgot' && (
              <div className="text-center text-[13px] text-slate-400">
                {mode === 'login' ? (
                  <>
                    还没有账号？
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="ml-1.5 font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                    >
                      立即注册
                    </button>
                  </>
                ) : (
                  <>
                    已有账号？
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="ml-1.5 font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                    >
                      直接登录
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <footer className="text-center lg:text-right text-[11.5px] text-slate-300 shrink-0">
          © {new Date().getFullYear()} VAMX
        </footer>
      </main>

      {/* Inline Legal Document Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/35 flex items-center justify-center p-4"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-[0_24px_60px_-16px_rgba(15,23,42,0.18)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-slate-900">
                {legalDoc === 'terms' ? '用户协议' : '隐私条款'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-50 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 pb-5 text-[13.5px] text-slate-500 leading-relaxed space-y-3 max-h-72 overflow-y-auto">
              {legalDoc === 'terms' ? (
                <>
                  <p>欢迎使用 VAMX 多语会议与音视频智能工作台。使用本服务前，请仔细阅读并遵守本协议。</p>
                  <p>你需保证提交的音频、视频及链接内容拥有合法使用权限，不得用于违法违规或侵犯第三方权益的用途。</p>
                  <p>AI 生成的转写、翻译及纪要内容仅供辅助参考，重要决策前请结合原声核对确认。</p>
                </>
              ) : (
                <>
                  <p>VAMX 重视你的数据安全与隐私保护，仅在提供转写、翻译、纪要和账户管理服务所必需的范围内处理你的信息。</p>
                  <p>未经你的明确授权，我们不会向无关第三方共享你的会议录音、转写文本或个人信息。</p>
                  <p>你可以随时在账户设置中管理、导出或申请删除已归档的记录。</p>
                </>
              )}
            </div>
            <div className="px-6 pb-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors cursor-pointer"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
