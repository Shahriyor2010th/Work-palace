import { FiChevronDown } from 'react-icons/fi';
import type { Application, ApplicationStatus } from '../data/data.js';
import { applicationStatuses } from '../data/applications';
import { formatDate } from '../i18n/translate';
import { useSettings } from '../settings/SettingsContext';
import { initialsOf, statusStyles } from './applicantStyles';

interface ApplicantTableProps {
  applications: Application[];
  onStatusChange: (application: Application, status: ApplicationStatus) => void;
}

export default function ApplicantTable({ applications, onStatusChange }: ApplicantTableProps) {
  const { language, t } = useSettings();
  if (applications.length === 0) {
    return (
      <p className="bg-surface border border-line rounded-2xl p-10 text-center text-[14px] text-muted">
        {t("Nobody has applied yet. New applicants will show up here.")}
      </p>
    );
  }

  return (
    <div className="bg-surface border border-line rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-page border-b border-line text-[12px] font-semibold text-muted">
              <th className="py-3.5 px-6">{t("Applicant")}</th>
              <th className="py-3.5 px-6">{t("Vacancy")}</th>
              <th className="py-3.5 px-6">{t("Applied Date")}</th>
              <th className="py-3.5 px-6">{t("Status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft text-[13px]">
            {applications.map((application) => (
              <tr key={application.id} className="hover:bg-hover">
                <td className="py-4 px-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-fill text-white text-[12px] font-bold flex items-center justify-center shrink-0">
                      {initialsOf(application.name)}
                    </div>
                    <div>
                      <div className="font-bold text-heading">{application.name}</div>
                      <a
                        href={`mailto:${application.email}`}
                        className="text-[12px] text-subtle hover:text-brand hover:underline"
                      >
                        {application.email}
                      </a>
                    </div>
                  </div>
                </td>
                <td className="py-4 px-6 text-muted">{t(application.jobTitle)}</td>
                <td className="py-4 px-6 text-muted whitespace-nowrap">
                  {formatDate(language, new Date(application.appliedAt))}
                </td>
                <td className="py-4 px-6">
                  <div className={`relative inline-block rounded-full ${statusStyles[application.status]}`}>
                    <select
                      value={application.status}
                      onChange={(e) => onStatusChange(application, e.target.value as ApplicationStatus)}
                      aria-label={t('Status of {name}', { name: application.name })}
                      className="appearance-none bg-transparent rounded-full pl-3 pr-7 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      {applicationStatuses.map((status) => (
                        <option key={status} value={status}>{t(status)}</option>
                      ))}
                    </select>
                    <FiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] pointer-events-none" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
