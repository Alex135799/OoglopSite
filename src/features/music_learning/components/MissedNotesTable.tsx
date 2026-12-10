import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { midiToNoteName } from '../domain/timeline';
import type { NoteResult } from '../domain/types';

const LABELS: Record<NoteResult['outcome'], string> = {
  hit: 'Hit',
  miss: 'Missed',
  wrong_pitch: 'Wrong pitch',
  extra: 'Extra',
};

export function MissedNotesTable({ results }: { results: NoteResult[] }) {
  const rows = results.filter((result) => result.outcome !== 'hit');
  if (rows.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No missed notes. Clean take.
      </Typography>
    );
  }

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Bar</TableCell>
            <TableCell>Beat</TableCell>
            <TableCell>Expected</TableCell>
            <TableCell>Played</TableCell>
            <TableCell align="right">Offset</TableCell>
            <TableCell>Result</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((result, index) => (
            <TableRow key={`${result.eventId ?? 'extra'}-${index}`}>
              <TableCell>{result.barIndex >= 0 ? result.barIndex + 1 : '—'}</TableCell>
              <TableCell>{result.beatIndex >= 0 ? result.beatIndex + 1 : '—'}</TableCell>
              <TableCell>{result.expectedMidi !== null ? midiToNoteName(result.expectedMidi) : '—'}</TableCell>
              <TableCell>{result.playedMidi !== null ? midiToNoteName(result.playedMidi) : '—'}</TableCell>
              <TableCell align="right">
                {result.deltaMs !== null ? `${Math.round(result.deltaMs)} ms` : '—'}
              </TableCell>
              <TableCell>{LABELS[result.outcome]}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
