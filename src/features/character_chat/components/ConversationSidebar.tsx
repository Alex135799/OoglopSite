import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import type { Character, Conversation } from '../domain/types';
import { CharacterAvatar, GroupAvatar } from './CharacterAvatar';
import { AddIcon, DeleteIcon, GroupIcon, SettingsIcon } from './icons';

export interface ConversationSidebarProps {
  open: boolean;
  mobile: boolean;
  characters: Character[];
  conversations: Conversation[];
  activeId?: string;
  activeCharacterId?: string;
  onClose: () => void;
  onSelectConversation: (id: string) => void;
  onSelectCharacter: (character: Character) => void;
  onNewChat: () => void;
  onNewGroup: () => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
}

const preview = (conversation: Conversation): string => {
  const message = [...conversation.messages]
    .reverse()
    .find((item) => item.text.trim() && item.status !== 'error');
  if (!message) return 'No messages yet';
  return message.text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[image]')
    .replace(/<img>[\s\S]*?<\/img>/gi, '[image]')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
};

export const ConversationSidebar = ({
  open,
  mobile,
  characters,
  conversations,
  activeId,
  activeCharacterId,
  onClose,
  onSelectConversation,
  onSelectCharacter,
  onNewChat,
  onNewGroup,
  onDeleteConversation,
  onOpenSettings,
}: ConversationSidebarProps) => {
  const charactersById = new Map(characters.map((character) => [character.id, character]));

  const content = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box sx={{ px: 2, pt: 2, pb: 1 }}>
        <Typography variant="h6" component="div" sx={{ fontWeight: 800, lineHeight: 1.1 }}>
          Character Chat
        </Typography>
        <Typography variant="caption" color="text.secondary">
          SillyTavern cards · local proxy
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, mt: 1.5 }}>
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={onNewChat}
            sx={{ flex: 1 }}
          >
            New
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<GroupIcon />}
            onClick={onNewGroup}
            sx={{ flex: 1 }}
          >
            Group
          </Button>
        </Box>
      </Box>
      <Divider />
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1, py: 1 }}>
        <Typography
          variant="overline"
          sx={{ display: 'block', px: 1, color: 'text.secondary', lineHeight: 1.8 }}
        >
          Characters
        </Typography>
        <List dense disablePadding>
          {characters.map((character) => (
            <ListItemButton
              key={character.id}
              selected={character.id === activeCharacterId}
              onClick={() => onSelectCharacter(character)}
              sx={{ borderRadius: 2, mb: 0.25, py: 0.5 }}
            >
              <ListItemAvatar sx={{ minWidth: 44 }}>
                <CharacterAvatar character={character} size={32} />
              </ListItemAvatar>
              <ListItemText
                primary={character.name}
                secondary={character.tags.slice(0, 2).join(' · ') || undefined}
                slotProps={{
                  primary: { noWrap: true, sx: { fontWeight: 600, fontSize: '0.9rem' } },
                  secondary: { noWrap: true, sx: { fontSize: '0.72rem' } },
                }}
              />
            </ListItemButton>
          ))}
        </List>

        <Typography
          variant="overline"
          sx={{ display: 'block', px: 1, mt: 1.5, color: 'text.secondary', lineHeight: 1.8 }}
        >
          Chats
        </Typography>
        {conversations.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ px: 1, py: 1 }}>
            No chats yet.
          </Typography>
        ) : (
          <List dense disablePadding>
            {conversations.map((conversation) => {
              const participants = conversation.characterIds
                .map((id) => charactersById.get(id))
                .filter((character): character is Character => character !== undefined);
              const isGroup = conversation.kind === 'group';
              return (
                <ListItem
                  key={conversation.id}
                  disablePadding
                  secondaryAction={
                    <IconButton
                      edge="end"
                      size="small"
                      aria-label={`Delete ${conversation.title}`}
                      onClick={() => onDeleteConversation(conversation.id)}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  }
                  sx={{ mb: 0.25 }}
                >
                  <ListItemButton
                    selected={conversation.id === activeId}
                    onClick={() => onSelectConversation(conversation.id)}
                    sx={{ borderRadius: 2, pr: 6 }}
                  >
                    <ListItemAvatar sx={{ minWidth: 44 }}>
                      {isGroup ? (
                        <GroupAvatar characters={participants} size={32} />
                      ) : participants[0] ? (
                        <CharacterAvatar character={participants[0]} size={32} />
                      ) : (
                        <GroupAvatar characters={[]} size={32} />
                      )}
                    </ListItemAvatar>
                    <ListItemText
                      primary={conversation.title}
                      secondary={preview(conversation)}
                      slotProps={{
                        primary: {
                          noWrap: true,
                          sx: { fontWeight: 600, fontSize: '0.88rem' },
                        },
                        secondary: { noWrap: true, sx: { fontSize: '0.72rem' } },
                      }}
                    />
                  </ListItemButton>
                </ListItem>
              );
            })}
          </List>
        )}
      </Box>
      <Divider />
      <Box sx={{ p: 1 }}>
        <Button
          fullWidth
          size="small"
          color="inherit"
          startIcon={<SettingsIcon />}
          onClick={onOpenSettings}
          sx={{ justifyContent: 'flex-start' }}
        >
          Settings
        </Button>
      </Box>
    </Box>
  );

  return (
    <Drawer
      variant={mobile ? 'temporary' : 'permanent'}
      open={mobile ? open : true}
      onClose={onClose}
      ModalProps={mobile ? { keepMounted: true } : undefined}
      sx={{
        width: mobile ? 300 : 300,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: 300,
          maxWidth: '88vw',
          boxSizing: 'border-box',
          borderRight: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        },
      }}
    >
      {content}
    </Drawer>
  );
};
