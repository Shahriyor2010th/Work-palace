import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FiX } from 'react-icons/fi';
import { toast, ToastContainer } from 'react-toastify';
import { loadTexts, savedLanguage, translate, type Language } from '../i18n/translate';
import { SettingsContext, type Settings } from './SettingsContext';

const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
};

/** The browser's own messages for empty or wrong fields, in the site's language. */
const fieldMessage = (field: HTMLInputElement) => {
  if (field.type === 'checkbox') return 'Please tick this box to continue.';
  if (field.validity.tooShort) return 'Please use at least 8 characters.';
  if (field.validity.valueMissing) return 'Please fill in this field.';
  if (field.validity.typeMismatch) {
    return field.type === 'url'
      ? 'Please enter a full link that starts with https://'
      : 'Please enter a valid email address.';
  }
  if (field.type === 'tel') return 'Please enter a valid phone number.';
  if (field.validity.rangeUnderflow) return 'Please choose today or a later date.';
  return 'Please check this field.';
};

export default function SettingsProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(savedLanguage);
  const chosen = useRef(language);
  const t = useCallback<Settings['t']>(
    (text, values) => translate(language, text, values),
    [language]
  );

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const onInvalid = (event: Event) => {
      const field = event.target as HTMLInputElement;
      field.setCustomValidity('');
      if (!field.validity.valid) field.setCustomValidity(t(fieldMessage(field)));
    };
    const onInput = (event: Event) => {
      (event.target as Partial<HTMLInputElement>).setCustomValidity?.('');
    };
    document.addEventListener('invalid', onInvalid, true);
    document.addEventListener('input', onInput, true);
    return () => {
      document.removeEventListener('invalid', onInvalid, true);
      document.removeEventListener('input', onInput, true);
    };
  }, [t]);

  const settings = useMemo<Settings>(
    () => ({
      language,
      setLanguage: (next) => {
        chosen.current = next;
        const change = () => {
          if (chosen.current !== next) return; // another language was chosen meanwhile
          save('language', next);
          setLanguage(next);
        };
        if (next === 'en') change();
        else loadTexts().then(change, () => toast.error(t('The language could not be loaded. Please check your connection and try again.')));
      },
      t,
    }),
    [language, t]
  );

  return (
    <SettingsContext value={settings}>
      <ToastContainer
        theme="dark"
        aria-label={t('Notifications')}
        closeButton={({ closeToast }) => (
          <button
            type="button"
            onClick={closeToast}
            aria-label={t('Close')}
            className="absolute top-1 right-1 p-1 text-subtle hover:text-heading cursor-pointer"
          >
            <FiX />
          </button>
        )}
      />
      {children}
    </SettingsContext>
  );
}
