import {
  formatSalary,
  languages,
  translate,
  translateCity,
  type Language,
} from '../i18n/translate';
import type { Vacancy } from './data.js';

export const salaryBands: Record<string, [min: number, max: number]> = {
  '$80k – $120k': [80_000, 120_000],
  '$120k – $160k': [120_000, 160_000],
  '$160k+': [160_000, Infinity],
};

export const dateRanges: Record<string, number> = {
  'Past 24 hours': 1,
  'Past 7 days': 7,
  'Past 30 days': 30,
  'Any time': Infinity,
};

export const sortOptions = ['Relevance', 'Newest', 'Salary: High to Low'];

export interface Filters {
  keyword: string;
  location: string;
  category: string;
  types: string[];
  salary: string;
  levels: string[];
  model: string;
  date: string;
  sort: string;
}

/* ---------- Text for people ---------- */

export const salaryText = (job: Vacancy, language: Language) =>
  formatSalary(language, job.salaryMin, job.salaryMax);

/** "$160k+" → "От $160 тыс." */
export const bandText = (band: string, language: Language) => {
  if (language === 'en') return band;
  const [min, max] = salaryBands[band];
  return max === Infinity
    ? translate(language, 'From {amount}', { amount: formatSalary(language, min, min) })
    : formatSalary(language, min, max);
};

export const locationText = (job: Vacancy, language: Language) => {
  if (job.workModel === 'Remote') return translate(language, 'Remote (US)');
  const city = translateCity(language, job.location);
  return job.workModel === 'Hybrid' ? `${city} (${translate(language, 'hybrid')})` : city;
};

/* ---------- Search ---------- */

const states: Record<string, string> = {
  CA: 'California', NY: 'New York', OR: 'Oregon', TX: 'Texas', WA: 'Washington',
  CO: 'Colorado', MA: 'Massachusetts', IL: 'Illinois', FL: 'Florida',
};
const nicknames: Record<string, string> = {
  'New York, NY': 'NYC', 'San Francisco, CA': 'SF', 'Los Angeles, CA': 'LA',
};
// Different words for the same thing.
const synonyms: Record<string, string[]> = {
  developer: ['engineer', 'programmer'],
  developers: ['engineer', 'programmer', 'developer'],
  dev: ['engineer', 'programmer'],
  programmer: ['engineer', 'developer'],
  engineers: ['engineer'],
  designers: ['designer'],
  managers: ['manager'],
  js: ['javascript'],
  ts: ['typescript'],
  ml: ['machine'],
  hr: ['people'],
  internships: ['intern'],
  программист: ['разработчик', 'инженер'],
  dasturchi: ['muhandis'],
};
const ignored = new Set(['a', 'an', 'the', 'and', 'or', 'in', 'at', 'of', 'for', 'near', 'with', 'job', 'jobs', 'vacancy', 'vacancies',
  'и', 'в', 'на', 'по', 'для', 'с', 'работа', 'вакансия', 'вакансии',
  'va', 'ish', 'ishlar', 'uchun', 'vakansiya', 'vakansiyalar']);

