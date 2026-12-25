import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { FiFileText, FiTrash2, FiUpload, FiX } from 'react-icons/fi';
import { toast } from 'react-toastify';
import {
  addCertificates,
  deleteCertificate,
  isImage,
  loadCertificates,
  MAX_FILE_MB,
  type Certificate,
} from '../../data/certificates';
import { formatDate } from '../../i18n/translate';
import { useConfirm } from '../../settings/ConfirmContext';
import { useSettings } from '../../settings/SettingsContext';

type ShownCertificate = Certificate & { url: string };

/** The image, or an icon for formats this browser cannot draw. */
function Picture({ certificate, className }: { certificate: ShownCertificate; className: string }) {
  const { t } = useSettings();
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="flex flex-col items-center gap-2 p-6 text-center text-[12px] text-subtle">
      <FiFileText className="text-[30px]" />
      {t('This browser cannot preview this image type.')}
    </span>
  ) : (
    <img src={certificate.url} alt={certificate.name} onError={() => setFailed(true)} className={className} />
  );
}

export default function Certificates() {
  const { language, t } = useSettings();
  const confirm = useConfirm();
  const [certificates, setCertificates] = useState<ShownCertificate[]>([]);
  const [version, setVersion] = useState(0);
  const [opened, setOpened] = useState<ShownCertificate | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    let shown: ShownCertificate[] = [];
    loadCertificates()
      .then((list) => {
        if (!current) return;
        shown = list.map((item) => ({ ...item, url: URL.createObjectURL(item.file) }));
        setCertificates(shown);
      })
      .catch(() => {
        // The browser blocks its database: the list stays empty and adding shows an error.
      });
    return () => {
      current = false;
      shown.forEach(({ url }) => URL.revokeObjectURL(url));
    };
  }, [version]);

  useEffect(() => {
    if (opened) dialog.current?.showModal();
  }, [opened]);

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = ''; // The same file can be chosen again later.
    const images = files.filter(isImage);
    const fitting = images.filter((file) => file.size <= MAX_FILE_MB * 1024 * 1024);
    if (images.length < files.length) toast.error(t('Only image files can be added.'));
    if (fitting.length < images.length) {
      toast.error(t('Images can be up to {size} MB.', { size: MAX_FILE_MB }));
    }
    if (!fitting.length) return;
    try {
      await addCertificates(fitting);
      setVersion((count) => count + 1);
      toast.success(t('Your certificates were added.'));
    } catch {
      toast.error(t('Your browser could not save the file. Please try again.'));
    }
  };

  const handleDelete = async ({ id, name }: ShownCertificate) => {
    if (!(await confirm(t('Delete the certificate “{name}”?', { name }), t('Delete')))) return;
    try {
      await deleteCertificate(id);
      setVersion((count) => count + 1);
    } catch {
      toast.error(t('Your browser could not delete the file. Please try again.'));
    }
  };

  return (
    <section className="mt-6 bg-surface border border-line rounded-2xl p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold text-heading">{t('Certificates')}</h2>
          <p className="mt-1 text-[13px] text-subtle">
            {t('PNG, JPG or any other image type, up to {size} MB each. They are saved right away.', {
              size: MAX_FILE_MB,
            })}
          </p>
        </div>
        <input ref={input} type="file" accept="image/*,.heic,.heif" multiple onChange={handleFiles} hidden />
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-line-strong bg-surface hover:bg-hover text-[13px] font-semibold text-heading cursor-pointer"
        >
          <FiUpload className="text-[15px]" />
          {t('Add certificates')}
        </button>
      </div>

      {certificates.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-line-strong p-8 text-center text-[13px] text-muted">
          {t('No certificates yet.')}
        </p>
      ) : (
        <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {certificates.map((item) => (
            <li key={item.id} className="rounded-xl border border-line overflow-hidden">
              <button
                type="button"
                onClick={() => setOpened(item)}
                aria-label={`${t('View')}: ${item.name}`}
                className="w-full h-40 bg-chip flex items-center justify-center cursor-pointer"
              >
                <Picture certificate={item} className="w-full h-full object-cover" />
              </button>
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p title={item.name} className="truncate text-[13px] font-semibold text-heading">{item.name}</p>
                  <p className="text-[12px] text-subtle">{formatDate(language, new Date(item.addedAt))}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  aria-label={`${t('Delete')}: ${item.name}`}
                  className="w-9 h-9 shrink-0 grid place-items-center rounded-lg text-danger hover:bg-danger-tint cursor-pointer"
                >
                  <FiTrash2 className="text-[16px]" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {opened && (
        <dialog
          ref={dialog}
          onClose={() => setOpened(null)}
          // A click on the dark area around the image closes it.
          onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
          aria-label={opened.name}
          className="m-auto max-w-[min(60rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface text-body shadow-2xl backdrop:bg-black/60"
        >
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between gap-4">
              <p className="min-w-0 truncate text-[14px] font-bold text-heading">{opened.name}</p>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                aria-label={t('Close')}
                className="w-9 h-9 shrink-0 grid place-items-center rounded-lg hover:bg-hover cursor-pointer"
              >
                <FiX className="text-[18px]" />
              </button>
            </div>
            <Picture certificate={opened} className="block mx-auto max-w-full max-h-[75vh] rounded-lg" />
          </div>
        </dialog>
      )}
    </section>
  );
}
