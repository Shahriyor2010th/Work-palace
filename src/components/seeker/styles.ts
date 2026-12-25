import type { SeekerStatus } from '../../data/data.js';

export const primaryButton =
  'inline-block bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold px-5 py-2.5 rounded-lg transition-colors cursor-pointer';

export const field =
  'w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[14px] text-heading placeholder-faint focus:outline-none focus:border-brand';

export const statusStyles: Record<SeekerStatus, string> = {
  'Application Sent': 'bg-chip text-body',
  'Under Review': 'bg-tint-strong text-brand',
  Shortlisted: 'bg-tint text-brand',
  'Test Task': 'bg-warn-tint text-warn',
  'Interview Scheduled': 'bg-ok-tint text-ok',
  'Offer Received': 'bg-fill text-white',
  'Not Selected': 'bg-danger-tint text-danger',
};
