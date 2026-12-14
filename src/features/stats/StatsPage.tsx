import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';

export function StatsPage() {
  return (
    <>
      <PageHeader title="Statistik" />
      <EmptyState icon="chart" title="Noch keine Daten" text="Sobald du lernst, siehst du hier Streak, Verlauf und Fortschritt." />
    </>
  );
}
