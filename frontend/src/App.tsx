import { AppProvider } from './components/AppContext';
import { RouterProvider, useLocation } from './lib/router';
import { ActiveExperimentPage } from './pages/ActiveExperimentPage';
import { ExperimentHistoryPage } from './pages/ExperimentHistoryPage';
import { ExperimentResultsPage } from './pages/ExperimentResultsPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkspacePage } from './pages/WorkspacePage';

function AppRoutes() {
  const { pathname } = useLocation();

  if (pathname === '/settings') {
    return <SettingsPage />;
  }

  if (pathname === '/experiments') {
    return <ExperimentHistoryPage />;
  }

  if (pathname.startsWith('/experiments/active/')) {
    const id = pathname.replace('/experiments/active/', '').split('/')[0];
    return <ActiveExperimentPage mode="running" experimentId={id} />;
  }

  if (pathname.startsWith('/experiments/paused/')) {
    const id = pathname.replace('/experiments/paused/', '').split('/')[0];
    return <ActiveExperimentPage mode="paused" experimentId={id} />;
  }

  if (pathname.startsWith('/experiments/results/')) {
    const id = pathname.replace('/experiments/results/', '').split('/')[0];
    return <ExperimentResultsPage experimentId={id} />;
  }

  return <WorkspacePage />;
}

export default function App() {
  return (
    <RouterProvider>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </RouterProvider>
  );
}
