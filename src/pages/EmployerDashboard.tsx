import { useEffect, useState } from 'react';
import {
  FiGrid,
  FiBriefcase,
  FiPlusSquare,
  FiUsers,
  FiPlus,
  FiInbox,
  FiClock,
  FiCheckCircle,
} from 'react-icons/fi';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { initialsOf, statusStyles } from '../components/applicantStyles';
import ActivityChart from '../components/employer/ActivityChart';
import ApplicantsSection from '../components/employer/ApplicantsSection';
import Sidebar from '../components/Sidebar';
import SectionHeading from '../components/SectionHeading';
import VacancyForm from '../components/VacancyForm';
import VacancyTable from '../components/VacancyTable';
import { deleteAccount, logOut } from '../data/account';
import {
  allApplications,
  setApplicationStatus,
} from '../data/applications';
import type { Application, ApplicationStatus, Vacancy } from '../data/data.js';
import {
  deleteVacancy,
  myVacancies,
  publishVacancy,
  statusOf,
  updateVacancy,
} from '../data/published';
import {
  deleteDraft,
  emptyForm,
  formFromVacancy,
  keepOriginalTexts,
  loadDraft,
  saveDraft,
  vacancyFromForm,
  type VacancyFormValues,
} from '../data/vacancyForm';
import { formatDate, formatNumber } from '../i18n/translate';
import { useConfirm } from '../settings/ConfirmContext';
import { useSettings } from '../settings/SettingsContext';

/** How many vacancies the overview shows; "My Vacancies" has them all. */
const RECENT_LISTINGS = 5;
const RECENT_APPLICANTS = 4;

// The open section is in the address (/emdash?section=applicants), so going
// back from a vacancy returns to the same list.
const sections: Record<string, string> = {
  'My Vacancies': 'vacancies',
  'Post a Job': 'post',
  Applicants: 'applicants',
};

