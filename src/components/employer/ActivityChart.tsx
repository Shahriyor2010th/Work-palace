import { weeklyActivity } from '../../data/applications';
import type { Application } from '../../data/data.js';
import { formatDate } from '../../i18n/translate';
import { useSettings } from '../../settings/SettingsContext';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BAR_HEIGHT = 120;

/** Applications received on each of the last 7 days. */
export default function ActivityChart({ applications }: { applications: Application[] }) {
  const { language, t } = useSettings();
  const { days, weekBefore } = weeklyActivity(applications);
  const total = days.reduce((sum, { count }) => sum + count, 0);
  const most = Math.max(1, ...days.map(({ count }) => count));
  const change = weekBefore ? Math.round((100 * (total - weekBefore)) / weekBefore) : null;

  return (
    <div className="h-full bg-surface border border-line rounded-2xl p-6 flex flex-col justify-between">
      <div>
        <h2 className="text-[16px] font-bold text-heading">{t('Application Activity')}</h2>
        <p className="text-[12px] text-subtle mt-0.5">
          {t('Last 7 days: {count}', { count: total })}
          {change !== null && (
            <span className={`font-bold ${change < 0 ? 'text-danger' : 'text-ok'}`}>
              {' '}&middot; {t('{change}% vs the week before', { change: change > 0 ? `+${change}` : change })}
            </span>
          )}
        </p>
      </div>

      <ul className="mt-6 grid grid-cols-7 gap-2.5 items-end">
        {days.map(({ count, date }) => (
          <li key={date.getTime()} title={formatDate(language, date)} className="flex flex-col items-center gap-2">
            <span className="text-[12px] font-bold text-heading">{count}</span>
            <span
              aria-hidden
              className={`w-full rounded-t-lg ${count ? 'bg-chart-4' : 'bg-chart-1'}`}
              style={{ height: Math.max(4, (BAR_HEIGHT * count) / most) }}
            />
            <span className="text-[11px] font-medium text-subtle">{t(WEEKDAYS[date.getDay()])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
