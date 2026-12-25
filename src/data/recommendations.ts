import type { Vacancy } from './data.js';
import { requiredSkills } from './jobs';
import { majors, type Profile } from './profile';
import { openVacancies } from './published';

export interface Recommendation {
  job: Vacancy;
  /** 1 to 100 */
  percent: number;
  /** The skills of the job, the ones the person has first. */
  skills: { name: string; matched: boolean }[];
  fitsMajor: boolean;
  fitsExpertise: boolean;
}

// How much each part counts. Parts missing from the profile are left out,
// except skills: without them no job can be a strong match.
const WEIGHTS = { skills: 60, major: 15, expertise: 15, level: 10 };

/**
 * Compares every open job with the profile. A job is suggested when it asks
 * for at least one of the person's skills or fits their major or expertise.
 */
export const recommendJobs = (profile: Profile): Recommendation[] => {
  const known = new Set(profile.skills.map((skill) => skill.toLowerCase()));
  const majorCategories = Object.hasOwn(majors, profile.major) ? majors[profile.major] : undefined;

  const compare = (job: Vacancy): Recommendation => {
    const skills = requiredSkills(job)
      .map((name) => ({ name, matched: known.has(name.toLowerCase()) }))
      .sort((a, b) => Number(b.matched) - Number(a.matched));
    const matched = skills.filter((skill) => skill.matched).length;
    const fitsMajor = majorCategories?.includes(job.category) ?? false;
    const fitsExpertise = profile.expertise === job.category;

    let score = skills.length ? (WEIGHTS.skills * matched) / skills.length : 0;
    let possible = WEIGHTS.skills;
    const add = (weight: number, filledIn: boolean, fits: boolean) => {
      if (filledIn) possible += weight;
      if (fits) score += weight;
    };
    add(WEIGHTS.major, majorCategories !== undefined, fitsMajor);
    add(WEIGHTS.expertise, profile.expertise !== '', fitsExpertise);
    add(WEIGHTS.level, profile.experienceLevel !== '', profile.experienceLevel === job.experienceLevel);

    return { job, percent: Math.round((100 * score) / possible), skills, fitsMajor, fitsExpertise };
  };

  const liked = (job: Vacancy) => Number(job.workModel === profile.workModel);
  return openVacancies()
    .map(compare)
    .filter(({ skills, fitsMajor, fitsExpertise }) => skills[0]?.matched || fitsMajor || fitsExpertise)
    .sort(
      (a, b) =>
        b.percent - a.percent ||
        liked(b.job) - liked(a.job) ||
        a.job.postedDaysAgo - b.job.postedDaysAgo
    );
};
