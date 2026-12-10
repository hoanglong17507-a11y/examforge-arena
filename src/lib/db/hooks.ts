'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { isIndexedDbAvailable } from '@/lib/db/dexie';

/**
 * Wrapper an toàn cho Dexie useLiveQuery:
 * - Trả về fallback cố định trong SSR & frame render đầu tiên (tránh Hydration mismatch)
 * - Không truy cập indexedDB khi chạy trên Node/SSR
 */
export function useSafeLiveQuery<T>(
  querier: () => Promise<T> | T,
  deps: unknown[],
  fallback: T
): T {
  const result = useLiveQuery(
    () => (isIndexedDbAvailable() ? querier() : fallback),
    deps,
    fallback
  );
  return result === undefined ? fallback : result;
}
