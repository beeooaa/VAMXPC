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

  if (fullBleed) {
    return (
      <div className="h-dvh overflow-y-auto overflow-x-hidden bg-slate-950 text-white">
        {children}
      </div>
    );
  }

  return (
    <div className="h-dvh relative overflow-y-auto overflow-x-hidden bg-[#F7F9FC] text-[#0F172A] flex flex-col">
      {/* Subtle ambient light wash so the invite screen feels calm and open */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_42%_at_50%_0%,rgba(37,99,235,0.065)_0%,rgba(56,189,248,0.025)_48%,transparent_100%)]"
      />

      <header className="relative h-15 shrink-0 bg-white/75 backdrop-blur-md border-b border-slate-200/60 px-5 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-6 w-auto object-contain shrink-0 select-none"
          />
          {subtitle && (
            <>
              <span className="h-4 w-px bg-slate-200 shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-medium text-slate-500 truncate whitespace-nowrap">
                {subtitle}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center shrink-0">
          <div className="relative inline-flex items-center">
            <Globe className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5" />
            <select
              aria-label="切换界面语言"
              value={locale}
              onChange={(e) => setLocale(e.target.value as UiLocale)}
              className="h-8 pl-8 pr-7 text-xs font-medium text-slate-600 bg-white/90 hover:bg-slate-50 border border-slate-200/80 rounded-lg focus:outline-none focus:border-[#2563EB] transition-colors whitespace-nowrap cursor-pointer"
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

      <main className="relative flex-1 flex flex-col items-center justify-center px-4 py-10 sm:py-14">
        {children}
      </main>

      <footer className="relative py-5 px-4 text-center text-xs text-slate-400 shrink-0">
        {locale === 'en'
          ? 'Opens right in your browser · No app needed'
          : locale === 'vi'
          ? 'Mở trực tiếp trên trình duyệt · Không cần tải ứng dụng'
          : '浏览器直接打开 · 无需下载 App'}
      </footer>
    </div>
  );
};
