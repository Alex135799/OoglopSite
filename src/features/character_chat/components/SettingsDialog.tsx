import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Slider from '@mui/material/Slider';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import type { ChatSettings } from '../domain/types';

export interface SettingsDialogProps {
  open: boolean;
  settings: ChatSettings;
  onClose: () => void;
  onSave: (settings: ChatSettings) => void;
}

export const SettingsDialog = ({ open, settings, onClose, onSave }: SettingsDialogProps) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [draft, setDraft] = useState<ChatSettings>(settings);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  const update = <K extends keyof ChatSettings>(key: K, value: ChatSettings[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Chat settings</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ pt: 0.5 }}>
          <Alert severity="info" icon={false}>
            Point this at an OpenAI-compatible <strong>completion</strong> endpoint,
            such as the <code>local-chat-interceptor</code>. In development,
            <code> /llm-proxy/v1</code> is proxied by Vite to
            <code> http://llm-proxy.home.ts:8100/v1</code>, which avoids browser CORS.
            In text mode, image tags in character replies are replaced with generated pictures
            by that proxy.
          </Alert>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{ alignItems: { xs: 'stretch', sm: 'flex-start' } }}
          >
            <TextField
              label="Completion endpoint"
              value={draft.endpoint}
              onChange={(event) => update('endpoint', event.target.value)}
              placeholder="http://llm-proxy.home.ts:8100/v1"
              helperText="Accepts a base URL, a /v1 URL, or a full completion URL. The dev default is /llm-proxy/v1."
              sx={{ flex: { sm: 1 } }}
            />
            <Button
              variant="outlined"
              onClick={() =>
                update(
                  'endpoint',
                  import.meta.env.DEV
                    ? '/llm-proxy/v1'
                    : 'http://llm-proxy.home.ts:8100/v1',
                )
              }
              sx={{ whiteSpace: 'nowrap', mt: { sm: 0.5 } }}
            >
              Use default
            </Button>
          </Stack>
          <Box>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              API mode
            </Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              value={draft.apiMode}
              onChange={(_, value) => {
                if (value === 'text' || value === 'chat') update('apiMode', value);
              }}
            >
              <ToggleButton value="text">Text completions</ToggleButton>
              <ToggleButton value="chat">Chat completions</ToggleButton>
            </ToggleButtonGroup>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 0.5 }}
            >
              Text mode calls /v1/completions and uses the proxy image pipeline. Chat mode calls
              /v1/chat/completions as a transparent passthrough.
            </Typography>
          </Box>
          <TextField
            label="API key"
            type="password"
            value={draft.apiKey}
            onChange={(event) => update('apiKey', event.target.value)}
            helperText="Optional. The local proxy ignores it; other OpenAI-compatible servers may need it."
            fullWidth
            autoComplete="off"
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Model"
              value={draft.model}
              onChange={(event) => update('model', event.target.value)}
              helperText="Any model name for the local proxy."
              fullWidth
            />
            <TextField
              label="Your name"
              value={draft.userName}
              onChange={(event) => update('userName', event.target.value)}
              helperText="Used for {{user}} in card prompts."
              fullWidth
            />
          </Stack>
          <Box>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Temperature: {draft.temperature.toFixed(2)}
            </Typography>
            <Slider
              value={draft.temperature}
              min={0}
              max={1.5}
              step={0.05}
              onChange={(_, value) => update('temperature', value as number)}
              aria-label="Temperature"
            />
          </Box>
          <TextField
            label="Max reply tokens"
            type="number"
            value={draft.maxTokens}
            onChange={(event) =>
              update('maxTokens', Math.max(32, Number.parseInt(event.target.value, 10) || 400))
            }
            slotProps={{ htmlInput: { min: 32, max: 4096 } }}
            fullWidth
          />
          <FormControlLabel
            control={
              <Switch
                checked={draft.stream}
                onChange={(event) => update('stream', event.target.checked)}
              />
            }
            label="Stream replies"
          />
          <FormControlLabel
            control={
              <Switch
                checked={draft.autoSpeak}
                onChange={(event) => update('autoSpeak', event.target.checked)}
              />
            }
            label="Group chats: pick a character automatically after I send"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          onClick={() =>
            onSave({
              ...draft,
              endpoint: draft.endpoint.trim(),
              model: draft.model.trim() || 'sillytavern',
              userName: draft.userName.trim() || 'You',
            })
          }
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};
