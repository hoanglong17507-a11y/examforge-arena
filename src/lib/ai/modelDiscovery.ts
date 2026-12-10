import type { AiProviderProfile } from '@/types/arena';

export interface DiscoveredModel {
  id: string;
  displayName: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  contextBadge?: string;
  tierBadge?: string;
  isRecommended?: boolean;
  isExperimental?: boolean;
}

export interface ModelDiscoveryResult {
  models: DiscoveredModel[];
  fromCache: boolean;
  fallbackUsed: boolean;
  errorMessage?: string;
}

export interface ModelTestResult {
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  message: string;
  suggestion?: string;
}

const MODEL_CACHE_KEY = 'examforge_discovered_models_cache_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

interface CachedDiscoveryEntry {
  models: DiscoveredModel[];
  fetchedAt: number;
}

const GEMINI_EXCLUDE_PATTERNS = [
  /embedding/i,
  /\baqa\b/i,
  /imagen/i,
  /\bveo\b/i,
  /\btts\b/i,
  /audio/i,
  /robotics/i,
  /computer-use/i,
  /\blive\b/i,
  /dialog/i,
  /learnlm/i,
  /^gemma-/i,
  /gemini-1\.0/i,
  /^gemini-pro$/i,
  /^gemini-pro-vision$/i,
];

const OPENAI_EXCLUDE_PATTERNS = [
  /embedding/i,
  /whisper/i,
  /\btts\b/i,
  /dall-e/i,
  /moderation/i,
  /audio/i,
  /realtime/i,
  /babbage/i,
  /davinci/i,
  /transcribe/i,
  /sora/i,
];

export const CURATED_GEMINI_FALLBACK_MODELS: DiscoveredModel[] = [
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite',
    contextBadge: '1M tokens',
    tierBadge: 'Nhanh · Khuyên dùng',
    isRecommended: true,
  },
  {
    id: 'gemini-3.5-flash',
    displayName: 'Gemini 3.5 Flash',
    contextBadge: '1M tokens',
    tierBadge: 'Nhanh · Khuyên dùng',
    isRecommended: true,
  },
  {
    id: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    contextBadge: '1M tokens',
    tierBadge: 'Suy luận sâu',
  },
  {
    id: 'gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash-Lite',
    contextBadge: '1M tokens',
    tierBadge: 'Nhanh · Khuyên dùng',
  },
];

export function formatContextBadge(tokens?: number): string | undefined {
  if (!tokens || !Number.isFinite(tokens) || tokens <= 0) return undefined;
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M tokens`;
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_000)}K tokens`;
  }
  return `${tokens} tokens`;
}

function classifyGeminiTier(id: string): {
  tierBadge?: string;
  isRecommended: boolean;
  isExperimental: boolean;
} {
  const lower = id.toLowerCase();
  const isExperimental =
    lower.includes('exp') ||
    lower.includes('preview') ||
    lower.includes('alpha') ||
    lower.includes('beta');

  if (isExperimental) {
    return {
      tierBadge: 'Preview / Thử nghiệm',
      isRecommended: false,
      isExperimental: true,
    };
  }
  if (lower.includes('flash-lite') || lower.includes('flash')) {
    return {
      tierBadge: 'Nhanh · Khuyên dùng',
      isRecommended: true,
      isExperimental: false,
    };
  }
  if (lower.includes('pro')) {
    return {
      tierBadge: 'Suy luận sâu',
      isRecommended: false,
      isExperimental: false,
    };
  }
  return {
    isRecommended: false,
    isExperimental: false,
  };
}

function extractVersionScore(id: string): number {
  const match = id.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (!match) return 0;
  const major = Number(match[1] ?? 0);
  const minor = Number(match[2] ?? 0);
  return major * 100 + minor;
}

function getFamilyPriority(id: string): number {
  const lower = id.toLowerCase();
  if (lower.includes('flash-lite')) return 4;
  if (lower.includes('flash')) return 3;
  if (lower.includes('pro')) return 2;
  return 1;
}

