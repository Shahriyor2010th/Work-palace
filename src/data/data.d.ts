// Types for data.js
export type WorkModel = 'Remote' | 'Hybrid' | 'On-site';
export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
export type ExperienceLevel = 'Entry / Junior' | 'Mid-Level' | 'Senior / Staff';

export interface Vacancy {
  id: string;
  title: string;
  company: string;
  category: string;
  location: string;
  workModel: WorkModel;
  employmentType: EmploymentType;
  experienceLevel: ExperienceLevel;
  salaryMin: number;
  salaryMax: number;
  postedDaysAgo: number;
  featured?: boolean;
  description: string;
  skills: string[];
  // Only on the employer's own vacancies:
  responsibilities?: string[];
  requirements?: string[];
  benefits?: string[];
  /** YYYY-MM-DD */
  deadline?: string;
}

export interface Company {
  industry: string;
  headquarters: string;
  employees: number;
  about: string;
}

export const categories: string[];
export const companies: Record<string, Company>;
export const vacancies: Vacancy[];
export const employerVacancies: Vacancy[];

export type ApplicationStatus = 'Pending' | 'Shortlisted' | 'Interview' | 'Rejected';

export interface Application {
  id: string;
  vacancyId: string;
  /** Title and company at the time of applying, in case the vacancy is deleted. */
  jobTitle: string;
  company: string;
  name: string;
  email: string;
  /** Milliseconds, as given by Date.now() */
  appliedAt: number;
  status: ApplicationStatus;
}

/** What a job seeker sees next to an application. */
export type SeekerStatus =
  | 'Application Sent'
  | 'Under Review'
  | 'Shortlisted'
  | 'Test Task'
  | 'Interview Scheduled'
  | 'Offer Received'
  | 'Not Selected';

export const seekerApplications: { vacancyId: string; daysAgo: number; status: SeekerStatus }[];

export const employerApplications: (Omit<Application, 'appliedAt'> & { daysAgo: number })[];
