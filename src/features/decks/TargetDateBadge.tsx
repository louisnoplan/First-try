import { Icon } from '@/components/Icon';
import { daysUntil, formatCountdown } from '@/domain/dates';

export function TargetDateBadge({ targetDate }: { targetDate: string }) {
  const days = daysUntil(targetDate);
  const past = days < 0;
  const urgent = days >= 0 && days <= 7;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
        past
          ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
          : urgent
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
            : 'bg-primary-50 text-primary-700 dark:bg-slate-800 dark:text-primary-400'
      }`}
    >
      <Icon name="calendar" className="size-3.5" />
      Ziel {formatCountdown(days)}
    </span>
  );
}
