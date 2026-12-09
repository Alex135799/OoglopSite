import type { KeyboardEvent } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useChatColors } from '../theme';
import { SendIcon, StopIcon } from './icons';

export interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  disabled: boolean;
  placeholder?: string;
}

const coarsePointer = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches;

export const Composer = ({
  value,
  onChange,
  onSend,
  onStop,
  busy,
  disabled,
  placeholder = 'Write a message…',
}: ComposerProps) => {
  const colors = useChatColors();
  const canSend = !disabled && !busy && value.trim().length > 0;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    const forceSend = event.ctrlKey || event.metaKey;
    if (coarsePointer() && !forceSend) return;
    event.preventDefault();
    if (canSend) onSend();
  };

  return (
    <Paper
      square
      elevation={0}
      sx={{
        borderTop: 1,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        px: { xs: 1, sm: 2 },
        pt: 1,
        pb: 'max(8px, env(safe-area-inset-bottom))',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
        <TextField
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          multiline
          maxRows={6}
          size="small"
          fullWidth
          enterKeyHint="send"
          slotProps={{
            htmlInput: { 'aria-label': 'Message' },
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              borderRadius: 3,
              bgcolor: colors.surfaceMuted,
              '& fieldset': { borderColor: colors.border },
            },
          }}
        />
        {busy ? (
          <IconButton
            color="error"
            aria-label="Stop generating"
            onClick={onStop}
            sx={{ mb: 0.25 }}
          >
            <StopIcon />
          </IconButton>
        ) : (
          <IconButton
            color="primary"
            aria-label="Send message"
            onClick={onSend}
            disabled={!canSend}
            sx={{ mb: 0.25 }}
          >
            <SendIcon />
          </IconButton>
        )}
      </Box>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: { xs: 'none', sm: 'block' }, mt: 0.4, ml: 0.5 }}
      >
        Enter sends · Shift+Enter adds a new line
      </Typography>
    </Paper>
  );
};
