import type { FormEvent, ReactNode } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import { categories } from '../../data/data.js';
import { majors, type Profile } from '../../data/profile';
import { useSettings } from '../../settings/SettingsContext';
import SkillsPicker from '../SkillsPicker';
import Certificates from './Certificates';
import SectionHeading from '../SectionHeading';
import { field, primaryButton } from './styles';

/** The profile together with the name and email of the account. */
export type ProfileForm = Profile & { name: string; email: string };

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${wide ? 'md:col-span-2' : ''}`}>
      <span className="block text-[13px] font-semibold text-body mb-1.5">{label}</span>
      {children}
    </label>
  );
}

interface ChoiceProps {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

function Choice({ label, value, options, onChange }: ChoiceProps) {
  const { t } = useSettings();
  return (
    <Field label={label}>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${field} appearance-none bg-surface pr-9`}
        >
          <option value="">{t('Not chosen')}</option>
          {options.map((option) => <option key={option} value={option}>{t(option)}</option>)}
        </select>
        <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />
      </span>
    </Field>
  );
}

interface ProfileSectionProps {
  form: ProfileForm;
  onChange: (form: ProfileForm) => void;
  onSave: () => void;
  /** True when something was changed but not saved yet. */
  unsaved: boolean;
}

export default function ProfileSection({ form, onChange, onSave, unsaved }: ProfileSectionProps) {
  const { t } = useSettings();
  const set = (changes: Partial<ProfileForm>) => onChange({ ...form, ...changes });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave();
  };

  return (
    <section>
      <SectionHeading
        title={t('My Profile')}
        text={t('Your skills, major and expertise decide which jobs we recommend to you.')}
      />

      <form onSubmit={handleSubmit} className="bg-surface border border-line rounded-2xl p-6 md:p-8">
        <h2 className="text-[17px] font-bold text-heading">{t('Personal details')}</h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={t('Full Name')}>
            <input type="text" required autoComplete="name" value={form.name}
              onChange={(e) => set({ name: e.target.value })} className={field} />
          </Field>
          <Field label={t('Email Address')}>
            <input type="email" required autoComplete="email" value={form.email}
              onChange={(e) => set({ email: e.target.value })} className={field} />
          </Field>
          <Field label={t('Phone number')}>
            <input type="tel" autoComplete="tel" pattern="[+\(\)\d\s.\-]{7,20}" value={form.phone}
              onChange={(e) => set({ phone: e.target.value })} placeholder="+998 90 123 45 67" className={field} />
          </Field>
          <Field label={t('Address')}>
            <input type="text" autoComplete="street-address" value={form.address}
              onChange={(e) => set({ address: e.target.value })}
              placeholder={t('City, street, house')} className={field} />
          </Field>
          <Field label={t('About me')} wide>
            <textarea rows={4} value={form.about} onChange={(e) => set({ about: e.target.value })}
              placeholder={t('A few sentences about your experience and what you are looking for')}
              className={`${field} resize-y`} />
          </Field>
        </div>

        <h2 className="mt-8 pt-7 border-t border-line-soft text-[17px] font-bold text-heading">
          {t('Studies and work')}
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Choice label={t('Major')} value={form.major} options={[...Object.keys(majors), 'Other']}
            onChange={(major) => set({ major })} />
          {form.major === 'Other' && (
            <Field label={t('Name of your major')}>
              <input type="text" value={form.otherMajor}
                onChange={(e) => set({ otherMajor: e.target.value })} className={field} />
            </Field>
          )}
          <Field label={t('University')}>
            <input type="text" value={form.university}
              onChange={(e) => set({ university: e.target.value })} className={field} />
          </Field>
          <Choice label={t('Area of expertise')} value={form.expertise} options={categories}
            onChange={(expertise) => set({ expertise })} />
          <Choice label={t('Experience Level')} value={form.experienceLevel}
            options={['Entry / Junior', 'Mid-Level', 'Senior / Staff']}
            onChange={(level) => set({ experienceLevel: level as Profile['experienceLevel'] })} />
          <Choice label={t('Preferred work model')} value={form.workModel}
            options={['Remote', 'Hybrid', 'On-site']}
            onChange={(model) => set({ workModel: model as Profile['workModel'] })} />
          <Field label={t('Preferred yearly salary')}>
            <input type="text" value={form.salary} onChange={(e) => set({ salary: e.target.value })}
              placeholder="$90,000 – $120,000" className={field} />
          </Field>
          <Field label={t('Portfolio link')}>
            <input type="url" value={form.portfolio} onChange={(e) => set({ portfolio: e.target.value })}
              placeholder="https://" className={field} />
          </Field>
          <Field label={t('LinkedIn link')}>
            <input type="url" value={form.linkedin} onChange={(e) => set({ linkedin: e.target.value })}
              placeholder="https://" className={field} />
          </Field>
        </div>

        <div className="mt-8 pt-7 border-t border-line-soft">
          <SkillsPicker label={t('Skills and expertise')} value={form.skills}
            onChange={(skills) => set({ skills })} />
        </div>

        <div className="mt-8 pt-5 border-t border-line-soft flex flex-wrap items-center justify-end gap-4">
          {unsaved && <p className="text-[13px] text-muted">{t('You have unsaved changes.')}</p>}
          <button type="submit" className={primaryButton}>{t('Save Changes')}</button>
        </div>
      </form>

      <Certificates />
    </section>
  );
}
