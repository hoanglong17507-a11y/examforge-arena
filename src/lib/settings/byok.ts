import type { ByokSettings, GeminiModelOption } from '@/types/arena';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_PROFILE,
  DEFAULT_GEMINI_PRO_MODEL,
  getActiveProviderProfile,
  hasAnyConfiguredProvider,
  loadProviderStore,
  upsertProviderProfile,
} from '@/lib/settings/aiProviders';

const BYOK_STORAGE_KEY = 'examforge_byok_settings';

export const DEFAULT_BYOK_SETTINGS: ByokSettings = {
  apiKey: '',
  defaultModel: DEFAULT_GEMINI_MODEL,
  highDifficultyModel: DEFAULT_GEMINI_PRO_MODEL,
};

function sanitizeModelId(
  value: unknown,
  fallback: string
): GeminiModelOption {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim().replace(/^models\//, '');
  }
  return fallback;
}

export function loadByokSettings(): ByokSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_BYOK_SETTINGS;
  }
  const active = getActiveProviderProfile();
  if (active.kind === 'gemini_native') {
    return {
      apiKey: active.apiKey.trim(),
      defaultModel: sanitizeModelId(active.model, DEFAULT_GEMINI_MODEL),
      highDifficultyModel: sanitizeModelId(
        active.highDifficultyModel,
        DEFAULT_GEMINI_PRO_MODEL
      ),
    };
  }
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return DEFAULT_BYOK_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ByokSettings>;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      defaultModel: sanitizeModelId(
        parsed.defaultModel,
        DEFAULT_GEMINI_MODEL
      ),
      highDifficultyModel: sanitizeModelId(
        parsed.highDifficultyModel,
        DEFAULT_GEMINI_PRO_MODEL
      ),
    };
  } catch {
    return DEFAULT_BYOK_SETTINGS;
  }
}

export function saveByokSettings(next: ByokSettings): ByokSettings {
  const normalized: ByokSettings = {
    apiKey: next.apiKey.trim(),
    defaultModel: sanitizeModelId(next.defaultModel, DEFAULT_GEMINI_MODEL),
    highDifficultyModel: sanitizeModelId(
      next.highDifficultyModel,
      DEFAULT_GEMINI_PRO_MODEL
    ),
  };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(normalized));
    const store = loadProviderStore();
    const geminiProfile =
      store.profiles.find((p) => p.kind === 'gemini_native') ??
      DEFAULT_GEMINI_PROFILE;
    upsertProviderProfile(
      {
        ...geminiProfile,
        apiKey: normalized.apiKey,
        model: normalized.defaultModel,
        highDifficultyModel: normalized.highDifficultyModel,
      },
      true
    );
  }
  return normalized;
}

export function clearByokApiKey(): ByokSettings {
  const current = loadByokSettings();
  return saveByokSettings({ ...current, apiKey: '' });
}

export function hasConfiguredApiKey(): boolean {
  return hasAnyConfiguredProvider();
}
