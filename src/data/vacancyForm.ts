import type { EmploymentType, ExperienceLevel, Vacancy, WorkModel } from './data.js';
import { deadlineOf, parseSalary, type NewVacancy } from './published';

/** What is typed in the vacancy form, before it is checked. */
export interface VacancyFormValues {
  title: string;
  company: string;
  category: string;
  location: string;
  workModel: WorkModel;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  salary: string;
  /** YYYY-MM-DD */
  deadline: string;
  skills: string;
  description: string;
  responsibilities: string;
  requirements: string;
  benefits: string;
}

const isoDate = (date: Date) => date.toLocaleDateString('en-CA');

/** YYYY-MM-DD in local time, `days` from today. */
export const dateFromToday = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return isoDate(date);
};

export const emptyForm = (): VacancyFormValues => ({
  title: '',
  company: 'Northstar Cloud',
  category: 'Software Engineering',
  location: '',
  workModel: 'On-site',
  employmentType: 'Full-time',
  experienceLevel: 'Senior / Staff',
  salary: '',
  deadline: dateFromToday(45),
  skills: '',
  description: '',
  responsibilities: '',
  requirements: '',
  benefits: '',
});

const DRAFT_KEY = 'vacancyDraft';

/** The draft saved in this browser, or an empty form. */
export const loadDraft = (): VacancyFormValues => {
  try {
    return { ...emptyForm(), ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') };
  } catch {
    return emptyForm();
  }
};

/** Returns false when the browser could not store it. */
export const saveDraft = (form: VacancyFormValues) => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    return true;
  } catch {
    return false;
  }
};

export const deleteDraft = () => localStorage.removeItem(DRAFT_KEY);

/** `t` puts the site's own example vacancies in the language of the page. */
export const formFromVacancy = (
  vacancy: Vacancy,
  t: (text: string) => string = (text) => text
): VacancyFormValues => ({
  title: t(vacancy.title),
  company: vacancy.company,
  category: vacancy.category,
  location: vacancy.workModel === 'Remote' ? '' : vacancy.location,
  workModel: vacancy.workModel,
  employmentType: vacancy.employmentType,
  experienceLevel: vacancy.experienceLevel,
  salary: [...new Set([vacancy.salaryMin, vacancy.salaryMax])]
    .map((amount) => `$${amount.toLocaleString('en-US')}`)
    .join(' – '),
  deadline: isoDate(deadlineOf(vacancy)),
  skills: vacancy.skills.map((skill) => t(skill)).join(', '),
  description: t(vacancy.description),
  responsibilities: vacancy.responsibilities?.map((line) => t(line)).join('\n') ?? '',
  requirements: vacancy.requirements?.map((line) => t(line)).join('\n') ?? '',
  benefits: vacancy.benefits?.map((line) => t(line)).join('\n') ?? '',
});

/** Fields nobody changed keep their original wording, so they stay translatable. */
export const keepOriginalTexts = (
  form: VacancyFormValues,
  shown: VacancyFormValues,
  original: VacancyFormValues
): VacancyFormValues => {
  const changed = Object.entries(form).filter(
    ([key, value]) => value !== shown[key as keyof VacancyFormValues]
  );
  return { ...original, ...Object.fromEntries(changed) };
};

/** One item per line, without bullets; undefined when nothing was written. */
const toLines = (text: string) => {
  const lines = text
    .split('\n')
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
  return lines.length ? [...new Set(lines)] : undefined;
};

/** The checked vacancy, or a message that says what to fix. */
export const vacancyFromForm = (form: VacancyFormValues): NewVacancy | string => {
  const title = form.title.trim();
  const company = form.company.trim();
  const location = form.location.trim();
  const description = form.description.trim();
  const skills = [...new Set(form.skills.split(',').map((skill) => skill.trim()).filter(Boolean))];
  const remote = form.workModel === 'Remote';
  if (!title || !company || !description || !skills.length || (!remote && !location)) {
    return 'Please fill in the title, company, location, skills and description.';
  }
  const salary = parseSalary(form.salary);
  if (!salary) return 'Please write the yearly salary like $140,000 – $170,000.';

  return {
    title,
    company,
    category: form.category,
    location: remote ? 'United States' : location,
    workModel: form.workModel,
    employmentType: form.employmentType,
    experienceLevel: form.experienceLevel,
    salaryMin: salary[0],
    salaryMax: salary[1],
    description,
    skills,
    responsibilities: toLines(form.responsibilities),
    requirements: toLines(form.requirements),
    benefits: toLines(form.benefits),
    deadline: form.deadline,
  };
};
