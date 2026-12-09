import { pickGreeting } from './prompt';
import type {
  Character,
  ChatMessage,
  Conversation,
  ConversationKind,
  MessageRole,
} from './types';

export const createId = (prefix = 'id'): string => {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return `${prefix}-${random}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export interface CreateMessageInput {
  role: MessageRole;
  text: string;
  character?: Character;
  status?: ChatMessage['status'];
}

export const createMessage = ({
  role,
  text,
  character,
  status = 'complete',
}: CreateMessageInput): ChatMessage => ({
  id: createId('msg'),
  role,
  characterId: character?.id,
  characterName: character?.name,
  text,
  createdAt: new Date().toISOString(),
  status,
});

export const conversationTitle = (
  characters: Character[],
  kind: ConversationKind,
): string => {
  if (kind === 'single') return characters[0]?.name ?? 'New chat';
  if (characters.length === 1) return characters[0].name;
  if (characters.length === 2) return `${characters[0].name} & ${characters[1].name}`;
  return `${characters[0]?.name ?? 'Group'} + ${characters.length - 1} others`;
};

export const createConversation = (
  characters: Character[],
  kind: ConversationKind,
  title?: string,
  random: () => number = Math.random,
): Conversation => {
  const now = new Date().toISOString();
  const first = characters[0];
  const greeting = first ? pickGreeting(first, random) : '';
  const messages = greeting && first
    ? [createMessage({ role: 'character', text: greeting, character: first })]
    : [];
  return {
    id: createId('chat'),
    kind,
    title: title?.trim() || conversationTitle(characters, kind),
    characterIds: characters.map((character) => character.id),
    messages,
    createdAt: now,
    updatedAt: now,
    lastSpeakerId: greeting && first ? first.id : undefined,
  };
};
