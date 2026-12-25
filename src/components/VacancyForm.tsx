import type { FormEvent } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import {
  categories,
  type EmploymentType,
  type ExperienceLevel,
  type WorkModel,
} from '../data/data.js';
import { useSettings } from '../settings/SettingsContext';
import { dateFromToday, type VacancyFormValues } from '../data/vacancyForm';

interface VacancyFormProps {
  form: VacancyFormValues;
  onChange: (form: VacancyFormValues) => void;
  onSubmit: () => void;
  /** True when changing an existing vacancy instead of posting a new one. */
  editing: boolean;
  onCancel: () => void;
  onSaveDraft: () => void;
}

export default function VacancyForm({ form, onChange, onSubmit, editing, onCancel, onSaveDraft }: VacancyFormProps) {
  const { t } = useSettings();
  const set = (changes: Partial<VacancyFormValues>) => onChange({ ...form, ...changes });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <section
      id="post-vacancy"
      className="bg-surface border border-line rounded-2xl p-6 md:p-8"
    >
      <h1 className="text-[22px] font-bold text-heading">
        {t(editing ? 'Edit Vacancy' : 'Post a New Vacancy')}
      </h1>
      <p className="text-[13px] text-subtle mt-1">
        {t(
          editing
            ? 'Change the details below. Find Jobs is updated as soon as you save.'
            : 'Complete the role details below to publish directly to the TalentFlow marketplace.'
        )}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        {/* Two-Column Fields Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="vacancy-title" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Job Title")}
            </label>
            <input
              id="vacancy-title"
              type="text"
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              required
              placeholder={t("e.g. Senior Backend Engineer")}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="vacancy-company" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Company Name")}
            </label>
            <input
              id="vacancy-company"
              type="text"
              value={form.company}
              onChange={(e) => set({ company: e.target.value })}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[13px] text-heading focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="vacancy-category" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Job Category")}
            </label>
            <div className="relative">
              <select
                id="vacancy-category"
                value={form.category}
                onChange={(e) => set({ category: e.target.value })}
                className="w-full appearance-none bg-surface px-3.5 py-2.5 pr-9 rounded-lg border border-line-strong text-[13px] text-heading focus:outline-none focus:border-brand"
              >
                {categories.map((category) => (
                  <option key={category} value={category}>{t(category)}</option>
                ))}
              </select>
              <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />
            </div>
          </div>

          <div>
            <label htmlFor="vacancy-work-model" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Work Model")}
            </label>
            <div className="relative">
              <select
                id="vacancy-work-model"
                value={form.workModel}
                onChange={(e) => set({ workModel: e.target.value as WorkModel })}
                className="w-full appearance-none bg-surface px-3.5 py-2.5 pr-9 rounded-lg border border-line-strong text-[13px] text-heading focus:outline-none focus:border-brand"
              >
                <option value="On-site">{t("On-site")}</option>
                <option value="Hybrid">{t("Hybrid")}</option>
                <option value="Remote">{t("Remote")}</option>
              </select>
              <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />
            </div>
          </div>

          <div>
            <label htmlFor="vacancy-location" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Job Location")}
            </label>
            <input
              id="vacancy-location"
              type="text"
              value={form.workModel === 'Remote' ? '' : form.location}
              onChange={(e) => set({ location: e.target.value })}
              disabled={form.workModel === 'Remote'}
              required
              placeholder={t(form.workModel === 'Remote' ? 'Remote (US)' : 'San Francisco, CA')}
              className="disabled:bg-hover w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="vacancy-employment-type" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Employment Type")}
            </label>
            <div className="relative">
              <select
                id="vacancy-employment-type"
                value={form.employmentType}
                onChange={(e) => set({ employmentType: e.target.value as EmploymentType })}
                className="w-full appearance-none bg-surface px-3.5 py-2.5 pr-9 rounded-lg border border-line-strong text-[13px] text-heading focus:outline-none focus:border-brand"
              >
                <option value="Full-time">{t("Full-time")}</option>
                <option value="Part-time">{t("Part-time")}</option>
                <option value="Contract">{t("Contract")}</option>
                <option value="Internship">{t("Internship")}</option>
              </select>
              <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />
            </div>
          </div>

          <div>
            <label htmlFor="vacancy-salary" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Salary Range")}
            </label>
            <input
              id="vacancy-salary"
              type="text"
              value={form.salary}
              onChange={(e) => set({ salary: e.target.value })}
              required
              placeholder="$140,000 – $170,000"
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="vacancy-level" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Experience Level")}
            </label>
            <div className="relative">
              <select
                id="vacancy-level"
                value={form.experienceLevel}
                onChange={(e) => set({ experienceLevel: e.target.value as ExperienceLevel })}
                className="w-full appearance-none bg-surface px-3.5 py-2.5 pr-9 rounded-lg border border-line-strong text-[13px] text-heading focus:outline-none focus:border-brand"
              >
                <option value="Senior / Staff">{t("Senior")}</option>
                <option value="Mid-Level">{t("Mid-Level")}</option>
                <option value="Entry / Junior">{t("Entry / Junior")}</option>
              </select>
              <FiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none" />
            </div>
          </div>

          <div>
            <label htmlFor="vacancy-deadline" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Application Deadline")}
            </label>
            <input
              id="vacancy-deadline"
              type="date"
              value={form.deadline}
              min={dateFromToday(0)}
              required
              onChange={(e) => set({ deadline: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[13px] text-heading focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Required Skills */}
        <div>
          <label htmlFor="vacancy-skills" className="block text-[12px] font-semibold text-body mb-1.5">
            {t("Required Skills (comma separated)")}
          </label>
          <input
            id="vacancy-skills"
            type="text"
            value={form.skills}
            onChange={(e) => set({ skills: e.target.value })}
            required
            placeholder={t("React, TypeScript, Tailwind CSS, GraphQL")}
            className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
          />
        </div>

        {/* Job Description */}
        <div>
          <label htmlFor="vacancy-description" className="block text-[12px] font-semibold text-body mb-1.5">
            {t("Job Description")}
          </label>
          <textarea
            id="vacancy-description"
            rows={4}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            required
            placeholder={t("Describe the team, mission, and day-to-day impact of this role...")}
            className="w-full p-3 rounded-xl border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand resize-y"
          />
        </div>

        {/* 3-Column Textareas */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="vacancy-responsibilities" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Responsibilities")}
            </label>
            <textarea
              id="vacancy-responsibilities"
              rows={3}
              value={form.responsibilities}
              onChange={(e) => set({ responsibilities: e.target.value })}
              placeholder={t("List key responsibilities, one per line...")}
              className="w-full p-3 rounded-xl border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="vacancy-requirements" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Requirements")}
            </label>
            <textarea
              id="vacancy-requirements"
              rows={3}
              value={form.requirements}
              onChange={(e) => set({ requirements: e.target.value })}
              placeholder={t("List must-have qualifications, one per line...")}
              className="w-full p-3 rounded-xl border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label htmlFor="vacancy-benefits" className="block text-[12px] font-semibold text-body mb-1.5">
              {t("Benefits")}
            </label>
            <textarea
              id="vacancy-benefits"
              rows={3}
              value={form.benefits}
              onChange={(e) => set({ benefits: e.target.value })}
              placeholder={t("Healthcare, equity, stipends, one per line...")}
              className="w-full p-3 rounded-xl border border-line-strong text-[13px] text-heading placeholder-faint focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Form Footer Buttons */}
        <div className="pt-4 border-t border-line-soft flex flex-wrap items-center justify-end gap-3">
          {editing ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-lg border border-line-strong bg-surface hover:bg-hover text-[13px] font-semibold text-heading cursor-pointer"
            >
              {t("Cancel")}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSaveDraft}
              className="px-5 py-2.5 rounded-lg border border-line-strong bg-surface hover:bg-hover text-[13px] font-semibold text-heading cursor-pointer"
            >
              {t("Save Draft")}
            </button>
          )}
          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg bg-fill hover:bg-fill-hover text-white text-[13px] font-semibold transition-colors cursor-pointer"
          >
            {t(editing ? 'Save Changes' : 'Publish Vacancy')}
          </button>
        </div>
      </form>
    </section>
  );
}
