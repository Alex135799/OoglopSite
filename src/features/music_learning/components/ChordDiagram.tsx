import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ChordEvent } from '../domain/types';

interface ChordDiagramProps {
  chord: ChordEvent;
}

export function ChordDiagram({ chord }: ChordDiagramProps) {
  const frets = chord.frets;
  if (!frets || frets.length !== 6) {
    return (
      <Box sx={{ minWidth: 84, textAlign: 'center' }}>
        <Typography variant="subtitle2">{chord.name}</Typography>
        <Typography variant="caption" color="text.secondary">
          No fingering
        </Typography>
      </Box>
    );
  }

  const baseFret = Math.max(1, chord.baseFret ?? 1);
  const width = 84;
  const height = 108;
  const left = 16;
  const right = width - 8;
  const top = 22;
  const bottom = height - 8;
  const stringGap = (right - left) / 5;
  const fretGap = (bottom - top) / 5;

  return (
    <Box sx={{ minWidth: 84, textAlign: 'center' }} aria-label={`${chord.name} chord diagram`}>
      <Typography variant="subtitle2" noWrap>
        {chord.name}
      </Typography>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <line
            key={`s-${index}`}
            x1={left + index * stringGap}
            y1={top}
            x2={left + index * stringGap}
            y2={bottom}
            stroke="currentColor"
            strokeWidth={1}
          />
        ))}
        {Array.from({ length: 6 }).map((_, index) => (
          <line
            key={`f-${index}`}
            x1={left}
            y1={top + index * fretGap}
            x2={right}
            y2={top + index * fretGap}
            stroke="currentColor"
            strokeWidth={index === 0 && baseFret === 1 ? 3 : 1}
          />
        ))}
        {baseFret > 1 && (
          <text x={right + 2} y={top + fretGap} fontSize={8} fill="currentColor">
            {baseFret}
          </text>
        )}
        {frets.map((fret, index) => {
          const x = left + index * stringGap;
          if (fret < 0) {
            return (
              <text key={`m-${index}`} x={x - 3} y={top - 5} fontSize={9} fill="currentColor">
                ×
              </text>
            );
          }
          if (fret === 0) {
            return <circle key={`o-${index}`} cx={x} cy={top - 7} r={3} fill="none" stroke="currentColor" />;
          }
          const relative = fret - baseFret;
          if (relative < 0 || relative > 4) {
            return null;
          }
          const y = top + relative * fretGap + fretGap / 2;
          return <circle key={`d-${index}`} cx={x} cy={y} r={4.5} fill="currentColor" />;
        })}
      </svg>
    </Box>
  );
}
