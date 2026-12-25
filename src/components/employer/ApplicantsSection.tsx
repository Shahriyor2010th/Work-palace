import { FiChevronDown } from 'react-icons/fi';
import { applicationStatuses } from '../../data/applications';
import type { Application, ApplicationStatus, Vacancy } from '../../data/data.js';
import { useSettings } from '../../settings/SettingsContext';
import ApplicantTable from '../ApplicantTable';
import EmptyState from '../EmptyState';
import SectionHeading from '../SectionHeading';

export interface ApplicantFilter {
  /** A vacancy id, or empty for all. */
  job: string;
  /** A status, or empty for all. */
  status: string;
}

interface ApplicantsSectionProps {
  applications: Application[];
  vacancies: Vacancy[];
  filter: ApplicantFilter;
  onFilter: (filter: ApplicantFilter) => void;
  onStatusChange: (application: Application, status: ApplicationStatus) => void;
}

export default function ApplicantsSection({
  applications,
  vacancies,
  filter,
  onFilter,
  onStatusChange,
}: ApplicantsSectionProps) {
  const { t } = useSettings();
  const shown = applications.filter(
    (item) =>
      (!filter.job || item.vacancyId === filter.job) && (!filter.status || item.status === filter.status)
  );

  const choices = [
    {
      label: t('Vacancy'),
      all: t('All vacancies'),
      value: filter.job,
      options: vacancies.map((job) => ({ value: job.id, text: t(job.title) })),
      onChange: (job: string) => onFilter({ ...filter, job }),
    },
    {
      label: t('Status'),
      all: t('All statuses'),
      value: filter.status,
      options: applicationStatuses.map((status) => ({ value: status as string, text: t(status) })),
      onChange: (status: string) => onFilter({ ...filter, status }),
    },
  ];

  return (
    <section>
      <SectionHeading
        title={`${t('Applicants')} (${shown.length})`}
        text={t('Everyone who applied for your vacancies. Change the status as you review them.')}
      />

      {applications.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-3">
          {choices.map(({ label, all, value, options, onChange }) => (
            <div key={label} className="relative max-w-full">
              <select
                aria-label={label}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="max-w-full appearance-none h-10 pl-3.5 pr-9 rounded-lg border border-line-strong bg-surface text-[13px] font-semibold text-heading cursor-pointer hover:border-line-hover"
              >
                <option value="">{all}</option>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>{option.text}</option>
                ))}
              </select>
              <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />
            </div>
          ))}
        </div>
      )}

      {applications.length > 0 && shown.length === 0 ? (
        <EmptyState text={t('No applicants match these filters.')}>
          <button
            type="button"
            onClick={() => onFilter({ job: '', status: '' })}
            className="text-[13px] font-semibold text-brand hover:underline cursor-pointer"
          >
            {t('Show all applicants')}
          </button>
        </EmptyState>
      ) : (
        <ApplicantTable applications={shown} onStatusChange={onStatusChange} />
      )}
    </section>
  );
}
