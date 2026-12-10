import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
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
import { ChordPanel } from '../components/ChordPanel';
import { formatAccuracy, formatDurationMs, summarizeHistory } from '../domain/stats';
import type { PerformanceSummary, Song, SongStats } from '../domain/types';

export function SongPage() {
  const { songId = '' } = useParams();
  const api = useMusicApi();
  const navigate = useNavigate();
  const [song, setSong] = useState<Song | null>(null);
  const [stats, setStats] = useState<SongStats | null>(null);
  const [history, setHistory] = useState<PerformanceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [songResult, statsResult] = await Promise.all([
        api.getSong(songId),
        api.getSongStats(songId),
      ]);
      setSong(songResult.song);
      setStats(statsResult.stats);
      setHistory(statsResult.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the song.');
    } finally {
      setLoading(false);
    }
  }, [api, songId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress aria-label="Loading song" />
      </Box>
    );
  }

  if (error || !song) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">{error ?? 'Song not found.'}</Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate('/music')}>
          Back to library
        </Button>
      </Container>
    );
  }

  const historySummary = summarizeHistory(history);

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Button onClick={() => navigate('/music')} sx={{ mb: 2 }}>
        Back to library
      </Button>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 260 }}>
          <Typography variant="h4" component="h1">
            {song.title}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            {song.artist || 'Unknown artist'}
          </Typography>
        </Box>
        <Button
          variant="contained"
          size="large"
          disabled={song.status !== 'READY'}
          onClick={() => navigate(`/music/songs/${song.songId}/practice`)}
        >
          Practice
        </Button>
      </Box>

      {song.status === 'FAILED' && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {song.parseError || 'This score could not be parsed. Re-upload it from the library.'}
        </Alert>
      )}
      {song.status === 'UPLOADED' && (
        <Alert severity="info" sx={{ mt: 2 }}>
          This upload was not finalized. Re-upload the score to parse and save its notation.
        </Alert>
      )}

      <Card variant="outlined" sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Score details
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
            <Detail label="Tempo" value={`${song.tempo} BPM`} />
            <Detail label="Time" value={song.timeSignature} />
            <Detail label="Tuning" value={song.tuning} />
            <Detail label="Capo" value={String(song.capo)} />
            <Detail label="Duration" value={formatDurationMs(song.durationMs)} />
            <Detail label="Graded notes" value={String(song.gradedNoteCount)} />
            <Detail label="Chord beats" value={String(song.chordBeatCount)} />
            <Detail label="Tracks" value={song.trackNames.join(', ') || '—'} />
          </Box>
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Chords
          </Typography>
          <ChordPanel chords={song.chords} />
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Progress
          </Typography>
          {stats && historySummary.attempts > 0 ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
              <Detail label="Attempts" value={String(historySummary.attempts)} />
              <Detail label="Best" value={formatAccuracy(historySummary.bestAccuracy)} />
              <Detail label="Average" value={formatAccuracy(historySummary.averageAccuracy)} />
              <Detail label="Last" value={formatAccuracy(historySummary.lastAccuracy)} />
              <Detail label="Practice time" value={formatDurationMs(historySummary.totalPracticeMs)} />
              <Detail
                label="Last played"
                value={historySummary.lastPracticedAt ? new Date(historySummary.lastPracticedAt).toLocaleDateString() : '—'}
              />
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary">
              No completed takes yet.
            </Typography>
          )}
        </CardContent>
      </Card>

      {history.length > 0 && (
        <TableContainer component={Paper} variant="outlined" sx={{ mt: 3 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell>Kind</TableCell>
                <TableCell align="right">Accuracy</TableCell>
                <TableCell align="right">Notes</TableCell>
                <TableCell align="right">Time</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {history.map((performance) => (
                <TableRow key={performance.performanceId}>
                  <TableCell>{new Date(performance.createdAt).toLocaleString()}</TableCell>
                  <TableCell>{performance.kind === 'PERFORMANCE' ? 'Take' : 'Practice'}</TableCell>
                  <TableCell align="right">{formatAccuracy(performance.accuracy)}</TableCell>
                  <TableCell align="right">
                    {performance.notesHit}/{performance.notesGraded}
                  </TableCell>
                  <TableCell align="right">{formatDurationMs(performance.activePracticeMs)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      onClick={() => navigate(`/music/performances/${performance.performanceId}`)}
                    >
                      Analysis
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Container>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body1">{value}</Typography>
    </Box>
  );
}
