import { Link } from 'react-router-dom';
import type { MyApplication } from '../../data/applications';
import { formatDate } from '../../i18n/translate';
import { useSettings } from '../../settings/SettingsContext';
import EmptyState from '../EmptyState';
import SectionHeading from '../SectionHeading';
import { primaryButton, statusStyles } from './styles';

export default function ApplicationsSection({ applications }: { applications: MyApplication[] }) {
  const { language, t } = useSettings();
  return (
    <section>
      <SectionHeading
        title={t('My Applications')}
        text={t('Every job you applied for and where it stands now.')}
      />
      {applications.length === 0 ? (
        <EmptyState text={t('You have not applied for any jobs yet.')}>
          <Link to="/findjobs" className={primaryButton}>{t('Browse all jobs')}</Link>
        </EmptyState>
      ) : (
        <div className="bg-surface border border-line rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-page border-b border-line text-[12px] font-semibold text-muted">
                  <th className="py-3.5 px-6">{t('Role & Company')}</th>
                  <th className="py-3.5 px-6">{t('Applied Date')}</th>
                  <th className="py-3.5 px-6">{t('Status')}</th>
                  <th className="py-3.5 px-6 text-right">{t('Details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-[13px]">
                {applications.map((item) => (
                  <tr key={item.id} className="hover:bg-hover">
                    <td className="py-4 px-6">
                      <div className="font-bold text-heading">{t(item.jobTitle)}</div>
                      <div className="text-[12px] text-subtle mt-0.5">{item.company}</div>
                    </td>
                    <td className="py-4 px-6 text-muted whitespace-nowrap">
                      {formatDate(language, new Date(item.appliedAt))}
                    </td>
                    <td className="py-4 px-6">
                      <span
                        className={`inline-block whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-semibold ${statusStyles[item.status]}`}
                      >
                        {t(item.status)}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right whitespace-nowrap">
                      <Link
                        to={`/jbdesc?job=${item.vacancyId}`}
                        aria-label={`${t('View Job')}: ${t(item.jobTitle)}`}
                        className="font-semibold text-brand hover:underline"
                      >
                        {t('View Job')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
