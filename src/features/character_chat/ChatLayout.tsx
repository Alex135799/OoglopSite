import { useEffect, useState, type ReactNode } from 'react';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { ThemeProvider } from '@mui/material/styles';
import { Link } from 'react-router-dom';
import { chatColors, chatThemes, defaultChatMode, type ChatMode } from './theme';
import { ChatIcon, DarkModeIcon, LightModeIcon } from './components/icons';

export interface ChatLayoutProps {
  children: ReactNode;
}

const readMode = (): ChatMode => {
  try {
    return localStorage.getItem('chat-mode') === 'light' ? 'light' : defaultChatMode;
  } catch {
    return defaultChatMode;
  }
};

export const ChatLayout = ({ children }: ChatLayoutProps) => {
  const [mode, setMode] = useState<ChatMode>(readMode);
  const colors = chatColors[mode];
  const theme = chatThemes[mode];

  useEffect(() => {
    try {
      localStorage.setItem('chat-mode', mode);
    } catch {
      // Storage can be unavailable in private browsing; the in-memory mode still works.
    }
  }, [mode]);

  const nextMode = mode === 'dark' ? 'light' : 'dark';
  const modeLabel = nextMode === 'dark' ? 'Switch to dark mode' : 'Switch to light mode';

  return (
    <ThemeProvider theme={theme}>
      <Box
        sx={{
          height: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflow: 'hidden',
          bgcolor: colors.background,
          color: colors.text,
        }}
      >
        <AppBar
          position="static"
          elevation={0}
          sx={{
            bgcolor: 'transparent',
            color: colors.appBarText,
            backgroundImage: colors.appBarGradient,
          }}
        >
          <Toolbar sx={{ minHeight: { xs: 56, sm: 64 }, gap: 1 }}>
            <ChatIcon sx={{ mr: 0.5 }} />
            <Typography variant="h6" component="div" sx={{ fontWeight: 800, flexGrow: 1 }}>
              Character Chat
            </Typography>
            <IconButton
              aria-label={modeLabel}
              title={modeLabel}
              onClick={() => setMode(nextMode)}
              sx={{ color: 'inherit' }}
            >
              {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>
            <Button
              component={Link}
              to="/planner"
              color="inherit"
              size="small"
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              Planner
            </Button>
            <Button component={Link} to="/" color="inherit" size="small">
              Home
            </Button>
          </Toolbar>
        </AppBar>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>{children}</Box>
      </Box>
    </ThemeProvider>
  );
};
