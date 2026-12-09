import type { ChatCompletionMessage, CompletionMode } from '../domain/types';

export interface CompletionOptions {
  endpoint: string;
  apiKey?: string;
  model?: string;
  mode?: CompletionMode;
  prompt?: string;
  messages?: ChatCompletionMessage[];
  temperature?: number;
  maxTokens?: number;
  stop?: string | string[];
  stream?: boolean;
  signal?: AbortSignal;
  onToken?: (token: string) => void;
  fetchImpl?: typeof fetch;
}

export class CompletionError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'CompletionError';
    this.status = status;
    this.code = code;
  }
}

export const resolveCompletionsUrl = (
  endpoint: string,
  mode: CompletionMode = 'text',
): string => {
  const trimmed = endpoint.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new CompletionError('Set a completion endpoint in Settings.');
  }
  if (/\/chat\/completions$/i.test(trimmed)) {
    return mode === 'chat'
      ? trimmed
      : trimmed.replace(/\/chat\/completions$/i, '/completions');
  }
  if (/\/completions$/i.test(trimmed)) {
    return mode === 'chat'
      ? trimmed.replace(/\/completions$/i, '/chat/completions')
      : trimmed;
  }
  if (/\/v1$/i.test(trimmed)) {
    return `${trimmed}${mode === 'chat' ? '/chat/completions' : '/completions'}`;
  }
  return `${trimmed}/v1${mode === 'chat' ? '/chat/completions' : '/completions'}`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const extractText = (payload: unknown): string => {
  if (typeof payload === 'string') return payload;
  if (!isRecord(payload)) return '';
  const choices = payload.choices;
  if (!Array.isArray(choices) || !choices.length) return '';
  const first = choices[0];
  if (!isRecord(first)) return '';
  if (typeof first.text === 'string') return first.text;
  const message = first.message;
  if (isRecord(message) && typeof message.content === 'string') return message.content;
  const delta = first.delta;
  if (isRecord(delta) && typeof delta.content === 'string') return delta.content;
  return '';
};

const extractError = (payload: unknown): string | undefined => {
  if (!isRecord(payload)) return undefined;
  const error = payload.error;
  if (typeof error === 'string') return error;
  if (isRecord(error) && typeof error.message === 'string') return error.message;
  if (typeof payload.message === 'string') return payload.message;
  if (typeof payload.detail === 'string') return payload.detail;
  return undefined;
};

const readErrorResponse = async (response: Response): Promise<string> => {
  const body = await response.text().catch(() => '');
  if (body) {
    try {
      const message = extractError(JSON.parse(body));
      if (message) return message;
    } catch {
      // Not JSON; use a trimmed copy of the body.
    }
    if (body.trim()) return body.trim().slice(0, 500);
  }
  return `${response.status} ${response.statusText}`.trim();
};

const parseSseLine = (line: string): { done: boolean; text: string } => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith(':')) return { done: false, text: '' };
  if (!trimmed.startsWith('data:')) return { done: false, text: '' };
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === '[DONE]') return { done: payload === '[DONE]', text: '' };
  try {
    return { done: false, text: extractText(JSON.parse(payload)) };
  } catch {
    return { done: false, text: '' };
  }
};

const readStream = async (
  response: Response,
  onToken?: (token: string) => void,
): Promise<string> => {
  if (!response.body) {
    return extractText(await response.json());
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  let finished = false;

  const consume = (line: string) => {
    const parsed = parseSseLine(line);
    if (parsed.done) finished = true;
    if (parsed.text) {
      full += parsed.text;
      onToken?.(parsed.text);
    }
  };

  while (!finished) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      consume(line);
      if (finished) break;
    }
  }
  if (buffer) consume(buffer);
  if (finished) await reader.cancel().catch(() => undefined);
  if (!full) {
    const leftover = decoder.decode();
    if (leftover.trim()) {
      for (const line of leftover.split('\n')) consume(line);
    }
  }
  return full;
};

export const completeText = async ({
  endpoint,
  apiKey,
  model,
  mode = 'text',
  prompt,
  messages,
  temperature = 0.9,
  maxTokens = 400,
  stop,
  stream = true,
  signal,
  onToken,
  fetchImpl = fetch,
}: CompletionOptions): Promise<string> => {
  const url = resolveCompletionsUrl(endpoint, mode);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: stream ? 'text/event-stream, application/json' : 'application/json',
  };
  if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`;

  const body: Record<string, unknown> = {
    model: model?.trim() || 'sillytavern',
    temperature,
    max_tokens: maxTokens,
    ...(stop && (Array.isArray(stop) ? stop.length : stop) ? { stop } : {}),
    stream,
  };
  if (mode === 'chat') {
    if (!messages?.length) {
      throw new CompletionError('Chat mode requires at least one chat message.');
    }
    body.messages = messages;
  } else {
    body.prompt = prompt ?? '';
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify(body),
    });
  } catch (cause) {
    if (signal?.aborted) {
      throw new CompletionError('Generation stopped.', undefined, 'ABORTED');
    }
    throw new CompletionError(
      `Could not reach ${url}. Check the endpoint, CORS, and that the proxy is running.`,
    );
  }

  if (!response.ok) {
    const message = await readErrorResponse(response);
    throw new CompletionError(message, response.status);
  }

  if (!stream) {
    const payload = (await response.json()) as unknown;
    const text = extractText(payload);
    if (!text) {
      throw new CompletionError(
        extractError(payload) || 'The completion endpoint returned an empty reply.',
      );
    }
    return text;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const payload = (await response.json()) as unknown;
    const text = extractText(payload);
    if (!text) {
      throw new CompletionError(
        extractError(payload) || 'The completion endpoint returned an empty reply.',
      );
    }
    return text;
  }

  return readStream(response, onToken);
};
