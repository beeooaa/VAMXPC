import React, { useEffect, useMemo, useRef, useState } from 'react';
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

const AUTH_COPY: Record<
  UiLocale,
  {
    dialogLabel: string;
    titleLogin: string;
    titleRegister: string;
    titleForgot: string;
    backToLogin: string;
    tabAriaLabel: string;
    tabPassword: string;
    tabCode: string;
    phoneLabel: string;
    emailLabel: string;
    switchToEmail: string;
    switchToPhone: string;
    dialCodeAria: string;
    phonePlaceholder: string;
    emailPlaceholder: string;
    codeLabel: string;
    codePlaceholder: string;
    getCode: string;
    passwordLabel: string;
    setPasswordLabel: string;
    newPasswordLabel: string;
    passwordPlaceholder: string;
    newPasswordHint: string;
    newPasswordPlaceholder: string;
    forgotLink: string;
    showPasswordAria: string;
    hidePasswordAria: string;
    ruleMinLen: string;
    ruleLetterNum: string;
    agreePrefix: string;
    termsLink: string;
    agreeAnd: string;
    privacyLink: string;
    submitLogin: string;
    submitRegister: string;
    submitForgot: string;
    submittingLogin: string;
    submittingRegister: string;
    submittingForgot: string;
    noAccount: string;
    registerNow: string;
    hasAccount: string;
    loginDirectly: string;
    footerTagline: string;
    footerRights: (year: number) => string;
    errInvalidPhone: string;
    errInvalidEmail: string;
    errMissingPassword: string;
    errInvalidCode: string;
    errMissingCode: string;
    errWeakPassword: string;
    errWeakNewPassword: string;
    errNeedAgree: string;
    noticeCodeSent: (target: string) => string;
    noticeLoginSuccess: string;
    noticeRegisterSuccess: string;
    noticeResetSuccess: string;
    closeAria: string;
    termsTitle: string;
    privacyTitle: string;
    termsBody: string[];
    privacyBody: string[];
    gotIt: string;
  }
