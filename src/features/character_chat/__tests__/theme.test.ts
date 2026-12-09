import { describe, expect, it } from 'vitest';
import { chatColors, createChatTheme, defaultChatMode } from '../theme';

describe('chat theme', () => {
  it('defaults to the pastel-purple dark palette', () => {
    expect(defaultChatMode).toBe('dark');
    const theme = createChatTheme('dark');
    expect(theme.palette.mode).toBe('dark');
    expect(theme.palette.primary.main).toBe(chatColors.dark.primary);
    expect(theme.palette.secondary.main).toBe(chatColors.dark.secondary);
    expect(theme.palette.background.default).toBe(chatColors.dark.background);
    expect(theme.palette.text.primary).toBe(chatColors.dark.text);
  });

  it('builds a light theme in the same purple family', () => {
    const theme = createChatTheme('light');
    expect(theme.palette.mode).toBe('light');
    expect(theme.palette.primary.main).toBe(chatColors.light.primary);
    expect(theme.palette.secondary.main).toBe(chatColors.light.secondary);
    expect(theme.palette.background.paper).toBe(chatColors.light.surface);
  });
});
