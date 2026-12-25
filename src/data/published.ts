import { employerVacancies, vacancies, type Vacancy } from './data.js';
import { readList, writeList } from './storage';

// The employer's own vacancies: the starting ones in data.js plus everything
// published from the dashboard. New, edited and deleted vacancies are kept in
// this browser (localStorage), so data.js itself never changes.
const KEY = 'publishedVacancies';
const DELETED_KEY = 'deletedVacancies';
const DAY = 24 * 60 * 60 * 1000;

export type NewVacancy = Omit<Vacancy, 'id' | 'postedDaysAgo'>;
type StoredVacancy = NewVacancy & { id: string; publishedAt: number };

/** Newest first, open and closed. */
export const myVacancies = (): Vacancy[] => {
  const stored = readList<StoredVacancy>(KEY).map(({ publishedAt, ...vacancy }) => ({
    ...vacancy,
    postedDaysAgo: Math.max(0, Math.floor((Date.now() - publishedAt) / DAY)),
  }));
  // An edited starting vacancy is stored under the same id and replaces it.
  const hidden = new Set([...stored.map((item) => item.id), ...readList<string>(DELETED_KEY)]);
  return [...stored, ...employerVacancies.filter((item) => !hidden.has(item.id))].sort(
    (a, b) => a.postedDaysAgo - b.postedDaysAgo
  );
};

/** The employer's date, or 45 days after the job was posted. */
export const deadlineOf = (vacancy: Vacancy) => {
  if (vacancy.deadline) return new Date(`${vacancy.deadline}T23:59:59`);
  const date = new Date();
  date.setDate(date.getDate() + 45 - vacancy.postedDaysAgo);
  date.setHours(23, 59, 59);
  return date;
};

export const statusOf = (vacancy: Vacancy): 'Active' | 'Closing Soon' | 'Closed' => {
  const daysLeft = (deadlineOf(vacancy).getTime() - Date.now()) / DAY;
  if (daysLeft < 0) return 'Closed';
  return daysLeft <= 7 ? 'Closing Soon' : 'Active';
};

/** Every vacancy open for applications, as shown in Find Jobs. */
export const openVacancies = (): Vacancy[] => [
  ...myVacancies().filter((item) => statusOf(item) !== 'Closed'),
  ...vacancies,
];

export const findVacancy = (id: string) =>
  [...myVacancies(), ...vacancies].find((item) => item.id === id);

export const publishVacancy = (vacancy: NewVacancy) =>
  writeList(KEY, [
    {
      ...vacancy,
      id: `published-${crypto.randomUUID?.() ?? Date.now()}`,
      publishedAt: Date.now(),
    },
    ...readList<StoredVacancy>(KEY),
  ]);

/** Changes the text of a vacancy; its id and posting date stay. */
export const updateVacancy = (id: string, changes: NewVacancy) => {
  const stored = readList<StoredVacancy>(KEY);
  const old = stored.find((item) => item.id === id);
  if (old) {
    const { publishedAt } = old;
    return writeList(
      KEY,
      stored.map((item) => (item.id === id ? { ...changes, id, publishedAt } : item))
    );
  }
  const starting = employerVacancies.find((item) => item.id === id);
  if (!starting) return false;
  const publishedAt = Date.now() - starting.postedDaysAgo * DAY;
  return writeList(KEY, [{ ...changes, id, publishedAt }, ...stored]);
};

export const deleteVacancy = (id: string) => {
  const stored = readList<StoredVacancy>(KEY);
  // Starting vacancies live in data.js, so remember that this one is gone.
  const remembered =
    !employerVacancies.some((item) => item.id === id) ||
    writeList(DELETED_KEY, [...new Set([...readList<string>(DELETED_KEY), id])]);
  return remembered && writeList(KEY, stored.filter((item) => item.id !== id));
};

/** "$140,000 – $170,000", "140k-170k" or "$90k" → yearly dollars; null if unclear. */
export const parseSalary = (text: string): [min: number, max: number] | null => {
  const amounts = [...text.matchAll(/(\d[\d,. ]*)\s*(k?)/gi)].map(([, digits, k]) => {
    const thousands = k || /^\d{1,3}(\.\d+)?$/.test(digits.trim());
    return thousands ? Number(digits.replace(/[, ]/g, '')) * 1000 : Number(digits.replace(/[,. ]/g, ''));
  });
  if (amounts.length < 1 || amounts.length > 2 || amounts.some((n) => !(n >= 1000 && n < 10_000_000))) {
    return null;
  }
  return [Math.min(...amounts), Math.max(...amounts)];
};