function sortGeminiModels(models: DiscoveredModel[]): DiscoveredModel[] {
  return [...models].sort((a, b) => {
    const expA = a.isExperimental ? 1 : 0;
    const expB = b.isExperimental ? 1 : 0;
    if (expA !== expB) return expA - expB;

    const verA = extractVersionScore(a.id);
    const verB = extractVersionScore(b.id);
    if (verA !== verB) return verB - verA;

    const famA = getFamilyPriority(a.id);
    const famB = getFamilyPriority(b.id);
    if (famA !== famB) return famB - famA;

    return a.id.localeCompare(b.id);
  });
}

function fingerprintSecret(secret: string): string {
  // Non-reversible short hash so raw API keys are never written as cache keys
  let hash = 2166136261;
  for (let i = 0; i < secret.length; i += 1) {
    hash ^= secret.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildCacheKey(profile: AiProviderProfile): string {
  const base = profile.baseUrl?.trim() || 'gemini';
  const keySig = fingerprintSecret(profile.apiKey.trim());
  return `${profile.kind}:${base}:${keySig}`;
}

function readCachedModels(cacheKey: string): DiscoveredModel[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MODEL_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedDiscoveryEntry>;
    const entry = map[cacheKey];
    if (!entry || Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
      return null;
    }
    return Array.isArray(entry.models) && entry.models.length > 0
      ? entry.models
      : null;
  } catch {
    return null;
  }
}

function writeCachedModels(cacheKey: string, models: DiscoveredModel[]): void {
  if (typeof window === 'undefined' || models.length === 0) return;
  try {
    const raw = window.localStorage.getItem(MODEL_CACHE_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, CachedDiscoveryEntry>)
      : {};
    map[cacheKey] = { models, fetchedAt: Date.now() };
    window.localStorage.setItem(MODEL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

interface GoogleRawModel {
  name?: string;
  displayName?: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  supportedGenerationMethods?: string[];
}

export async function fetchGeminiModels(
  apiKey: string,
  signal?: AbortSignal
): Promise<DiscoveredModel[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return CURATED_GEMINI_FALLBACK_MODELS;
  }

  const rawCollected: GoogleRawModel[] = [];
  let pageToken = '';

  for (let page = 0; page < 10; page += 1) {
    const tokenParam = pageToken
      ? `&pageToken=${encodeURIComponent(pageToken)}`
      : '';
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}&pageSize=100${tokenParam}`;

    const res = await fetch(url, { method: 'GET', signal });
    if (!res.ok) {
      const errBody = await res.text().catch(() => res.statusText);
      if (res.status === 401 || res.status === 403 || res.status === 400) {
        throw new Error(
          `API Key Gemini không hợp lệ hoặc bị từ chối (HTTP ${res.status}).`
        );
      }
      throw new Error(
        `Không thể tải danh sách model Gemini (HTTP ${res.status}): ${errBody.slice(0, 120)}`
      );
    }

    const payload = (await res.json()) as {
      models?: GoogleRawModel[];
      nextPageToken?: string;
    };
    if (Array.isArray(payload.models)) {
      rawCollected.push(...payload.models);
    }
    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }

  const eligible = rawCollected
    .filter((m) => {
      const methods = m.supportedGenerationMethods ?? [];
      if (!methods.includes('generateContent')) return false;
      const id = (m.name ?? '').replace(/^models\//, '').trim();
      if (!id) return false;
      return !GEMINI_EXCLUDE_PATTERNS.some((rx) => rx.test(id));
    })
    .map((m): DiscoveredModel => {
      const id = (m.name ?? '').replace(/^models\//, '').trim();
      const tier = classifyGeminiTier(id);
      return {
        id,
        displayName: m.displayName?.trim() || id,
        description: m.description?.trim(),
        inputTokenLimit: m.inputTokenLimit,
        outputTokenLimit: m.outputTokenLimit,
        contextBadge: formatContextBadge(m.inputTokenLimit),
        tierBadge: tier.tierBadge,
        isRecommended: tier.isRecommended,
        isExperimental: tier.isExperimental,
      };
    });

  // Lọc bỏ gemini-2.5-flash cũ nếu tài khoản có model mới hơn hoặc lựa chọn khác
  const withoutLegacy25Flash = eligible.filter(
    (m) => m.id.toLowerCase() !== 'gemini-2.5-flash'
  );
  const finalPool =
    withoutLegacy25Flash.length > 0 ? withoutLegacy25Flash : eligible;

  return sortGeminiModels(finalPool);
}

export async function fetchOpenAiCompatibleModels(
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<DiscoveredModel[]> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const res = await fetch(`${cleanBase}/models`, {
    method: 'GET',
    headers,
    signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} khi tải danh sách model từ ${cleanBase}`);
  }

  const json = (await res.json()) as {
    data?: Array<{
      id?: string;
      name?: string;
      context_length?: number;
    }>;
  };
  const items = Array.isArray(json.data) ? json.data : [];

  const filtered = items
    .filter((item) => {
      const id = item.id?.trim() ?? '';
      if (!id) return false;
      return !OPENAI_EXCLUDE_PATTERNS.some((rx) => rx.test(id));
    })
    .map((item): DiscoveredModel => {
      const id = item.id!.trim();
      const lower = id.toLowerCase();
      return {
        id,
        displayName: item.name?.trim() || id,
        inputTokenLimit: item.context_length,
        contextBadge: formatContextBadge(item.context_length),
        tierBadge:
          lower.includes('mini') ||
          lower.includes('flash') ||
          lower.includes('haiku')
            ? 'Nhanh · Khuyên dùng'
            : undefined,
        isRecommended:
          lower.includes('mini') ||
          lower.includes('flash-lite') ||
          lower.includes('gpt-4o'),
      };
    });

  return filtered.sort((a, b) => a.id.localeCompare(b.id));
}

export function getCuratedFallbackModels(
  profile: AiProviderProfile
): DiscoveredModel[] {
  if (profile.kind === 'gemini_native') {
    return CURATED_GEMINI_FALLBACK_MODELS;
  }
  const currentId = profile.model.trim();
  const baseDefaults: DiscoveredModel[] = [
    {
      id: currentId || 'gpt-4o-mini',
      displayName: currentId || 'gpt-4o-mini',
      tierBadge: 'Mặc định',
      isRecommended: true,
    },
  ];
  return baseDefaults;
}

export async function discoverProviderModels(
  profile: AiProviderProfile,
  opts?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<ModelDiscoveryResult> {
  const hasKey = profile.apiKey.trim().length > 0;
  const isLocalOllama =
    profile.kind === 'openai_compatible' &&
    Boolean(profile.baseUrl?.includes('localhost'));

  if (!hasKey && !isLocalOllama) {
    return {
      models: getCuratedFallbackModels(profile),
      fromCache: false,
      fallbackUsed: true,
    };
  }

  const cacheKey = buildCacheKey(profile);
  if (!opts?.forceRefresh) {
    const cached = readCachedModels(cacheKey);
    if (cached) {
      return {
        models: cached,
        fromCache: true,
        fallbackUsed: false,
      };
    }
  }

  try {
    if (profile.kind === 'gemini_native') {
      const models = await fetchGeminiModels(profile.apiKey, opts?.signal);
      if (models.length > 0) {
        writeCachedModels(cacheKey, models);
        return { models, fromCache: false, fallbackUsed: false };
      }
      return {
        models: CURATED_GEMINI_FALLBACK_MODELS,
        fromCache: false,
        fallbackUsed: true,
        errorMessage: 'API không trả về model generateContent nào phù hợp.',
      };
    }

    const baseUrl = profile.baseUrl?.trim() || 'https://api.openai.com/v1';
    const models = await fetchOpenAiCompatibleModels(
      baseUrl,
      profile.apiKey,
      opts?.signal
    );
    if (models.length > 0) {
      writeCachedModels(cacheKey, models);
      return { models, fromCache: false, fallbackUsed: false };
    }
    return {
      models: getCuratedFallbackModels(profile),
      fromCache: false,
      fallbackUsed: true,
      errorMessage: 'Không tìm thấy model chat phù hợp — bạn có thể nhập mã model thủ công.',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      models: getCuratedFallbackModels(profile),
      fromCache: false,
      fallbackUsed: true,
      errorMessage:
        err instanceof Error
          ? `${err.message} (Giữ danh sách mặc định, bạn có thể nhập mã model thủ công).`
          : 'Không thể tải danh sách model (CORS hoặc lỗi mạng).',
    };
  }
}

export async function testProviderModel(
  profile: AiProviderProfile,
  modelId: string,
  signal?: AbortSignal
): Promise<ModelTestResult> {
  const cleanModel = modelId.trim().replace(/^models\//, '');
  const cleanKey = profile.apiKey.trim();

  if (!cleanModel) {
    return {
      ok: false,
      statusCode: 400,
      latencyMs: 0,
      message: 'Chưa chọn hoặc nhập mã model để kiểm tra.',
    };
  }

  if (
    !cleanKey &&
    !(
      profile.kind === 'openai_compatible' &&
      profile.baseUrl?.includes('localhost')
    )
  ) {
    return {
      ok: false,
      statusCode: 401,
      latencyMs: 0,
      message: 'Vui lòng nhập API Key trước khi kiểm tra model.',
    };
  }

  const startedAt = performance.now();

  try {
    if (profile.kind === 'gemini_native') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'OK' }] }],
          generationConfig: { maxOutputTokens: 5, temperature: 0 },
        }),
      });
      const latencyMs = Math.round(performance.now() - startedAt);

      if (res.ok) {
        return {
          ok: true,
          statusCode: res.status,
          latencyMs,
          message: `Model "${cleanModel}" hoạt động tốt (${latencyMs}ms). Sẵn sàng đọc PDF & sinh đề!`,
        };
      }

      if (res.status === 404) {
        return {
          ok: false,
          statusCode: 404,
          latencyMs,
          message: `Model "${cleanModel}" báo lỗi 404 (đã ngừng hỗ trợ hoặc không tồn tại cho tài khoản này).`,
          suggestion:
            'Hãy bấm vào ô Model để chọn dòng mới hơn (như gemini-3.5-flash-lite).',
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          statusCode: 429,
          latencyMs,
          message: `Model "${cleanModel}" đang bị giới hạn hạn mức / hết quota (HTTP 429).`,
          suggestion:
            'Hãy chuyển sang dòng flash-lite trong danh sách hoặc đổi API Key khác.',
        };
      }
      if (res.status === 401 || res.status === 403 || res.status === 400) {
        return {
          ok: false,
          statusCode: res.status,
          latencyMs,
          message: `API Key không hợp lệ hoặc không có quyền dùng model "${cleanModel}" (HTTP ${res.status}).`,
          suggestion: 'Kiểm tra lại API Key Google AI Studio của bạn.',
        };
      }

      return {
        ok: false,
        statusCode: res.status,
        latencyMs,
        message: `Model "${cleanModel}" trả về lỗi HTTP ${res.status}.`,
        suggestion: 'Thử chọn một model khác trong danh sách.',
      };
    }

    // OpenAI-Compatible test
    const baseUrl = (profile.baseUrl?.trim() || 'https://api.openai.com/v1').replace(
      /\/+$/,
      ''
    );
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (cleanKey) {
      headers.Authorization = `Bearer ${cleanKey}`;
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: cleanModel,
        max_tokens: 5,
        temperature: 0,
        messages: [{ role: 'user', content: 'OK' }],
      }),
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (res.ok) {
      return {
        ok: true,
        statusCode: res.status,
        latencyMs,
        message: `Model "${cleanModel}" phản hồi tốt (${latencyMs}ms).`,
      };
    }

    if (res.status === 404) {
      return {
        ok: false,
        statusCode: 404,
        latencyMs,
        message: `Không tìm thấy model "${cleanModel}" trên endpoint này (HTTP 404).`,
        suggestion: 'Hãy chọn model khác từ danh sách hoặc kiểm tra lại Model ID.',
      };
    }
    if (res.status === 429 || res.status === 402) {
      return {
        ok: false,
        statusCode: res.status,
        latencyMs,
        message: `Tài khoản hoặc model "${cleanModel}" đã hết hạn mức / credit (HTTP ${res.status}).`,
        suggestion: 'Đổi sang model miễn phí hoặc API Key dự phòng.',
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        statusCode: res.status,
        latencyMs,
        message: `Xác thực thất bại với API Key hiện tại (HTTP ${res.status}).`,
      };
    }

    return {
      ok: false,
      statusCode: res.status,
      latencyMs,
      message: `Lỗi HTTP ${res.status} khi kiểm tra "${cleanModel}".`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      ok: false,
      statusCode: 0,
      latencyMs,
      message:
        err instanceof Error
          ? `Lỗi kết nối: ${err.message}`
          : 'Không thể kết nối tới API.',
    };
  }
}
