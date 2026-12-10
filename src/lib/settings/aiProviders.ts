import type { AiProviderProfile, AiProviderStore } from '@/types/arena';
import { createId } from '@/lib/utils/id';

const PROVIDER_POOL_STORAGE_KEY = 'examforge_ai_provider_pool_v2';
const LEGACY_BYOK_KEY = 'examforge_byok_settings';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GEMINI_PRO_MODEL = 'gemini-2.5-pro';

export interface ProviderPreset {
  id: string;
  label: string;
  kind: AiProviderProfile['kind'];
  baseUrl: string;
  defaultModel: string;
  supportsVision: boolean;
}

export const AI_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'preset-gemini',
    label: 'Google Gemini Native',
    kind: 'gemini_native',
    baseUrl: '',
    defaultModel: DEFAULT_GEMINI_MODEL,
    supportsVision: true,
  },
  {
    id: 'preset-openai',
    label: 'OpenAI (GPT-4o / GPT-4.1)',
    kind: 'openai_compatible',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    supportsVision: true,
  },
  {
    id: 'preset-openrouter',
    label: 'OpenRouter',
    kind: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-3.5-flash-lite',
    supportsVision: true,
  },
  {
    id: 'preset-groq',
    label: 'Groq Cloud',
    kind: 'openai_compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    supportsVision: false,
  },
  {
    id: 'preset-deepseek',
    label: 'DeepSeek API',
    kind: 'openai_compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    supportsVision: false,
  },
  {
    id: 'preset-ollama',
    label: 'Ollama Local',
    kind: 'openai_compatible',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:14b',
    supportsVision: false,
  },
];

export const DEFAULT_GEMINI_PROFILE: AiProviderProfile = {
  id: 'profile-gemini-primary',
  label: 'Gemini Chính (Google AI Studio)',
  kind: 'gemini_native',
  apiKey: '',
  model: DEFAULT_GEMINI_MODEL,
  highDifficultyModel: DEFAULT_GEMINI_PRO_MODEL,
  supportsVision: true,
};

export const DEFAULT_PROVIDER_STORE: AiProviderStore = {
  activeProfileId: DEFAULT_GEMINI_PROFILE.id,
  profiles: [DEFAULT_GEMINI_PROFILE],
};

function migrateLegacyByok(): AiProviderStore | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LEGACY_BYOK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      apiKey?: string;
      defaultModel?: string;
      highDifficultyModel?: string;
    };
    const migratedProfile: AiProviderProfile = {
      id: DEFAULT_GEMINI_PROFILE.id,
      label: DEFAULT_GEMINI_PROFILE.label,
      kind: 'gemini_native',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model:
        parsed.defaultModel && parsed.defaultModel !== 'gemini-2.5-flash'
          ? parsed.defaultModel
          : DEFAULT_GEMINI_MODEL,
      highDifficultyModel:
        parsed.highDifficultyModel || DEFAULT_GEMINI_PRO_MODEL,
      supportsVision: true,
    };
    return {
      activeProfileId: migratedProfile.id,
      profiles: [migratedProfile],
    };
  } catch {
    return null;
  }
}

export function loadProviderStore(): AiProviderStore {
  if (typeof window === 'undefined') return DEFAULT_PROVIDER_STORE;
  try {
    const raw = window.localStorage.getItem(PROVIDER_POOL_STORAGE_KEY);
    if (!raw) {
      const migrated = migrateLegacyByok();
      if (migrated) {
        saveProviderStore(migrated);
        return migrated;
      }
      return DEFAULT_PROVIDER_STORE;
    }
    const parsed = JSON.parse(raw) as Partial<AiProviderStore>;
    const profiles =
      Array.isArray(parsed.profiles) && parsed.profiles.length > 0
        ? parsed.profiles.map((p) => ({
            id: p.id || createId('prov'),
            label: p.label || 'API Profile',
            kind: (p.kind === 'openai_compatible'
              ? 'openai_compatible'
              : 'gemini_native') as AiProviderProfile['kind'],
            apiKey: typeof p.apiKey === 'string' ? p.apiKey.trim() : '',
            baseUrl: typeof p.baseUrl === 'string' ? p.baseUrl.trim() : undefined,
            model: typeof p.model === 'string' && p.model.trim()
              ? p.model.trim().replace(/^models\//, '')
              : DEFAULT_GEMINI_MODEL,
            highDifficultyModel:
              typeof p.highDifficultyModel === 'string' &&
              p.highDifficultyModel.trim()
                ? p.highDifficultyModel.trim()
                : undefined,
            supportsVision: p.supportsVision ?? p.kind === 'gemini_native',
          }))
        : [DEFAULT_GEMINI_PROFILE];

    const activeId =
      parsed.activeProfileId &&
      profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : profiles[0].id;

    return { activeProfileId: activeId, profiles };
  } catch {
    return DEFAULT_PROVIDER_STORE;
  }
}

export function saveProviderStore(store: AiProviderStore): AiProviderStore {
  const safeProfiles =
    store.profiles.length > 0 ? store.profiles : [DEFAULT_GEMINI_PROFILE];
  const safeActiveId = safeProfiles.some((p) => p.id === store.activeProfileId)
    ? store.activeProfileId
    : safeProfiles[0].id;

  const normalized: AiProviderStore = {
    activeProfileId: safeActiveId,
    profiles: safeProfiles,
  };

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      PROVIDER_POOL_STORAGE_KEY,
      JSON.stringify(normalized)
    );
  }
  return normalized;
}

export function getActiveProviderProfile(): AiProviderProfile {
  const store = loadProviderStore();
  return (
    store.profiles.find((p) => p.id === store.activeProfileId) ??
    store.profiles[0]
  );
}

export function hasAnyConfiguredProvider(): boolean {
  const active = getActiveProviderProfile();
  if (active.apiKey.trim().length > 0) return true;
  if (
    active.kind === 'openai_compatible' &&
    active.baseUrl?.includes('localhost')
  ) {
    return true;
  }
  return false;
}

export function setActiveProviderProfile(profileId: string): AiProviderStore {
  const store = loadProviderStore();
  return saveProviderStore({
    ...store,
    activeProfileId: profileId,
  });
}

export function upsertProviderProfile(
  profile: AiProviderProfile,
  setActive = true
): AiProviderStore {
  const store = loadProviderStore();
  const exists = store.profiles.some((p) => p.id === profile.id);
  const nextProfiles = exists
    ? store.profiles.map((p) => (p.id === profile.id ? profile : p))
    : [...store.profiles, profile];

  return saveProviderStore({
    activeProfileId: setActive ? profile.id : store.activeProfileId,
    profiles: nextProfiles,
  });
}

export function deleteProviderProfile(profileId: string): AiProviderStore {
  const store = loadProviderStore();
  const remaining = store.profiles.filter((p) => p.id !== profileId);
  if (remaining.length === 0) {
    return saveProviderStore(DEFAULT_PROVIDER_STORE);
  }
  return saveProviderStore({
    activeProfileId:
      store.activeProfileId === profileId
        ? remaining[0].id
        : store.activeProfileId,
    profiles: remaining,
  });
}
