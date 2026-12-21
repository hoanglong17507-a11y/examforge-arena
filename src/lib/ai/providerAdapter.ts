import { GoogleGenAI, type Part, type Schema } from '@google/genai';
import type { AiProviderProfile } from '@/types/arena';

export type QuotaStatusCode = 401 | 402 | 403 | 429;

export class AiQuotaError extends Error {
  public readonly statusCode: QuotaStatusCode;
  public readonly providerLabel: string;

  constructor(
    statusCode: QuotaStatusCode,
    providerLabel: string,
    message: string
  ) {
    super(message);
    this.name = 'AiQuotaError';
    this.statusCode = statusCode;
    this.providerLabel = providerLabel;
  }
}

export type UnifiedContentPart =
  | { type: 'text'; text: string }
  | { type: 'pdf_base64'; base64: string; mimeType: 'application/pdf' }
  | { type: 'image_base64'; base64: string; mimeType: string };

function stripJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace > 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function classifyQuotaStatus(
  statusOrMsg: number | string
): QuotaStatusCode | null {
  const str = String(statusOrMsg).toLowerCase();
  if (
    statusOrMsg === 402 ||
    str.includes('402') ||
    str.includes('insufficient_quota') ||
    str.includes('payment required') ||
    str.includes('exceeded your current quota') ||
    str.includes('credit') ||
    str.includes('billing')
  ) {
    return 402;
  }
  if (
    statusOrMsg === 429 ||
    str.includes('429') ||
    str.includes('resource_exhausted') ||
    str.includes('rate limit') ||
    str.includes('too many requests') ||
    str.includes('quota') ||
    str.includes('exhausted')
  ) {
    return 429;
  }
  if (
    statusOrMsg === 401 ||
    str.includes('401') ||
    str.includes('invalid_api_key') ||
    str.includes('api_key_invalid') ||
    str.includes('api key not valid') ||
    str.includes('unauthorized')
  ) {
    return 401;
  }
  if (
    statusOrMsg === 403 ||
    str.includes('403') ||
    str.includes('permission_denied') ||
    str.includes('forbidden')
  ) {
    return 403;
  }
  return null;
}

function getSdkErrorStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const candidate = (err as { status?: unknown; code?: unknown }).status;
  if (typeof candidate === 'number') return candidate;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'number') return code;
  return null;
}

function isTransientNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('503') || msg.includes('unavailable') || msg.includes('overloaded');
}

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

function toGeminiParts(parts: UnifiedContentPart[]): Part[] {
  return parts.map((p) => {
    if (p.type === 'text') return { text: p.text };
    return {
      inlineData: {
        mimeType: p.mimeType,
        data: p.base64,
      },
    };
  });
}

type OpenAiContentItem =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

function toOpenAiContent(parts: UnifiedContentPart[]): OpenAiContentItem[] {
  const result: OpenAiContentItem[] = [];
  for (const p of parts) {
    if (p.type === 'text') {
      result.push({ type: 'text', text: p.text });
    } else if (p.type === 'image_base64') {
      result.push({
        type: 'image_url',
        image_url: { url: `data:${p.mimeType};base64,${p.base64}` },
      });
    } else {
      result.push({
        type: 'text',
        text: '[PDF đính kèm đã được chuyển thành ảnh trang tương ứng]',
      });
    }
  }
  return result;
}

