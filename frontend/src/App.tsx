import { lazy, Suspense } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { UserProvider } from './context/UserContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/layout/Layout';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Each page is its own chunk: the first load only downloads what it shows.
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const AssistantPage = lazy(() => import('./pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const EmailPage = lazy(() => import('./pages/EmailPage').then((m) => ({ default: m.EmailPage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const BillsRefundsPage = lazy(() => import('./pages/BillsRefundsPage').then((m) => ({ default: m.BillsRefundsPage })));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage').then((m) => ({ default: m.ApprovalsPage })));
const ActivityHistoryPage = lazy(() =>
  import('./pages/ActivityHistoryPage').then((m) => ({ default: m.ActivityHistoryPage }))
);
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

// Static hosts (GitHub Pages etc.) cannot rewrite deep links: build with VITE_ROUTER=hash there.
const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter;

const PageFallback = () => (
  <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
    <span className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
    <span className="sr-only">Loading page…</span>
  </div>
);

const page = (element: React.ReactNode) => (
  <ErrorBoundary>
    <Suspense fallback={<PageFallback />}>{element}</Suspense>
  </ErrorBoundary>
);

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <UserProvider>
          <ToastProvider>
            <Router>
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={page(<DashboardPage />)} />
                  <Route path="assistant" element={page(<AssistantPage />)} />
                  <Route path="emails" element={page(<EmailPage />)} />
                  <Route path="calendar" element={page(<CalendarPage />)} />
                  <Route path="bills" element={page(<BillsRefundsPage />)} />
                  <Route path="approvals" element={page(<ApprovalsPage />)} />
                  <Route path="activity" element={page(<ActivityHistoryPage />)} />
                  <Route path="settings" element={page(<SettingsPage />)} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </Router>
          </ToastProvider>
        </UserProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
