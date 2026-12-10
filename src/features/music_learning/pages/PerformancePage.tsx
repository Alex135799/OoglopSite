import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useMusicApi } from '../api/ApiProvider';
import { MissedNotesTable } from '../components/MissedNotesTable';
import { PerformanceSummaryCard } from '../components/PerformanceSummaryCard';
import { formatAccuracy } from '../domain/stats';
import { formatBarRange } from '../domain/timeline';
import type { NoteResult, PerformanceSummary } from '../domain/types';

export function PerformancePage() {
  const { performanceId = '' } = useParams();
  const api = useMusicApi();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<PerformanceSummary | null>(null);
  const [results, setResults] = useState<NoteResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const response = await api.getPerformance(performanceId);
        if (!cancelled) {
          setSummary(response.summary);
          setResults(response.results);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load this performance.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, performanceId]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress aria-label="Loading performance" />
      </Box>
    );
  }

  if (error || !summary) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">{error ?? 'Performance not found.'}</Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate('/music')}>
          Back to library
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h4" component="h1">
            Performance analysis
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Take {summary.performanceId}
          </Typography>
        </Box>
        <Button onClick={() => navigate(`/music/songs/${summary.songId}`)}>Song details</Button>
        <Button variant="contained" onClick={() => navigate(`/music/songs/${summary.songId}/practice`)}>
          Practice again
        </Button>
      </Box>

      <PerformanceSummaryCard summary={summary} />

      {summary.kind === 'PRACTICE' && (
        <Alert severity="info" sx={{ mt: 2 }}>
          Practice sessions store the summary and practice time only; note-level results are kept
          for full takes.
        </Alert>
      )}

      <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>
        Sections
      </Typography>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Bars</TableCell>
              <TableCell align="right">Graded</TableCell>
              <TableCell align="right">Hit</TableCell>
              <TableCell align="right">Missed</TableCell>
              <TableCell align="right">Accuracy</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {summary.sections.map((section) => (
              <TableRow key={`${section.barStart}-${section.barEnd}`}>
                <TableCell>{formatBarRange(section.barStart, section.barEnd)}</TableCell>
                <TableCell align="right">{section.graded}</TableCell>
                <TableCell align="right">{section.hit}</TableCell>
                <TableCell align="right">{section.missed}</TableCell>
                <TableCell align="right">{formatAccuracy(section.accuracy)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>
        Missed and wrong notes
      </Typography>
      <MissedNotesTable results={results} />
    </Container>
  );
}
