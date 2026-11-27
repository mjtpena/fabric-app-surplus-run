import { Navigate, Route, Routes } from 'react-router-dom';

import { AppShell } from '@x10/shared/runtime';

import { AboutPage } from './pages/AboutPage';
import { CharitiesPage } from './pages/CharitiesPage';
import { DriverPage } from './pages/DriverPage';
import { HomePage } from './pages/HomePage';
import { MatchingPage } from './pages/MatchingPage';
import { PostSurplusPage } from './pages/PostSurplusPage';
import { ReceiptsPage } from './pages/ReceiptsPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<AppShell immersive><HomePage /></AppShell>} />
      <Route path="/post" element={<AppShell><PostSurplusPage /></AppShell>} />
      <Route path="/matching" element={<AppShell><MatchingPage /></AppShell>} />
      <Route path="/driver" element={<AppShell><DriverPage /></AppShell>} />
      <Route path="/charities" element={<AppShell><CharitiesPage /></AppShell>} />
      <Route path="/receipts" element={<AppShell><ReceiptsPage /></AppShell>} />
      <Route path="/about" element={<AppShell><AboutPage /></AppShell>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
