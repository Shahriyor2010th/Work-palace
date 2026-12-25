import type { ReactNode } from 'react';
import { FiBookmark } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import type { Vacancy } from '../data/data.js';
import { locationText, salaryText } from '../data/search';
import { formatDaysAgo } from '../i18n/translate';
import { useSettings } from '../settings/SettingsContext';

interface JobCardProps {
  job: Vacancy;
  saved: boolean;
  onToggleSaved: () => void;
  /** The search this card is shown in, so "Back" returns to the same list. */
  from?: string;
  /** Shown next to the bookmark, or under the title on phones. */
  badge?: ReactNode;
  /** Shown under the description. */
  children?: ReactNode;
}

export default function JobCard({ job, saved, onToggleSaved, from, badge, children }: JobCardProps) {
  const { language, t } = useSettings();
  return (
    <article className="bg-surface border border-line hover:border-line-strong rounded-2xl p-6 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
      {/* Card Top Row */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          {/* Company Initial Avatar */}
          <div className="w-11 h-11 rounded-xl bg-tint-strong text-brand font-bold text-[16px] flex items-center justify-center shrink-0">
            {job.company[0]}
          </div>

          <div>
            <h3 className="text-[17px] font-bold text-heading leading-snug">
              <Link
                to={`/jbdesc?job=${job.id}`}
                state={{ from }}
                className="hover:text-brand hover:underline"
              >
                {t(job.title)}
              </Link>
            </h3>
            <p className="text-[13px] text-subtle mt-0.5">
              {job.company} &middot; {locationText(job, language)} &middot;{' '}
              {t('Posted {when}', { when: formatDaysAgo(language, job.postedDaysAgo) })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {badge && <div className="hidden sm:block">{badge}</div>}
          {/* Bookmark Icon Button */}
          <button
            type="button"
            aria-label={`${t('Save Job')}: ${t(job.title)}`}
            aria-pressed={saved}
            onClick={onToggleSaved}
            className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              saved
                ? 'border-accent text-accent bg-tint-soft'
                : 'border-line text-muted hover:border-line-strong hover:text-heading'
            }`}
          >
            <FiBookmark className="text-[16px]" fill={saved ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      {/* On phones the badge gets its own line, so the title has room. */}
      {badge && <div className="mt-3 sm:hidden">{badge}</div>}

      {/* Job Description */}
      <p className="mt-4 text-[14px] text-body leading-relaxed">{t(job.description)}</p>

      {children}

      {/* Card Bottom Row: Tags & CTA */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-tint-strong text-brand text-[12px] font-semibold">
            {t(job.employmentType)}
          </span>
          <span className="px-3 py-1 rounded-full bg-chip text-body text-[12px] font-medium">
            {t(job.experienceLevel)}
          </span>
          <span className="px-3.5 py-1 rounded-full bg-chip text-heading text-[12px] font-semibold">
            {salaryText(job, language)}
          </span>
        </div>

        <Link
          to={`/jbdesc?job=${job.id}`}
          state={{ from }}
          aria-label={`${t('View Details')}: ${t(job.title)}`}
          className="bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold px-5 py-2.5 rounded-lg transition-colors"
        >
          {t("View Details")}
        </Link>
      </div>
    </article>
  );
}
