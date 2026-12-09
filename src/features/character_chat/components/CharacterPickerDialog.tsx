import { useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import type { Character } from '../domain/types';
import { CharacterAvatar } from './CharacterAvatar';
import { UploadIcon } from './icons';

export interface CharacterPickerDialogProps {
  open: boolean;
  characters: Character[];
  onClose: () => void;
  onStartChat: (character: Character) => void;
  onImport: (file: File) => void;
  importError?: string;
  importing?: boolean;
}

const preview = (value: string): string =>
  value
    .replace(/[#*_>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

export const CharacterPickerDialog = ({
  open,
  characters,
  onClose,
  onStartChat,
  onImport,
  importError,
  importing = false,
}: CharacterPickerDialogProps) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return characters;
    return characters.filter((character) =>
      [character.name, character.description, character.tags.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [characters, query]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Start a chat</DialogTitle>
      <DialogContent dividers>
        <TextField
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search characters"
          size="small"
          fullWidth
          slotProps={{ htmlInput: { 'aria-label': 'Search characters' } }}
          sx={{ mb: 1.5 }}
        />
        {importError && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {importError}
          </Alert>
        )}
        {filtered.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            No characters match that search.
          </Typography>
        ) : (
          <List disablePadding>
            {filtered.map((character) => (
              <ListItemButton
                key={character.id}
                onClick={() => onStartChat(character)}
                sx={{ alignItems: 'flex-start', borderRadius: 2, mb: 0.5 }}
              >
                <ListItemAvatar sx={{ minWidth: 56 }}>
                  <CharacterAvatar character={character} size={44} />
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography component="span" sx={{ fontWeight: 700 }}>
                        {character.name}
                      </Typography>
                      {character.tags.slice(0, 3).map((tag) => (
                        <Chip key={tag} label={tag} size="small" sx={{ height: 19 }} />
                      ))}
                    </Box>
                  }
                  secondary={preview(
                    character.description || character.personality || character.creatorNotes,
                  )}
                  slotProps={{ secondary: { sx: { mt: 0.5 } } }}
                />
              </ListItemButton>
            ))}
          </List>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".json,.png,application/json,image/png"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onImport(file);
            event.target.value = '';
          }}
        />
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between' }}>
        <Button
          startIcon={<UploadIcon />}
          onClick={() => inputRef.current?.click()}
          disabled={importing}
        >
          {importing ? 'Importing…' : 'Import card'}
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};
