import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from './router';
import { ToastProvider } from './components/Toast';
import { OutboxSync } from './components/OutboxSync';
import { ReminderSync } from './components/ReminderSync';
import { requestPersistentStorage } from './data/db';
import { applyTheme, getThemePreference } from './lib/theme';
import './index.css';

applyTheme(getThemePreference());
void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <OutboxSync />
      <ReminderSync />
      <RouterProvider router={router} />
    </ToastProvider>
  </StrictMode>,
);
