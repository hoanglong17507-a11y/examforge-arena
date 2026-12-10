'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ensureDemoDataSeeded } from '@/lib/db/demoSeed';
import { soundEngine } from '@/lib/audio/soundEngine';
import {
  DEFAULT_PROVIDER_STORE,
  getActiveProviderProfile,
  loadProviderStore,
  saveProviderStore,
} from '@/lib/settings/aiProviders';
import {
  DEFAULT_BYOK_SETTINGS,
  loadByokSettings,
  saveByokSettings,
} from '@/lib/settings/byok';
import {
  getCurrentCloudUser,
  getStoredLastSyncAt,
  syncAllWithSupabase,
} from '@/lib/cloud/syncEngine';
import { isSupabaseConfigured } from '@/lib/cloud/supabaseClient';
import type {
  AiProviderProfile,
  AiProviderStore,
  ByokSettings,
} from '@/types/arena';
import { ApiKeySettingsModal } from '@/components/layout/ApiKeySettingsModal';

export type CloudSyncState = 'local' | 'syncing' | 'synced' | 'error';

interface ArenaContextValue {
  isDbReady: boolean;
  byokSettings: ByokSettings;
  providerStore: AiProviderStore;
  activeProvider: AiProviderProfile;
  hasApiKey: boolean;
  updateByokSettings: (next: ByokSettings) => void;
  updateProviderStore: (next: AiProviderStore) => void;
  refreshProviderStore: () => void;
  isSettingsModalOpen: boolean;
  settingsDefaultTab: 'api' | 'backup' | 'cloud';
  openSettingsModal: (tab?: 'api' | 'backup' | 'cloud') => void;
  closeSettingsModal: () => void;
  isMuted: boolean;
  toggleMute: () => void;
  isBrownNoiseOn: boolean;
  toggleBrownNoise: () => void;
  cloudSyncState: CloudSyncState;
  cloudUserEmail: string | null;
  lastSyncedAt: number | null;
  triggerCloudSync: () => Promise<void>;
  setCloudAuthState: (email: string | null, state: CloudSyncState, syncedAt?: number | null) => void;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

export function ArenaProvider({ children }: { children: React.ReactNode }) {
  const [isDbReady, setIsDbReady] = useState(false);
  const [byokSettings, setByokSettings] =
    useState<ByokSettings>(DEFAULT_BYOK_SETTINGS);
  const [providerStore, setProviderStore] = useState<AiProviderStore>(
    DEFAULT_PROVIDER_STORE
  );
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsDefaultTab, setSettingsDefaultTab] = useState<
    'api' | 'backup' | 'cloud'
  >('api');
  const [isMuted, setIsMuted] = useState(false);
  const [isBrownNoiseOn, setIsBrownNoiseOn] = useState(false);

  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>('local');
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const refreshProviderStore = useCallback(() => {
    setProviderStore(loadProviderStore());
    setByokSettings(loadByokSettings());
  }, []);