> = {
  zh: {
    dialogLabel: '登录 VAMX',
    titleLogin: '登录 VAMX',
    titleRegister: '注册 VAMX',
    titleForgot: '重设密码',
    backToLogin: '返回登录',
    tabAriaLabel: '登录方式',
    tabPassword: '密码登录',
    tabCode: '验证码登录',
    phoneLabel: '手机号',
    emailLabel: '邮箱',
    switchToEmail: '邮箱登录',
    switchToPhone: '手机号登录',
    dialCodeAria: '国家或地区区号',
    phonePlaceholder: '请输入手机号',
    emailPlaceholder: '请输入邮箱地址',
    codeLabel: '验证码',
    codePlaceholder: '请输入 6 位验证码',
    getCode: '获取验证码',
    passwordLabel: '密码',
    setPasswordLabel: '设置密码',
    newPasswordLabel: '新密码',
    passwordPlaceholder: '请输入密码',
    newPasswordHint: '至少 8 位，含字母与数字',
    newPasswordPlaceholder: '请输入新密码',
    forgotLink: '忘记密码？',
    showPasswordAria: '显示密码',
    hidePasswordAria: '隐藏密码',
    ruleMinLen: '至少 8 位',
    ruleLetterNum: '含字母与数字',
    agreePrefix: '同意',
    termsLink: '《用户协议》',
    agreeAnd: '与',
    privacyLink: '《隐私条款》',
    submitLogin: '登录',
    submitRegister: '注册并继续',
    submitForgot: '确认重置密码',
    submittingLogin: '正在登录…',
    submittingRegister: '正在创建…',
    submittingForgot: '正在提交…',
    noAccount: '还没有账号？',
    registerNow: '立即注册',
    hasAccount: '已有账号？',
    loginDirectly: '直接登录',
    footerTagline: '智能记录 · AI 内容处理 · 知识问答 · 多语言协作',
    footerRights: (year) => `© ${year} VAMX. 保留所有权利`,
    errInvalidPhone: '请输入有效的手机号',
    errInvalidEmail: '请输入有效的邮箱地址',
    errMissingPassword: '请输入登录密码',
    errInvalidCode: '请输入正确的验证码',
    errMissingCode: '请输入验证码',
    errWeakPassword: '密码需至少 8 位，并同时包含字母和数字',
    errWeakNewPassword: '新密码需至少 8 位，并同时包含字母和数字',
    errNeedAgree: '请先阅读并勾选《用户协议》和《隐私条款》',
    noticeCodeSent: (target) => `验证码已发送至 ${target}（演示环境可输入任意 6 位数字）`,
    noticeLoginSuccess: '登录成功，正在进入工作台…',
    noticeRegisterSuccess: '注册成功，正在为你创建工作空间…',
    noticeResetSuccess: '密码已重置，请使用新密码登录。',
    closeAria: '关闭',
    termsTitle: '用户协议',
    privacyTitle: '隐私条款',
    termsBody: [
      '欢迎使用 VAMX 多语会议与音视频智能工作台。使用本服务前，请仔细阅读并遵守本协议。',
      '你需保证提交的音频、视频及链接内容拥有合法使用权限，不得用于违法违规或侵犯第三方权益的用途。',
      'AI 生成的转写、翻译及纪要内容仅供辅助参考，重要决策前请结合原声核对确认。',
    ],
    privacyBody: [
      'VAMX 重视你的数据安全与隐私保护，仅在提供转写、翻译、纪要和账户管理服务所必需的范围内处理你的信息。',
      '未经你的明确授权，我们不会向无关第三方共享你的会议录音、转写文本或个人信息。',
      '你可以随时在账户设置中管理、导出或申请删除已归档的记录。',
    ],
    gotIt: '我知道了',
  },
  en: {
    dialogLabel: 'Sign in to VAMX',
    titleLogin: 'Sign in to VAMX',
    titleRegister: 'Create VAMX account',
    titleForgot: 'Reset password',
    backToLogin: 'Back to sign in',
    tabAriaLabel: 'Sign-in method',
    tabPassword: 'Password',
    tabCode: 'Verification code',
    phoneLabel: 'Phone number',
    emailLabel: 'Email',
    switchToEmail: 'Sign in with email',
    switchToPhone: 'Sign in with phone',
    dialCodeAria: 'Country calling code',
    phonePlaceholder: 'Enter phone number',
    emailPlaceholder: 'Enter email address',
    codeLabel: 'Verification code',
    codePlaceholder: 'Enter 6-digit code',
    getCode: 'Send code',
    passwordLabel: 'Password',
    setPasswordLabel: 'Create password',
    newPasswordLabel: 'New password',
    passwordPlaceholder: 'Enter password',
    newPasswordHint: '8+ chars with letters and numbers',
    newPasswordPlaceholder: 'Enter new password',
    forgotLink: 'Forgot password?',
    showPasswordAria: 'Show password',
    hidePasswordAria: 'Hide password',
    ruleMinLen: 'At least 8 characters',
    ruleLetterNum: 'Letters and numbers',
    agreePrefix: 'I agree to the',
    termsLink: 'Terms of Service',
    agreeAnd: 'and',
    privacyLink: 'Privacy Policy',
    submitLogin: 'Sign in',
    submitRegister: 'Create account',
    submitForgot: 'Reset password',
    submittingLogin: 'Signing in…',
    submittingRegister: 'Creating…',
    submittingForgot: 'Submitting…',
    noAccount: "Don't have an account?",
    registerNow: 'Sign up',
    hasAccount: 'Already have an account?',
    loginDirectly: 'Sign in',
    footerTagline: 'Smart Recording · AI Processing · Knowledge Q&A · Multilingual Collaboration',
    footerRights: (year) => `© ${year} VAMX. All rights reserved`,
    errInvalidPhone: 'Please enter a valid phone number',
    errInvalidEmail: 'Please enter a valid email address',
    errMissingPassword: 'Please enter your password',
    errInvalidCode: 'Please enter a valid verification code',
    errMissingCode: 'Please enter the verification code',
    errWeakPassword: 'Password must be at least 8 characters with letters and numbers',
    errWeakNewPassword: 'New password must be at least 8 characters with letters and numbers',
    errNeedAgree: 'Please read and accept the Terms of Service and Privacy Policy',
    noticeCodeSent: (target) => `Code sent to ${target} (demo: enter any 6 digits)`,
    noticeLoginSuccess: 'Signed in. Opening your workspace…',
    noticeRegisterSuccess: 'Account created. Setting up your workspace…',
    noticeResetSuccess: 'Password reset. Please sign in with your new password.',
    closeAria: 'Close',
    termsTitle: 'Terms of Service',
    privacyTitle: 'Privacy Policy',
    termsBody: [
      'Welcome to VAMX, your multilingual meeting and audio-video AI workspace. Please read and follow these terms before using the service.',
      'You represent that you have lawful rights to any audio, video, or links you submit, and will not use the service for unlawful purposes or infringe third-party rights.',
      'AI-generated transcripts, translations, and summaries are for reference only. Please verify important decisions against the original audio.',
    ],
    privacyBody: [
      'VAMX values your privacy and processes your data only as necessary to provide transcription, translation, summary, and account services.',
      'Without your explicit authorization, we do not share your recordings, transcripts, or personal information with unrelated third parties.',
      'You may manage, export, or request deletion of archived records at any time in your account settings.',
    ],
    gotIt: 'Got it',
  },
  vi: {
    dialogLabel: 'Đăng nhập VAMX',
    titleLogin: 'Đăng nhập VAMX',
    titleRegister: 'Đăng ký VAMX',
    titleForgot: 'Đặt lại mật khẩu',
    backToLogin: 'Quay lại đăng nhập',
    tabAriaLabel: 'Phương thức đăng nhập',
    tabPassword: 'Mật khẩu',
    tabCode: 'Mã xác thực',
    phoneLabel: 'Số điện thoại',
    emailLabel: 'Email',
    switchToEmail: 'Đăng nhập bằng email',
    switchToPhone: 'Đăng nhập bằng SĐT',
    dialCodeAria: 'Mã vùng quốc gia',
    phonePlaceholder: 'Nhập số điện thoại',
    emailPlaceholder: 'Nhập địa chỉ email',
    codeLabel: 'Mã xác thực',
    codePlaceholder: 'Nhập mã 6 chữ số',
    getCode: 'Gửi mã',
    passwordLabel: 'Mật khẩu',
    setPasswordLabel: 'Tạo mật khẩu',
    newPasswordLabel: 'Mật khẩu mới',
    passwordPlaceholder: 'Nhập mật khẩu',
    newPasswordHint: 'Tối thiểu 8 ký tự, gồm chữ và số',
    newPasswordPlaceholder: 'Nhập mật khẩu mới',
    forgotLink: 'Quên mật khẩu?',
    showPasswordAria: 'Hiện mật khẩu',
    hidePasswordAria: 'Ẩn mật khẩu',
    ruleMinLen: 'Ít nhất 8 ký tự',
    ruleLetterNum: 'Gồm chữ và số',
    agreePrefix: 'Tôi đồng ý với',
    termsLink: 'Điều khoản dịch vụ',
    agreeAnd: 'và',
    privacyLink: 'Chính sách bảo mật',
    submitLogin: 'Đăng nhập',
    submitRegister: 'Đăng ký & tiếp tục',
    submitForgot: 'Xác nhận đặt lại',
    submittingLogin: 'Đang đăng nhập…',
    submittingRegister: 'Đang tạo…',
    submittingForgot: 'Đang gửi…',
    noAccount: 'Chưa có tài khoản?',
    registerNow: 'Đăng ký ngay',
    hasAccount: 'Đã có tài khoản?',
    loginDirectly: 'Đăng nhập',
    footerTagline: 'Ghi âm thông minh · Xử lý AI · Hỏi đáp tri thức · Cộng tác đa ngôn ngữ',
    footerRights: (year) => `© ${year} VAMX. Bảo lưu mọi quyền`,
    errInvalidPhone: 'Vui lòng nhập số điện thoại hợp lệ',
    errInvalidEmail: 'Vui lòng nhập địa chỉ email hợp lệ',
    errMissingPassword: 'Vui lòng nhập mật khẩu',
    errInvalidCode: 'Vui lòng nhập mã xác thực hợp lệ',
    errMissingCode: 'Vui lòng nhập mã xác thực',
    errWeakPassword: 'Mật khẩu cần tối thiểu 8 ký tự, gồm cả chữ và số',
    errWeakNewPassword: 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm cả chữ và số',
    errNeedAgree: 'Vui lòng đọc và đồng ý với Điều khoản dịch vụ và Chính sách bảo mật',
    noticeCodeSent: (target) => `Đã gửi mã tới ${target} (demo: nhập 6 số bất kỳ)`,
    noticeLoginSuccess: 'Đăng nhập thành công. Đang vào không gian làm việc…',
    noticeRegisterSuccess: 'Đăng ký thành công. Đang tạo không gian làm việc…',
    noticeResetSuccess: 'Đã đặt lại mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.',
    closeAria: 'Đóng',
    termsTitle: 'Điều khoản dịch vụ',
    privacyTitle: 'Chính sách bảo mật',
    termsBody: [
      'Chào mừng bạn đến với VAMX — không gian làm việc AI cho cuộc họp và âm thanh/video đa ngôn ngữ. Vui lòng đọc và tuân thủ các điều khoản trước khi sử dụng.',
      'Bạn đảm bảo có quyền hợp pháp đối với nội dung âm thanh, video và liên kết tải lên, không sử dụng cho mục đích vi phạm pháp luật hoặc xâm phạm quyền bên thứ ba.',
      'Nội dung phiên âm, dịch thuật và biên bản do AI tạo chỉ mang tính tham khảo; vui lòng đối chiếu âm thanh gốc trước các quyết định quan trọng.',
    ],
    privacyBody: [
      'VAMX coi trọng an toàn dữ liệu và quyền riêng tư của bạn, chỉ xử lý thông tin trong phạm vi cần thiết để cung cấp dịch vụ phiên âm, dịch thuật, biên bản và tài khoản.',
      'Khi chưa có sự đồng ý rõ ràng của bạn, chúng tôi không chia sẻ bản ghi, nội dung phiên âm hoặc thông tin cá nhân với bên thứ ba không liên quan.',
      'Bạn có thể quản lý, xuất hoặc yêu cầu xóa các bản ghi đã lưu bất kỳ lúc nào trong cài đặt tài khoản.',
    ],
    gotIt: 'Đã hiểu',
  },
};

