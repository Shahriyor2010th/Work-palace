import { useState } from 'react';

const KEY = 'savedJobs';

const read = (): string[] => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

/** Saved job ids, kept in the browser so they survive a refresh. */
export function useSavedJobs() {
  const [savedJobs, setSavedJobs] = useState(read);

  const toggleSaved = (id: string) => {
    const next = savedJobs.includes(id)
      ? savedJobs.filter((saved) => saved !== id)
      : [...savedJobs, id];
    setSavedJobs(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage is full or blocked: the job stays saved until the page closes.
    }
  };

  return { savedJobs, toggleSaved };
}
