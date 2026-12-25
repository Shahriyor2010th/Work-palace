import { useMemo, useState } from 'react';
import {
  FiGrid,
  FiUser,
  FiFileText,
  FiBookmark,
  FiStar,
  FiSend,
  FiEye,
  FiCalendar,
  FiXCircle,
} from 'react-icons/fi';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { currentAccount, deleteAccount, logOut, updateAccount } from '../data/account';
import Sidebar from '../components/Sidebar';
import { formatDate, formatNumber } from '../i18n/translate';
import { useConfirm } from '../settings/ConfirmContext';
import { useSettings } from '../settings/SettingsContext';
import { myApplications } from '../data/applications';
import { loadProfile, saveProfile } from '../data/profile';
import { findVacancy } from '../data/published';
import { addSavedExamples } from '../data/savedExamples';
import { useSavedJobs } from '../hooks/useSavedJobs';
import ApplicationsSection from '../components/seeker/ApplicationsSection';
import ProfileSection, { type ProfileForm } from '../components/seeker/ProfileSection';
import RecommendedSection from '../components/seeker/RecommendedSection';
import SavedSection from '../components/seeker/SavedSection';
import { initialsOf } from '../components/applicantStyles';
import { statusStyles } from '../components/seeker/styles';
import type { SeekerStatus } from '../data/data.js';
import { recommendJobs } from '../data/recommendations';
import { locationText, salaryText } from '../data/search';

/** What a complete profile has, with the names the form gives them. */
const profileFields: Partial<Record<keyof ProfileForm, string>> = {
  phone: 'Phone number',
  address: 'Address',
  about: 'About me',
  major: 'Major',
  university: 'University',
  expertise: 'Area of expertise',
  experienceLevel: 'Experience Level',
  workModel: 'Preferred work model',
  salary: 'Preferred yearly salary',
  portfolio: 'Portfolio link',
  linkedin: 'LinkedIn link',
  skills: 'Skills and expertise',
};

const greeting = () => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning,';
  return hour >= 12 && hour < 18 ? 'Good afternoon,' : 'Good evening,';
};

/** How many rows the overview shows; the sections have them all. */
const RECENT_APPLICATIONS = 4;
const PREVIEW_JOBS = 2;

const loadForm = (): ProfileForm => {
  const account = currentAccount();
  return { ...loadProfile(), name: account?.name ?? '', email: account?.email ?? '' };
};

// The open section is in the address (/sekdash?section=saved), so going back
// from a job returns to the same list.
const sections: Record<string, string> = {
  'My Profile': 'profile',
  'My Applications': 'applications',
  'Saved Jobs': 'saved',
  'Recommended Jobs': 'recommended',
};

