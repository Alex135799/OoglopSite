import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type * as alphaTab from '@coderline/alphatab';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Slider from '@mui/material/Slider';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useMusicApi } from '../api/ApiProvider';
import { useMusicAuth } from '../auth/AuthProvider';
import { loadLatencyOffset, saveLatencyOffset } from '../audio/calibration';
import { MicPitchSource } from '../audio/mic';
import type { MicInput } from '../audio/mic';
import { NoteSegmenter } from '../audio/noteSegmenter';
import { ChordPanel } from '../components/ChordPanel';
import { LiveFeedback } from '../components/LiveFeedback';
import { ProgressionStrip } from '../components/ProgressionStrip';
import { ScoreViewer } from '../components/ScoreViewer';
import type { ScoreViewMode } from '../components/ScoreViewer';
import { NoteMatcher, scoringWindowMs } from '../domain/matcher';
import { buildPerformanceSummary, chunkNoteResults } from '../domain/summary';
import { formatAccuracy, formatDurationMs } from '../domain/stats';
import { eventsForTrack, gradedEventsForTrack, midiToNoteName, trackIndexes } from '../domain/timeline';
import type {
  NoteResult,
  PerformanceKind,
  PitchSample,
  ScoringPreset,
  Song,
  TimelineEvent,
} from '../domain/types';