export default function EmployerDashboard() {
  const { language, t } = useSettings();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const activeNav =
    Object.keys(sections).find((label) => sections[label] === params.get('section')) ?? 'Overview';
  const [myJobs, setMyJobs] = useState(myVacancies);
  const [allApplicants, setAllApplicants] = useState(allApplications);
  const [newForm, setNewForm] = useState(loadDraft);
  // The vacancy being edited, if any. Kept apart so a half-written new one is not lost.
  const [editing, setEditing] = useState<{
    id: string;
    form: VacancyFormValues;
    /** What the form showed at first, and the same in the vacancy's own words. */
    shown: VacancyFormValues;
    original: VacancyFormValues;
  } | null>(null);
  const isEditing = editing !== null && params.get('edit') === editing.id;
  const showForm = isEditing || activeNav === 'Post a Job';
  const user = localStorage.getItem('user');
  let name :string = ''

  if(user){
    name = JSON.parse(user).fullname
  }

  // Someone applied in another tab: show it without a refresh.
  useEffect(() => {
    const refresh = () => {
      setMyJobs(myVacancies());
      setAllApplicants(allApplications());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  // Only applications for this employer's vacancies, under their current title.
  const applications = allApplicants.flatMap((item) => {
    const job = myJobs.find((other) => other.id === item.vacancyId);
    return job ? [{ ...item, jobTitle: job.title }] : [];
  });
  const withStatus = (status: ApplicationStatus) =>
    applications.filter((item) => item.status === status).length;
  const applicantCounts = new Map<string, number>();
  for (const { vacancyId } of applications) {
    applicantCounts.set(vacancyId, (applicantCounts.get(vacancyId) ?? 0) + 1);
  }

  const navItems = [
    { label: 'Overview', icon: FiGrid },
    { label: 'My Vacancies', icon: FiBriefcase },
    { label: 'Post a Job', icon: FiPlusSquare },
    { label: 'Applicants', icon: FiUsers, badge: withStatus('Pending') },
  ];

  const stats = [
    {
      label: 'Active Vacancies',
      value: myJobs.filter((job) => statusOf(job) !== 'Closed').length,
      open: () => showSection('My Vacancies'),
      icon: FiBriefcase,
      iconBg: 'bg-tint',
      iconColor: 'text-brand',
    },
    {
      label: 'Total Applications',
      value: applications.length,
      open: () => showSection('Applicants'),
      icon: FiInbox,
      iconBg: 'bg-tint',
      iconColor: 'text-info',
    },
    {
      label: 'Pending Review',
      value: withStatus('Pending'),
      open: () => showSection('Applicants', { status: 'Pending' }),
      icon: FiClock,
      iconBg: 'bg-warn-tint',
      iconColor: 'text-warn',
    },
    {
      label: 'Shortlisted',
      value: withStatus('Shortlisted'),
      open: () => showSection('Applicants', { status: 'Shortlisted' }),
      icon: FiCheckCircle,
      iconBg: 'bg-ok-tint',
      iconColor: 'text-ok',
    },
  ];

  /** Empty values are left out of the address. */
  const showSection = (label: string, extra: Record<string, string> = {}) => {
    const values = Object.entries({ section: sections[label] ?? '', ...extra });
    setParams(Object.fromEntries(values.filter(([, value]) => value)));
    window.scrollTo(0, 0);
  };

  /** Like showSection, but asks first when an edited vacancy was not saved. */
  const openView = async (label: string) => {
    if (label === activeNav && params.size <= 1) return;
    if (isEditing && JSON.stringify(editing.form) !== JSON.stringify(editing.shown)) {
      const question = 'Leave without saving? Your changes to this vacancy will be lost.';
      if (!(await confirm(t(question), t('Leave')))) return;
    }
    setEditing(null);
    showSection(label);
  };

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

  const handlePublish = () => {
    const vacancy = vacancyFromForm(newForm);
    if (typeof vacancy === 'string') {
      toast.error(t(vacancy));
      return;
    }
    if (!publishVacancy(vacancy)) {
      toast.error(t('Your browser could not save this vacancy. Nothing was published.'));
      return;
    }
    setMyJobs(myVacancies());
    setNewForm(emptyForm());
    deleteDraft();
    showSection('My Vacancies');
    toast.success(t('“{title}” is now live in Find Jobs.', { title: vacancy.title }));
  };

  const handleSaveDraft = () => {
    if (saveDraft(newForm)) toast.success(t('Your draft was saved. You can finish it later.'));
    else toast.error(t('Your browser could not save the draft.'));
  };

  const handleEdit = (job: Vacancy) => {
    showSection('My Vacancies', { edit: job.id });
    const shown = formFromVacancy(job, t);
    setEditing({ id: job.id, form: shown, shown, original: formFromVacancy(job) });
  };

  const handleSaveChanges = () => {
    if (!isEditing) return;
    const vacancy = vacancyFromForm(keepOriginalTexts(editing.form, editing.shown, editing.original));
    if (typeof vacancy === 'string') {
      toast.error(t(vacancy));
      return;
    }
    if (!updateVacancy(editing.id, vacancy)) {
      toast.error(t('Your changes could not be saved. The vacancy is unchanged.'));
      return;
    }
    setMyJobs(myVacancies());
    setEditing(null);
    showSection('My Vacancies');
    toast.success(t('“{title}” was updated.', { title: t(vacancy.title) }));
  };

  const handleDelete = async (job: Vacancy) => {
    const title = t(job.title);
    const question = 'Delete “{title}”? It will also disappear from Find Jobs. This cannot be undone.';
    if (!(await confirm(t(question, { title }), t('Delete')))) return;
    if (!deleteVacancy(job.id)) {
      toast.error(t('Your browser could not delete this vacancy.'));
      return;
    }
    setMyJobs(myVacancies());
    toast.success(t('“{title}” was deleted.', { title }));
  };

  const handleStatusChange = (application: Application, status: ApplicationStatus) => {
    if (setApplicationStatus(application.id, status)) setAllApplicants(allApplications());
    else toast.error(t('Your browser could not save the new status.'));
  };

  const postButton = (
    <button
      type="button"
      onClick={() => openView('Post a Job')}
      className="cursor-pointer inline-flex items-center gap-2 bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold px-4 py-2.5 rounded-lg transition-colors"
    >
      <FiPlus className="text-[16px]" />
      <span>{t("Post a New Vacancy")}</span>
    </button>
  );

  const tableActions = {
    applicants: applicantCounts,
    onShowApplicants: (job: Vacancy) => showSection('Applicants', { job: job.id }),
    onEdit: handleEdit,
    onDelete: handleDelete,
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-page text-body antialiased">
      <Sidebar
        items={navItems}
        active={activeNav}
        onOpen={openView}
        onLogout={handleLogout}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* ================= MAIN EMPLOYER CONTENT ================= */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-9 lg:max-w-[1160px]">
        {showForm ? (
          <VacancyForm
            form={isEditing ? editing.form : newForm}
            onChange={(form) => (isEditing ? setEditing({ ...editing, form }) : setNewForm(form))}
            onSubmit={isEditing ? handleSaveChanges : handlePublish}
            editing={isEditing}
            onCancel={() => openView('My Vacancies')}
            onSaveDraft={handleSaveDraft}
          />
        ) : activeNav === 'My Vacancies' ? (
          <section>
            <SectionHeading
              title={`${t('My Vacancies')} (${myJobs.length})`}
              text={t('Edit or delete your vacancies, or see who applied.')}
            >
              {postButton}
            </SectionHeading>
            <VacancyTable vacancies={myJobs} {...tableActions} />
          </section>
        ) : activeNav === 'Applicants' ? (
          <ApplicantsSection
            applications={applications}
            vacancies={myJobs}
            filter={{ job: params.get('job') ?? '', status: params.get('status') ?? '' }}
            onFilter={(filter) => showSection('Applicants', { ...filter })}
            onStatusChange={handleStatusChange}
          />
        ) : (
          <>
            <SectionHeading
              title={`${t("Welcome back,")} ${name}`}
              text={t("Track your open vacancies, review incoming candidates, and publish new roles.")}
            >
              {postButton}
            </SectionHeading>

            {/* 4 KPI Cards */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {stats.map(({ label, value, open, icon: Icon, iconBg, iconColor }) => (
                <button
                  key={label}
                  type="button"
                  onClick={open}
                  className="text-left cursor-pointer bg-surface border border-line hover:border-line-hover rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 transition-colors"
                >
                  <div>
                    <p className="text-[12px] font-medium text-subtle">{t(label)}</p>
                    <p className="mt-2 text-[24px] font-bold text-heading">
                      {formatNumber(language, value)}
                    </p>
                  </div>
                  <div
                    className={`w-10 h-10 shrink-0 rounded-xl ${iconBg} ${iconColor} flex items-center justify-center`}
                  >
                    <Icon className="text-[18px]" />
                  </div>
                </button>
              ))}
            </section>

            {/* Chart & Recent Applicants Grid */}
            <section className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Application Activity Chart (5 cols) */}
              <div className="lg:col-span-5">
                <ActivityChart applications={applications} />
              </div>

              {/* Recent Applicants Card (7 cols) */}
              <div className="lg:col-span-7 bg-surface border border-line rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[16px] font-bold text-heading">
                    {t("Recent Applicants")}
                  </h2>
                  <button
                    type="button"
                    onClick={() => openView('Applicants')}
                    className="text-[12px] font-semibold text-brand hover:underline cursor-pointer"
                  >
                    {t("View all")}
                  </button>
                </div>

                <div className="divide-y divide-line-soft">
                  {applications.length === 0 && (
                    <p className="py-8 text-center text-[13px] text-muted">
                      {t('Nobody has applied yet. New applicants will show up here.')}
                    </p>
                  )}
                  {applications.slice(0, RECENT_APPLICANTS).map((applicant) => (
                    <div
                      key={applicant.id}
                      className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-full bg-fill text-white text-[12px] font-bold flex items-center justify-center shrink-0">
                          {initialsOf(applicant.name)}
                        </div>
                        <div>
                          <h3 className="text-[14px] font-bold text-heading">
                            {applicant.name}
                          </h3>
                          <p className="text-[12px] text-subtle">
                            {t(applicant.jobTitle)} &middot; {formatDate(language, new Date(applicant.appliedAt))}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 ${statusStyles[applicant.status]}`}
                      >
                        {t(applicant.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Recent Job Listings Table */}
            <section className="mt-8">
              <h2 className="text-[17px] font-bold text-heading mb-3.5">
                {t("Recent Job Listings")}
              </h2>

              <VacancyTable
                vacancies={myJobs.slice(0, RECENT_LISTINGS)}
                {...tableActions}
              />
              {myJobs.length > RECENT_LISTINGS && (
                <button
                  type="button"
                  onClick={() => openView('My Vacancies')}
                  className="mt-3 text-[13px] font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('View all vacancies ({count})', { count: myJobs.length })}
                </button>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}