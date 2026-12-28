import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  FileAudio,
  Globe,
  Languages,
  Mic,
  Sparkles,
  X,
} from 'lucide-react';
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

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg(null);
      setNoticeMsg(null);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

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
      setNoticeMsg('登录成功，正在进入工作台…');
      window.setTimeout(() => {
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
      setNoticeMsg('注册成功，正在为你创建工作空间…');
      window.setTimeout(() => {
        onAuthenticated?.(label);
        onClose();
      }, 550);
      return;
    }

    // forgot password
    if (!/^\d{4,8}$/.test(code.trim())) {
      setErrorMsg('请输入验证码');
      return;
    }
    if (!isPasswordStrong) {
      setErrorMsg('新密码需至少 8 位，并同时包含字母和数字');
      return;
    }
    setNoticeMsg('密码已重置，请使用新密码登录。');
    window.setTimeout(() => {
      setMode('login');
      setLoginTab('password');
      setPassword('');
      setCode('');
    }, 900);
  };

  const currentLocaleLabel =
    UI_LOCALE_OPTIONS.find((opt) => opt.code === locale)?.label || '简体中文';

  const renderIdentifierField = (switchLabel: string) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label
          htmlFor={identifierType === 'phone' ? 'auth-phone' : 'auth-email'}
          className="font-medium text-slate-700"
        >
          <span className="text-rose-500 mr-0.5">*</span>
          {identifierType === 'phone' ? '手机号' : '邮箱'}
        </label>
        <button
          type="button"
          onClick={handleToggleIdentifier}
          className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
        >
          {switchLabel}
        </button>
      </div>

      {identifierType === 'phone' ? (
        <div className="flex items-stretch gap-2">
          <select
            value={dialCode}
            onChange={(e) => setDialCode(e.target.value)}
            aria-label="国家或地区区号"
            className="h-11 px-2.5 text-sm text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 tabular-nums shrink-0"
          >
            {DIAL_CODES.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code}
              </option>
            ))}
          </select>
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
            className="flex-1 min-w-0 h-11 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 tabular-nums"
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
          placeholder="请输入工作或个人邮箱"
          autoComplete="email"
          className="w-full h-11 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
        />
      )}
    </div>
  );

  const renderCodeField = () => (
    <div className="space-y-1.5">
      <label htmlFor="auth-code" className="block text-xs font-medium text-slate-700 text-left">
        <span className="text-rose-500 mr-0.5">*</span>
        验证码
      </label>
      <div className="relative flex items-center">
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
          placeholder="请输入 6 位验证码"
          className="w-full h-11 pl-3.5 pr-28 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 tabular-nums"
        />
        <button
          type="button"
          onClick={handleSendCode}
          disabled={countdown > 0}
          className={`absolute right-1.5 h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            countdown > 0
              ? 'bg-slate-100 text-slate-400 cursor-not-allowed tabular-nums'
              : activeIdentifier
              ? 'bg-[#EEF4FF] text-[#2563EB] hover:bg-blue-100'
              : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700'
          }`}
        >
          {countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
        </button>
      </div>
    </div>
  );

  const renderPasswordField = (label: string, placeholder: string, showForgotLink: boolean, showRules: boolean) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor="auth-password" className="font-medium text-slate-700">
          <span className="text-rose-500 mr-0.5">*</span>
          {label}
        </label>
        {showForgotLink && (
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className="text-xs text-slate-500 hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
          >
            忘记密码？
          </button>
        )}
      </div>
      <div className="relative flex items-center">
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
          className="w-full h-11 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? '隐藏密码' : '显示密码'}
          className="absolute right-2.5 w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {showRules && (
        <div className="flex items-center gap-4 pt-0.5 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 ${
              hasMinLen ? 'text-emerald-600' : 'text-slate-400'
            }`}
          >
            <Check className="w-3 h-3 shrink-0" />
            至少 8 个字符
          </span>
          <span
            className={`inline-flex items-center gap-1 ${
              hasLetterAndNum ? 'text-emerald-600' : 'text-slate-400'
            }`}
          >
            <Check className="w-3 h-3 shrink-0" />
            包含字母和数字
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#F8FAFC] grid grid-cols-1 lg:grid-cols-2 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="登录或注册 VAMX"
    >
      {/* Left Brand Column — Deep Refined Cobalt, Clean Product Showcase */}
      <div className="relative hidden lg:flex flex-col justify-between bg-gradient-to-br from-[#164CC2] via-[#103FA3] to-[#0B2A70] text-white px-12 xl:px-16 py-12 overflow-hidden">
        {/* Subtle Architectural Grid Accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#3B82F6]/25 blur-3xl"
        />

        {/* Brand Wordmark */}
        <div className="relative flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-white text-[#103FA3] flex items-center justify-center shadow-sm">
            <Mic className="w-5 h-5" />
          </div>
          <span className="text-xl font-bold tracking-tight">VAMX</span>
        </div>

        {/* Core Messaging */}
        <div className="relative max-w-md space-y-8 my-auto py-8">
          <div className="space-y-3">
            <h1 className="text-[30px] xl:text-[34px] font-bold leading-[1.22] tracking-tight text-balance">
              多语会议与音视频智能工作台
            </h1>
            <p className="text-sm text-blue-100/85 leading-relaxed">
              从跨国实时同传、AI 会议记录，到音视频转写与跨会议问答，让每一次沟通都能立刻沉淀与复用。
            </p>
          </div>

          <div className="space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center shrink-0 mt-0.5">
                <Languages className="w-4 h-4 text-blue-100" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">实时同声传译与双语字幕</div>
                <p className="text-xs text-blue-100/80 leading-relaxed">
                  支持固定语言、双语互转与多语言模式，听众扫码即可加入并按需选择接收语言。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4 text-blue-100" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">AI 会议笔记与跨会议问答</div>
                <p className="text-xs text-blue-100/80 leading-relaxed">
                  边录边转写并自动生成纪要、结论与待办事项，随时向 Ask VAMX 追溯历史决策。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center shrink-0 mt-0.5">
                <FileAudio className="w-4 h-4 text-blue-100" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">全平台音视频与链接解析</div>
                <p className="text-xs text-blue-100/80 leading-relaxed">
                  支持本地长音频、网页录音，以及 YouTube、B站、抖音等平台链接导入与评论归档。
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Mini Live Preview Card (replaces dated 3D floating orb) */}
        <div className="relative rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs p-4 max-w-md space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-blue-100/85">
            <span className="font-medium">实时双语转写示例</span>
            <span className="tabular-nums text-blue-100/70">EN → 中文</span>
          </div>
          <div className="space-y-1.5 text-xs leading-relaxed">
            <p className="text-blue-100/75">
              Let’s finalize the Q2 rollout schedule for Singapore and Vietnam teams before Friday.
            </p>
            <p className="text-white font-medium">
              我们将在周五前敲定新加坡与越南团队的第二季度上线计划。
            </p>
          </div>
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="flex flex-col min-h-screen bg-[#F8FAFC] px-6 sm:px-10 py-6">
        {/* Minimal Top Row: Return link + Borderless Language Switcher */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回工作台
            </button>
            <span className="lg:hidden text-slate-300">|</span>
            <span className="lg:hidden text-sm font-bold text-[#103FA3] tracking-tight">VAMX</span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowLangMenu((v) => !v)}
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              {currentLocaleLabel}
            </button>
            {showLangMenu && (
              <div className="absolute right-0 top-9 w-36 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-20 text-xs">
                {UI_LOCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setLocale(opt.code as UiLocale);
                      setShowLangMenu(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 ${
                      locale === opt.code ? 'text-[#2563EB] font-medium' : 'text-slate-700'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {locale === opt.code && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Centered Auth Form */}
        <div className="flex-1 flex items-center justify-center py-8">
          <div className="w-full max-w-[392px] space-y-6">
            {/* Heading / Tabs */}
            {mode === 'login' ? (
              <div className="space-y-3">
                <div className="flex items-center gap-6 border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginTab('password');
                      resetMessages();
                    }}
                    className={`pb-3 text-[18px] font-semibold transition-colors relative whitespace-nowrap ${
                      loginTab === 'password'
                        ? 'text-slate-900'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    密码登录
                    {loginTab === 'password' && (
                      <span className="absolute bottom-[-1px] left-0 right-0 h-[2px] rounded-full bg-[#2563EB]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginTab('code');
                      resetMessages();
                    }}
                    className={`pb-3 text-[18px] font-semibold transition-colors relative whitespace-nowrap ${
                      loginTab === 'code'
                        ? 'text-slate-900'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    验证码登录
                    {loginTab === 'code' && (
                      <span className="absolute bottom-[-1px] left-0 right-0 h-[2px] rounded-full bg-[#2563EB]" />
                    )}
                  </button>
                </div>
              </div>
            ) : mode === 'register' ? (
              <div className="space-y-1.5 text-left">
                <h2 className="text-[22px] font-bold text-slate-900 tracking-tight">注册账号</h2>
                <p className="text-xs text-slate-500">创建你的 VAMX 工作空间，免费体验实时翻译与会议纪要。</p>
              </div>
            ) : (
              <div className="space-y-1.5 text-left">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#2563EB] mb-1"
                >
                  <ArrowLeft className="w-3 h-3" />
                  返回登录
                </button>
                <h2 className="text-[22px] font-bold text-slate-900 tracking-tight">找回密码</h2>
                <p className="text-xs text-slate-500">通过绑定的手机号或邮箱验证后，重新设置登录密码。</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {renderIdentifierField(
                mode === 'register'
                  ? identifierType === 'phone'
                    ? '邮箱注册'
                    : '手机号注册'
                  : identifierType === 'phone'
                  ? '邮箱登录'
                  : '手机号登录'
              )}

              {mode === 'login' && loginTab === 'password' &&
                renderPasswordField('密码', '请输入登录密码', true, false)}

              {mode === 'login' && loginTab === 'code' && renderCodeField()}

              {mode === 'register' && (
                <>
                  {renderCodeField()}
                  {renderPasswordField('设置密码', '请设置至少 8 位登录密码', false, true)}
                </>
              )}

              {mode === 'forgot' && (
                <>
                  {renderCodeField()}
                  {renderPasswordField('新密码', '请输入新密码（至少 8 位）', false, true)}
                </>
              )}

              {/* Compliance Agreement — Unchecked by Default */}
              {mode !== 'forgot' && (
                <label className="flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed cursor-pointer pt-0.5 select-none">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20 cursor-pointer shrink-0"
                  />
                  <span>
                    我已阅读并同意
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalDoc('terms');
                      }}
                      className="text-[#2563EB] hover:underline mx-0.5"
                    >
                      《用户协议》
                    </button>
                    和
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalDoc('privacy');
                      }}
                      className="text-[#2563EB] hover:underline ml-0.5"
                    >
                      《隐私条款》
                    </button>
                  </span>
                </label>
              )}

              {errorMsg && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200/80 text-xs text-rose-600">
                  {errorMsg}
                </div>
              )}

              {noticeMsg && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs text-emerald-700">
                  {noticeMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors shadow-xs"
              >
                {mode === 'login' ? '登录' : mode === 'register' ? '注册并登录' : '重置密码'}
              </button>
            </form>

            {/* Footer Switch */}
            <div className="pt-1 text-center text-xs text-slate-500">
              {mode === 'login' ? (
                <>
                  还没有账号？
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="ml-1 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
                  >
                    立即注册
                  </button>
                </>
              ) : mode === 'register' ? (
                <>
                  已有账号？
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="ml-1 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
                  >
                    返回登录
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Simple Inline Legal Document Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-60 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {legalDoc === 'terms' ? '用户协议' : '隐私条款'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-xs text-slate-600 leading-relaxed space-y-2 max-h-72 overflow-y-auto">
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
            <div className="px-5 py-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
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
