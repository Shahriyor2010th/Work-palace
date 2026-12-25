import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { FiCheck, FiChevronDown, FiX } from 'react-icons/fi';
import { allSkills } from '../data/skills';
import { useSettings } from '../settings/SettingsContext';

interface SkillsPickerProps {
  /** Selected skills, always in their original English wording. */
  value: string[];
  onChange: (skills: string[]) => void;
  label: string;
}

/** Ignores capitals, accents and the different apostrophes used in Uzbek. */
const simplify = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/['’‘`ʻʼ]/g, '').toLowerCase();

/** A searchable list of all skills the jobs ask for; several can be chosen. */
export default function SkillsPicker({ value, onChange, label }: SkillsPickerProps) {
  const { language, t } = useSettings();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const skills = useMemo(
    () =>
      allSkills()
        .map((name) => ({ name, text: t(name) }))
        .sort((a, b) => a.text.localeCompare(b.text, language)),
    [language, t]
  );
  const search = simplify(query.trim());
  const found = skills
    .filter(({ name, text }) => simplify(`${text} ${name}`).includes(search))
    // Skills that begin with the typed letters come first.
    .sort((a, b) =>
      search
        ? Number(simplify(b.text).startsWith(search)) - Number(simplify(a.text).startsWith(search))
        : 0
    );

  const toggle = (name: string) =>
    onChange(value.includes(name) ? value.filter((skill) => skill !== name) : [...value, name]);

  const moveTo = (index: number) => {
    setActive(index);
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  };

  const handleKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (found.length) {
        moveTo((active + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault(); // Enter chooses a skill, it does not send the form.
      if (open && found[active]) toggle(found[active].name);
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Backspace' && !query && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <label htmlFor={`${id}-input`} className="block text-[13px] font-semibold text-body mb-1.5">
        {label}
      </label>

      {value.length > 0 && (
        <ul className="mb-2.5 flex flex-wrap gap-2">
          {value.map((name) => (
            <li
              key={name}
              className="inline-flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-tint-strong text-brand text-[12px] font-semibold"
            >
              {t(name)}
              <button
                type="button"
                onClick={() => toggle(name)}
                aria-label={t('Remove {name}', { name: t(name) })}
                className="w-6 h-6 grid place-items-center rounded-full hover:bg-surface cursor-pointer"
              >
                <FiX className="text-[13px]" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative">
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && found[active] ? `${id}-${active}` : undefined}
          value={query}
          placeholder={t('Search and choose skills')}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKey}
          className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand"
        />
        <FiChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />

        {open && (
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            aria-multiselectable
            // Keeps the cursor in the field, so several skills can be clicked in a row.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute z-20 inset-x-0 top-full mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-line-strong bg-surface p-1.5 shadow-xl"
          >
            {found.map(({ name, text }, index) => {
              const chosen = value.includes(name);
              return (
                <li
                  key={name}
                  id={`${id}-${index}`}
                  role="option"
                  aria-selected={chosen}
                  onClick={() => toggle(name)}
                  onMouseMove={() => index !== active && setActive(index)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] cursor-pointer ${
                    index === active ? 'bg-hover text-heading' : 'text-body'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      chosen ? 'bg-fill border-brand text-white' : 'border-line-strong bg-surface'
                    }`}
                  >
                    {chosen && <FiCheck className="text-[10px] stroke-[3]" />}
                  </span>
                  {text}
                </li>
              );
            })}
            {found.length === 0 && (
              <li role="presentation" className="px-3 py-2 text-[13px] text-subtle">
                {t('No skills found.')}
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
