import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ConfirmContext, type Confirm } from './ConfirmContext';
import { useSettings } from './SettingsContext';

interface Question {
  question: string;
  action: string;
  answer: (yes: boolean) => void;
}

/** One dialog for the whole site, so its buttons follow the language. */
export default function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useSettings();
  const [open, setOpen] = useState<Question | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const confirm = useCallback<Confirm>(
    (question, action) => new Promise((answer) => setOpen({ question, action, answer })),
    []
  );

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const close = (yes: boolean) => {
    open?.answer(yes);
    setOpen(null);
  };

  return (
    <ConfirmContext value={confirm}>
      {children}
      {open && (
        <dialog
          ref={dialog}
          onCancel={() => close(false)}
          aria-labelledby="confirm-question"
          className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-6 text-body shadow-2xl backdrop:bg-black/50"
        >
          <p id="confirm-question" className="text-[15px] leading-relaxed text-heading">{open.question}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => close(false)}
              className="px-5 py-2.5 rounded-lg border border-line-strong bg-surface hover:bg-hover text-[13px] font-semibold text-heading cursor-pointer"
            >
              {t('Cancel')}
            </button>
            <button
              type="button"
              onClick={() => close(true)}
              className="px-5 py-2.5 rounded-lg bg-[#b91c1c] hover:bg-[#991b1b] text-white text-[13px] font-semibold cursor-pointer"
            >
              {open.action}
            </button>
          </div>
        </dialog>
      )}
    </ConfirmContext>
  );
}