function buildWaveRibbonPath(
  width: number,
  height: number,
  strandIndex: number,
  totalStrands: number,
  direction: 1 | -1
): string {
  const midY = height / 2;
  const centerRatio = (strandIndex / Math.max(1, totalStrands - 1)) * 2 - 1; // -1..1
  const steps = 120;
  const points: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1 across screen
    const x = t * width;
    // Envelope swells gracefully flanking the center card and tapers near edges
    const leftLobe = Math.exp(-Math.pow((t - 0.24) / 0.13, 2));
    const rightLobe = Math.exp(-Math.pow((t - 0.76) / 0.13, 2));
    const centerDip = Math.exp(-Math.pow((t - 0.5) / 0.11, 2));
    const envelope = Math.max(0.02, (leftLobe * 0.92 + rightLobe * 1.0) * (1 - centerDip * 0.65));

    const freq = 2.6 + (strandIndex % 3) * 0.35;
    const phase = strandIndex * 0.24 + (direction === 1 ? 0 : 1.1);
    const wave =
      Math.sin(t * Math.PI * 2 * freq + phase) * 0.68 +
      Math.sin(t * Math.PI * 2 * (freq * 1.75) - phase * 0.8) * 0.32;

    const spread = centerRatio * 34 * envelope;
    const amp = (42 + (1 - Math.abs(centerRatio)) * 26) * envelope * direction;
    const y = midY + spread + wave * amp;

    points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return points.join(' ');
}

