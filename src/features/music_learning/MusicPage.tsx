import { Navigate, Route, Routes } from 'react-router-dom';
import { MusicAuthProvider } from './auth/AuthProvider';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { SignInPage } from './auth/SignInPage';
import { MusicApiProvider } from './api/ApiProvider';
import { MusicLayout } from './MusicLayout';
import { DashboardPage } from './pages/DashboardPage';
import { SongPage } from './pages/SongPage';
import { PracticePage } from './pages/PracticePage';
import { PerformancePage } from './pages/PerformancePage';
import { StatsPage } from './pages/StatsPage';

export function MusicPage() {
  return (
    <MusicAuthProvider>
      <MusicApiProvider>
        <Routes>
          <Route path="signin" element={<SignInPage />} />
          <Route
            element={
              <ProtectedRoute>
                <MusicLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="songs/:songId" element={<SongPage />} />
            <Route path="songs/:songId/practice" element={<PracticePage />} />
            <Route path="performances/:performanceId" element={<PerformancePage />} />
            <Route path="stats" element={<StatsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/music" replace />} />
        </Routes>
      </MusicApiProvider>
    </MusicAuthProvider>
  );
}
