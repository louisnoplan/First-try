import { createBrowserRouter } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { HomePage } from './features/home/HomePage';
import { ModePage } from './features/home/ModePage';
import { StatsPage } from './features/stats/StatsPage';
import { AssistantPage } from './features/assistant/AssistantPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { EmptyState } from './components/EmptyState';

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'vokabeln', element: <ModePage mode="vocab" /> },
      { path: 'begriffe', element: <ModePage mode="terms" /> },
      { path: 'statistik', element: <StatsPage /> },
      { path: 'assistent', element: <AssistantPage /> },
      { path: 'einstellungen', element: <SettingsPage /> },
      { path: '*', element: <EmptyState icon="home" title="Seite nicht gefunden" /> },
    ],
  },
]);