export async function callProviderStructuredJson<T>(params: {
  profile: AiProviderProfile;
  modelOverride?: string;
  parts: UnifiedContentPart[];
  systemInstruction: string;
  geminiSchema: Schema;
  jsonSchemaHint: string;
  signal?: AbortSignal;
}): Promise<T> {
  const {
    profile,
    modelOverride,
    parts,
    systemInstruction,
    geminiSchema,
    jsonSchemaHint,
    signal,
  } = params;

  const modelName = modelOverride || profile.model;

  if (profile.kind === 'gemini_native') {
    const ai = new GoogleGenAI({ apiKey: profile.apiKey });
    for (let attempt = 0; attempt <= 1; attempt += 1) {
      if (signal?.aborted) {
        throw new DOMException('Đã hủy tác vụ.', 'AbortError');
      }
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [{ role: 'user', parts: toGeminiParts(parts) }],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: geminiSchema,
            temperature: 0.25,
          },
        });
        const text = response.text;
        if (!text || !text.trim()) {
          throw new Error('Gemini trả về phản hồi rỗng.');
        }
        return JSON.parse(stripJsonFences(text)) as T;
      } catch (err) {
        if (signal?.aborted) {
          throw new DOMException('Đã hủy tác vụ.', 'AbortError');
        }
        const msg = err instanceof Error ? err.message : String(err);
        const sdkStatus = getSdkErrorStatus(err);
        const quotaCode =
          (sdkStatus !== null ? classifyQuotaStatus(sdkStatus) : null) ??
          classifyQuotaStatus(msg);
        if (quotaCode) {
          throw new AiQuotaError(
            quotaCode,
            profile.label,
            `[${quotaCode}] ${profile.label}: ${msg}`
          );
        }
        if (attempt === 0 && isTransientNetworkError(err)) {
          await sleepWithAbort(1500, signal);
          continue;
        }
        throw err;
      }
    }
  }

  // OpenAI-Compatible API (OpenAI, OpenRouter, Groq, DeepSeek, Together, Ollama)
  const baseUrl = (profile.baseUrl || 'https://api.openai.com/v1').replace(
    /\/+$/,
    ''
  );
  const endpoint = `${baseUrl}/chat/completions`;
  const systemWithJsonRule = `${systemInstruction}\n\nBẮT BUỘC CHỈ TRẢ VỀ JSON HỢP LỆ (không thêm giải thích ngoài JSON) theo cấu trúc:\n${jsonSchemaHint}\nChú ý escape kép mọi dấu gạch chéo ngược LaTeX trong JSON (\\\\frac, \\\\theta, \\\\beta, \\\\int).`;

  const openAiContent = toOpenAiContent(parts);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (profile.apiKey.trim()) {
    headers.Authorization = `Bearer ${profile.apiKey.trim()}`;
  }

  const executeFetch = async (useJsonFormat: boolean): Promise<Response> => {
    const body: Record<string, unknown> = {
      model: modelName,
      temperature: 0.25,
      messages: [
        { role: 'system', content: systemWithJsonRule },
        {
          role: 'user',
          content:
            openAiContent.every((c) => c.type === 'text')
              ? openAiContent
                  .map((c) => (c.type === 'text' ? c.text : ''))
                  .join('\n\n')
              : openAiContent,
        },
      ],
    };
    if (useJsonFormat) {
      body.response_format = { type: 'json_object' };
    }
    return fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
  };

  let res = await executeFetch(true);
  if (res.status === 400) {
    // Một số endpoint OpenAI-compatible không hỗ trợ response_format: json_object
    res = await executeFetch(false);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    const quotaCode = classifyQuotaStatus(res.status) ?? classifyQuotaStatus(errText);
    if (quotaCode) {
      throw new AiQuotaError(
        quotaCode,
        profile.label,
        `[${quotaCode}] ${profile.label}: ${errText}`
      );
    }
    throw new Error(`HTTP ${res.status} từ ${profile.label}: ${errText}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content || !content.trim()) {
    throw new Error(`${profile.label} trả về phản hồi rỗng.`);
  }
  return JSON.parse(stripJsonFences(content)) as T;
}

export async function callProviderChat(params: {
  profile: AiProviderProfile;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userMessage: string;
  signal?: AbortSignal;
}): Promise<string> {
  const { profile, systemInstruction, history, userMessage, signal } = params;

  if (profile.kind === 'gemini_native') {
    const ai = new GoogleGenAI({ apiKey: profile.apiKey });
    try {
      const response = await ai.models.generateContent({
        model: profile.model,
        contents: [
          ...history.map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          })),
          { role: 'user' as const, parts: [{ text: userMessage }] },
        ],
        config: {
          systemInstruction,
          temperature: 0.35,
        },
      });
      const text = response.text?.trim();
      if (!text) throw new Error('Gia sư AI không trả về nội dung.');
      return text;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const sdkStatus = getSdkErrorStatus(err);
      const quotaCode =
        (sdkStatus !== null ? classifyQuotaStatus(sdkStatus) : null) ??
        classifyQuotaStatus(msg);
      if (quotaCode) {
        throw new AiQuotaError(quotaCode, profile.label, msg);
      }
      throw err;
    }
  }

  const baseUrl = (profile.baseUrl || 'https://api.openai.com/v1').replace(
    /\/+$/,
    ''
  );
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (profile.apiKey.trim()) {
    headers.Authorization = `Bearer ${profile.apiKey.trim()}`;
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model: profile.model,
      temperature: 0.35,
      messages: [
        { role: 'system', content: systemInstruction },
        ...history.map((m) => ({
          role: m.role === 'model' ? 'assistant' : 'user',
          content: m.text,
        })),
        { role: 'user', content: userMessage },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    const quotaCode = classifyQuotaStatus(res.status) ?? classifyQuotaStatus(errText);
    if (quotaCode) {
      throw new AiQuotaError(quotaCode, profile.label, errText);
    }
    throw new Error(`HTTP ${res.status} từ ${profile.label}: ${errText}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply = json.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error('Gia sư AI không trả về nội dung.');
  return reply;
}