  useEffect(() => {
    refreshProviderStore();
    setIsMuted(soundEngine.isMuted());

    let cancelled = false;
    void ensureDemoDataSeeded()
      .catch((err) => {
        console.error('Demo seed error:', err);
      })
      .finally(() => {
        if (!cancelled) {
          setIsDbReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [refreshProviderStore]);

  const updateByokSettings = useCallback(
    (next: ByokSettings) => {
      const saved = saveByokSettings(next);
      setByokSettings(saved);
      setProviderStore(loadProviderStore());
    },
    []
  );

  const updateProviderStore = useCallback((next: AiProviderStore) => {
    const saved = saveProviderStore(next);
    setProviderStore(saved);
    setByokSettings(loadByokSettings());
  }, []);

  const openSettingsModal = useCallback(
    (tab: 'api' | 'backup' | 'cloud' = 'api') => {
      soundEngine.playClick();
      setSettingsDefaultTab(tab);
      setIsSettingsModalOpen(true);
    },
    []
  );

  const closeSettingsModal = useCallback(() => {
    setIsSettingsModalOpen(false);
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setIsMuted(nextMuted);
    if (!nextMuted) {
      soundEngine.playClick();
    }
  }, []);

  const toggleBrownNoise = useCallback(() => {
    const active = soundEngine.toggleBrownNoise();
    setIsBrownNoiseOn(active);
  }, []);

  const setCloudAuthState = useCallback(
    (
      email: string | null,
      state: CloudSyncState,
      syncedAt?: number | null
    ) => {
      setCloudUserEmail(email);
      setCloudSyncState(state);
      if (syncedAt !== undefined) {
        setLastSyncedAt(syncedAt);
      }
    },
    []
  );

  const triggerCloudSync = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setCloudSyncState('local');
      return;
    }
    const user = await getCurrentCloudUser();
    if (!user) {
      setCloudUserEmail(null);
      setCloudSyncState('local');
      return;
    }
    setCloudUserEmail(user.email ?? 'Đã đăng nhập');
    setCloudSyncState('syncing');
    try {
      const res = await syncAllWithSupabase(user.id);
      setCloudSyncState('synced');
      setLastSyncedAt(res.syncedAt);
    } catch (err) {
      console.error('Supabase sync error:', err);
      setCloudSyncState('error');
    }
  }, []);

  useEffect(() => {
    setLastSyncedAt(getStoredLastSyncAt());
    if (!isSupabaseConfigured()) return;

    void triggerCloudSync();

    const onOnline = () => {
      void triggerCloudSync();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [triggerCloudSync]);

  const activeProvider = useMemo(
    () =>
      providerStore.profiles.find(
        (p) => p.id === providerStore.activeProfileId
      ) ??
      getActiveProviderProfile(),
    [providerStore]
  );

  const hasApiKey = useMemo(() => {
    if (activeProvider.apiKey.trim().length > 0) return true;
    if (
      activeProvider.kind === 'openai_compatible' &&
      activeProvider.baseUrl?.includes('localhost')
    ) {
      return true;
    }
    return providerStore.profiles.some(
      (profile) =>
        profile.apiKey.trim().length > 0 ||
        (profile.kind === 'openai_compatible' &&
          Boolean(profile.baseUrl?.includes('localhost')))
    );
  }, [activeProvider, providerStore.profiles]);

  const value = useMemo<ArenaContextValue>(
    () => ({
      isDbReady,
      byokSettings,
      providerStore,
      activeProvider,
      hasApiKey,
      updateByokSettings,
      updateProviderStore,
      refreshProviderStore,
      isSettingsModalOpen,
      settingsDefaultTab,
      openSettingsModal,
      closeSettingsModal,
      isMuted,
      toggleMute,
      isBrownNoiseOn,
      toggleBrownNoise,
      cloudSyncState,
      cloudUserEmail,
      lastSyncedAt,
      triggerCloudSync,
      setCloudAuthState,
    }),
    [
      isDbReady,
      byokSettings,
      providerStore,
      activeProvider,
      hasApiKey,
      updateByokSettings,
      updateProviderStore,
      refreshProviderStore,
      isSettingsModalOpen,
      settingsDefaultTab,
      openSettingsModal,
      closeSettingsModal,
      isMuted,
      toggleMute,
      isBrownNoiseOn,
      toggleBrownNoise,
      cloudSyncState,
      cloudUserEmail,
      lastSyncedAt,
      triggerCloudSync,
      setCloudAuthState,
    ]
  );

  return (
    <ArenaContext.Provider value={value}>
      {children}
      <ApiKeySettingsModal
        isOpen={isSettingsModalOpen}
        defaultTab={settingsDefaultTab}
        settings={byokSettings}
        providerStore={providerStore}
        onSave={updateByokSettings}
        onSaveProviderStore={updateProviderStore}
        onClose={closeSettingsModal}
      />
    </ArenaContext.Provider>
  );
}

export function useArena(): ArenaContextValue {
  const ctx = useContext(ArenaContext);
  if (!ctx) {
    throw new Error('useArena must be used inside ArenaProvider');
  }
  return ctx;
}
