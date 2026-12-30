export type Language = 'en' | 'ru' | 'uz';

export const languages: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
  { code: 'uz', name: 'Oʻzbekcha' },
];

/** English text → [Russian, Uzbek] */
export type Texts = Record<string, [ru: string, uz: string]>;

// Only people who need the Russian and Uzbek texts download them.
let texts = new Map<string, Texts[string]>();
let cities = new Map<string, Texts[string]>();
let loading: Promise<void> | null = null;

/** Fetches the translations once. Needed before showing Russian or Uzbek, or searching in all languages. */
export const loadTexts = () =>
  (loading ??= Promise.all([import('./interfaceTexts'), import('./vacancyTexts')]).then(
    ([{ cityNames, interfaceTexts }, { vacancyTexts }]) => {
      texts = new Map(Object.entries({ ...vacancyTexts, ...interfaceTexts }));
      cities = new Map(Object.entries(cityNames));
    },
    (error) => {
      loading = null; // no connection: the next try may work
      throw error;
    }
  ));

/** The language chosen on an earlier visit. */
export const savedLanguage = (): Language => {
  try {
    return languages.find(({ code }) => code === localStorage.getItem('language'))?.code ?? 'en';
  } catch {
    return 'en';
  }
};

/* ---------- Numbers, dates and salaries ---------- */

export const formatNumber = (language: Language, value: number) =>
  value.toLocaleString(language === 'en' ? 'en-US' : 'ru-RU');

const uzbekMonths = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

export const formatDate = (language: Language, date: Date) =>
  language === 'uz' // Not every browser knows Uzbek month names.
    ? `${date.getDate()}-${uzbekMonths[date.getMonth()]}, ${date.getFullYear()}`
    : date.toLocaleDateString(language === 'en' ? 'en-US' : 'ru-RU', {
        month: 'short', day: 'numeric', year: 'numeric',
      });

/** Yearly dollars → "$145k – $175k" */
export const formatSalary = (language: Language, min: number, max: number) => {
  const [low, high] = [min / 1000, max / 1000];
  if (language === 'en') return low === high ? `$${low}k` : `$${low}k – $${high}k`;
  const range = low === high ? `$${low}` : `$${low}–${high}`;
  return `${range.replaceAll('.', ',')} ${language === 'ru' ? 'тыс.' : 'ming'}`;
};

const russianDays = new Intl.PluralRules('ru');

export const formatDaysAgo = (language: Language, days: number) => {
  if (days === 0) return { en: 'today', ru: 'сегодня', uz: 'bugun' }[language];
  if (language === 'uz') return `${days} kun oldin`;
  if (language === 'en') return days === 1 ? '1 day ago' : `${days} days ago`;
  const form = russianDays.select(days);
  return `${days} ${form === 'one' ? 'день' : form === 'few' ? 'дня' : 'дней'} назад`;
};

/* ---------- Texts ---------- */

/**
 * The text in the chosen language. Texts are looked up by their English
 * wording; anything unknown (names, what employers typed) stays as it is.
 */
export const translate = (
  language: Language,
  text: string,
  values: Record<string, string | number> = {}
): string => {
  const column = language === 'ru' ? 0 : 1;
  const found = language === 'en' ? text : (texts.get(text)?.[column] ?? text);
  return found.replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match));
};

/** "Seattle, WA" → "Сиэтл, Вашингтон" */
export const translateCity = (language: Language, city: string) =>
  language === 'en' ? city : (cities.get(city)?.[language === 'ru' ? 0 : 1] ?? city);
