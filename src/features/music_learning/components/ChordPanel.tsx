import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { ChordDiagram } from './ChordDiagram';
import type { ChordEvent } from '../domain/types';

export function ChordPanel({ chords }: { chords: ChordEvent[] }) {
  const unique = new Map<string, ChordEvent>();
  for (const chord of chords) {
    if (!unique.has(chord.name)) {
      unique.set(chord.name, chord);
    }
  }

  if (unique.size === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        This score has no chord data.
      </Typography>
    );
  }

  return (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
      {[...unique.values()].map((chord) => (
        <ChordDiagram key={chord.name} chord={chord} />
      ))}
    </Box>
  );
}
