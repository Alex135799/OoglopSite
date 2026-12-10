import { useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMusicApi } from '../api/ApiProvider';
import { uploadSongFile } from '../api/musicApi';
import { parseScoreFile } from '../domain/scoreParser';
import type { MusicFolder, Song } from '../domain/types';

const ACCEPTED = ['.gp3', '.gp4', '.gp5', '.gpx', '.gp', '.musicxml', '.xml', '.mxl', '.cap', '.capx'];
const MAX_BYTES = 15 * 1024 * 1024;

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.');
  return index >= 0 ? fileName.slice(index).toLowerCase() : '';
}

interface UploadSongDialogProps {
  open: boolean;
  folders: MusicFolder[];
  defaultFolderId: string | null;
  onClose: () => void;
  onUploaded: (song: Song) => void;
}

export function UploadSongDialog({ open, folders, defaultFolderId, onClose, onUploaded }: UploadSongDialogProps) {
  const api = useMusicApi();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setFolderId(defaultFolderId);
      setError(null);
    }
  }, [open, defaultFolderId]);

  const reset = () => {
    setFile(null);
    setTitle('');
    setArtist('');
    setFolderId(defaultFolderId);
    setError(null);
    setStatus(null);
    setBusy(false);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const close = () => {
    if (busy) {
      return;
    }
    reset();
    onClose();
  };

  const chooseFile = (chosen: File | null) => {
    setError(null);
    if (!chosen) {
      setFile(null);
      return;
    }
    const ext = extensionOf(chosen.name);
    if (!ACCEPTED.includes(ext)) {
      setError(`Unsupported file type. Use ${ACCEPTED.join(', ')}.`);
      return;
    }
    if (chosen.size > MAX_BYTES) {
      setError('Song files must be 15 MB or smaller.');
      return;
    }
    setFile(chosen);
    if (!title) {
      setTitle(chosen.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const submit = async () => {
    if (!file) {
      setError('Choose a Guitar Pro or MusicXML file first.');
      return;
    }
    if (!title.trim()) {
      setError('A song title is required.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatus('Creating the song…');
    try {
      const created = await api.createSong({
        title: title.trim(),
        artist: artist.trim(),
        folderId,
        sourceFormat: extensionOf(file.name).replace(/^\./, ''),
        sizeBytes: file.size,
        fileName: file.name,
      });
      setStatus('Uploading the score…');
      await uploadSongFile(created.upload, file);
      setStatus('Parsing the score in your browser…');
      const parsed = await parseScoreFile(file);
      setStatus('Saving the notation…');
      const saved = await api.submitScore(created.songId, parsed);
      onUploaded(saved.song);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>Upload a song</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {status && <Alert severity="info">{status}</Alert>}
        <Typography variant="body2" color="text.secondary">
          Guitar Pro 3–8, MusicXML, and CapXML are supported. PDFs and photos are not.
        </Typography>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          hidden
          onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
        />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Button variant="outlined" onClick={() => inputRef.current?.click()} disabled={busy}>
            Choose file
          </Button>
          <Typography variant="body2" noWrap>
            {file ? file.name : 'No file selected'}
          </Typography>
        </Box>
        <TextField label="Title" value={title} onChange={(event) => setTitle(event.target.value)} fullWidth />
        <TextField label="Artist" value={artist} onChange={(event) => setArtist(event.target.value)} fullWidth />
        <TextField
          select
          label="Folder"
          value={folderId ?? ''}
          onChange={(event) => setFolderId(event.target.value || null)}
          fullWidth
        >
          <MenuItem value="">Unfiled</MenuItem>
          {folders.map((folder) => (
            <MenuItem key={folder.folderId} value={folder.folderId}>
              {folder.name}
            </MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={busy}>
          {busy ? 'Uploading…' : 'Upload'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
