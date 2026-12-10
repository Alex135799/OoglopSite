import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMusicApi } from '../api/ApiProvider';
import { FolderDialog } from '../components/FolderDialog';
import { FolderTree } from '../components/FolderTree';
import { UploadSongDialog } from '../components/UploadSongDialog';
import { buildFolderTree } from '../domain/folders';
import { formatAccuracy, formatDurationMs } from '../domain/stats';
import type { MusicFolder, PerformanceSummary, Song } from '../domain/types';

type Selection = 'ALL' | 'UNFILED' | string;

const UNFILED = 'UNFILED';

function statusColor(status: Song['status']): 'default' | 'info' | 'success' | 'error' {
  if (status === 'READY') return 'success';
  if (status === 'FAILED') return 'error';
  if (status === 'PROCESSING') return 'info';
  return 'default';
}

export function DashboardPage() {
  const api = useMusicApi();
  const navigate = useNavigate();
  const [folders, setFolders] = useState<MusicFolder[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [recent, setRecent] = useState<PerformanceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>('ALL');
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [folderDialog, setFolderDialog] = useState<{
    open: boolean;
    folder: MusicFolder | null;
    parentFolderId: string | null;
  }>({ open: false, folder: null, parentFolderId: null });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [folderResult, songResult, recentResult] = await Promise.all([
        api.listFolders(),
        api.listSongs(),
        api.listRecentPerformances(6),
      ]);
      setFolders(folderResult.folders);
      setSongs(songResult.songs);
      setRecent(recentResult.performances);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the music library.');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const folderName = useMemo(
    () => new Map(folders.map((folder) => [folder.folderId, folder.name])),
    [folders],
  );
  const counts = useMemo(() => {
    const map = new Map<string | null, number>();
    map.set(null, songs.length);
    for (const song of songs) {
      if (song.folderId) {
        map.set(song.folderId, (map.get(song.folderId) ?? 0) + 1);
      }
    }
    return map;
  }, [songs]);

  const visibleSongs = useMemo(() => {
    const term = search.trim().toLowerCase();
    return songs
      .filter((song) => {
        if (selection === 'UNFILED') {
          return !song.folderId;
        }
        if (selection !== 'ALL') {
          return song.folderId === selection;
        }
        return true;
      })
      .filter(
        (song) =>
          !term ||
          song.title.toLowerCase().includes(term) ||
          song.artist.toLowerCase().includes(term),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [songs, selection, search]);

  const saveFolder = async (input: { name: string; parentFolderId: string | null }) => {
    if (folderDialog.folder) {
      await api.updateFolder(folderDialog.folder.folderId, input);
    } else {
      await api.createFolder(input);
    }
    await load();
  };

  const deleteFolder = async () => {
    if (!folderDialog.folder) {
      return;
    }
    await api.deleteFolder(folderDialog.folder.folderId);
    if (selection === folderDialog.folder.folderId) {
      setSelection('ALL');
    }
    setFolderDialog({ open: false, folder: null, parentFolderId: null });
    await load();
  };

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box sx={{ flex: 1, minWidth: 220 }}>
          <Typography variant="h4" component="h1">
            Music library
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Import scores, organize them, and track your progress.
          </Typography>
        </Box>
        <Button
          variant="outlined"
          onClick={() =>
            setFolderDialog({ open: true, folder: null, parentFolderId: null })
          }
        >
          New folder
        </Button>
        <Button variant="contained" onClick={() => setUploadOpen(true)}>
          Upload song
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading library" />
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px 1fr' }, gap: 3 }}>
          <Paper variant="outlined" sx={{ p: 1, alignSelf: 'start' }}>
            <FolderTree
              nodes={tree}
              selectedId={selection === 'ALL' || selection === 'UNFILED' ? null : selection}
              onSelect={(folderId) => setSelection(folderId ?? 'ALL')}
              onAddChild={(parent) =>
                setFolderDialog({ open: true, folder: null, parentFolderId: parent.folderId })
              }
              onEdit={(folder) =>
                setFolderDialog({ open: true, folder, parentFolderId: folder.parentFolderId })
              }
              counts={counts}
            />
            <List dense disablePadding>
              <ListItem disablePadding>
                <ListItemButton
                  selected={selection === 'UNFILED'}
                  onClick={() => setSelection(UNFILED)}
                >
                  <ListItemText
                    primary="Unfiled"
                    secondary={`${songs.filter((song) => !song.folderId).length} songs`}
                  />
                </ListItemButton>
              </ListItem>
            </List>
          </Paper>

          <Box sx={{ minWidth: 0 }}>
            <TextField
              label="Search songs"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              fullWidth
              sx={{ mb: 2 }}
            />
            {visibleSongs.length === 0 ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
                <Typography variant="h6">No songs here yet</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Upload a Guitar Pro or MusicXML file to start practising.
                </Typography>
              </Paper>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Song</TableCell>
                      <TableCell>Folder</TableCell>
                      <TableCell align="right">Graded notes</TableCell>
                      <TableCell align="right">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visibleSongs.map((song) => (
                      <TableRow
                        key={song.songId}
                        hover
                        sx={{ cursor: 'pointer' }}
                        onClick={() => navigate(`/music/songs/${song.songId}`)}
                      >
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {song.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {song.artist || 'Unknown artist'}
                          </Typography>
                        </TableCell>
                        <TableCell>{song.folderId ? folderName.get(song.folderId) ?? '—' : 'Unfiled'}</TableCell>
                        <TableCell align="right">{song.gradedNoteCount}</TableCell>
                        <TableCell align="right">
                          <Chip size="small" label={song.status} color={statusColor(song.status)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            <Box sx={{ mt: 4 }}>
              <Typography variant="h6" gutterBottom>
                Recent practice
              </Typography>
              {recent.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Completed takes will appear here.
                </Typography>
              ) : (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' }, gap: 2 }}>
                  {recent.map((performance) => (
                    <Card key={performance.performanceId} variant="outlined">
                      <CardContent>
                        <Typography variant="subtitle2" noWrap>
                          {performance.songTitleSnapshot}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {performance.kind === 'PERFORMANCE' ? 'Full take' : 'Practice'} ·{' '}
                          {new Date(performance.createdAt).toLocaleString()}
                        </Typography>
                        <Typography variant="h5" sx={{ mt: 1 }}>
                          {formatAccuracy(performance.accuracy)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatDurationMs(performance.activePracticeMs)} active
                        </Typography>
                        <Box sx={{ mt: 1 }}>
                          <Button
                            size="small"
                            onClick={() => navigate(`/music/performances/${performance.performanceId}`)}
                          >
                            View analysis
                          </Button>
                        </Box>
                      </CardContent>
                    </Card>
                  ))}
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      )}

      <UploadSongDialog
        open={uploadOpen}
        folders={folders}
        defaultFolderId={selection !== 'ALL' && selection !== UNFILED ? selection : null}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => {
          void load();
        }}
      />

      <FolderDialog
        open={folderDialog.open}
        folders={folders}
        folder={folderDialog.folder}
        defaultParentFolderId={folderDialog.parentFolderId}
        onClose={() => setFolderDialog({ open: false, folder: null, parentFolderId: null })}
        onSave={saveFolder}
        onDelete={folderDialog.folder ? deleteFolder : undefined}
      />
    </Container>
  );
}
