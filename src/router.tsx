import { createBrowserRouter, Navigate } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { HomePage } from './features/home/HomePage';
import { DeckListPage, LanguageDeckListPage } from './features/decks/DeckListPage';
import { LanguagesPage } from './features/languages/LanguagesPage';
import { LanguagePage } from './features/languages/LanguagePage';
import { DeckPage } from './features/decks/DeckPage';
import { StatsPage } from './features/stats/StatsPage';
import { AssistantPage } from './features/assistant/AssistantPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { EmptyState } from './components/EmptyState';
import { StudyPage } from './features/study/StudyPage';
import { BrowsePage } from './features/study/BrowsePage';
import { RouteError } from './components/RouteError';
import { PrivacyPage } from './features/settings/PrivacyPage';
import { RootLayout } from './components/RootLayout';

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      // Lernrunde im Vollbild, ohne Navigationsleiste
      { path: 'lernen', element: <StudyPage />, errorElement: <RouteError /> },
      { path: 'durchblaettern', element: <BrowsePage />, errorElement: <RouteError /> },
      {
        element: <AppLayout />,
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'sprachen', element: <LanguagesPage /> },
          { path: 'sprachen/:sprache', element: <LanguagePage /> },
          { path: 'sprachen/:sprache/vokabeln', element: <LanguageDeckListPage mode="vocab" /> },
          { path: 'sprachen/:sprache/grammatik', element: <LanguageDeckListPage mode="grammar" /> },
          // frühere Adresse
          { path: 'vokabeln', element: <Navigate to="/sprachen" replace /> },
          { path: 'begriffe', element: <DeckListPage mode="terms" /> },
          { path: 'stapel/:deckId', element: <DeckPage /> },
          { path: 'statistik', element: <StatsPage /> },
          { path: 'assistent', element: <AssistantPage /> },
          { path: 'einstellungen', element: <SettingsPage /> },
          { path: 'datenschutz', element: <PrivacyPage /> },
          { path: '*', element: <EmptyState icon="home" title="Seite nicht gefunden" level={1} /> },
        ],
      },
    ],
  },
]);
