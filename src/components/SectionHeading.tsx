import type { ReactNode } from 'react';

interface SectionHeadingProps {
  title: string;
  text: string;
  /** A button on the right, if any. */
  children?: ReactNode;
}

export default function SectionHeading({ title, text, children }: SectionHeadingProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-bold text-heading">{title}</h1>
        <p className="mt-1 text-[13px] text-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}
