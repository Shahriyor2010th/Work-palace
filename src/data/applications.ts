import { currentAccount, type Account } from './account';
import {
  employerApplications,
  seekerApplications,
  type Application,
  type ApplicationStatus,
  type SeekerStatus,
} from './data.js';
import { findVacancy } from './published';
import { readList, writeList } from './storage';

// Applications sent with "Apply Now", kept in this browser (localStorage)
// together with the example ones in data.js.
const KEY = 'applications';
const DAY = 24 * 60 * 60 * 1000;

export const applicationStatuses: ApplicationStatus[] = ['Pending', 'Shortlisted', 'Interview', 'Rejected'];

const isExample = (id: string) => employerApplications.some((item) => item.id === id);

const examples = (): Application[] =>
  employerApplications.map(({ daysAgo, ...item }) => ({ ...item, appliedAt: Date.now() - daysAgo * DAY }));

/** Newest first. An example whose status was changed is stored and replaces the original. */
export const allApplications = (): Application[] => {
  const stored = readList<Application>(KEY);
  const known = new Set(stored.map((item) => item.id));
  return [...stored, ...examples().filter((item) => !known.has(item.id))].sort(
    (a, b) => b.appliedAt - a.appliedAt
  );
};

/** Applications sent from this site, without the examples. */
const sentApplications = () => allApplications().filter((item) => !isExample(item.id));

export const applicationsFrom = (email: string) =>
  sentApplications().filter((item) => item.email.toLowerCase() === email.toLowerCase());

/** What the job seeker sees for each status the employer sets. */
const seekerStatus: Record<ApplicationStatus, SeekerStatus> = {
  Pending: 'Under Review',
  Shortlisted: 'Under Review',
  Interview: 'Interview Scheduled',
  Rejected: 'Not Selected',
};

export interface MyApplication {
  id: string;
  vacancyId: string;
  jobTitle: string;
  company: string;
  appliedAt: number;
  status: SeekerStatus;
}

/** The job seeker's own applications together with the examples in data.js, newest first. */
export const myApplications = (account: Account): MyApplication[] => {
  if (account.role !== 'seeker') return [];
  const sent = applicationsFrom(account.email).map((item) => ({ ...item, status: seekerStatus[item.status] }));
  const known = new Set(sent.map((item) => item.vacancyId));
  const shown = seekerApplications.flatMap(({ vacancyId, daysAgo, status }) => {
    const vacancy = findVacancy(vacancyId);
    if (!vacancy || known.has(vacancyId)) return [];
    return {
      id: `example-${vacancyId}`,
      vacancyId,
      jobTitle: vacancy.title,
      company: vacancy.company,
      appliedAt: Date.now() - daysAgo * DAY,
      status,
    };
  });
  return [...sent, ...shown].sort((a, b) => b.appliedAt - a.appliedAt);
};

export const hasApplied = (vacancyId: string) => {
  const account = currentAccount();
  if (!account) return false;
  return [...applicationsFrom(account.email), ...myApplications(account)].some(
    (item) => item.vacancyId === vacancyId
  );
};

/** Returns false when the browser could not store it. */
export const applyTo = (vacancyId: string, account: Account) => {
  if (hasApplied(vacancyId)) return true;
  const vacancy = findVacancy(vacancyId);
  if (!vacancy) return false;
  return writeList(KEY, [
    {
      id: `application-${crypto.randomUUID?.() ?? Date.now()}`,
      vacancyId,
      jobTitle: vacancy.title,
      company: vacancy.company,
      name: account.name,
      email: account.email,
      appliedAt: Date.now(),
      status: 'Pending',
    } satisfies Application,
    ...readList<Application>(KEY),
  ]);
};

export const setApplicationStatus = (id: string, status: ApplicationStatus) => {
  const application = allApplications().find((item) => item.id === id);
  if (!application) return false;
  const others = readList<Application>(KEY).filter((item) => item.id !== id);
  return writeList(KEY, [{ ...application, status }, ...others]);
};

/** Applications per day for the last 7 days, today last, and the total of the 7 days before. */
export const weeklyActivity = (applications: Application[]) => {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const today = midnight(Date.now());
  const counts = Array<number>(14).fill(0);
  for (const { appliedAt } of applications) {
    const daysAgo = Math.round((today - midnight(appliedAt)) / DAY);
    if (daysAgo >= 0 && daysAgo < 14) counts[daysAgo] += 1;
  }
  return {
    days: counts
      .slice(0, 7)
      .map((count, daysAgo) => ({ count, date: new Date(today - daysAgo * DAY + DAY / 2) }))
      .reverse(),
    weekBefore: counts.slice(7).reduce((sum, count) => sum + count, 0),
  };
};
