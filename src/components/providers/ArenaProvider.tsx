'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { db, ensureUserStats, isIndexedDbAvailable } from '@/lib/db/dexie';
import { soundEngine } from '@/lib/audio/soundEngine';
import {
  DEFAULT_GEMINI_PROFILE,
  DEFAULT_PROVIDER_STORE,
  loadProviderStore,
  saveProviderStore,
} from '@/lib/settings/aiProviders';
import {
  getCurrentCloudUser,
  getStoredLastSyncAt,
  syncAllWithSupabase,
} from '@/lib/cloud/syncEngine';
import { isSupabaseConfigured } from '@/lib/cloud/supabaseClient';
import type { AiProviderProfile, AiProviderStore } from '@/types/arena';

const LazyApiKeySettingsModal = dynamic(
  () =>
    import('@/components/layout/ApiKeySettingsModal').then(
      (m) => m.ApiKeySettingsModal
    ),
  { ssr: false }
);

export type CloudSyncState = 'local' | 'syncing' | 'synced' | 'error';

interface ArenaContextValue {
  isDbReady: boolean;
  providerStore: AiProviderStore;
  activeProvider: AiProviderProfile;
  hasApiKey: boolean;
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
  setCloudAuthState: (
    email: string | null,
    state: CloudSyncState,
    syncedAt?: number | null
  ) => void;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

export function ArenaProvider({ children }: { children: React.ReactNode }) {
  const [isDbReady, setIsDbReady] = useState(false);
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
  }, []);

  useEffect(() => {
    refreshProviderStore();
    setIsMuted(soundEngine.isMuted());

    let cancelled = false;
    void (async () => {
      if (isIndexedDbAvailable()) {
        const existingDocs = await db.documents.count();
        if (existingDocs === 0) {
          const { ensureDemoDataSeeded } = await import('@/lib/db/demoSeed');
          await ensureDemoDataSeeded();
        } else {
          await ensureUserStats();
        }
      }
    })()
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

  const updateProviderStore = useCallback((next: AiProviderStore) => {
    const saved = saveProviderStore(next);
    setProviderStore(saved);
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
      providerStore.profiles[0] ??
      DEFAULT_GEMINI_PROFILE,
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
      providerStore,
      activeProvider,
      hasApiKey,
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
      providerStore,
      activeProvider,
      hasApiKey,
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
      {isSettingsModalOpen ? (
        <LazyApiKeySettingsModal
          isOpen={isSettingsModalOpen}
          defaultTab={settingsDefaultTab}
          providerStore={providerStore}
          onSaveProviderStore={updateProviderStore}
          onClose={closeSettingsModal}
        />
      ) : null}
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
