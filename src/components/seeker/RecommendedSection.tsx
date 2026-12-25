import { useMemo, useState } from 'react';
import { FiCheck } from 'react-icons/fi';
import { majors, type Profile } from '../../data/profile';
import { recommendJobs } from '../../data/recommendations';
import { useSettings } from '../../settings/SettingsContext';
import JobCard from '../JobCard';
import EmptyState from '../EmptyState';
import SectionHeading from '../SectionHeading';
import { primaryButton } from './styles';

const PAGE_SIZE = 10;

interface RecommendedSectionProps {
  profile: Profile;
  /** Jobs already applied for are not suggested again. */
  appliedIds: string[];
  savedJobs: string[];
  onToggleSaved: (id: string) => void;
  onEditProfile: () => void;
}

export default function RecommendedSection({
  profile,
  appliedIds,
  savedJobs,
  onToggleSaved,
  onEditProfile,
}: RecommendedSectionProps) {
  const { t } = useSettings();
  const [amount, setAmount] = useState(PAGE_SIZE);
  const all = useMemo(() => recommendJobs(profile), [profile]);
  const jobs = all.filter(({ job }) => !appliedIds.includes(job.id));
  const nothingToCompare =
    !profile.skills.length && !profile.expertise && !Object.hasOwn(majors, profile.major);

  return (
    <section>
      <SectionHeading
        title={t('Recommended Jobs')}
        text={t('Open jobs compared with your skills, major and expertise, the best matches first.')}
      />
      {jobs.length === 0 ? (
        <EmptyState
          text={t(
            nothingToCompare
              ? 'Add your skills, major or expertise to your profile, and matching jobs will appear here.'
              : 'No open jobs match your profile right now. Adding more skills can help.'
          )}
        >
          <button type="button" onClick={onEditProfile} className={primaryButton}>
            {t('Edit Profile')}
          </button>
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {jobs.slice(0, amount).map(({ job, percent, skills, fitsMajor, fitsExpertise }) => (
            <JobCard
              key={job.id}
              job={job}
              saved={savedJobs.includes(job.id)}
              onToggleSaved={() => onToggleSaved(job.id)}
              badge={
                <span className="px-3 py-1 rounded-full bg-tint-strong text-brand text-[11px] font-bold whitespace-nowrap">
                  {t('{percent}% match', { percent })}
                </span>
              }
            >
              <ul className="mt-4 flex flex-wrap gap-2 text-[12px] font-semibold">
                {[
                  ...(fitsMajor ? [{ name: 'Your major', matched: true }] : []),
                  ...(fitsExpertise ? [{ name: 'Your expertise', matched: true }] : []),
                  ...skills,
                ].map(({ name, matched }) => (
                  <li
                    key={name}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
                      matched ? 'border-ok text-ok' : 'border-line-strong text-subtle'
                    }`}
                  >
                    {matched && <FiCheck aria-label={t('Matches')} className="text-[12px] stroke-[3]" />}
                    {t(name)}
                  </li>
                ))}
              </ul>
            </JobCard>
          ))}
          {jobs.length > amount && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setAmount(amount + PAGE_SIZE)}
                className="px-5 py-2.5 rounded-lg border border-line-strong bg-surface hover:bg-hover text-[13px] font-semibold text-heading cursor-pointer"
              >
                {t('Show more jobs')}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
