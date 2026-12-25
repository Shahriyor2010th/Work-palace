import { requiredSkills } from './jobs';
import { openVacancies } from './published';

/** Every skill that any open job asks for, each one once. */
export const allSkills = (): string[] => {
  const skills = new Map<string, string>();
  for (const skill of openVacancies().flatMap(requiredSkills)) {
    if (!skills.has(skill.toLowerCase())) skills.set(skill.toLowerCase(), skill);
  }
  return [...skills.values()];
};
