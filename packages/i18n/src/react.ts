import React, { createContext, useContext } from 'react';
import type { Language, LocalizedText } from '@eventscape/types';
import { pickLocalized, translate, type TranslationKey } from './index';

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  loc: (text: Partial<LocalizedText> | string | undefined | null) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (key) => translate('en', key),
  loc: (text) => pickLocalized(text, 'en'),
});

export function I18nProvider({
  lang,
  setLang,
  children,
}: {
  lang: Language;
  setLang: (lang: Language) => void;
  children: React.ReactNode;
}) {
  const value: I18nContextValue = {
    lang,
    setLang,
    t: (key) => translate(lang, key),
    loc: (text) => pickLocalized(text, lang),
  };
  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useI18n() {
  return useContext(I18nContext);
}
