import { createContext, useContext } from 'react';
import type { Language } from '../i18n/translate';

export interface Settings {
  language: Language;
  setLanguage: (language: Language) => void;
  /** Translates an English text and fills in values like {count}. */
  t: (text: string, values?: Record<string, string | number>) => string;
}

export const SettingsContext = createContext<Settings | null>(null);

export const useSettings = () => {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error('useSettings needs a SettingsProvider around it.');
  return settings;
};
