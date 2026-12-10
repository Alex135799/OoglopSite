import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { midiToNoteName } from '../domain/timeline';
import type { NoteResult } from '../domain/types';

const LABELS: Record<NoteResult['outcome'], string> = {
  hit: 'Hit',
  miss: 'Missed',
  wrong_pitch: 'Wrong pitch',
  extra: 'Extra note',
};

export function LiveFeedback({ results }: { results: NoteResult[] }) {
  const recent = results.slice(-8).reverse();
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Live feedback</Typography>
      {recent.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          Start a take to see note results.
        </Typography>
      ) : (
        recent.map((result, index) => {
          const severity =
            result.outcome === 'hit' ? 'success' : result.outcome === 'extra' ? 'info' : 'error';
          const expected = result.expectedMidi !== null ? midiToNoteName(result.expectedMidi) : '—';
          const played = result.playedMidi !== null ? midiToNoteName(result.playedMidi) : '—';
          return (
            <Alert key={`${result.eventId ?? 'extra'}-${result.playedMs ?? 0}-${index}`} severity={severity}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                <span>{LABELS[result.outcome]}</span>
                <span>
                  expected {expected} · played {played}
                </span>
              </Box>
            </Alert>
          );
        })
      )}
    </Stack>
  );
}