export default function JobSeekerDashboard() {
  const { language, t } = useSettings();
  const confirm = useConfirm();
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams();
  const activeNav =
    Object.keys(sections).find((label) => sections[label] === params.get('section')) ?? 'Overview';
  const setActiveNav = (label: string) => {
    if (label === activeNav) return;
    setParams(sections[label] ? { section: sections[label] } : {});
    window.scrollTo(0, 0);
  };
  const user = localStorage.getItem('user');
  let name :string = ''

  if(user){
    name = JSON.parse(user).fullname
  }

  const [applications] = useState(() => {
    const account = currentAccount();
    return account ? myApplications(account) : [];
  });

  useState(() => {
    if (currentAccount()?.role === 'seeker') addSavedExamples();
  });
  const { savedJobs, toggleSaved } = useSavedJobs();
  // Newest first; a job its employer deleted is left out.
  const savedVacancies = savedJobs.flatMap((id) => findVacancy(id) ?? []).reverse();

  // The form keeps unsaved changes while another section is open.
  const [savedForm, setSavedForm] = useState(loadForm);
  const [form, setForm] = useState(savedForm);

  const handleSaveProfile = () => {
    const { name: typedName, email: typedEmail, ...profile } = form;
    const [fullName, email] = [typedName.trim(), typedEmail.trim()];
    if (!fullName) {
      toast.error(t('Please write your name.'));
      return;
    }
    if (!saveProfile(profile) || !updateAccount(fullName, email)) {
      toast.error(t('Your browser could not save the profile. Please try again.'));
      return;
    }
    const next = { ...form, name: fullName, email };
    setForm(next);
    setSavedForm(next);
    toast.success(t('Your profile was saved.'));
  };

  const withStatus = (...statuses: SeekerStatus[]) =>
    applications.filter((item) => statuses.includes(item.status)).length;
  const interviews = withStatus('Interview Scheduled');

  const missing = Object.entries(profileFields).filter(
    ([key]) => !savedForm[key as keyof ProfileForm].length
  );
  const total = Object.keys(profileFields).length;
  const completion = Math.round((100 * (total - missing.length)) / total);

  const recommended = useMemo(() => {
    const applied = new Set(applications.map((item) => item.vacancyId));
    return recommendJobs(savedForm).filter(({ job }) => !applied.has(job.id)).slice(0, PREVIEW_JOBS);
  }, [savedForm, applications]);

  const handleLogout = () => {
    logOut();
    navigate('/login', { replace: true });
    toast.success(t('You are logged out.'));
  };

  const handleDeleteAccount = async () => {
    const question = 'Delete your account? This also deletes all vacancies, applications and saved jobs from this browser. This cannot be undone.';
    if (!(await confirm(t(question), t('Delete Account')))) return;
    deleteAccount();
    navigate('/login', { replace: true });
    toast.success(t('Your account was deleted.'));
  };

  const navItems = [
    { label: 'Overview', icon: FiGrid },
    { label: 'My Profile', icon: FiUser },
    { label: 'My Applications', icon: FiFileText },
    { label: 'Saved Jobs', icon: FiBookmark, badge: savedVacancies.length },
    { label: 'Recommended Jobs', icon: FiStar },
  ];

  const stats = [
    {
      label: 'Applications Submitted',
      value: applications.length,
      icon: FiSend,
      iconBg: 'bg-tint',
      iconColor: 'text-brand',
    },
    {
      label: 'Under Review',
      value: withStatus('Application Sent', 'Under Review', 'Shortlisted', 'Test Task'),
      icon: FiEye,
      iconBg: 'bg-tint',
      iconColor: 'text-info',
    },
    {
      label: 'Interviews',
      value: interviews,
      icon: FiCalendar,
      iconBg: 'bg-ok-tint',
      iconColor: 'text-ok',
    },
    {
      label: 'Rejected',
      value: withStatus('Not Selected'),
      icon: FiXCircle,
      iconBg: 'bg-danger-tint',
      iconColor: 'text-danger',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-page text-body antialiased">
      <Sidebar
        items={navItems}
        active={activeNav}
        onOpen={setActiveNav}
        onLogout={handleLogout}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* ================= MAIN DASHBOARD CONTENT ================= */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-9 lg:max-w-[1160px]">
        {activeNav === 'My Profile' && (
          <ProfileSection
            form={form}
            onChange={setForm}
            onSave={handleSaveProfile}
            unsaved={JSON.stringify(form) !== JSON.stringify(savedForm)}
          />
        )}
        {activeNav === 'My Applications' && <ApplicationsSection applications={applications} />}
        {activeNav === 'Saved Jobs' && <SavedSection jobs={savedVacancies} onRemove={toggleSaved} />}
        {activeNav === 'Recommended Jobs' && (
          <RecommendedSection
            profile={savedForm}
            appliedIds={applications.map((item) => item.vacancyId)}
            savedJobs={savedJobs}
            onToggleSaved={toggleSaved}
            onEditProfile={() => setActiveNav('My Profile')}
          />
        )}
        {activeNav === 'Overview' && (
        <>
        {/* Top Greeting Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-fill text-white font-bold text-[16px] flex items-center justify-center ring-2 ring-accent shrink-0">
              {initialsOf(name)}
            </div>
            <div>
              <h1 className="text-[22px] font-bold text-heading">
                {t(greeting())} {name}
              </h1>
              <p className="text-[13px] text-muted">
                {interviews
                  ? t('Interviews scheduled: {count}. Good luck!', { count: interviews })
                  : t('Your applications, saved jobs and matches in one place.')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/findjobs')}
            className="bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold px-5 py-2.5 rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
          >
            {t("Explore New Jobs")}
          </button>
        </div>

        {/* Profile Completion Card */}
        <section className="mt-7 bg-surface border border-line rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-[15px] font-bold text-heading">
                {t("Profile Completion")}
              </h2>
              <span className="text-[13px] font-bold text-brand">{completion}%</span>
            </div>

            <div className="w-full h-2.5 bg-tint rounded-full overflow-hidden">
              <div
                className="h-full bg-accent rounded-full"
                style={{ width: `${completion}%` }}
              />
            </div>

            <p className="mt-2.5 text-[12px] text-subtle">
              {missing.length
                ? t('Still empty: {fields}.', { fields: missing.map(([, label]) => t(label)).join(', ') })
                : t('Your profile is complete.')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveNav('My Profile')}
            className="px-4 py-2 rounded-lg border border-line-strong bg-surface hover:bg-hover text-[13px] font-semibold text-heading shrink-0 cursor-pointer"
          >
            {t("Edit Profile")}
          </button>
        </section>

        {/* 4 KPI Stat Cards */}
        <section className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map(({ label, value, icon: Icon, iconBg, iconColor }) => (
            <div
              key={label}
              className="bg-surface border border-line rounded-2xl p-5 flex items-center justify-between"
            >
              <div>
                <p className="text-[12px] font-medium text-subtle max-w-[110px] leading-snug">
                  {t(label)}
                </p>
                <p className="mt-2 text-[24px] font-bold text-heading">
                  {formatNumber(language, value)}
                </p>
              </div>
              <div
                className={`w-10 h-10 rounded-xl ${iconBg} ${iconColor} flex items-center justify-center`}
              >
                <Icon className="text-[18px]" />
              </div>
            </div>
          ))}
        </section>

        {/* Recent Application Activity Table */}
        <section className="mt-8">
          <h2 className="text-[17px] font-bold text-heading mb-3.5">
            {t("Recent Application Activity")}
          </h2>

          <div className="bg-surface border border-line rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-page border-b border-line text-[12px] font-semibold text-muted">
                    <th className="py-3.5 px-6">{t("Role & Company")}</th>
                    <th className="py-3.5 px-6">{t("Applied Date")}</th>
                    <th className="py-3.5 px-6">{t("Status")}</th>
                    <th className="py-3.5 px-6 text-right">{t("Details")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft text-[13px]">
                  {applications.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 px-6 text-center text-muted">
                        {t('You have not applied for any jobs yet.')}
                      </td>
                    </tr>
                  )}
                  {applications.slice(0, RECENT_APPLICATIONS).map((item) => (
                    <tr key={item.id} className="hover:bg-hover">
                      <td className="py-4 px-6">
                        <div className="font-bold text-heading">{t(item.jobTitle)}</div>
                        <div className="text-[12px] text-subtle mt-0.5">{item.company}</div>
                      </td>
                      <td className="py-4 px-6 text-muted">{formatDate(language, new Date(item.appliedAt))}</td>
                      <td className="py-4 px-6">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-[11px] font-semibold ${statusStyles[item.status]}`}
                        >
                          {t(item.status)}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <Link
                          to={`/jbdesc?job=${item.vacancyId}`}
                          aria-label={`${t('View Job')}: ${t(item.jobTitle)}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          {t("View Job")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Bottom Two-Column Cards */}
        <section className="mt-7 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recommended For You */}
          <div className="bg-surface border border-line rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-heading">
                {t("Recommended For You")}
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('Recommended Jobs')}
                className="text-[12px] font-semibold text-brand hover:underline cursor-pointer"
              >
                {t("See all")}
              </button>
            </div>

            <div className="space-y-3">
              {recommended.length === 0 && (
                <p className="py-6 text-center text-[13px] text-muted">
                  {t('Add your skills, major or expertise to your profile, and matching jobs will appear here.')}
                </p>
              )}
              {recommended.map(({ job, percent }) => (
                <div key={job.id} className="p-4 rounded-xl border border-line flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-[14px] font-bold text-heading">
                      <Link to={`/jbdesc?job=${job.id}`} className="hover:text-brand hover:underline">{t(job.title)}</Link>
                    </h4>
                    <p className="text-[12px] text-subtle mt-0.5">
                      {job.company} &middot; {locationText(job, language)} &middot; {salaryText(job, language)}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-tint-strong text-brand text-[11px] font-bold shrink-0">
                    {t('{percent}% match', { percent })}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Jobs */}
          <div className="bg-surface border border-line rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-heading">
                {t("Saved Jobs")}
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('Saved Jobs')}
                className="text-[12px] font-semibold text-brand hover:underline cursor-pointer"
              >
                {t("Manage saved")}
              </button>
            </div>

            <div className="space-y-3">
              {savedVacancies.length === 0 && (
                <p className="py-6 text-center text-[13px] text-muted">
                  {t('You have not saved any jobs yet. Press the bookmark on a job to keep it here.')}
                </p>
              )}
              {savedVacancies.slice(0, PREVIEW_JOBS).map((job) => (
                <div key={job.id} className="p-4 rounded-xl border border-line flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-[14px] font-bold text-heading">
                      <Link to={`/jbdesc?job=${job.id}`} className="hover:text-brand hover:underline">{t(job.title)}</Link>
                    </h4>
                    <p className="text-[12px] text-subtle mt-0.5">
                      {job.company} &middot; {locationText(job, language)} &middot; {salaryText(job, language)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`${t('Save Job')}: ${t(job.title)}`}
                    aria-pressed
                    onClick={() => toggleSaved(job.id)}
                    className="p-1.5 rounded-lg text-brand hover:bg-hover cursor-pointer"
                  >
                    <FiBookmark className="text-[17px]" fill="currentColor" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
        </>
        )}
      </main>
    </div>
  );
}