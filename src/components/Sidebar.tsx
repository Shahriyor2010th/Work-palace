import type { IconType } from 'react-icons';
import { FiLogOut, FiTrash2 } from 'react-icons/fi';
import { TalentFlowBadgeLogo } from '../pages/BrandAssets';
import { useSettings } from '../settings/SettingsContext';
import SiteControls from './SiteControls';

interface SidebarProps {
  items: { label: string; icon: IconType; badge?: number }[];
  active: string;
  onOpen: (label: string) => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}

/** Stays beside the page on computers; on smaller screens it sits above it. */
export default function Sidebar({ items, active, onOpen, onLogout, onDeleteAccount }: SidebarProps) {
  const { t } = useSettings();
  return (
    <aside className="shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-line lg:w-[240px] lg:h-screen lg:sticky lg:top-0 lg:overflow-y-auto flex flex-col justify-between">
      <div>
        <div className="min-h-[72px] px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-line-soft">
          <TalentFlowBadgeLogo />
          <div className="lg:hidden"><SiteControls /></div>
        </div>

        <nav aria-label={t('Main')} className="p-4 grid grid-cols-2 lg:grid-cols-1 gap-1">
          {items.map(({ label, icon: Icon, badge }) => {
            const isActive = active === label;
            return (
              <button
                key={label}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onOpen(label)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-left text-[13px] font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-tint-strong text-brand'
                    : 'text-muted hover:bg-hover hover:text-heading'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="text-[16px] shrink-0" />
                  <span>{t(label)}</span>
                </span>
                {badge !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-tint text-brand text-[11px] font-bold">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-line-soft grid grid-cols-2 lg:grid-cols-1 gap-1">
        <div className="mb-2 hidden lg:block"><SiteControls /></div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-[13px] font-semibold text-muted hover:text-danger hover:bg-danger-tint transition-colors cursor-pointer"
        >
          <FiLogOut className="text-[16px] shrink-0" />
          <span>{t('Logout')}</span>
        </button>
        <button
          type="button"
          onClick={onDeleteAccount}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-[13px] font-semibold text-danger hover:bg-danger-tint transition-colors cursor-pointer"
        >
          <FiTrash2 className="text-[16px] shrink-0" />
          <span>{t('Delete Account')}</span>
        </button>
      </div>
    </aside>
  );
}
