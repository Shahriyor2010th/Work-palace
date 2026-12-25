import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import {
  FiSearch,
  FiMapPin,
  FiBookmark,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiCheck,
} from 'react-icons/fi';
import Header from '../components/Header/Header';
import { postVacancyPath } from '../data/account';
import JobCard from '../components/JobCard';
import Phrase from '../components/Phrase';
import { categories } from '../data/data.js';
import { openVacancies } from '../data/published';
import {
  bandText,
  dateRanges,
  salaryBands,
  searchVacancies,
  sortOptions,
} from '../data/search';
import { useSavedJobs } from '../hooks/useSavedJobs';
import { formatNumber } from '../i18n/translate';
import { useSettings } from '../settings/SettingsContext';

const PAGE_SIZE = 10;
const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];
const EXPERIENCE_LEVELS = ['Entry / Junior', 'Mid-Level', 'Senior / Staff'];
const WORK_MODELS = ['Remote', 'Hybrid', 'On-site'];

/** Page buttons to show, e.g. 1 … 5 6 7 … 12 */
const pageList = (current: number, total: number) => {
  const pages: (number | string)[] = [];
  for (let page = 1; page <= total; page++) {
    if (page === 1 || page === total || Math.abs(page - current) <= 1) pages.push(page);
    else if (typeof pages.at(-1) === 'number') pages.push(`gap-${page}`);
  }
  return pages;
};

const FilterOption: React.FC<{
  type: 'checkbox' | 'radio';
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}> = ({ type, name, label, checked, onChange }) => (
  <label className="flex items-center gap-2.5 cursor-pointer select-none group">
    <input
      type={type}
      name={name}
      checked={checked}
      onChange={onChange}
      className="peer sr-only"
    />
    <span
      className={`w-[17px] h-[17px] rounded-full flex items-center justify-center border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 ${
        checked
          ? 'bg-fill border-brand text-white'
          : 'border-line-strong bg-surface group-hover:border-line-hover'
      }`}
    >
      {checked &&
        (type === 'checkbox' ? (
          <FiCheck className="text-[11px] stroke-[3]" />
        ) : (
          <span className="w-[6px] h-[6px] rounded-full bg-surface" />
        ))}
    </span>
    <span className="text-[13px] text-body">{label}</span>
  </label>
);

const TalentFlowLogo: React.FC = () => (
  <Link to="/" className="flex items-center gap-2.5 group">
    <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center shadow-xs">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M5 12L17 4V11L5 19V12Z"
          fill="#06282D"
        />
        <path
          d="M11 15L19 10V16L11 21V15Z"
          fill="#06282D"
          fillOpacity="0.85"
        />
      </svg>
    </div>
    <span className="text-[19px] font-bold tracking-tight text-heading">
      TalentFlow
    </span>
  </Link>
);

