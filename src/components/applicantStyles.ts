import type { ApplicationStatus } from '../data/data.js';

export const statusStyles: Record<ApplicationStatus, string> = {
  Pending: 'bg-warn-tint text-warn',
  Shortlisted: 'bg-ok-tint text-ok',
  Interview: 'bg-tint-strong text-brand',
  Rejected: 'bg-danger-tint text-danger',
};

/** "Maya Lin" → "ML" */
export const initialsOf = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('');
