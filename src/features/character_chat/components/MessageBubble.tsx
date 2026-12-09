import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { Character, ChatMessage } from '../domain/types';
import { useChatColors } from '../theme';
import { CharacterAvatar } from './CharacterAvatar';
import { MessageText } from './MessageText';
import { TypingDots } from './TypingDots';

export interface MessageBubbleProps {
  message: ChatMessage;
  character?: Character;
  showName?: boolean;
  onRetry?: () => void;
}

const timeLabel = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const MessageBubble = ({
  message,
  character,
  showName = false,
  onRetry,
}: MessageBubbleProps) => {
  if (message.role === 'system') {
    return (
      <Box sx={{ alignSelf: 'center', maxWidth: '85%', textAlign: 'center', my: 0.5 }}>
        <Typography variant="caption" color="text.secondary">
          {message.text}
        </Typography>
      </Box>
    );
  }

  const colors = useChatColors();
  const isUser = message.role === 'user';
  const isError = message.status === 'error';
  const isStreaming = message.status === 'streaming';
  const name = message.characterName || character?.name || 'Character';

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 1,
        justifyContent: isUser ? 'flex-end' : 'flex-start',
        px: { xs: 0.5, sm: 1 },
      }}
    >
      {!isUser && (
        <Box sx={{ pb: 0.5 }}>
          {character ? (
            <CharacterAvatar character={character} size={32} />
          ) : (
            <Box
              sx={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                bgcolor: 'secondary.main',
                color: 'secondary.contrastText',
                display: 'grid',
                placeItems: 'center',
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {name.slice(0, 1).toUpperCase()}
            </Box>
          )}
        </Box>
      )}
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: isUser ? 'flex-end' : 'flex-start',
          maxWidth: { xs: '86%', sm: '76%', md: '70%' },
          minWidth: 0,
        }}
      >
        {!isUser && showName && (
          <Typography
            variant="caption"
            sx={{ mb: 0.35, ml: 0.5, fontWeight: 700, color: 'text.secondary' }}
          >
            {name}
          </Typography>
        )}
        <Box
          sx={{
            px: { xs: 1.5, sm: 1.75 },
            py: { xs: 1, sm: 1.25 },
            borderRadius: isUser ? '18px 18px 5px 18px' : '18px 18px 18px 5px',
            bgcolor: isUser ? 'primary.main' : isError ? 'error.main' : 'background.paper',
            color: isUser ? 'primary.contrastText' : isError ? 'error.contrastText' : 'text.primary',
            border: isUser ? 'none' : '1px solid',
            borderColor: isError ? 'error.main' : 'divider',
            boxShadow: isUser
              ? `0 2px 10px ${colors.shadowStrong}`
              : `0 1px 3px ${colors.shadowSoft}`,
            wordBreak: 'break-word',
            opacity: isStreaming && !message.text ? 0.9 : 1,
          }}
        >
          {isStreaming && !message.text ? (
            <TypingDots />
          ) : (
            <MessageText text={message.text} messageId={message.id} />
          )}
          {isError && (
            <Box sx={{ mt: 0.5 }}>
              <Typography variant="caption" component="div" sx={{ color: 'inherit', opacity: 0.92 }}>
                {message.error || 'The reply failed.'}
              </Typography>
              {onRetry && (
                <Button
                  size="small"
                  variant="text"
                  color="inherit"
                  onClick={onRetry}
                  sx={{ mt: 0.25, px: 0.5, textDecoration: 'underline' }}
                >
                  Retry
                </Button>
              )}
            </Box>
          )}
        </Box>
        <Typography
          variant="caption"
          sx={{
            mt: 0.3,
            px: 0.5,
            color: 'text.secondary',
            fontSize: '0.66rem',
            visibility: isStreaming ? 'hidden' : 'visible',
          }}
        >
          {timeLabel(message.createdAt)}
        </Typography>
      </Box>
    </Box>
  );
};
