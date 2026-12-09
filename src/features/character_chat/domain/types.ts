export type MessageRole = 'user' | 'character' | 'system';

export type ConversationKind = 'single' | 'group';

export type CompletionMode = 'text' | 'chat';

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CharacterDepthPrompt {
  prompt: string;
  depth: number;
  role: 'system' | 'user' | 'assistant';
}

export interface CharacterBookEntry {
  keys: string[];
  secondaryKeys: string[];
  content: string;
  comment?: string;
  enabled: boolean;
  constant: boolean;
  selective: boolean;
  insertionOrder: number;
  caseSensitive: boolean;
}

export interface CharacterBook {
  name?: string;
  entries: CharacterBookEntry[];
}

export interface Character {
  id: string;
  name: string;
  description: string;
  personality: string;
  scenario: string;
  firstMessage: string;
  alternateGreetings: string[];
  exampleMessages: string;
  systemPrompt: string;
  postHistoryInstructions: string;
  creatorNotes: string;
  tags: string[];
  talkativeness: number;
  depthPrompt?: CharacterDepthPrompt;
  characterBook?: CharacterBook;
  avatar?: string;
  sourceFile?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  characterId?: string;
  characterName?: string;
  text: string;
  createdAt: string;
  status?: 'complete' | 'streaming' | 'error';
  error?: string;
}

export interface Conversation {
  id: string;
  kind: ConversationKind;
  title: string;
  characterIds: string[];
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  lastSpeakerId?: string;
}

export interface ChatSettings {
  endpoint: string;
  apiMode: CompletionMode;
  apiKey: string;
  model: string;
  userName: string;
  stream: boolean;
  temperature: number;
  maxTokens: number;
  autoSpeak: boolean;
}
