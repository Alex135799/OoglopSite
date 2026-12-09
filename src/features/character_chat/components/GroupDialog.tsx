import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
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

export interface GroupDialogProps {
  open: boolean;
  characters: Character[];
  initialSelectedIds?: string[];
  initialName?: string;
  mode: 'create' | 'edit';
  onClose: () => void;
  onSubmit: (characterIds: string[], name: string) => void;
}

export const GroupDialog = ({
  open,
  characters,
  initialSelectedIds = [],
  initialName = '',
  mode,
  onClose,
  onSubmit,
}: GroupDialogProps) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [selected, setSelected] = useState<string[]>(initialSelectedIds);
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (!open) return;
    setSelected(initialSelectedIds);
    setName(initialName);
  }, [open, initialSelectedIds, initialName]);

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );

  const canSubmit = selected.length >= 2;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>{mode === 'edit' ? 'Edit group chat' : 'New group chat'}</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" icon={false} sx={{ mb: 1.5 }}>
          Pick at least two characters. After you send a message, one character replies
          automatically based on talkativeness, or tap a character in the chat header to
          choose who speaks next.
        </Alert>
        <TextField
          label="Group name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Leave blank to use the character names"
          fullWidth
          size="small"
          sx={{ mb: 1.5 }}
        />
        <List disablePadding>
          {characters.map((character) => {
            const checked = selected.includes(character.id);
            return (
              <ListItemButton
                key={character.id}
                onClick={() => toggle(character.id)}
                sx={{ borderRadius: 2, mb: 0.5 }}
              >
                <Checkbox
                  edge="start"
                  checked={checked}
                  tabIndex={-1}
                  disableRipple
                  onChange={() => toggle(character.id)}
                  onClick={(event) => event.stopPropagation()}
                  slotProps={{ input: { 'aria-label': `Include ${character.name}` } }}
                />
                <ListItemAvatar sx={{ minWidth: 52 }}>
                  <CharacterAvatar character={character} size={40} />
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography component="span" sx={{ fontWeight: 700 }}>
                        {character.name}
                      </Typography>
                      <Chip
                        label={`talk ${character.talkativeness.toFixed(1)}`}
                        size="small"
                        sx={{ height: 19 }}
                      />
                    </Box>
                  }
                  secondary={character.tags.slice(0, 4).join(' · ') || undefined}
                />
              </ListItemButton>
            );
          })}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!canSubmit}
          onClick={() => onSubmit(selected, name)}
        >
          {mode === 'edit' ? 'Save group' : `Create group (${selected.length})`}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
