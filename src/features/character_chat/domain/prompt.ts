import type {
  Character,
  CharacterBookEntry,
  ChatCompletionMessage,
  ChatMessage,
} from './types';

export interface BuildPromptOptions {
  character: Character;
  participants?: Character[];
  messages: ChatMessage[];
  userName: string;
  group?: boolean;
}

const substitute = (text: string, character: Character, userName: string): string =>
  text.replaceAll('{{char}}', character.name).replaceAll('{{user}}', userName);

const section = (title: string, body: string): string =>
  body.trim() ? `### ${title}\n${body.trim()}` : '';

const truncate = (value: string, limit: number): string => {
  const clean = value.trim();
  return clean.length > limit ? `${clean.slice(0, limit).trimEnd()}…` : clean;
};

const formatActiveCharacter = (
  character: Character,
  userName: string,
): string => {
  const blocks = [
    `Name: ${character.name}`,
    section('Description', substitute(character.description, character, userName)),
    section('Personality', substitute(character.personality, character, userName)),
    section('Scenario', substitute(character.scenario, character, userName)),
  ].filter(Boolean);
  return blocks.join('\n\n');
};

const formatOtherCharacters = (
  character: Character,
  participants: Character[],
  userName: string,
): string => {
  const others = participants.filter((participant) => participant.id !== character.id);
  if (!others.length) return '';
  const lines = others.map((other) => {
    const details = [
      other.description && truncate(substitute(other.description, other, userName), 420),
      other.personality && truncate(substitute(other.personality, other, userName), 220),
    ]
      .filter(Boolean)
      .join(' | ');
    return `- ${other.name}${details ? `: ${details}` : ''}`;
  });
  return `### Other people in the group chat\n${lines.join('\n')}`;
};

const matchesEntry = (
  entry: CharacterBookEntry,
  scanText: string,
): boolean => {
  const source = entry.caseSensitive ? scanText : scanText.toLowerCase();
  const matchesKey = (key: string): boolean => {
    const needle = entry.caseSensitive ? key : key.toLowerCase();
    return needle.length > 0 && source.includes(needle);
  };
  if (entry.constant) return true;
  if (!entry.keys.length) return false;
  if (!entry.keys.some(matchesKey)) return false;
  if (entry.selective && entry.secondaryKeys.length) {
    return entry.secondaryKeys.some(matchesKey);
  }
  return true;
};

export const collectLoreEntries = (
  character: Character,
  messages: ChatMessage[],
): CharacterBookEntry[] => {
  const entries = character.characterBook?.entries ?? [];
  if (!entries.length) return [];
  const scanText = messages
    .slice(-8)
    .map((message) => message.text)
    .join('\n');
  return entries.filter((entry) => entry.enabled && matchesEntry(entry, scanText));
};

const formatLore = (
  character: Character,
  userName: string,
  messages: ChatMessage[],
): string => {
  const entries = collectLoreEntries(character, messages);
  if (!entries.length) return '';
  return `### World info\n${entries
    .map((entry) => substitute(entry.content, character, userName))
    .join('\n\n')}`;
};

const formatHistory = (
  character: Character,
  userName: string,
  messages: ChatMessage[],
): string[] => {
  const lines: string[] = [];
  for (const message of messages) {
    if (message.status === 'error') continue;
    const text = message.text.trim();
    if (!text) continue;
    if (message.role === 'user') {
      lines.push(`${userName}: ${text}`);
    } else if (message.role === 'character') {
      lines.push(`${message.characterName || character.name}: ${text}`);
    } else {
      lines.push(`[System: ${text}]`);
    }
  }
  const depth = character.depthPrompt;
  if (depth?.prompt) {
    const index = Math.max(0, lines.length - depth.depth);
    lines.splice(index, 0, substitute(depth.prompt, character, userName));
  }
  return lines;
};

interface InstructionParts {
  safeUserName: string;
  systemPrompt: string;
  blocks: string[];
  finalInstructions: string;
}