export default function Findjobs() {
  const { language, t } = useSettings();
  // Search, filters, sorting and page live in the address, so a search can be
  // shared, refreshed, and is still there after opening a job and going back.
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  const results = useRef<HTMLDivElement>(null);
  const [vacancies] = useState(openVacancies);
  const { savedJobs: savedIds, toggleSaved } = useSavedJobs();
  // A saved vacancy may have been closed or deleted by its employer.
  const savedJobs = savedIds.filter((id) => vacancies.some((job) => job.id === id));

  const text = (key: string) => params.get(key) ?? '';
  const oneOf = (key: string, options: string[], fallback = '') =>
    options.includes(text(key)) ? text(key) : fallback;
  const manyOf = (key: string, options: string[]) =>
    options.filter((option) => params.getAll(key).includes(option));

  const category = oneOf('category', categories);
  const types = manyOf('type', EMPLOYMENT_TYPES);
  const levels = manyOf('level', EXPERIENCE_LEVELS);
  const salary = oneOf('salary', Object.keys(salaryBands));
  const model = oneOf('model', WORK_MODELS);
  const date = oneOf('date', Object.keys(dateRanges), 'Any time');
  const sort = oneOf('sort', sortOptions, 'Relevance');
  const savedOnly = params.has('saved');

  const [keyword, setKeyword] = useState(text('q'));
  const [place, setPlace] = useState(text('location'));

  // A link or the back button changed the address: show its search in the boxes.
  const [seenKey, setSeenKey] = useState(location.key);
  if (location.key !== seenKey) {
    setSeenKey(location.key);
    if (navigationType !== 'REPLACE') {
      setKeyword(text('q'));
      setPlace(text('location'));
    }
  }

  // Leaving from the bottom of the list should open the next page at its top.
  useEffect(() => () => { window.scrollTo(0, 0); }, []);

  const update = (changes: Record<string, string | string[]>) => {
    const next = new URLSearchParams(window.location.search);
    next.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      for (const item of [value].flat()) if (item) next.append(key, item);
    }
    setParams(next, { replace: true });
  };

  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

  const showResults = () => results.current?.scrollIntoView();

  const goToPage = (page: number) => {
    update({ page: page > 1 ? String(page) : '' });
    showResults();
  };

  const handleResetFilters = () => {
    setKeyword('');
    setPlace('');
    setParams({}, { replace: true });
  };

  const matches = searchVacancies(vacancies, {
    keyword, location: place, category, types, salary, levels, model, date, sort,
  }).filter((job) => !savedOnly || savedJobs.includes(job.id));

  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(pageCount, Math.max(1, Math.trunc(Number(text('page'))) || 1));
  const displayedJobs = matches.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-body font-sans antialiased">
      {/* ================= TOP NAVIGATION ================= */}
      <Header/>

      {/* ================= HERO & SEARCH SECTION ================= */}
      <section className="bg-tint-soft border-b border-line-tint py-12 md:py-14">
        <div className="max-w-[1200px] mx-auto px-6">
          <h1 className="text-[36px] md:text-[42px] font-extrabold text-heading leading-[1.15] tracking-tight max-w-xl">
            {t("Explore Opportunities That Match Your Ambitions.")}
          </h1>
          <p className="mt-3 text-[15px] text-muted">
            {t("Filter by role, salary band, work arrangement, and experience level.")}
          </p>

          {/* Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              showResults();
            }}
            role="search"
            className="mt-8 bg-surface rounded-xl border border-line-tint shadow-[0_2px_10px_rgba(15,23,42,0.03)] p-1.5 flex flex-col md:flex-row items-stretch md:items-center"
          >
            {/* Keyword Input */}
            <div className="flex-1 flex items-center gap-3 px-4 py-2.5">
              <FiSearch className="text-subtle text-[18px] shrink-0" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  update({ q: e.target.value.trim() });
                }}
                aria-label={t("Job title, skill or company")}
                placeholder={t("Search by job title, React, Product Design...")}
                className="w-full text-[14px] text-heading placeholder-faint focus:outline-none bg-transparent"
              />
            </div>

            {/* Vertical Divider */}
            <div className="hidden md:block w-[1px] h-7 bg-line" />

            {/* Location Input */}
            <div className="flex-1 flex items-center gap-3 px-4 py-2.5 border-t md:border-t-0 border-line">
              <FiMapPin className="text-subtle text-[18px] shrink-0" />
              <input
                type="text"
                value={place}
                onChange={(e) => {
                  setPlace(e.target.value);
                  update({ location: e.target.value.trim() });
                }}
                aria-label={t("Location")}
                placeholder={t("Location or Remote")}
                className="w-full text-[14px] text-heading placeholder-faint focus:outline-none bg-transparent"
              />
            </div>

            {/* Search Button */}
            <button
              type="submit"
              className="bg-fill hover:bg-fill-hover text-white font-semibold text-[14px] px-11 py-3 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              {t("Search")}
            </button>
          </form>
        </div>
      </section>

      {/* ================= MAIN CONTENT AREA ================= */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-10">
        <div className="flex flex-col lg:flex-row gap-7 items-start">
          {/* ---------- LEFT SIDEBAR: FILTERS ---------- */}
          <aside className="w-full lg:w-[270px] shrink-0 bg-surface border border-line rounded-2xl p-5">
            <div className="flex items-center justify-between pb-4 border-b border-line-soft">
              <h2 className="text-[16px] font-bold text-heading">{t("Filters")}</h2>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[12px] font-semibold text-brand hover:underline cursor-pointer"
              >
                {t("Reset all")}
              </button>
            </div>

            <div className="space-y-6 mt-5">
              {/* Job Category */}
              <div>
                <label htmlFor="category" className="block text-[13px] font-semibold text-body mb-2">
                  {t("Job Category")}
                </label>
                <div className="relative">
                  <select
                    id="category"
                    value={category}
                    onChange={(e) => update({ category: e.target.value })}
                    className="w-full appearance-none bg-surface border border-line-strong rounded-lg px-3.5 py-2.5 pr-9 text-[13px] text-body focus:outline-none focus:border-brand cursor-pointer"
                  >
                    <option value="">{t('All Categories')} ({vacancies.length})</option>
                    {categories.map((name) => (
                      <option key={name} value={name}>
                        {t(name)} ({vacancies.filter((job) => job.category === name).length})
                      </option>
                    ))}
                  </select>
                  <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none text-[16px]" />
                </div>
              </div>

              {/* Employment Type */}
              <fieldset>
                <legend className="text-[13px] font-semibold text-body mb-3">
                  {t("Employment Type")}
                </legend>
                <div className="space-y-2.5">
                  {EMPLOYMENT_TYPES.map((option) => (
                    <FilterOption
                      key={option}
                      type="checkbox"
                      name="type"
                      label={t(option)}
                      checked={types.includes(option)}
                      onChange={() => update({ type: toggle(types, option) })}
                    />
                  ))}
                </div>
              </fieldset>

              {/* Salary Range */}
              <fieldset>
                <legend className="text-[13px] font-semibold text-body mb-3">
                  {t("Salary Range")}
                </legend>
                <div className="space-y-2.5">
                  {['', ...Object.keys(salaryBands)].map((band) => (
                    <FilterOption
                      key={band}
                      type="radio"
                      name="salary"
                      label={band ? bandText(band, language) : t('Any salary')}
                      checked={salary === band}
                      onChange={() => update({ salary: band })}
                    />
                  ))}
                </div>
              </fieldset>

              {/* Experience Level */}
              <fieldset>
                <legend className="text-[13px] font-semibold text-body mb-3">
                  {t("Experience Level")}
                </legend>
                <div className="space-y-2.5">
                  {EXPERIENCE_LEVELS.map((option) => (
                    <FilterOption
                      key={option}
                      type="checkbox"
                      name="level"
                      label={t(option)}
                      checked={levels.includes(option)}
                      onChange={() => update({ level: toggle(levels, option) })}
                    />
                  ))}
                </div>
              </fieldset>

              {/* Work Model */}
              <div>
                <h3 className="text-[13px] font-semibold text-body mb-3">
                  {t("Work Model")}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {WORK_MODELS.map((option) => {
                    const active = model === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => update({ model: active ? '' : option })}
                        className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-tint-strong text-brand font-semibold'
                            : 'bg-surface border border-line text-muted hover:border-line-strong'
                        }`}
                      >
                        {t(option)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date Posted */}
              <div>
                <label htmlFor="date" className="block text-[13px] font-semibold text-body mb-2">
                  {t("Date Posted")}
                </label>
                <div className="relative">
                  <select
                    id="date"
                    value={date}
                    onChange={(e) =>
                      update({ date: e.target.value === 'Any time' ? '' : e.target.value })
                    }
                    className="w-full appearance-none bg-surface border border-line-strong rounded-lg px-3.5 py-2.5 pr-9 text-[13px] text-body focus:outline-none focus:border-brand cursor-pointer"
                  >
                    {Object.keys(dateRanges).map((option) => (
                      <option key={option} value={option}>{t(option)}</option>
                    ))}
                  </select>
                  <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none text-[16px]" />
                </div>
              </div>
            </div>
          </aside>

          {/* ---------- RIGHT COLUMN: JOB LISTINGS ---------- */}
          <div ref={results} className="flex-1 w-full min-w-0 scroll-mt-28">
            {/* Results Header & Sort */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <p className="text-[14px] text-muted" role="status">
                <Phrase
                  text={matches.length === 1 ? 'Showing {count} available job' : 'Showing {count} available jobs'}
                  parts={{
                    count: (
                      <span className="font-bold text-heading">
                        {formatNumber(language, matches.length)}
                      </span>
                    ),
                  }}
                />
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={savedOnly}
                  onClick={() => update({ saved: savedOnly ? '' : '1' })}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-[13px] font-medium transition-colors cursor-pointer ${
                    savedOnly
                      ? 'bg-tint-strong border-accent text-brand'
                      : 'bg-surface border-line text-heading hover:border-line-strong'
                  }`}
                >
                  <FiBookmark fill={savedOnly ? 'currentColor' : 'none'} />
                  {t('Saved')} ({savedJobs.length})
                </button>
                <label htmlFor="sort" className="text-[13px] text-muted">{t("Sort by:")}</label>
                <div className="relative">
                  <select
                    id="sort"
                    value={sort}
                    onChange={(e) =>
                      update({ sort: e.target.value === 'Relevance' ? '' : e.target.value })
                    }
                    className="appearance-none bg-surface border border-line rounded-lg pl-3.5 pr-9 py-1.5 text-[13px] font-medium text-heading focus:outline-none focus:border-brand cursor-pointer"
                  >
                    {sortOptions.map((option) => (
                      <option key={option} value={option}>{t(option)}</option>
                    ))}
                  </select>
                  <FiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-subtle pointer-events-none text-[15px]" />
                </div>
              </div>
            </div>

            {/* Job Cards Stack */}
            <div className="space-y-4">
              {displayedJobs.length === 0 ? (
                <div className="border border-line rounded-2xl p-10 text-center">
                  <p className="text-[15px] font-semibold text-heading">
                    {t("No matching jobs found")}
                  </p>
                  <p className="text-[13px] text-subtle mt-1">
                    {t(
                      savedOnly && savedJobs.length === 0
                        ? 'You have not saved any jobs yet. Press the bookmark on a job to keep it here.'
                        : 'Try clearing some filters or adjusting your search keywords.'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-4 px-4 py-2 bg-fill text-white text-[13px] font-semibold rounded-lg cursor-pointer"
                  >
                    {t("Reset all filters")}
                  </button>
                </div>
              ) : (
                displayedJobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    saved={savedJobs.includes(job.id)}
                    onToggleSaved={() => toggleSaved(job.id)}
                    from={location.search}
                  />
                ))
              )}
            </div>

            {/* ================= PAGINATION ================= */}
            {pageCount > 1 && (
              <nav aria-label={t("Pages")} className="mt-8 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => goToPage(currentPage - 1)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line bg-surface text-[13px] font-medium text-body enabled:hover:bg-hover transition-colors enabled:cursor-pointer disabled:opacity-45"
                >
                  <FiChevronLeft className="text-[15px]" />
                  <span>{t("Prev")}</span>
                </button>

                <div className="order-first sm:order-none w-full sm:w-auto flex items-center justify-center gap-1.5">
                  {pageList(currentPage, pageCount).map((page) =>
                    typeof page === 'string' ? (
                      <span key={page} className="px-1 text-subtle text-[13px]">...</span>
                    ) : (
                      <button
                        key={page}
                        type="button"
                        aria-label={t('Page {page}', { page })}
                        aria-current={currentPage === page ? 'page' : undefined}
                        onClick={() => goToPage(page)}
                        className={`w-9 h-9 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                          currentPage === page
                            ? 'bg-fill text-white'
                            : 'bg-surface border border-line text-body hover:bg-hover'
                        }`}
                      >
                        {page}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={currentPage === pageCount}
                  onClick={() => goToPage(currentPage + 1)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line bg-surface text-[13px] font-medium text-body enabled:hover:bg-hover transition-colors enabled:cursor-pointer disabled:opacity-45"
                >
                  <span>{t("Next")}</span>
                  <FiChevronRight className="text-[15px]" />
                </button>
              </nav>
            )}
          </div>
        </div>
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-line bg-surface mt-12">
        <div className="max-w-[1200px] mx-auto px-6 py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            {/* Brand Column */}
            <div>
              <TalentFlowLogo />
              <p className="mt-4 text-[13px] text-muted leading-relaxed max-w-[240px]">
                {t("Modern job marketplace connecting high-impact talent with transparent teams.")}
              </p>
            </div>

            {/* For Job Seekers */}
            <div>
              <h4 className="text-[13px] font-bold text-heading mb-4">
                {t("For Job Seekers")}
              </h4>
              <ul className="space-y-3 text-[13px] text-muted">
                <li>
                  <Link to="/findjobs" onClick={() => window.scrollTo(0, 0)} className="hover:text-brand">
                    {t("Browse Vacancies")}
                  </Link>
                </li>
                <li>
                  <Link to="/sekdash" className="hover:text-brand">
                    {t("Candidate Dashboard")}
                  </Link>
                </li>
                <li>
                  <Link to="/#jobs" className="hover:text-brand">
                    {t("Featured Roles")}
                  </Link>
                </li>
              </ul>
            </div>

            {/* For Employers */}
            <div>
              <h4 className="text-[13px] font-bold text-heading mb-4">
                {t("For Employers")}
              </h4>
              <ul className="space-y-3 text-[13px] text-muted">
                <li>
                  <Link to={postVacancyPath()} className="hover:text-brand">
                    {t("Post a Vacancy")}
                  </Link>
                </li>
                <li>
                  <Link to="/emdash" className="hover:text-brand">
                    {t("Employer Dashboard")}
                  </Link>
                </li>
                <li>
                  <Link to={postVacancyPath()} className="hover:text-brand">
                    {t("Create Company Account")}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Contact */}
            <div>
              <h4 className="text-[13px] font-bold text-heading mb-4">
                {t("Contact")}
              </h4>
              <ul className="space-y-3 text-[13px] text-muted">
                <li>
                  <a
                    href="mailto:hello@talentflow.io"
                    className="hover:text-brand"
                  >
                    hello@talentflow.io
                  </a>
                </li>
                <li>{t("548 Market St, San Francisco, CA")}</li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}