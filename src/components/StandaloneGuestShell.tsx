import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { UiLocale } from '../i18n/translations';

interface StandaloneGuestShellProps {
  children: React.ReactNode;
  fullBleed?: boolean;
  subtitle?: string;
}

const LOCALE_OPTIONS: Array<{ value: UiLocale; label: string }> = [
  { value: 'zh', label: '简体中文' },
  { value: 'en', label: 'English' },
  { value: 'vi', label: 'Tiếng Việt' },
];

export const StandaloneGuestShell: React.FC<StandaloneGuestShellProps> = ({
  children,
  fullBleed = false,
  subtitle,
}) => {
  const { locale, setLocale } = useI18n();

  const resolvedSubtitle =
    subtitle ||
    (locale === 'en'
      ? 'Simultaneous Interpretation'
      : locale === 'vi'
      ? 'Phòng phiên dịch song song'
      : '同声传译室');

  if (fullBleed) {
    return <div className="min-h-screen bg-slate-950 text-white">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#0F172A] flex flex-col">
      <header className="h-14 shrink-0 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-6 w-auto object-contain shrink-0 select-none"
          />
          <span className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />
          <span className="text-xs sm:text-sm font-medium text-slate-500 truncate whitespace-nowrap">
            {resolvedSubtitle}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative inline-flex items-center">
            <Globe className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5" />
            <select
              aria-label="切换界面语言"
              value={locale}
              onChange={(e) => setLocale(e.target.value as UiLocale)}
              className="h-8 pl-8 pr-7 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg focus:outline-none focus:border-[#2563EB] transition-colors whitespace-nowrap"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        {children}
      </main>

      <footer className="py-4 px-4 text-center text-[11px] text-slate-400 shrink-0">
        {locale === 'en'
          ? 'No app download required · Runs directly in your browser'
          : locale === 'vi'
          ? 'Không cần tải ứng dụng · Mở trực tiếp trên trình duyệt'
          : '无需下载 App · 打开浏览器或扫码即可直接使用'}
      </footer>
    </div>
  );
};
