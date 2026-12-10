import { GoogleGenAI, type Part, type Schema } from '@google/genai';
import type { GeminiModelOption } from '@/types/arena';

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Đã hủy tác vụ.', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Đã hủy tác vụ.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function stripJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function isRetryableStatusError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('rate limit')
  );
}

export async function generateStructuredJson<T>(params: {
  apiKey: string;
  model: GeminiModelOption;
  parts: Part[];
  systemInstruction: string;
  responseSchema: Schema;
  signal?: AbortSignal;
  maxRetries?: number;
}): Promise<T> {
  const {
    apiKey,
    model,
    parts,
    systemInstruction,
    responseSchema,
    signal,
    maxRetries = 2,
  } = params;

  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (signal?.aborted) {
      throw new DOMException('Người dùng đã hủy quá trình xử lý.', 'AbortError');
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.25,
        },
      });

      const text = response.text;
      if (!text || !text.trim()) {
        throw new Error('Gemini trả về phản hồi rỗng.');
      }

      const cleaned = stripJsonFences(text);
      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastError = err;
      if (signal?.aborted) {
        throw new DOMException('Đã hủy tác vụ.', 'AbortError');
      }
      if (attempt < maxRetries && isRetryableStatusError(err)) {
        const delayMs = 1500 * Math.pow(2, attempt);
        await sleepWithAbort(delayMs, signal);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Lỗi không xác định khi gọi Gemini API.');
}

export async function generateSocraticReply(params: {
  apiKey: string;
  model: GeminiModelOption;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userMessage: string;
  signal?: AbortSignal;
}): Promise<string> {
  const { apiKey, model, systemInstruction, history, userMessage, signal } =
    params;

  if (signal?.aborted) {
    throw new DOMException('Đã hủy yêu cầu.', 'AbortError');
  }

  const ai = new GoogleGenAI({ apiKey });
  const contents = [
    ...history.map((msg) => ({
      role: msg.role,
      parts: [{ text: msg.text }],
    })),
    { role: 'user' as const, parts: [{ text: userMessage }] },
  ];

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      temperature: 0.35,
    },
  });

  const reply = response.text?.trim();
  if (!reply) {
    throw new Error('Gia sư AI không trả về nội dung.');
  }
  return reply;
}