export function PracticePage() {
  const { songId = '' } = useParams();
  const api = useMusicApi();
  const { userId } = useMusicAuth();
  const navigate = useNavigate();

  const [song, setSong] = useState<Song | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [trackNames, setTrackNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trackIndex, setTrackIndex] = useState(0);
  const [preset, setPreset] = useState<ScoringPreset>('standard');
  const [tempoPercent, setTempoPercent] = useState(100);
  const [viewMode, setViewMode] = useState<ScoreViewMode>('both');
  const [zoom, setZoom] = useState(1);
  const [kind, setKind] = useState<PerformanceKind>('PERFORMANCE');

  const [inputs, setInputs] = useState<MicInput[]>([]);
  const [deviceId, setDeviceId] = useState<string>('');
  const [micRunning, setMicRunning] = useState(false);
  const [tuner, setTuner] = useState<PitchSample | null>(null);
  const [calibration, setCalibration] = useState(0);

  const [liveResults, setLiveResults] = useState<NoteResult[]>([]);
  const [currentMs, setCurrentMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [runActive, setRunActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAccuracy, setSavedAccuracy] = useState<number | null>(null);

  const alphaApiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const micSource = useMemo(() => new MicPitchSource(), []);
  const segmenterRef = useRef(new NoteSegmenter());
  const matcherRef = useRef<NoteMatcher | null>(null);
  const anchorRef = useRef<{ perfMs: number; scoreMs: number } | null>(null);
  const tempoRef = useRef(tempoPercent);
  const calibrationRef = useRef(calibration);
  const startedAtRef = useRef<string | null>(null);
  const activeStartRef = useRef<number | null>(null);
  const activeAccumRef = useRef(0);
  const finishingRef = useRef(false);

  tempoRef.current = tempoPercent;
  calibrationRef.current = calibration;

  useEffect(() => {
    setCalibration(loadLatencyOffset(deviceId || undefined));
    calibrationRef.current = loadLatencyOffset(deviceId || undefined);
  }, [deviceId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [songResult, scoreResult] = await Promise.all([
        api.getSong(songId),
        api.getScore(songId),
      ]);
      setSong(songResult.song);
      setEvents(scoreResult.events);
      setTrackNames(scoreResult.trackNames);
      const indexes = trackIndexes(scoreResult.events);
      setTrackIndex(indexes[0] ?? 0);
      if (songResult.song.status === 'READY') {
        const file = await api.getSongFileUrl(songId);
        setFileUrl(file.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the practice session.');
    } finally {
      setLoading(false);
    }
  }, [api, songId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => () => micSource.stop(), [micSource]);

  const refreshInputs = useCallback(async () => {
    try {
      setInputs(await micSource.listInputs());
    } catch {
      setInputs([]);
    }
  }, [micSource]);

  useEffect(() => {
    void refreshInputs();
  }, [refreshInputs]);

  const expected = useMemo(
    () => gradedEventsForTrack(events, trackIndex),
    [events, trackIndex],
  );
  const allTrackEvents = useMemo(() => eventsForTrack(events, trackIndex), [events, trackIndex]);

  const estimatedScoreMs = useCallback((perfMs: number): number => {
    const anchor = anchorRef.current;
    if (!anchor) {
      return 0;
    }
    return anchor.scoreMs + (perfMs - anchor.perfMs) * (tempoRef.current / 100);
  }, []);

  const handleSample = useCallback(
    (sample: PitchSample | null, rms: number) => {
      setTuner(sample);
      const now = performance.now();
      const segmenterInput: PitchSample =
        sample ?? {
          midi: -1,
          frequency: 0,
          cents: 0,
          confidence: 0,
          atMs: now,
          rms,
        };
      const detected = segmenterRef.current.push(segmenterInput);
      const matcher = matcherRef.current;
      if (!matcher) {
        return;
      }
      if (detected) {
        const atMs = estimatedScoreMs(detected.startMs) - calibrationRef.current;
        const update = matcher.handleDetected({ midi: detected.midi, atMs });
        if (update) {
          setLiveResults((previous) => [...previous, update.result]);
        }
      }
      const missed = matcher.advanceTo(estimatedScoreMs(now) - calibrationRef.current);
      if (missed.length > 0) {
        setLiveResults((previous) => [...previous, ...missed]);
      }
    },
    [estimatedScoreMs],
  );

  useEffect(() => micSource.subscribe(handleSample), [micSource, handleSample]);

  const startMic = async () => {
    setError(null);
    try {
      await micSource.start(deviceId || undefined);
      setMicRunning(true);
      await refreshInputs();
    } catch (err) {
      setMicRunning(false);
      setError(err instanceof Error ? err.message : 'Could not start the microphone.');
    }
  };

  const stopMic = () => {
    micSource.stop();
    setMicRunning(false);
    setTuner(null);
  };

  const startRun = () => {
    const alphaApi = alphaApiRef.current;
    if (!alphaApi) {
      setError('The score is not ready to play yet.');
      return;
    }
    if (!matcherRef.current) {
      matcherRef.current = new NoteMatcher(expected, scoringWindowMs(preset));
      segmenterRef.current.reset();
      anchorRef.current = null;
      startedAtRef.current = new Date().toISOString();
      activeAccumRef.current = 0;
      finishingRef.current = false;
      setLiveResults([]);
      setSavedAccuracy(null);
    }
    if (activeStartRef.current === null) {
      activeStartRef.current = performance.now();
    }
    alphaApi.playbackSpeed = tempoPercent / 100;
    alphaApi.play();
    setIsPlaying(true);
    setRunActive(true);
  };

  const pause = () => {
    alphaApiRef.current?.pause();
    setIsPlaying(false);
    if (activeStartRef.current !== null) {
      activeAccumRef.current += performance.now() - activeStartRef.current;
      activeStartRef.current = null;
    }
  };

  const stop = () => {
    matcherRef.current = null;
    alphaApiRef.current?.stop();
    setIsPlaying(false);
    setRunActive(false);
    setLiveResults([]);
    activeAccumRef.current = 0;
    activeStartRef.current = null;
  };

  const finishRun = useCallback(async () => {
    if (!matcherRef.current || !song || !userId || finishingRef.current) {
      return;
    }
    finishingRef.current = true;
    const alphaApi = alphaApiRef.current;
    if (alphaApi) {
      alphaApi.stop();
    }
    if (activeStartRef.current !== null) {
      activeAccumRef.current += performance.now() - activeStartRef.current;
      activeStartRef.current = null;
    }
    setIsPlaying(false);
    setRunActive(false);
    const snapshot = matcherRef.current.finish();
    matcherRef.current = null;
    const allResults = [...snapshot.results, ...snapshot.extras].sort((a, b) => {
      const aTime = a.expectedMs ?? a.playedMs ?? 0;
      const bTime = b.expectedMs ?? b.playedMs ?? 0;
      return aTime - bTime;
    });
    const now = new Date();
    const startedAt = startedAtRef.current ?? now.toISOString();
    const summary = buildPerformanceSummary({
      userId,
      song,
      kind,
      preset,
      tempoPercent,
      trackIndex,
      startedAt,
      endedAt: now.toISOString(),
      activePracticeMs: activeAccumRef.current,
      sessionDurationMs: now.getTime() - new Date(startedAt).getTime(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      expected,
      results: allResults,
    });

    setSaving(true);
    try {
      const chunks = kind === 'PERFORMANCE' ? chunkNoteResults(allResults) : [];
      await api.savePerformance(song.songId, summary, chunks);
      setSavedAccuracy(summary.accuracy);
      navigate(`/music/performances/${summary.performanceId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the take. Try again.');
      finishingRef.current = false;
    } finally {
      setSaving(false);
    }
  }, [api, expected, kind, navigate, preset, song, tempoPercent, trackIndex, userId]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
        <CircularProgress aria-label="Loading practice session" />
      </Box>
    );
  }

  if (error && !song) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">{error}</Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate('/music')}>
          Back to library
        </Button>
      </Container>
    );
  }

  if (!song || song.status !== 'READY' || !fileUrl) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="warning">
          {song?.status === 'FAILED'
            ? song.parseError || 'This score could not be parsed.'
            : 'This score is not ready yet.'}
        </Alert>
        <Button sx={{ mt: 2 }} onClick={() => navigate(`/music/songs/${songId}`)}>
          Back to song
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 }}>
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography variant="h4" component="h1">
            {song.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {song.artist || 'Unknown artist'} · {expected.length} graded notes in this track
          </Typography>
        </Box>
        <Button onClick={() => navigate(`/music/songs/${song.songId}`)}>
          Song details
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 360px' }, gap: 3 }}>
        <Box sx={{ minWidth: 0 }}>
          <Card variant="outlined">
            <CardContent sx={{ p: 1.5 }}>
              <ScoreViewer
                fileUrl={fileUrl}
                viewMode={viewMode}
                zoom={zoom}
                feedbackResults={liveResults}
                onReady={(api) => {
                  alphaApiRef.current = api;
                }}
                onPosition={(current) => {
                  anchorRef.current = { perfMs: performance.now(), scoreMs: current };
                  setCurrentMs(current);
                }}
                onFinished={() => {
                  void finishRun();
                }}
                onError={(message) => setError(message)}
              />
            </CardContent>
          </Card>

          <Card variant="outlined" sx={{ mt: 2 }}>
            <CardContent>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                <Button variant="contained" onClick={startRun} disabled={isPlaying || saving}>
                  {runActive ? 'Resume' : 'Start'}
                </Button>
                <Button onClick={pause} disabled={!isPlaying}>
                  Pause
                </Button>
                <Button onClick={stop} disabled={!runActive}>
                  Stop & discard
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => void finishRun()}
                  disabled={saving || !runActive}
                >
                  {saving ? 'Saving…' : 'Finish & save'}
                </Button>
                <Divider orientation="vertical" flexItem />
                <ToggleButtonGroup
                  size="small"
                  value={viewMode}
                  exclusive
                  onChange={(_, value: ScoreViewMode | null) => value && setViewMode(value)}
                >
                  <ToggleButton value="score">Notation</ToggleButton>
                  <ToggleButton value="tab">Tab</ToggleButton>
                  <ToggleButton value="both">Both</ToggleButton>
                </ToggleButtonGroup>
                <Button size="small" onClick={() => setZoom((value) => Math.min(1.6, value + 0.1))}>
                  Zoom +
                </Button>
                <Button size="small" onClick={() => setZoom((value) => Math.max(0.6, value - 0.1))}>
                  Zoom −
                </Button>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 2, mt: 2 }}>
                <TextField
                  select
                  size="small"
                  label="Preset"
                  value={preset}
                  onChange={(event) => setPreset(event.target.value as ScoringPreset)}
                  disabled={runActive}
                >
                  <MenuItem value="beginner">Beginner (±250 ms)</MenuItem>
                  <MenuItem value="standard">Standard (±150 ms)</MenuItem>
                  <MenuItem value="strict">Strict (±80 ms)</MenuItem>
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Track"
                  value={trackIndex}
                  onChange={(event) => setTrackIndex(Number(event.target.value))}
                  disabled={runActive}
                >
                  {trackIndexes(events).map((index) => (
                    <MenuItem key={index} value={index}>
                      {trackNames[index] ?? `Track ${index + 1}`}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Save as"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as PerformanceKind)}
                  disabled={runActive}
                >
                  <MenuItem value="PERFORMANCE">Full take (with note details)</MenuItem>
                  <MenuItem value="PRACTICE">Practice session (summary only)</MenuItem>
                </TextField>
              </Box>
              <Box sx={{ mt: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Tempo: {tempoPercent}%
                </Typography>
                <Slider
                  value={tempoPercent}
                  min={50}
                  max={120}
                  step={5}
                  onChange={(_, value) => {
                    const next = Array.isArray(value) ? value[0] : value;
                    setTempoPercent(next);
                    const alphaApi = alphaApiRef.current;
                    if (alphaApi) {
                      alphaApi.playbackSpeed = next / 100;
                    }
                  }}
                  aria-label="Tempo percent"
                />
              </Box>
              <Box sx={{ mt: 2 }}>
                <ProgressionStrip chords={song.chords} currentMs={currentMs} />
              </Box>
            </CardContent>
          </Card>

          <Card variant="outlined" sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Chords in this song
              </Typography>
              <ChordPanel chords={song.chords} />
            </CardContent>
          </Card>
        </Box>

        <Box>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Microphone
              </Typography>
              <TextField
                select
                size="small"
                label="Input device"
                value={deviceId}
                onChange={(event) => setDeviceId(event.target.value)}
                fullWidth
              >
                <MenuItem value="">Default input</MenuItem>
                {inputs.map((input) => (
                  <MenuItem key={input.deviceId} value={input.deviceId}>
                    {input.label}
                  </MenuItem>
                ))}
              </TextField>
              <Box sx={{ display: 'flex', gap: 1, mt: 1.5 }}>
                <Button variant={micRunning ? 'outlined' : 'contained'} onClick={() => void startMic()} disabled={micRunning}>
                  Start mic
                </Button>
                <Button onClick={stopMic} disabled={!micRunning}>
                  Stop mic
                </Button>
                <Button size="small" onClick={() => void refreshInputs()}>
                  Refresh
                </Button>
              </Box>
              {micRunning && (
                <Alert severity="success" sx={{ mt: 1.5 }}>
                  Listening. Play a note.
                </Alert>
              )}
              <Box sx={{ mt: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Tuner
                </Typography>
                <Typography variant="h4">
                  {tuner ? `${midiToNoteName(tuner.midi)} ${tuner.cents >= 0 ? '+' : ''}${Math.round(tuner.cents)}¢` : '—'}
                </Typography>
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={calibration !== 0}
                    onChange={(event) => {
                      const next = event.target.checked ? 40 : 0;
                      setCalibration(next);
                      saveLatencyOffset(next, deviceId || undefined);
                      calibrationRef.current = next;
                    }}
                  />
                }
                label="Apply 40 ms latency compensation"
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Calibration is stored per input device. Adjust below if your notes register late.
              </Typography>
              <Slider
                value={calibration}
                min={-300}
                max={300}
                step={5}
                onChange={(_, value) => {
                  const next = Array.isArray(value) ? value[0] : value;
                  setCalibration(next);
                  calibrationRef.current = next;
                }}
                onChangeCommitted={(_, value) => {
                  const next = Array.isArray(value) ? value[0] : value;
                  saveLatencyOffset(next, deviceId || undefined);
                }}
                aria-label="Latency calibration"
              />
            </CardContent>
          </Card>

          <Card variant="outlined" sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                This take
              </Typography>
              <Box sx={{ display: 'flex', gap: 3, mb: 2 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Notes
                  </Typography>
                  <Typography variant="h6">{liveResults.length}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Accuracy
                  </Typography>
                  <Typography variant="h6">
                    {formatAccuracy(
                      liveResults.length === 0
                        ? 0
                        : liveResults.filter((result) => result.outcome === 'hit').length /
                            Math.max(1, expected.length),
                    )}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Active
                  </Typography>
                  <Typography variant="h6">{formatDurationMs(activeAccumRef.current)}</Typography>
                </Box>
              </Box>
              {savedAccuracy !== null && (
                <Alert severity="success">Saved take: {formatAccuracy(savedAccuracy)}</Alert>
              )}
              <LiveFeedback results={liveResults} />
            </CardContent>
          </Card>
        </Box>
      </Box>
    </Container>
  );
}
