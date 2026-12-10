import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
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
import { PracticeCalendar } from '../components/PracticeCalendar';
import type { MyStatsResponse } from '../api/musicApi';
import { averageAccuracy, formatAccuracy, formatDurationMs } from '../domain/stats';

export function StatsPage() {
  const api = useMusicApi();
  const navigate = useNavigate();
  const [data, setData] = useState<MyStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await api.getMyStats();
        if (!cancelled) {
          setData(response);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load stats.');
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
  }, [api]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress aria-label="Loading stats" />
      </Box>
    );
  }

  if (error || !data) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">{error ?? 'Stats are unavailable.'}</Alert>
      </Container>
    );
  }

  const attempts = data.global.totalPerformances;
  const accuracy = averageAccuracy(data.global.totalAccuracySum, attempts);
  const daysPracticed = new Set(data.days.filter((day) => day.performanceCount > 0).map((day) => day.localDate)).size;

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        Practice stats
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
          gap: 2,
          mb: 4,
        }}
      >
        <Metric label="Total practice" value={formatDurationMs(data.global.totalPracticeMs)} />
        <Metric label="Days practiced" value={String(daysPracticed)} />
        <Metric label="Current streak" value={`${data.streak.current} days`} />
        <Metric label="Longest streak" value={`${data.streak.longest} days`} />
        <Metric label="Sessions" value={String(attempts)} />
        <Metric label="Notes hit" value={String(data.global.totalHit)} />
        <Metric label="Notes missed" value={String(data.global.totalMissed)} />
        <Metric label="Average accuracy" value={formatAccuracy(accuracy)} />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <PracticeCalendar days={data.days} />
        </Paper>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Songs
          </Typography>
          {data.songs.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No song stats yet.
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Song</TableCell>
                    <TableCell align="right">Takes</TableCell>
                    <TableCell align="right">Avg</TableCell>
                    <TableCell align="right">Time</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.songs.map((song) => (
                    <TableRow
                      key={song.songId}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/music/songs/${song.songId}`)}
                    >
                      <TableCell>{song.title ?? song.songId}</TableCell>
                      <TableCell align="right">{song.attempts}</TableCell>
                      <TableCell align="right">
                        {formatAccuracy(averageAccuracy(song.totalAccuracySum, song.attempts))}
                      </TableCell>
                      <TableCell align="right">{formatDurationMs(song.totalPracticeMs)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      </Box>
    </Container>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h5">{value}</Typography>
    </Paper>
  );
}
