import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useMusicAuth } from './AuthProvider';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status } = useMusicAuth();

  if (status === 'loading') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress aria-label="Checking session" />
      </Box>
    );
  }

  if (status === 'unavailable') {
    return (
      <Box sx={{ maxWidth: 720, mx: 'auto', p: 3 }}>
        <Alert severity="warning">
          Cognito is not configured for this build. Set `VITE_COGNITO_USER_POOL_ID`,
          `VITE_COGNITO_CLIENT_ID`, and `VITE_MUSIC_API_URL` before building.
        </Alert>
      </Box>
    );
  }

  if (status !== 'signedIn') {
    return <Navigate to="/music/signin" replace />;
  }

  return <>{children}</>;
}
