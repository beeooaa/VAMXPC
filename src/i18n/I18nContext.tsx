import React, { createContext, useContext, useEffect, useState } from 'react';
import { LangCode, RoleType, RoomStatus } from '../types/vamx';
import { TRANSLATIONS, UiLocale } from './translations';

interface I18nContextValue {
  locale: UiLocale;
  setLocale: (loc: UiLocale) => void;
  t: (typeof TRANSLATIONS)[UiLocale];
  langName: (code: LangCode) => string;
  statusName: (status: RoomStatus) => string;
  roleName: (role: RoleType) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = 'vamx_ui_locale';

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<UiLocale>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'zh' || saved === 'en' || saved === 'vi') return saved;
    }
    return 'zh';
  });

  const setLocale = (next: UiLocale) => {
    setLocaleState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
    }
  }, [locale]);

  const dict = TRANSLATIONS[locale];

  const value: I18nContextValue = {
    locale,
    setLocale,
    t: dict,
    langName: (code: LangCode) => dict.langNames[code] || code,
    statusName: (status: RoomStatus) => dict.statusNames[status] || status,
    roleName: (role: RoleType) => dict.roleNames[role] || role,
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
