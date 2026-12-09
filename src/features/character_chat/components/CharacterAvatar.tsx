import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import type { Character } from '../domain/types';

const palette = [
  '#c7b8ff',
  '#ffb8e1',
  '#a8e6d4',
  '#ffe3a3',
  '#b8d8ff',
  '#ffd0b8',
  '#e0c3ff',
  '#c1f0e0',
];

export const avatarColor = (name: string): string => {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
};

const usableAvatar = (value?: string): string | undefined => {
  if (!value) return undefined;
  return /^(https?:\/\/|\/|data:image\/|blob:)/i.test(value) ? value : undefined;
};

export interface CharacterAvatarProps {
  character: Character;
  size?: number;
}

export const CharacterAvatar = ({ character, size = 36 }: CharacterAvatarProps) => {
  const src = usableAvatar(character.avatar);
  return (
    <Avatar
      src={src}
      alt={character.name}
      sx={{
        width: size,
        height: size,
        bgcolor: avatarColor(character.name),
        color: '#241c3a',
        fontSize: size * 0.4,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {character.name.slice(0, 1).toUpperCase()}
    </Avatar>
  );
};

export interface GroupAvatarProps {
  characters: Character[];
  size?: number;
}

export const GroupAvatar = ({ characters, size = 36 }: GroupAvatarProps) => {
  const shown = characters.slice(0, 2);
  if (shown.length < 2) {
    return shown[0] ? (
      <CharacterAvatar character={shown[0]} size={size} />
    ) : (
      <Avatar
        sx={{
          width: size,
          height: size,
          bgcolor: 'secondary.main',
          color: 'secondary.contrastText',
          fontWeight: 700,
        }}
      >
        G
      </Avatar>
    );
  }
  const small = Math.max(20, Math.round(size * 0.68));
  return (
    <Box
      sx={{
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
      }}
    >
      <Box sx={{ position: 'absolute', left: 0, top: 0 }}>
        <CharacterAvatar character={shown[0]} size={small} />
      </Box>
      <Box sx={{ position: 'absolute', right: 0, bottom: 0 }}>
        <CharacterAvatar character={shown[1]} size={small} />
      </Box>
    </Box>
  );
};
