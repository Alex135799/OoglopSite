import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';

const safeLink = (value: string): string | undefined =>
  /^(https?:\/\/|\/)/i.test(value) ? value : undefined;

const safeImage = (value: string): string | undefined =>
  /^(https?:\/\/|\/|data:image\/|blob:)/i.test(value) ? value : undefined;

const renderInline = (text: string, keyPrefix: string): ReactNode[] => {
  const token = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let index = 0;
  let match: RegExpExecArray | null;

  const pushText = (value: string) => {
    if (value) nodes.push(value);
  };

  while ((match = token.exec(text)) !== null) {
    pushText(text.slice(lastIndex, match.index));
    const key = `${keyPrefix}-${index}`;
    index += 1;
    if (match[1] !== undefined && match[2] !== undefined) {
      const src = safeImage(match[2]);
      if (src) {
        nodes.push(
          <Box
            key={key}
            component="img"
            src={src}
            alt={match[1] || 'Generated image'}
            loading="lazy"
            referrerPolicy="no-referrer"
            sx={{
              display: 'block',
              maxWidth: '100%',
              maxHeight: 420,
              width: 'auto',
              height: 'auto',
              my: 1,
              borderRadius: 2,
              objectFit: 'contain',
            }}
          />,
        );
      } else {
        pushText(match[0]);
      }
    } else if (match[3] !== undefined && match[4] !== undefined) {
      const href = safeLink(match[4]);
      if (href) {
        nodes.push(
          <Link
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: 'inherit', textDecoration: 'underline' }}
          >
            {match[3]}
          </Link>,
        );
      } else {
        pushText(match[0]);
      }
    } else if (match[5] !== undefined) {
      nodes.push(<strong key={key}>{match[5]}</strong>);
    } else if (match[6] !== undefined) {
      nodes.push(<em key={key}>{match[6]}</em>);
    } else if (match[7] !== undefined) {
      nodes.push(
        <Box
          key={key}
          component="code"
          sx={{
            px: 0.5,
            py: 0.1,
            borderRadius: 0.5,
            bgcolor: 'action.hover',
            fontFamily: 'monospace',
            fontSize: '0.85em',
          }}
        >
          {match[7]}
        </Box>,
      );
    }
    lastIndex = match.index + match[0].length;
  }
  pushText(text.slice(lastIndex));
  return nodes;
};

export interface MessageTextProps {
  text: string;
  messageId: string;
}

const hideRawSentinel = (text: string): string =>
  text
    .replace(/<img>[\s\S]*?<\/img>/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');

export const MessageText = ({ text, messageId }: MessageTextProps) => (
  <Typography
    component="div"
    variant="body2"
    sx={{
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
      overflowWrap: 'anywhere',
      lineHeight: 1.55,
      '& img': { verticalAlign: 'middle' },
    }}
  >
    {renderInline(hideRawSentinel(text), messageId)}
  </Typography>
);
