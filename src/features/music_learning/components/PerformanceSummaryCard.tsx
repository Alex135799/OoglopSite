import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { formatAccuracy, formatDurationMs } from '../domain/stats';
import type { PerformanceSummary } from '../domain/types';

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6">{value}</Typography>
    </Box>
  );
}

export function PerformanceSummaryCard({ summary }: { summary: PerformanceSummary }) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="h5" gutterBottom>
          {summary.songTitleSnapshot}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {summary.kind === 'PERFORMANCE' ? 'Full take' : 'Practice session'} ·{' '}
          {new Date(summary.createdAt).toLocaleString()} · {summary.tempoPercent}% tempo ·{' '}
          {summary.preset}
        </Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
            gap: 2,
          }}
        >
          <Metric label="Accuracy" value={formatAccuracy(summary.accuracy)} />
          <Metric label="Hit / graded" value={`${summary.notesHit} / ${summary.notesGraded}`} />
          <Metric label="Missed" value={String(summary.notesMissed)} />
          <Metric label="Wrong pitch" value={String(summary.notesWrongPitch)} />
          <Metric label="Extras" value={String(summary.notesExtra)} />
          <Metric label="Best streak" value={String(summary.bestStreak)} />
          <Metric label="Timing mean" value={`${Math.round(summary.timingMeanAbsMs)} ms`} />
          <Metric label="Practice time" value={formatDurationMs(summary.activePracticeMs)} />
        </Box>
      </CardContent>
    </Card>
  );
}
