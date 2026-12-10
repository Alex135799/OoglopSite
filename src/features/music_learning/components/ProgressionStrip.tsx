import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import type { ChordEvent } from '../domain/types';

export function ProgressionStrip({
  chords,
  currentMs,
}: {
  chords: ChordEvent[];
  currentMs: number;
}) {
  if (chords.length === 0) {
    return null;
  }
  let activeIndex = -1;
  for (let index = 0; index < chords.length; index += 1) {
    if (chords[index].startMs <= currentMs) {
      activeIndex = index;
    } else {
      break;
    }
  }
  return (
    <Box sx={{ display: 'flex', gap: 0.75, overflowX: 'auto', py: 0.5 }}>
      {chords.map((chord, index) => (
        <Chip
          key={`${chord.name}-${chord.startMs}-${index}`}
          label={chord.name}
          size="small"
          color={index === activeIndex ? 'primary' : 'default'}
          variant={index === activeIndex ? 'filled' : 'outlined'}
        />
      ))}
    </Box>
  );
}
