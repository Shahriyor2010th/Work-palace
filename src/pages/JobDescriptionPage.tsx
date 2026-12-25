import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FiArrowLeft,
  FiBookmark,
  FiShield,
  FiMonitor,
  FiSend,
  FiDollarSign,
  FiArrowRight,
  FiCheckCircle,
} from 'react-icons/fi';
import Header from '../components/Header/Header';
import { currentAccount, hasAccount, postVacancyPath } from '../data/account';
import { applyTo, hasApplied } from '../data/applications';
import { findJob, similarJobs, type Job } from '../data/jobs';
import { findVacancy, statusOf } from '../data/published';
import { salaryText } from '../data/search';
import { useSettings } from '../settings/SettingsContext';
import { useSavedJobs } from '../hooks/useSavedJobs';

// Opens the job named in the address, e.g. /jbdesc?job=staff-frontend-engineer
export default function JobDescriptionPage() {
  const [params] = useSearchParams();
  const { language } = useSettings();
  const job = findJob(params.get('job'), language);
  return job ? <JobDetails key={job.id} job={job} /> : <JobNotFound />;
}

function JobNotFound() {
  const { t } = useSettings();
  return (
    <div className="min-h-screen flex flex-col bg-canvas text-body antialiased">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <h1 className="text-[24px] font-bold text-heading">{t("This job is no longer available")}</h1>
        <p className="mt-2 text-[14px] text-muted">
          {t("The employer may have removed it. There are more jobs to explore.")}
        </p>
        <Link
          to="/findjobs"
          className="mt-6 bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold px-6 py-2.5 rounded-lg transition-colors"
        >
          {t("Browse all jobs")}
        </Link>
      </main>
    </div>
  );
}