const TRAVEL_WAVE_A =
  'M0,170 C90,108 270,108 360,170 C450,232 630,232 720,170 C810,108 990,108 1080,170 C1170,232 1350,232 1440,170';
const TRAVEL_WAVE_B =
  'M0,170 C60,126 120,126 180,170 C240,214 300,214 360,170 C420,126 480,126 540,170 C600,214 660,214 720,170 C780,126 840,126 900,170 C960,214 1020,214 1080,170 C1140,126 1200,126 1260,170 C1320,214 1380,214 1440,170';

const AcousticRibbonBackdrop: React.FC = () => {
  const { primaryStrands, echoStrands } = useMemo(() => {
    const width = 1440;
    const height = 340;
    const primary: { d: string; stroke: string; strokeWidth: number }[] = [];
    const primaryCount = 14;
    for (let i = 0; i < primaryCount; i++) {
      const dist = Math.abs((i / (primaryCount - 1)) * 2 - 1);
      const opacity = (0.075 + (1 - dist) * 0.165).toFixed(3);
      primary.push({
        d: buildWaveRibbonPath(width, height, i, primaryCount, 1),
        stroke: `rgba(59, 130, 246, ${opacity})`,
        strokeWidth: 0.95,
      });
    }
    const echo: { d: string; stroke: string; strokeWidth: number }[] = [];
    const echoCount = 10;
    for (let i = 0; i < echoCount; i++) {
      const dist = Math.abs((i / (echoCount - 1)) * 2 - 1);
      const opacity = (0.055 + (1 - dist) * 0.115).toFixed(3);
      echo.push({
        d: buildWaveRibbonPath(width, height, i, echoCount, -1),
        stroke: `rgba(100, 116, 139, ${opacity})`,
        strokeWidth: 0.85,
      });
    }
    return { primaryStrands: primary, echoStrands: echo };
  }, []);

  return (
    <div
      className="pointer-events-none select-none fixed inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* Luminous airy base gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_68%_54%_at_50%_46%,rgba(255,255,255,0.95)_0%,rgba(241,246,253,0.72)_58%,rgba(235,242,252,0.88)_100%)]" />
      <div className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-[#E8F1FE]/60 blur-3xl vamx-ribbon-glow" />
      <div className="absolute -bottom-28 -right-20 w-[460px] h-[460px] rounded-full bg-[#E4EEFD]/60 blur-3xl vamx-ribbon-glow" />

      {/* Layered dynamic acoustic wave ribbons across vertical center */}
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[300px] sm:h-[360px] overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_10%,black_90%,transparent_100%)]">
        {/* Counter-phase slate-blue echo ribbon */}
        <svg
          viewBox="0 0 1440 340"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full vamx-ribbon-echo"
        >
          {echoStrands.map((s, idx) => (
            <path
              key={idx}
              d={s.d}
              fill="none"
              stroke={s.stroke}
              strokeWidth={s.strokeWidth}
              strokeLinecap="round"
            />
          ))}
        </svg>

        {/* Primary breathing cobalt-blue ribbon */}
        <svg
          viewBox="0 0 1440 340"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full vamx-ribbon-primary"
        >
          {primaryStrands.map((s, idx) => (
            <path
              key={idx}
              d={s.d}
              fill="none"
              stroke={s.stroke}
              strokeWidth={s.strokeWidth}
              strokeLinecap="round"
            />
          ))}
        </svg>

        {/* Seamless traveling harmonic highlight wave A */}
        <div className="absolute inset-0 flex w-[200%] vamx-wave-drift-mid">
          <svg viewBox="0 0 1440 340" preserveAspectRatio="none" className="w-1/2 h-full shrink-0">
            <path d={TRAVEL_WAVE_A} fill="none" stroke="rgba(37, 99, 235, 0.22)" strokeWidth={1.1} strokeLinecap="round" />
          </svg>
          <svg viewBox="0 0 1440 340" preserveAspectRatio="none" className="w-1/2 h-full shrink-0">
            <path d={TRAVEL_WAVE_A} fill="none" stroke="rgba(37, 99, 235, 0.22)" strokeWidth={1.1} strokeLinecap="round" />
          </svg>
        </div>

        {/* Seamless traveling harmonic highlight wave B */}
        <div className="absolute inset-0 flex w-[200%] vamx-wave-drift-slow">
          <svg viewBox="0 0 1440 340" preserveAspectRatio="none" className="w-1/2 h-full shrink-0">
            <path d={TRAVEL_WAVE_B} fill="none" stroke="rgba(59, 130, 246, 0.14)" strokeWidth={0.95} strokeLinecap="round" />
          </svg>
          <svg viewBox="0 0 1440 340" preserveAspectRatio="none" className="w-1/2 h-full shrink-0">
            <path d={TRAVEL_WAVE_B} fill="none" stroke="rgba(59, 130, 246, 0.14)" strokeWidth={0.95} strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
};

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
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    code?: string;
    password?: string;
    agreed?: string;
  }>({});
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const pendingEmailFocusRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setAgreed(false);
      setFieldErrors({});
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
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowLangMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showLangMenu]);

  useEffect(() => {
    if (!legalDoc) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLegalDoc(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [legalDoc]);

  useEffect(() => {
    if (identifierType === 'email' && pendingEmailFocusRef.current) {
      pendingEmailFocusRef.current = false;
      emailInputRef.current?.focus();
    }
  }, [identifierType]);

  useEffect(() => {
    if (!noticeMsg || isSubmitting) return;
    const timer = window.setTimeout(() => setNoticeMsg(null), 4500);
    return () => window.clearTimeout(timer);
  }, [noticeMsg, isSubmitting]);

  if (!isOpen) return null;

  const copy = AUTH_COPY[locale] || AUTH_COPY.zh;
  const activeIdentifier = identifierType === 'phone' ? phone.trim() : email.trim();
  const hasMinLen = password.length >= 8;
  const hasLetterAndNum = /[A-Za-z]/.test(password) && /\d/.test(password);
  const isPasswordStrong = hasMinLen && hasLetterAndNum;

  const resetMessages = () => {
    setFieldErrors({});
    setNoticeMsg(null);
  };

  const clearFieldError = (field: 'identifier' | 'code' | 'password' | 'agreed') => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setPassword('');
    setCode('');
    setShowPassword(false);
    resetMessages();
  };

  const handleToggleIdentifier = () => {
    setIdentifierType((prev) => (prev === 'phone' ? 'email' : 'phone'));
    setCode('');
    resetMessages();
  };

  const handlePhoneInputChange = (raw: string) => {
    // Seamlessly switch to email input (hiding international dial code) if user enters letters or '@'
    if (/[A-Za-z@]/.test(raw)) {
      pendingEmailFocusRef.current = true;
      setIdentifierType('email');
      setEmail(raw);
      setPhone('');
      clearFieldError('identifier');
      return;
    }
    setPhone(raw.replace(/[^\d]/g, ''));
    clearFieldError('identifier');
  };

  const validateIdentifier = (): boolean => {
    if (identifierType === 'phone') {
      if (!/^\d{6,15}$/.test(phone.trim())) {
        setFieldErrors({ identifier: copy.errInvalidPhone });
        return false;
      }
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldErrors({ identifier: copy.errInvalidEmail });
      return false;
    }
    return true;
  };

  const handleSendCode = () => {
    resetMessages();
    if (!validateIdentifier()) return;
    setCountdown(60);
    setNoticeMsg(
      copy.noticeCodeSent(
        identifierType === 'phone' ? `${dialCode} ${phone.trim()}` : email.trim()
      )
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!validateIdentifier()) return;

    if (mode === 'login') {
      if (loginTab === 'password') {
        if (!password.trim()) {
          setFieldErrors({ password: copy.errMissingPassword });
          return;
        }
      } else if (!/^\d{4,8}$/.test(code.trim())) {
        setFieldErrors({ code: copy.errInvalidCode });
        return;
      }
      if (!agreed) {
        setFieldErrors({ agreed: copy.errNeedAgree });
        return;
      }
      const label =
        identifierType === 'phone' ? `${dialCode} ${phone.trim()}` : email.trim();
      setIsSubmitting(true);
      setNoticeMsg(copy.noticeLoginSuccess);
      window.setTimeout(() => {
        setIsSubmitting(false);
        onAuthenticated?.(label);
        onClose();
      }, 500);
      return;
    }

    if (mode === 'register') {
      if (!/^\d{4,8}$/.test(code.trim())) {
        setFieldErrors({ code: copy.errMissingCode });
        return;
      }
      if (!isPasswordStrong) {
        setFieldErrors({ password: copy.errWeakPassword });
        return;
      }
      if (!agreed) {
        setFieldErrors({ agreed: copy.errNeedAgree });
        return;
      }
      const label =
        identifierType === 'phone' ? `${dialCode} ${phone.trim()}` : email.trim();
      setIsSubmitting(true);
      setNoticeMsg(copy.noticeRegisterSuccess);
      window.setTimeout(() => {
        setIsSubmitting(false);
        onAuthenticated?.(label);
        onClose();
      }, 550);
      return;
    }

    if (!/^\d{4,8}$/.test(code.trim())) {
      setFieldErrors({ code: copy.errMissingCode });
      return;
    }
    if (!isPasswordStrong) {
      setFieldErrors({ password: copy.errWeakNewPassword });
      return;
    }
    setIsSubmitting(true);
    setNoticeMsg(copy.noticeResetSuccess);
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

  const getFieldFrameClass = (hasError?: boolean) =>
    hasError
      ? 'h-11 w-full bg-white border border-rose-400 rounded-[10px] focus-within:border-rose-500 focus-within:ring-3 focus-within:ring-rose-500/10 transition-all'
      : 'h-11 w-full bg-white border border-slate-200/90 rounded-[10px] hover:border-slate-300 focus-within:border-[#2563EB] focus-within:ring-3 focus-within:ring-[#2563EB]/10 transition-all';

  const renderFieldError = (msg?: string) =>
    msg ? (
      <p role="alert" className="text-[12px] text-rose-500 leading-snug pt-0.5">
        {msg}
      </p>
    ) : null;

  const renderIdentifierField = () => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={identifierType === 'phone' ? 'auth-phone' : 'auth-email'}
          className="text-[13px] font-medium text-[#0F172A]"
        >
          {identifierType === 'phone' ? copy.phoneLabel : copy.emailLabel}
        </label>
        <button
          type="button"
          onClick={handleToggleIdentifier}
          className="text-[12.5px] text-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:underline underline-offset-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {identifierType === 'phone' ? copy.switchToEmail : copy.switchToPhone}
        </button>
      </div>

      {identifierType === 'phone' ? (
        <div className={`${getFieldFrameClass(Boolean(fieldErrors.identifier))} flex items-center`}>
          <div className="relative flex items-center shrink-0 h-full">
            <select
              data-native-select="true"
              value={dialCode}
              onChange={(e) => setDialCode(e.target.value)}
              aria-label={copy.dialCodeAria}
              className="h-full pl-3.5 pr-6 bg-transparent text-[13.5px] font-medium text-[#0F172A] tabular-nums appearance-none focus:outline-none cursor-pointer"
            >
              {DIAL_CODES.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2"
              aria-hidden="true"
            />
          </div>
          <span className="h-4.5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
          <input
            id="auth-phone"
            type="text"
            inputMode="tel"
            value={phone}
            onChange={(e) => handlePhoneInputChange(e.target.value)}
            placeholder={copy.phonePlaceholder}
            autoComplete="tel"
            aria-invalid={Boolean(fieldErrors.identifier)}
            className="flex-1 min-w-0 h-full px-3 bg-transparent text-[14px] text-[#0F172A] placeholder:text-slate-400 tabular-nums focus:outline-none"
          />
        </div>
      ) : (
        <div className={`${getFieldFrameClass(Boolean(fieldErrors.identifier))} flex items-center`}>
          <input
            ref={emailInputRef}
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError('identifier');
            }}
            placeholder={copy.emailPlaceholder}
            autoComplete="email"
            aria-invalid={Boolean(fieldErrors.identifier)}
            className="flex-1 min-w-0 h-full px-3.5 bg-transparent text-[14px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      )}
      {renderFieldError(fieldErrors.identifier)}
    </div>
  );

  const renderCodeField = () => (
    <div className="space-y-1.5">
      <label htmlFor="auth-code" className="block text-[13px] font-medium text-[#0F172A]">
        {copy.codeLabel}
      </label>
      <div className={`${getFieldFrameClass(Boolean(fieldErrors.code))} flex items-center`}>
        <input
          id="auth-code"
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/[^\d]/g, ''));
            clearFieldError('code');
          }}
          placeholder={copy.codePlaceholder}
          aria-invalid={Boolean(fieldErrors.code)}
          className="flex-1 min-w-0 h-full px-3.5 bg-transparent text-[14px] text-[#0F172A] placeholder:text-slate-400 tabular-nums focus:outline-none"
        />
        <span className="h-4.5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
        <button
          type="button"
          onClick={handleSendCode}
          disabled={countdown > 0}
          className={`h-full px-3.5 text-[13px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline underline-offset-2 transition-colors ${
            countdown > 0
              ? 'text-slate-400 cursor-not-allowed tabular-nums'
              : activeIdentifier
              ? 'text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer'
              : 'text-[#64748B] hover:text-[#0F172A] cursor-pointer'
          }`}
        >
          {countdown > 0 ? `${countdown}s` : copy.getCode}
        </button>
      </div>
      {renderFieldError(fieldErrors.code)}
    </div>
  );

  const renderPasswordField = (
    label: string,
    placeholder: string,
    showForgotLink: boolean,
    showRules: boolean
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="auth-password" className="text-[13px] font-medium text-[#0F172A]">
          {label}
        </label>
        {showForgotLink && (
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className="text-[12.5px] text-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:underline underline-offset-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copy.forgotLink}
          </button>
        )}
      </div>
      <div className={`${getFieldFrameClass(Boolean(fieldErrors.password))} flex items-center`}>
        <input
          id="auth-password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearFieldError('password');
          }}
          placeholder={placeholder}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          aria-invalid={Boolean(fieldErrors.password)}
          className="flex-1 min-w-0 h-full px-3.5 bg-transparent text-[14px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? copy.hidePasswordAria : copy.showPasswordAria}
          className="h-full px-3 flex items-center justify-center text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:text-[#0F172A] transition-colors shrink-0 cursor-pointer"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {renderFieldError(fieldErrors.password)}
      {showRules && password.length > 0 && !fieldErrors.password && (
        <div className="flex items-center gap-4 pt-0.5 text-[12px]">
          <span
            className={`inline-flex items-center gap-1 transition-colors ${
              hasMinLen ? 'text-emerald-600 font-medium' : 'text-slate-400'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            {copy.ruleMinLen}
          </span>
          <span
            className={`inline-flex items-center gap-1 transition-colors ${
              hasLetterAndNum ? 'text-emerald-600 font-medium' : 'text-slate-400'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            {copy.ruleLetterNum}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 h-dvh w-full bg-[#F7FAFE] flex flex-col overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={copy.dialogLabel}
    >
      <AcousticRibbonBackdrop />

      {/* Top Floating Status Toast — Zero Layout Shift inside Card */}
      {noticeMsg && (
        <div
          role="status"
          className="fixed top-5 left-1/2 -translate-x-1/2 z-60 max-w-[90vw] px-4 py-2 rounded-full bg-white border border-emerald-200/80 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.12)] text-[13px] text-emerald-700 inline-flex items-center gap-2 vamx-pill-down"
        >
          <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
          <span className="truncate">{noticeMsg}</span>
        </div>
      )}

      {/* Top Bar — Language Switcher Only */}
      <header className="relative z-30 flex items-center justify-end px-5 sm:px-9 py-4 sm:py-5 shrink-0">
        <div className="relative shrink-0" ref={langMenuRef}>
          <button
            type="button"
            onClick={() => setShowLangMenu((v) => !v)}
            className="min-h-[36px] px-2.5 rounded-lg text-[13.5px] text-[#475569] hover:text-[#0F172A] hover:bg-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/25 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-expanded={showLangMenu}
            aria-haspopup="listbox"
          >
            <span>{currentLocaleLabel}</span>
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
          {showLangMenu && (
            <div
              role="listbox"
              className="absolute right-0 top-10 w-36 rounded-xl bg-white border border-slate-200/80 shadow-[0_12px_28px_-12px_rgba(15,23,42,0.12)] py-1.5 z-30 text-[13px]"
            >
              {UI_LOCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  role="option"
                  aria-selected={locale === opt.code}
                  onClick={() => {
                    setLocale(opt.code as UiLocale);
                    resetMessages();
                    setShowLangMenu(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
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

      {/* Vertically Centered Compact Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-4">
        <div className="w-full max-w-[420px] rounded-[20px] bg-white border border-slate-200/75 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.03)] px-7 sm:px-9 py-8 vamx-auth-enter">
          {/* Standalone Official VAMX Blue Icon (40x40px) + Title */}
          <div className="flex flex-col items-center text-center mb-6">
            <img
              src="/assets/aistudio/vamx_icon_blue.png"
              alt="VAMX"
              className="w-10 h-10 object-contain select-none mb-4"
            />

            {mode === 'forgot' ? (
              <div className="w-full space-y-2">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-[12.5px] text-slate-400 hover:text-[#0F172A] focus-visible:outline-none focus-visible:text-[#0F172A] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{copy.backToLogin}</span>
                </button>
                <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[#0F172A] leading-tight">
                  {copy.titleForgot}
                </h1>
              </div>
            ) : (
              <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[#0F172A] leading-tight">
                {mode === 'login' ? copy.titleLogin : copy.titleRegister}
              </h1>
            )}
          </div>

          {/* Balanced Underline Tabs */}
          {mode === 'login' && (
            <div
              className="grid grid-cols-2 border-b border-slate-200/80 mb-5"
              role="tablist"
              aria-label={copy.tabAriaLabel}
            >
              <button
                type="button"
                role="tab"
                aria-selected={loginTab === 'password'}
                onClick={() => {
                  setLoginTab('password');
                  resetMessages();
                }}
                className={`relative pb-2.5 text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none ${
                  loginTab === 'password'
                    ? 'text-[#0F172A]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {copy.tabPassword}
                {loginTab === 'password' && (
                  <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-[#2563EB] rounded-full" />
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
                className={`relative pb-2.5 text-[14px] font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none ${
                  loginTab === 'code'
                    ? 'text-[#0F172A]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {copy.tabCode}
                {loginTab === 'code' && (
                  <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-[#2563EB] rounded-full" />
                )}
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {renderIdentifierField()}

            {mode === 'login' &&
              loginTab === 'password' &&
              renderPasswordField(copy.passwordLabel, copy.passwordPlaceholder, true, false)}

            {mode === 'login' && loginTab === 'code' && renderCodeField()}

            {mode === 'register' && (
              <>
                {renderCodeField()}
                {renderPasswordField(copy.setPasswordLabel, copy.newPasswordHint, false, true)}
              </>
            )}

            {mode === 'forgot' && (
              <>
                {renderCodeField()}
                {renderPasswordField(copy.newPasswordLabel, copy.newPasswordPlaceholder, false, true)}
              </>
            )}

            {mode !== 'forgot' && (
              <div className="space-y-1 pt-0.5">
                <label className="flex items-start gap-2 text-[12.5px] text-[#64748B] cursor-pointer select-none leading-snug">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      clearFieldError('agreed');
                    }}
                    className={`mt-0.5 w-3.5 h-3.5 rounded-[4px] border accent-[#2563EB] cursor-pointer shrink-0 ${
                      fieldErrors.agreed ? 'border-rose-400' : 'border-slate-300'
                    }`}
                  />
                  <span>
                    {copy.agreePrefix}{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalDoc('terms');
                      }}
                      className="text-[#2563EB] hover:text-[#1D4ED8] hover:underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      {copy.termsLink}
                    </button>{' '}
                    {copy.agreeAnd}{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalDoc('privacy');
                      }}
                      className="text-[#2563EB] hover:text-[#1D4ED8] hover:underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      {copy.privacyLink}
                    </button>
                  </span>
                </label>
                {renderFieldError(fieldErrors.agreed)}
              </div>
            )}

            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:bg-[#2563EB]/80 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/20 text-white text-[14.5px] font-medium transition-all cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>
                  {isSubmitting
                    ? mode === 'login'
                      ? copy.submittingLogin
                      : mode === 'register'
                      ? copy.submittingRegister
                      : copy.submittingForgot
                    : mode === 'login'
                    ? copy.submitLogin
                    : mode === 'register'
                    ? copy.submitRegister
                    : copy.submitForgot}
                </span>
              </button>
            </div>
          </form>

          {mode !== 'forgot' && (
            <div className="mt-5 text-center text-[13px] text-[#64748B]">
              {mode === 'login' ? (
                <>
                  {copy.noAccount}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="ml-1 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline underline-offset-2 focus-visible:outline-none transition-colors cursor-pointer"
                  >
                    {copy.registerNow}
                  </button>
                </>
              ) : (
                <>
                  {copy.hasAccount}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="ml-1 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline underline-offset-2 focus-visible:outline-none transition-colors cursor-pointer"
                  >
                    {copy.loginDirectly}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Brand Footer */}
      <footer className="relative z-10 text-center px-4 py-5 space-y-1.5 shrink-0 select-none">
        <p className="text-[12.5px] text-[#64748B] tracking-[0.01em]">
          {copy.footerTagline}
        </p>
        <p className="text-[12px] text-[#94A3B8]">
          {copy.footerRights(new Date().getFullYear())}
        </p>
      </footer>

      {/* Legal Document Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-60 bg-slate-950/30 flex items-center justify-center p-4"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-[0_24px_60px_-16px_rgba(15,23,42,0.18)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#0F172A]">
                {legalDoc === 'terms' ? copy.termsTitle : copy.privacyTitle}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="w-8 h-8 rounded-lg hover:bg-[#F4F6FA] text-slate-400 hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer"
                aria-label={copy.closeAria}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 pb-5 text-[13.5px] text-[#64748B] leading-relaxed space-y-3 max-h-72 overflow-y-auto">
              {(legalDoc === 'terms' ? copy.termsBody : copy.privacyBody).map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
            <div className="px-6 pb-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors cursor-pointer"
              >
                {copy.gotIt}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
