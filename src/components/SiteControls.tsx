import { FiChevronDown } from 'react-icons/fi';
import { languages, type Language } from '../i18n/translate';
import { useSettings } from '../settings/SettingsContext';

/** The language list. Shown on every page. */
export default function SiteControls({ className = '' }: { className?: string }) {
  const { language, setLanguage, t } = useSettings();

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="relative">
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as Language)}
          aria-label={t('Language')}
          className="appearance-none h-10 pl-3 pr-8 rounded-xl border border-line-strong bg-surface text-heading text-[13px] font-semibold cursor-pointer hover:border-line-hover transition-colors"
        >
          {languages.map(({ code, name }) => (
            <option key={code} value={code} lang={code}>{name}</option>
          ))}
        </select>
        <FiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-subtle pointer-events-none text-[14px]" />
      </div>
    </div>
  );
}