function JobDetails({ job }: { job: Job }) {
  const { language, t } = useSettings();
  const { savedJobs, toggleSaved } = useSavedJobs();
  const saved = savedJobs.includes(job.id);
  // The search this job was opened from, so "Back" returns to the same list.
  const from: string = useLocation().state?.from ?? '';
  const navigate = useNavigate();
  const [applied, setApplied] = useState(() => hasApplied(job.id));
  const [closed] = useState(() => {
    const vacancy = findVacancy(job.id);
    return !vacancy || statusOf(vacancy) === 'Closed';
  });

  const handleApply = () => {
    const account = currentAccount();
    if (!account) {
      const registered = hasAccount();
      toast.info(
        t(
          registered
            ? 'Please log in first, then you can apply.'
            : 'Please create an account first, then you can apply.'
        )
      );
      navigate(registered ? '/login' : '/register', { state: { job: `/jbdesc?job=${job.id}` } });
      return;
    }
    if (!applyTo(job.id, account)) {
      toast.error(t('Your browser could not save the application. Please try again.'));
      return;
    }
    setApplied(true);
    toast.success(t('You applied for “{title}” at {company}.', { title: job.title, company: job.company }));
  };

  const similar = similarJobs(job.id, 3);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const standardPerks = [
    { icon: FiShield, label: t('100% Medical, Dental & Vision') },
    { icon: FiMonitor, label: t('$2,500 Home Office Stipend') },
    { icon: FiSend, label: t('Flexible PTO + Annual Retreat') },
    { icon: FiDollarSign, label: t('4% 401(k) Match + Equity') },
  ];
  const perks =
    job.benefits?.map((label) => ({ icon: FiCheckCircle, label })) ?? standardPerks;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-body antialiased">
      {/* ================= TOP NAVBAR ================= */}
      <Header />

      {/* ================= HERO HEADER ================= */}
      <section className="bg-tint-soft border-b border-line-tint py-8">
        <div className="max-w-[1200px] mx-auto px-6">
          <Link
            to={`/findjobs${from}`}
            className="inline-flex items-center gap-2 text-[13px] font-semibold text-brand hover:underline"
          >
            <FiArrowLeft className="text-[15px]" />
            <span>{t("Back to all jobs")}</span>
          </Link>

          <div className="mt-5 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-surface border border-line-tint text-brand font-bold text-[20px] flex items-center justify-center shrink-0">
                {job.company[0]}
              </div>
              <div>
                <h1 className="text-[24px] md:text-[28px] font-bold text-heading tracking-tight">
                  {job.title}
                </h1>
                <p className="text-[14px] text-muted mt-1">
                  {job.company} &middot; {job.location} &middot; {t('Posted {when}', { when: job.posted })}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <span className="px-3 py-1 rounded-full bg-tint-strong text-brand text-[12px] font-semibold">
                    {job.type}
                  </span>
                  <span className="px-3.5 py-1 rounded-full bg-surface border border-line text-heading text-[12px] font-mono font-semibold">
                    {t('{salary} / yr', { salary: job.salary })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                aria-pressed={saved}
                onClick={() => toggleSaved(job.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-[13px] font-semibold transition-colors cursor-pointer ${
                  saved
                    ? 'bg-tint-strong border-accent text-brand'
                    : 'bg-surface border-line-strong text-body hover:bg-hover'
                }`}
              >
                <FiBookmark className="text-[15px]" fill={saved ? 'currentColor' : 'none'} />
                <span>{t(saved ? 'Saved' : 'Save Job')}</span>
              </button>

              <button
                type="button"
                onClick={handleApply}
                disabled={applied || closed}
                className="disabled:pointer-events-none inline-flex items-center gap-2 bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold px-6 py-2.5 rounded-lg transition-colors cursor-pointer"
              >
                {applied ? (
                  <>
                    <FiCheckCircle className="text-[15px]" />
                    <span>{t("Applied")}</span>
                  </>
                ) : (
                  <span>{t(closed ? 'Applications closed' : 'Apply Now')}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================= MAIN TWO-COLUMN BODY ================= */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT CONTENT CARD (8 cols) */}
          <div className="lg:col-span-8 bg-surface border border-line rounded-2xl p-7 md:p-8 space-y-8">
            {/* About */}
            <div>
              <h2 className="text-[18px] font-bold text-heading">
                {t('About {company}', { company: job.company })}
              </h2>
              <p className="mt-2.5 text-[14px] text-muted leading-relaxed">
                {job.about}
              </p>
            </div>

            {/* Job Overview */}
            <div>
              <h2 className="text-[18px] font-bold text-heading">
                {t("Job Overview & Description")}
              </h2>
              <p className="mt-2.5 text-[14px] text-muted leading-relaxed">
                {job.overview}
              </p>
            </div>

            {/* Key Responsibilities */}
            <div>
              <h2 className="text-[18px] font-bold text-heading">
                {t("Key Responsibilities")}
              </h2>
              <ul className="mt-3 space-y-2.5 text-[14px] text-muted pl-4">
                {job.responsibilities.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>

            {/* Requirements */}
            <div>
              <h2 className="text-[18px] font-bold text-heading">
                {t("Requirements & Qualifications")}
              </h2>
              <ul className="mt-3 space-y-2.5 text-[14px] text-muted pl-4">
                {job.requirements.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>

            {/* Required Skills */}
            <div>
              <h2 className="text-[18px] font-bold text-heading">
                {t("Required Skills")}
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {job.skills.map((skill, idx) => (
                  <span
                    key={skill}
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold ${
                      idx < 3
                        ? 'bg-tint-strong text-brand'
                        : 'bg-chip text-body'
                    }`}
                  >
                    {t(skill)}
                  </span>
                ))}
              </div>
            </div>

            {/* Benefits & Perks */}
            <div>
              <h2 className="text-[18px] font-bold text-heading">
                {t("Benefits & Perks")}
              </h2>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {perks.map(({ icon: Icon, label }) => (
                  <div
                    key={label}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-tint-soft border border-line-tint"
                  >
                    <Icon className="text-brand text-[17px] shrink-0" />
                    <span className="text-[13px] font-medium text-heading">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR (4 cols) */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Job Summary Card */}
            <div className="bg-surface border border-line rounded-2xl p-6">
              <h3 className="text-[16px] font-bold text-heading mb-4">
                {t("Job Summary")}
              </h3>
              <dl className="space-y-3.5 text-[13px]">
                <div className="flex items-center justify-between">
                  <dt className="text-subtle">{t("Location")}</dt>
                  <dd className="font-semibold text-heading">{job.location}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-subtle">{t("Salary")}</dt>
                  <dd className="font-semibold text-heading">{job.salary}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-subtle">{t("Experience Level")}</dt>
                  <dd className="font-semibold text-heading">
                    {job.level}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-subtle">{t("Employment Type")}</dt>
                  <dd className="font-semibold text-heading">{job.type}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-subtle">{t("Application Deadline")}</dt>
                  <dd className="font-semibold text-heading">{job.deadline}</dd>
                </div>
              </dl>
            </div>

            {/* Company Info Card */}
            <div className="bg-surface border border-line rounded-2xl p-6">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-tint-strong text-brand font-bold text-[16px] flex items-center justify-center shrink-0">
                {job.company[0]}
              </div>
                <div>
                  <h4 className="text-[15px] font-bold text-heading">
                    {job.company}
                  </h4>
                  <p className="text-[12px] text-subtle">
                    {job.industry}
                  </p>
                </div>
              </div>

              <p className="mt-4 text-[12px] text-subtle">
                {job.companyMeta}
              </p>

              <Link
                to={`/findjobs?q=${encodeURIComponent(job.company)}`}
                className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline"
              >
                <span>{t('View open roles at {company}', { company: job.company })}</span>
                <FiArrowRight className="text-[14px]" />
              </Link>
            </div>

            {/* Similar Jobs Card */}
            <div className="bg-surface border border-line rounded-2xl p-6">
              <h3 className="text-[16px] font-bold text-heading mb-4">
                {t("Similar Jobs")}
              </h3>
              <div className="space-y-3">
                {similar.map((other) => (
                  <Link
                    key={other.id}
                    to={`/jbdesc?job=${other.id}`}
                    state={{ from }}
                    className="block p-3.5 rounded-xl border border-line hover:border-accent transition-colors"
                  >
                    <h4 className="text-[14px] font-bold text-heading">
                      {t(other.title)}
                    </h4>
                    <p className="text-[12px] text-subtle mt-0.5">
                      {other.company} &middot; {salaryText(other, language)}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-line bg-surface mt-10">
        <div className="max-w-[1200px] mx-auto px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <span className="text-[18px] font-bold text-heading">
              TalentFlow
            </span>
            <p className="mt-3 text-[13px] text-muted leading-relaxed max-w-[240px]">
              {t("Modern job marketplace connecting high-impact talent with transparent teams.")}
            </p>
          </div>
          <div>
            <h4 className="text-[13px] font-bold text-heading mb-3">
              {t("For Job Seekers")}
            </h4>
            <ul className="space-y-2.5 text-[13px] text-muted">
              <li>
                <Link to="/findjobs" className="hover:text-brand">
                  {t("Browse Vacancies")}
                </Link>
              </li>
              <li>
                <Link to="/sekdash" className="hover:text-brand">
                  {t("Candidate Dashboard")}
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-[13px] font-bold text-heading mb-3">
              {t("For Employers")}
            </h4>
            <ul className="space-y-2.5 text-[13px] text-muted">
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
            </ul>
          </div>
          <div>
            <h4 className="text-[13px] font-bold text-heading mb-3">
              {t("Contact")}
            </h4>
            <a href="mailto:hello@talentflow.io" className="text-[13px] text-muted hover:text-brand">hello@talentflow.io</a>
          </div>
        </div>
      </footer>
    </div>
  );
}