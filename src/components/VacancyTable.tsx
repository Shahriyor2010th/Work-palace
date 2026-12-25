import { Link } from 'react-router-dom';
import type { Vacancy } from '../data/data.js';
import { statusOf } from '../data/published';
import { locationText } from '../data/search';
import { useSettings } from '../settings/SettingsContext';

const statusStyles = {
  Active: 'bg-ok-tint text-ok',
  'Closing Soon': 'bg-warn-tint text-warn',
  Closed: 'bg-chip text-muted',
};

interface VacancyTableProps {
  vacancies: Vacancy[];
  /** Number of applicants by vacancy id. */
  applicants: Map<string, number>;
  onShowApplicants: (vacancy: Vacancy) => void;
  onEdit: (vacancy: Vacancy) => void;
  onDelete: (vacancy: Vacancy) => void;
}

export default function VacancyTable({ vacancies, applicants, onShowApplicants, onEdit, onDelete }: VacancyTableProps) {
  const { language, t } = useSettings();

  if (vacancies.length === 0) {
    return (
      <p className="bg-surface border border-line rounded-2xl p-10 text-center text-[14px] text-muted">
        {t("You have no vacancies yet. Press “Post a New Vacancy” to publish one.")}
      </p>
    );
  }

  return (
    <div className="bg-surface border border-line rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-page border-b border-line text-[12px] font-semibold text-muted">
              <th className="py-3.5 px-6">{t("Vacancy Title")}</th>
              <th className="py-3.5 px-6">{t("Location")}</th>
              <th className="py-3.5 px-6">{t("Applicants")}</th>
              <th className="py-3.5 px-6">{t("Status")}</th>
              <th className="py-3.5 px-6 text-right">{t("Action")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft text-[13px]">
            {vacancies.map((job) => {
              const status = statusOf(job);
              return (
                <tr key={job.id} className="hover:bg-hover">
                  <td className="py-4 px-6 font-bold text-heading">{t(job.title)}</td>
                  <td className="py-4 px-6 text-muted">{locationText(job, language)}</td>
                  <td className="py-4 px-6 font-semibold">
                    {applicants.has(job.id) ? (
                      <button
                        type="button"
                        onClick={() => onShowApplicants(job)}
                        aria-label={`${t('Applicants')}: ${applicants.get(job.id)}, ${t(job.title)}`}
                        className="text-brand hover:underline cursor-pointer"
                      >
                        {applicants.get(job.id)}
                      </button>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                  <td className="py-4 px-6">
                    <span
                      className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-semibold ${statusStyles[status]}`}
                    >
                      {t(status)}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right whitespace-nowrap space-x-4 font-semibold">
                    <Link
                      to={`/jbdesc?job=${job.id}`}
                      aria-label={`${t('View')}: ${t(job.title)}`}
                      className="text-brand hover:underline"
                    >
                      {t("View")}
                    </Link>
                    <button
                      type="button"
                      onClick={() => onEdit(job)}
                      aria-label={`${t('Edit')}: ${t(job.title)}`}
                      className="text-brand hover:underline cursor-pointer"
                    >
                      {t("Edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(job)}
                      aria-label={`${t('Delete')}: ${t(job.title)}`}
                      className="text-danger hover:underline cursor-pointer"
                    >
                      {t("Delete")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
