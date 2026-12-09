import { useEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { Character, ChatMessage } from '../domain/types';
import { useChatColors } from '../theme';
import { MessageBubble } from './MessageBubble';

export interface MessageListProps {
  conversationId: string;
  messages: ChatMessage[];
  charactersById: Map<string, Character>;
  showNames?: boolean;
  onRetry: (message: ChatMessage) => void;
}

export const MessageList = ({
  conversationId,
  messages,
  charactersById,
  showNames = false,
  onRetry,
}: MessageListProps) => {
  const colors = useChatColors();
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    stickToBottom.current = true;
    bottomRef.current?.scrollIntoView?.({ block: 'end' });
  }, [conversationId]);

  useEffect(() => {
    if (stickToBottom.current) bottomRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages]);

  const handleScroll = () => {
    const element = containerRef.current;
    if (!element) return;
    stickToBottom.current =
      element.scrollHeight - element.scrollTop - element.clientHeight < 140;
  };

  return (
    <Box
      ref={containerRef}
      onScroll={handleScroll}
      aria-live="polite"
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        px: { xs: 1, sm: 2, md: 4 },
        py: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 1.25,
        bgcolor: colors.background,
        backgroundImage: colors.conversationBackground,
      }}
    >
      {messages.length === 0 ? (
        <Box
          sx={{
            flex: 1,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
            color: 'text.secondary',
          }}
        >
          <Box>
            <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
              No messages yet
            </Typography>
            <Typography variant="body2">Send the first message to start the chat.</Typography>
          </Box>
        </Box>
      ) : (
        messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            character={message.characterId ? charactersById.get(message.characterId) : undefined}
            showName={showNames}
            onRetry={
              message.status === 'error' && message.role === 'character'
                ? () => onRetry(message)
                : undefined
            }
          />
        ))
      )}
      <div ref={bottomRef} />
    </Box>
  );
};
