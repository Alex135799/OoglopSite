import { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { MusicFolder } from '../domain/types';
import { validateFolderChange } from '../domain/folders';

export interface FolderDialogSubmit {
  name: string;
  parentFolderId: string | null;
}

interface FolderDialogProps {
  open: boolean;
  folders: MusicFolder[];
  folder?: MusicFolder | null;
  defaultParentFolderId: string | null;
  onClose: () => void;
  onSave: (input: FolderDialogSubmit) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function FolderDialog({
  open,
  folders,
  folder,
  defaultParentFolderId,
  onClose,
  onSave,
  onDelete,
}: FolderDialogProps) {
  const [name, setName] = useState('');
  const [parentFolderId, setParentFolderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setName(folder?.name ?? '');
    setParentFolderId(folder?.parentFolderId ?? defaultParentFolderId);
    setError(null);
    setSaving(false);
  }, [open, folder, defaultParentFolderId]);

  const parentOptions = useMemo(
    () =>
      folders
        .filter((candidate) => candidate.folderId !== folder?.folderId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [folders, folder?.folderId],
  );

  const submit = async () => {
    const validationError = validateFolderChange({
      folders,
      folderId: folder?.folderId,
      parentFolderId,
      name,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), parentFolderId });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the folder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{folder ? 'Edit folder' : 'New folder'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          label="Folder name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
          fullWidth
        />
        <TextField
          select
          label="Parent folder"
          value={parentFolderId ?? ''}
          onChange={(event) => setParentFolderId(event.target.value || null)}
          fullWidth
        >
          <MenuItem value="">No parent (root)</MenuItem>
          {parentOptions.map((option) => (
            <MenuItem key={option.folderId} value={option.folderId}>
              {option.name}
            </MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between', px: 3, pb: 2 }}>
        <Box>
          {folder && onDelete && (
            <Button
              color="error"
              onClick={async () => {
                setSaving(true);
                try {
                  await onDelete();
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Could not delete the folder.');
                } finally {
                  setSaving(false);
                }
              }}
              disabled={saving}
            >
              Delete
            </Button>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
}