const buildInstructionParts = ({
  character,
  participants = [character],
  messages,
  userName,
  group = false,
}: BuildPromptOptions): InstructionParts => {
  const safeUserName = userName.trim() || 'You';
  const defaultInstruction = group
    ? `You are ${character.name}. Write only ${character.name}'s next message in a group chat with ${safeUserName}. Stay in character.`
    : `You are ${character.name}. Write only ${character.name}'s next reply in a chat with ${safeUserName}. Do not write ${safeUserName}'s lines. Stay in character.`;

  const systemPrompt = character.systemPrompt
    ? `${substitute(character.systemPrompt, character, safeUserName)}\n\n${defaultInstruction}`
    : defaultInstruction;

  const groupRules = group
    ? [
        '### Group chat rules',
        `You are ${character.name}. Other participants: ${participants
          .filter((participant) => participant.id !== character.id)
          .map((participant) => participant.name)
          .join(', ')}.`,
        '- Reply only as your character.',
        `- Never write dialogue, thoughts, or actions for ${safeUserName} or the other characters.`,
        '- Keep continuity with the whole group history and react in character.',
        '- One message per turn. Keep it natural for the conversation.',
      ].join('\n')
    : '';

  const blocks = [
    `### Character\n${formatActiveCharacter(character, safeUserName)}`,
    formatOtherCharacters(character, participants, safeUserName),
    groupRules,
    formatLore(character, safeUserName, messages),
    section(
      'Example dialogue',
      substitute(character.exampleMessages, character, safeUserName),
    ),
  ].filter((block) => block.trim().length > 0);

  return {
    safeUserName,
    systemPrompt,
    blocks,
    finalInstructions: section(
      'Final instructions',
      substitute(character.postHistoryInstructions, character, safeUserName),
    ),
  };
};

export const buildPrompt = (options: BuildPromptOptions): string => {
  const { character, messages } = options;
  const parts = buildInstructionParts(options);
  const blocks = [
    ...parts.blocks,
    section(
      'Conversation so far',
      formatHistory(character, parts.safeUserName, messages).join('\n'),
    ),
    parts.finalInstructions,
    `${character.name}:`,
  ].filter((block) => block.trim().length > 0);

  return `${parts.systemPrompt}\n\n${blocks.join('\n\n')}\n`;
};

const formatChatHistory = (
  character: Character,
  userName: string,
  messages: ChatMessage[],
  group: boolean,
): ChatCompletionMessage[] => {
  const history: ChatCompletionMessage[] = [];
  for (const message of messages) {
    if (message.status === 'error') continue;
    const text = message.text.trim();
    if (!text) continue;
    if (message.role === 'user') {
      history.push({ role: 'user', content: group ? `${userName}: ${text}` : text });
    } else if (message.role === 'character') {
      if (message.characterId === character.id) {
        history.push({ role: 'assistant', content: text });
      } else {
        history.push({
          role: 'user',
          content: `${message.characterName || 'Character'}: ${text}`,
        });
      }
    } else {
      history.push({ role: 'system', content: text });
    }
  }
  return history;
};

export const buildChatMessages = (options: BuildPromptOptions): ChatCompletionMessage[] => {
  const { character, messages, group = false } = options;
  const parts = buildInstructionParts(options);
  const depth = character.depthPrompt?.prompt
    ? substitute(character.depthPrompt.prompt, character, parts.safeUserName)
    : '';
  const responseRule = [
    '### Response rules',
    `Write only ${character.name}'s next message.`,
    `Do not write ${parts.safeUserName}'s lines or other characters' lines.`,
    'Stay in character and keep the reply natural for the conversation.',
  ].join('\n');

  const systemContent = [
    parts.systemPrompt,
    ...parts.blocks,
    parts.finalInstructions,
    depth,
    responseRule,
  ]
    .filter((block) => block.trim().length > 0)
    .join('\n\n');

  const history = formatChatHistory(character, parts.safeUserName, messages, group);
  if (!history.length) {
    history.push({ role: 'user', content: `Start the conversation as ${character.name}.` });
  }
  return [{ role: 'system', content: systemContent }, ...history];
};

export const sanitizeReply = (
  text: string,
  characterName: string,
  userName = 'You',
): string => {
  let result = text.replace(/\r\n/g, '\n').trim();
  result = result.replace(/^<START>\s*/i, '').replace(/\s*<START>\s*$/i, '');
  const escape = characterName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (escape) {
    result = result.replace(new RegExp(`^\\s*${escape}\\s*:\\s*`, 'i'), '');
  }
  result = result.replace(/^\s*\{\{char\}\}\s*:\s*/i, '');
  result = result.replaceAll('{{char}}', characterName);
  if (userName) result = result.replaceAll('{{user}}', userName);
  return result.trim();
};

export const pickGreeting = (character: Character, random = Math.random): string => {
  const greetings = [character.firstMessage, ...character.alternateGreetings].filter(
    (greeting) => greeting.trim().length > 0,
  );
  if (!greetings.length) return '';
  const index = Math.min(greetings.length - 1, Math.floor(random() * greetings.length));
  return greetings[index];
};
