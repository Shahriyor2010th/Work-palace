import { Link } from 'react-router-dom';
import type { Vacancy } from '../../data/data.js';
import { useSettings } from '../../settings/SettingsContext';
import JobCard from '../JobCard';
import EmptyState from '../EmptyState';
import SectionHeading from '../SectionHeading';
import { primaryButton } from './styles';

interface SavedSectionProps {
  jobs: Vacancy[];
  onRemove: (id: string) => void;
}

export default function SavedSection({ jobs, onRemove }: SavedSectionProps) {
  const { t } = useSettings();
  return (
    <section>
      <SectionHeading
        title={t('Saved Jobs')}
        text={t('Jobs you want to come back to. Press the bookmark to remove one.')}
      />
      {jobs.length === 0 ? (
        <EmptyState text={t('You have not saved any jobs yet. Press the bookmark on a job to keep it here.')}>
          <Link to="/findjobs" className={primaryButton}>{t('Browse all jobs')}</Link>
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} saved onToggleSaved={() => onRemove(job.id)} />
          ))}
        </div>
      )}
    </section>
  );
}
