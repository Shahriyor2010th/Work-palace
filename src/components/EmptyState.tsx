import type { ReactNode } from 'react';

/** Shown instead of a list that has nothing in it yet. */
export default function EmptyState({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="bg-surface border border-line rounded-2xl p-10 text-center">
      <p className="text-[14px] text-muted">{text}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

