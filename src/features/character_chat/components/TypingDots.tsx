import Box from '@mui/material/Box';
import { keyframes } from '@mui/material/styles';

const bounce = keyframes`
  0%, 80%, 100% { transform: scale(0.6); opacity: 0.45; }
  40% { transform: scale(1); opacity: 1; }
`;

export const TypingDots = () => (
  <Box
    aria-label="Typing"
    role="status"
    sx={{ display: 'inline-flex', gap: 0.5, alignItems: 'center', py: 0.5 }}
  >
    {[0, 1, 2].map((index) => (
      <Box
        key={index}
        sx={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          bgcolor: 'text.secondary',
          animation: `${bounce} 1.2s infinite`,
          animationDelay: `${index * 0.15}s`,
        }}
      />
    ))}
  </Box>
);
