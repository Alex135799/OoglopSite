import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useMusicAuth } from './auth/AuthProvider';
import { isMusicApiConfigured } from './config';
import Alert from '@mui/material/Alert';

export function MusicLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { email, signOut } = useMusicAuth();
  const tab = location.pathname.startsWith('/music/stats') ? 1 : 0;

  return (
    <Box sx={{ bgcolor: 'background.default', minHeight: '100vh' }}>
      <AppBar position="sticky" color="default" elevation={1}>
        <Toolbar sx={{ gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Music Practice
          </Typography>
          <Tabs value={tab} onChange={(_, value) => navigate(value === 0 ? '/music' : '/music/stats')}>
            <Tab label="Library" />
            <Tab label="Stats" />
          </Tabs>
          <Box sx={{ flex: 1 }} />
          {email && (
            <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
              {email}
            </Typography>
          )}
          <Button onClick={() => void signOut()}>Sign out</Button>
        </Toolbar>
      </AppBar>
      {!isMusicApiConfigured && (
        <Container maxWidth="xl" sx={{ pt: 2 }}>
          <Alert severity="warning">
            The music API URL is not configured. Set `VITE_MUSIC_API_URL` to use the library.
          </Alert>
        </Container>
      )}
      <Outlet />
    </Box>
  );
}
