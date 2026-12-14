import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';

export function AssistantPage() {
  return (
    <>
      <PageHeader title="Assistent" />
      <EmptyState
        icon="sparkles"
        title="KI-Assistent"
        text="Hier kannst du bald Vorlesungsfolien hochladen und daraus Karten erstellen lassen."
      />
    </>
  );
}
