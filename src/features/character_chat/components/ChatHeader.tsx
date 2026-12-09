import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import type { Character, Conversation } from '../domain/types';
import { CharacterAvatar, GroupAvatar } from './CharacterAvatar';
import { AddIcon, GroupIcon, MenuIcon, PeopleIcon, SettingsIcon } from './icons';

export interface ChatHeaderProps {
  conversation: Conversation;
  participants: Character[];
  busy: boolean;
  autoSpeak: boolean;
  onOpenSidebar: () => void;
  onOpenCharacters: () => void;
  onOpenGroup: () => void;
  onOpenSettings: () => void;
  onNewChat: () => void;
  onSpeak: (character: Character) => void;
  onToggleAutoSpeak: (value: boolean) => void;
}

export const ChatHeader = ({
  conversation,
  participants,
  busy,
  autoSpeak,
  onOpenSidebar,
  onOpenCharacters,
  onOpenGroup,
  onOpenSettings,
  onNewChat,
  onSpeak,
  onToggleAutoSpeak,
}: ChatHeaderProps) => {
  const isGroup = conversation.kind === 'group';
  const first = participants[0];
  const subtitle = isGroup
    ? participants.map((character) => character.name).join(', ')
    : first?.tags.slice(0, 4).join(' · ') || 'Single chat';

  return (
    <Paper
      square
      elevation={0}
      sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: { xs: 1, sm: 2 },
          py: 1,
          minHeight: 60,
        }}
      >
        <IconButton
          aria-label="Open chats"
          onClick={onOpenSidebar}
          sx={{ display: { md: 'none' } }}
        >
          <MenuIcon />
        </IconButton>
        {isGroup ? (
          <GroupAvatar characters={participants} size={40} />
        ) : first ? (
          <CharacterAvatar character={first} size={40} />
        ) : (
          <GroupAvatar characters={[]} size={40} />
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            variant="subtitle1"
            component="h1"
            sx={{ fontWeight: 700, lineHeight: 1.2 }}
            noWrap
          >
            {conversation.title}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            {isGroup ? `Group · ${subtitle}` : subtitle}
          </Typography>
        </Box>
        <IconButton
          aria-label="New chat"
          onClick={onNewChat}
          sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
        >
          <AddIcon />
        </IconButton>
        <IconButton
          aria-label="Switch character"
          onClick={onOpenCharacters}
          sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
        >
          <PeopleIcon />
        </IconButton>
        <IconButton aria-label="Group settings" onClick={onOpenGroup}>
          <GroupIcon />
        </IconButton>
        <IconButton aria-label="Chat settings" onClick={onOpenSettings}>
          <SettingsIcon />
        </IconButton>
      </Box>
      {isGroup && participants.length > 0 && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            px: { xs: 1, sm: 2 },
            pb: 1,
          }}
        >
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={autoSpeak}
                onChange={(event) => onToggleAutoSpeak(event.target.checked)}
                slotProps={{ input: { 'aria-label': 'Auto group replies' } }}
              />
            }
            label="Auto"
            sx={{
              m: 0,
              flexShrink: 0,
              '& .MuiFormControlLabel-label': { fontSize: '0.75rem' },
            }}
          />
          <Box sx={{ flex: 1, minWidth: 0, overflowX: 'auto' }}>
            <Stack direction="row" spacing={0.75} sx={{ width: 'max-content' }}>
              {participants.map((character) => (
                <Chip
                  key={character.id}
                  size="small"
                  avatar={<CharacterAvatar character={character} size={20} />}
                  label={character.name}
                  onClick={() => onSpeak(character)}
                  disabled={busy}
                  variant="outlined"
                  color="primary"
                  sx={{ flexShrink: 0 }}
                />
              ))}
            </Stack>
          </Box>
        </Box>
      )}
    </Paper>
  );
};
