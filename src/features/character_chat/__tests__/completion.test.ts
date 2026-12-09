import { describe, expect, it, vi } from 'vitest';
import {
  completeText,
  CompletionError,
  resolveCompletionsUrl,
} from '../api/completion';

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const streamResponse = (chunks: string[]): Response => {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    },
  );
};

describe('resolveCompletionsUrl', () => {
  it('normalizes base, /v1 and full URLs', () => {
    expect(resolveCompletionsUrl('http://host:8100')).toBe(
      'http://host:8100/v1/completions',
    );
    expect(resolveCompletionsUrl('http://host:8100/v1/')).toBe(
      'http://host:8100/v1/completions',
    );
    expect(resolveCompletionsUrl('http://host:8100/v1/completions')).toBe(
      'http://host:8100/v1/completions',
    );
  });

  it('switches between text and chat completion paths', () => {
    expect(resolveCompletionsUrl('http://host:8100', 'chat')).toBe(
      'http://host:8100/v1/chat/completions',
    );
    expect(resolveCompletionsUrl('http://host:8100/v1', 'chat')).toBe(
      'http://host:8100/v1/chat/completions',
    );
    expect(resolveCompletionsUrl('http://host:8100/v1/completions', 'chat')).toBe(
      'http://host:8100/v1/chat/completions',
    );
    expect(resolveCompletionsUrl('http://host:8100/v1/chat/completions', 'text')).toBe(
      'http://host:8100/v1/completions',
    );
  });

  it('rejects an empty endpoint', () => {
    expect(() => resolveCompletionsUrl('   ')).toThrow(CompletionError);
  });
});

describe('completeText', () => {
  it('sends a non-streaming request and reads choice text', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ choices: [{ text: 'hello there' }] }),
    );
    const fetchImpl = fetchMock as unknown as typeof fetch;

    const result = await completeText({
      endpoint: 'http://host:8100/v1',
      apiKey: 'secret',
      model: 'test-model',
      prompt: 'say hi',
      stop: ['\nYou:'],
      stream: false,
      fetchImpl,
    });

    expect(result).toBe('hello there');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://host:8100/v1/completions');
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer secret');
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      model: 'test-model',
      prompt: 'say hi',
      stop: ['\nYou:'],
      stream: false,
    });
  });

  it('sends chat-completion messages and reads message content', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ choices: [{ message: { content: 'chat reply' } }] }),
    );
    const fetchImpl = fetchMock as unknown as typeof fetch;

    const result = await completeText({
      endpoint: 'http://host:8100/v1',
      mode: 'chat',
      messages: [
        { role: 'system', content: 'system prompt' },
        { role: 'user', content: 'hello' },
      ],
      stream: false,
      fetchImpl,
    });

    expect(result).toBe('chat reply');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://host:8100/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    expect(body.prompt).toBeUndefined();
    expect(body.messages).toEqual([
      { role: 'system', content: 'system prompt' },
      { role: 'user', content: 'hello' },
    ]);
  });

  it('streams chat-completion deltas', async () => {
    const fetchImpl = vi.fn(async () =>
      streamResponse([
        'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
        'data: [DONE]\n\n',
      ]),
    ) as unknown as typeof fetch;

    const result = await completeText({
      endpoint: 'http://host:8100/v1',
      mode: 'chat',
      messages: [{ role: 'user', content: 'hello' }],
      stream: true,
      fetchImpl,
    });

    expect(result).toBe('Hello');
  });

  it('requires chat messages in chat mode', async () => {
    await expect(
      completeText({
        endpoint: 'http://host:8100/v1',
        mode: 'chat',
        stream: false,
        fetchImpl: vi.fn() as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/at least one chat message/);
  });

  it('streams SSE chunks and calls onToken', async () => {
    const fetchImpl = vi.fn(async () =>
      streamResponse([
        'data: {"choices":[{"text":"Hel"}]}\n\n',
        'data: {"choices":[{"text":"',
        'lo"}]}\n\n',
        'data: [DONE]\n\n',
      ]),
    ) as unknown as typeof fetch;
    const onToken = vi.fn();

    const result = await completeText({
      endpoint: 'http://host:8100/v1',
      prompt: 'say hi',
      stream: true,
      onToken,
      fetchImpl,
    });

    expect(result).toBe('Hello');
    expect(onToken.mock.calls.map(([token]) => token)).toEqual(['Hel', 'lo']);
  });

  it('falls back to JSON when the stream response is JSON', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ text: 'non-streamed' }] }),
    ) as unknown as typeof fetch;

    await expect(
      completeText({
        endpoint: 'http://host:8100/v1',
        prompt: 'say hi',
        stream: true,
        fetchImpl,
      }),
    ).resolves.toBe('non-streamed');
  });

  it('surfaces server errors', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { message: 'bad key' } }, 401),
    ) as unknown as typeof fetch;

    await expect(
      completeText({
        endpoint: 'http://host:8100/v1',
        prompt: 'say hi',
        stream: false,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ message: 'bad key', status: 401 });
  });

  it('surfaces network errors', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;

    await expect(
      completeText({
        endpoint: 'http://host:8100/v1',
        prompt: 'say hi',
        stream: false,
        fetchImpl,
      }),
    ).rejects.toThrow(/Could not reach/);
  });

  it('marks aborted requests', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('Aborted', 'AbortError');
    }) as unknown as typeof fetch;

    await expect(
      completeText({
        endpoint: 'http://host:8100/v1',
        prompt: 'say hi',
        stream: true,
        signal: controller.signal,
        fetchImpl,
      }),
    ).rejects.toMatchObject({ code: 'ABORTED' });
  });

  it('rejects an empty completion', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [] }),
    ) as unknown as typeof fetch;

    await expect(
      completeText({
        endpoint: 'http://host:8100/v1',
        prompt: 'say hi',
        stream: false,
        fetchImpl,
      }),
    ).rejects.toThrow(/empty reply/);
  });
});