/** "Front-End, São Paulo" → ["front", "end", "sao", "paulo"]. Keeps C++ and C#. */
const words = (text: string) =>
  text.replace(/(?<=\p{L})['’‘`ʻʼ](?=\p{L})/gu, '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? [];

/** The words of a text, plus neighbours joined so "full stack" and "fullstack" are equal. */
const indexed = (text: string) => {
  const list = words(text);
  return [...list, ...list.slice(1).map((word, i) => list[i] + word)];
};

// Every vacancy can be found in all languages, whichever one the page is in.
const inAllLanguages = (text: string) =>
  languages.map(({ code }) => translate(code, text)).join(' . ');

const buildIndex = (job: Vacancy) => {
  const cities = languages.map(({ code }) => translateCity(code, job.location)).join(' ');
  const place = `${cities} ${inAllLanguages('United States')} ${job.location} ${states[job.location.slice(-2)] ?? ''} ${nicknames[job.location] ?? ''} United States USA US ${inAllLanguages(job.workModel)}`;
  return {
    place: indexed(place),
    // A match in the title counts most when sorting by relevance.
    weighted: [
      [8, indexed(inAllLanguages(job.title))],
      [5, job.skills.flatMap((skill) => indexed(inAllLanguages(skill)))],
      [4, indexed(job.company)],
      [3, indexed(inAllLanguages(job.category))],
      [2, indexed(`${place} ${inAllLanguages(job.employmentType)} ${inAllLanguages(job.experienceLevel)}`)],
      [1, indexed(inAllLanguages(job.description))],
    ] as [number, string[]][],
  };
};

// Each vacancy is prepared for searching once, the first time it is needed.
const prepared = new WeakMap<Vacancy, ReturnType<typeof buildIndex>>();
const indexOf = (job: Vacancy) => {
  let entry = prepared.get(job);
  if (!entry) prepared.set(job, (entry = buildIndex(job)));
  return entry;
};

const startsAny = (list: string[], options: string[]) =>
  list.some((word) => options.some((option) => word.startsWith(option)));

const queryWords = (text: string) => {
  const all = words(text);
  const useful = all.filter((word) => !ignored.has(word));
  if (useful.length) return useful;
  // Only symbols were typed: search for them as they are, which finds nothing.
  return all.length || !text.trim() ? all : [text.trim()];
};

/** 0 means no match. Every word must be found somewhere in the vacancy. */
const keywordScore = (job: Vacancy, query: string[]) => {
  const { weighted } = indexOf(job);
  const scoreOf = (options: string[]) =>
    weighted.reduce((sum, [weight, list]) => sum + (startsAny(list, options) ? weight : 0), 0);

  let total = 0;
  for (const word of query) {
    // The word itself counts double, so "developer" lists developers before engineers.
    const score = 2 * scoreOf([word]) + scoreOf(synonyms[word] ?? []);
    if (score === 0) {
      // "front end" should still find "Frontend".
      return query.length > 1 ? scoreOf([query.join('')]) : 0;
    }
    total += score;
  }
  return total;
};

const matchesPlace = (job: Vacancy, query: string[]) => {
  const { place } = indexOf(job);
  return query.every((word) => startsAny(place, [word]));
};

export function searchVacancies(vacancies: Vacancy[], filters: Filters): Vacancy[] {
  const keyword = queryWords(filters.keyword);
  const location = queryWords(filters.location);
  const band = salaryBands[filters.salary];
  const maxDays = dateRanges[filters.date] ?? Infinity;

  const found = vacancies
    .filter(
      (job) =>
        (!filters.category || job.category === filters.category) &&
        (!filters.types.length || filters.types.includes(job.employmentType)) &&
        (!filters.levels.length || filters.levels.includes(job.experienceLevel)) &&
        (!filters.model || job.workModel === filters.model) &&
        // A job fits a band when any part of its salary range falls inside it.
        (!band || ((job.salaryMax > band[0] || job.salaryMin === band[0]) && job.salaryMin < band[1])) &&
        job.postedDaysAgo <= maxDays &&
        matchesPlace(job, location)
    )
    .map((job) => ({ job, score: keyword.length ? keywordScore(job, keyword) : 1 }))
    .filter(({ score }) => score > 0);

  const newest = (a: Vacancy, b: Vacancy) => a.postedDaysAgo - b.postedDaysAgo;
  found.sort((a, b) => {
    if (filters.sort === 'Newest') return newest(a.job, b.job);
    if (filters.sort === 'Salary: High to Low') {
      return b.job.salaryMax - a.job.salaryMax || b.job.salaryMin - a.job.salaryMin;
    }
    return (
      b.score - a.score ||
      Number(b.job.featured ?? false) - Number(a.job.featured ?? false) ||
      newest(a.job, b.job)
    );
  });
  return found.map(({ job }) => job);
}
