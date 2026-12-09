import { alpha, createTheme, useTheme, type Theme } from '@mui/material/styles';
import { appTheme } from '../../theme';

export type ChatMode = 'light' | 'dark';

export interface ChatModeColors {
  background: string;
  appBarGradient: string;
  appBarText: string;
  conversationBackground: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  primaryContrast: string;
  secondary: string;
  secondaryContrast: string;
  info: string;
  warning: string;
  warningContrast: string;
  success: string;
  successContrast: string;
  error: string;
  errorContrast: string;
  shadowSoft: string;
  shadowStrong: string;
}

export const chatColors = {
  light: {
    background: '#f7f3ff',
    appBarGradient: 'linear-gradient(120deg, #6d4aff 0%, #9b7bff 52%, #f2a7d8 100%)',
    appBarText: '#ffffff',
    conversationBackground:
      'radial-gradient(circle at 18% 0%, rgba(199, 184, 255, 0.45), transparent 38%), radial-gradient(circle at 88% 100%, rgba(255, 184, 225, 0.35), transparent 34%), #f7f3ff',
    surface: '#ffffff',
    surfaceMuted: '#f1ecff',
    text: '#251b3d',
    textMuted: '#6f628a',
    border: '#e4daf7',
    primary: '#7c5cff',
    primaryContrast: '#ffffff',
    secondary: '#f2a7d8',
    secondaryContrast: '#3a1e34',
    info: '#8b6cf6',
    warning: '#f2a65a',
    warningContrast: '#3a2410',
    success: '#6fcf97',
    successContrast: '#0f2a20',
    error: '#e05c7b',
    errorContrast: '#ffffff',
    shadowSoft: 'rgb(60 30 100 / 8%)',
    shadowStrong: 'rgb(60 30 100 / 16%)',
  } satisfies ChatModeColors,
  dark: {
    background: '#151020',
    appBarGradient: 'linear-gradient(120deg, #1a1229 0%, #2b1e46 52%, #4a2f63 100%)',
    appBarText: '#f7f1ff',
    conversationBackground:
      'radial-gradient(circle at 18% 0%, rgba(185, 164, 255, 0.18), transparent 38%), radial-gradient(circle at 88% 100%, rgba(255, 184, 225, 0.12), transparent 34%), #151020',
    surface: '#211a33',
    surfaceMuted: '#2a2142',
    text: '#f5efff',
    textMuted: '#b9aad9',
    border: '#3a2e57',
    primary: '#c7b8ff',
    primaryContrast: '#1b1329',
    secondary: '#ffb8e1',
    secondaryContrast: '#2a1220',
    info: '#b8d8ff',
    warning: '#ffe3a3',
    warningContrast: '#2a2010',
    success: '#a8e6d4',
    successContrast: '#0f2a20',
    error: '#ff9fb2',
    errorContrast: '#2a1018',
    shadowSoft: 'rgb(0 0 0 / 30%)',
    shadowStrong: 'rgb(0 0 0 / 50%)',
  } satisfies ChatModeColors,
} as const;

export const defaultChatMode: ChatMode = 'dark';

export const createChatTheme = (mode: ChatMode): Theme => {
  const colors = chatColors[mode];
  return createTheme(appTheme, {
    palette: {
      mode,
      primary: { main: colors.primary, contrastText: colors.primaryContrast },
      secondary: { main: colors.secondary, contrastText: colors.secondaryContrast },
      info: { main: colors.info },
      warning: { main: colors.warning, contrastText: colors.warningContrast },
      success: { main: colors.success, contrastText: colors.successContrast },
      error: { main: colors.error, contrastText: colors.errorContrast },
      background: { default: colors.background, paper: colors.surface },
      divider: colors.border,
      text: { primary: colors.text, secondary: colors.textMuted },
    },
    components: {
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: 'none' },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            border: `1px solid ${colors.border}`,
            boxShadow: `0 1px 2px ${colors.shadowSoft}`,
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            '&:hover': { backgroundColor: alpha(colors.primary, 0.08) },
            '&.Mui-selected': { backgroundColor: alpha(colors.primary, 0.14) },
            '&.Mui-selected:hover': { backgroundColor: alpha(colors.primary, 0.2) },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 500 },
        },
      },
    },
  });
};

export const chatThemes: Record<ChatMode, Theme> = {
  light: createChatTheme('light'),
  dark: createChatTheme('dark'),
};

export const useChatColors = (): ChatModeColors => {
  const theme = useTheme();
  return chatColors[theme.palette.mode === 'dark' ? 'dark' : 'light'];
};
