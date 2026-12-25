import { seekerApplications, vacancies } from './data.js';
import { readList, writeList } from './storage';

const KEY = 'savedJobs';
const DONE_KEY = 'savedExamplesAdded';

/** Saves five random jobs the first time a job seeker opens the dashboard. */
export const addSavedExamples = () => {
  if (localStorage.getItem(DONE_KEY)) return;
  const saved = readList<string>(KEY);
  const taken = new Set([...saved, ...seekerApplications.map((item) => item.vacancyId)]);
  const examples = vacancies
    .filter((job) => !taken.has(job.id))
    .map((job) => ({ id: job.id, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, 5)
    .map(({ id }) => id);
  if (writeList(KEY, [...saved, ...examples])) localStorage.setItem(DONE_KEY, 'yes');
};
