import type { ExperienceLevel, WorkModel } from './data.js';

// The job seeker's profile, kept in this browser (localStorage). The name and
// email belong to the account itself: see account.ts.
const KEY = 'profile';

export interface Profile {
  phone: string;
  address: string;
  about: string;
  /** One of `majors`, 'Other' or empty. */
  major: string;
  /** Written by hand when the major is 'Other'. */
  otherMajor: string;
  university: string;
  /** One of the job categories, or empty. */
  expertise: string;
  experienceLevel: ExperienceLevel | '';
  workModel: WorkModel | '';
  salary: string;
  portfolio: string;
  linkedin: string;
  skills: string[];
}

const emptyProfile: Profile = {
  phone: '',
  address: '',
  about: '',
  major: '',
  otherMajor: '',
  university: '',
  expertise: '',
  experienceLevel: '',
  workModel: '',
  salary: '',
  portfolio: '',
  linkedin: '',
  skills: [],
};

/** Each major and the job categories it prepares for. */
export const majors: Record<string, string[]> = {
  'Computer Science': ['Software Engineering', 'Data & AI', 'Cloud & Security'],
  'Software Engineering': ['Software Engineering'],
  'Information Technology': ['Software Engineering', 'Cloud & Security'],
  Cybersecurity: ['Cloud & Security'],
  'Data Science': ['Data & AI'],
  'Artificial Intelligence': ['Data & AI'],
  Mathematics: ['Data & AI', 'Finance & Operations'],
  Statistics: ['Data & AI'],
  'Electrical Engineering': ['Software Engineering', 'Cloud & Security'],
  'Graphic Design': ['Product Design'],
  'Industrial Design': ['Product Design'],
  'Human-Computer Interaction': ['Product Design', 'Product Management'],
  Psychology: ['Product Design', 'Customer Success'],
  'Business Administration': ['Product Management', 'Finance & Operations', 'Customer Success'],
  Economics: ['Finance & Operations', 'Data & AI'],
  Finance: ['Finance & Operations'],
  Accounting: ['Finance & Operations'],
  Marketing: ['Growth & Marketing'],
  Journalism: ['Growth & Marketing'],
  Linguistics: ['Growth & Marketing', 'Customer Success'],
  'International Relations': ['Customer Success', 'Growth & Marketing'],
  Law: ['Finance & Operations', 'Cloud & Security'],
  Logistics: ['Finance & Operations'],
  Education: ['Customer Success'],
};

export const loadProfile = (): Profile => {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const skills = Array.isArray(stored?.skills)
      ? stored.skills.filter((skill: unknown) => typeof skill === 'string')
      : [];
    return { ...emptyProfile, ...stored, skills };
  } catch {
    return emptyProfile;
  }
};

/** Returns false when the browser could not store it. */
export const saveProfile = (profile: Profile) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
};
