"use client";

import { useCallback, useState } from "react";
import type { Page } from "@hookflow/shared";
import { api, errorMessage } from "./api";
import { useResource } from "./use-resource";

/**
 * A list loaded one page at a time. `path` must be stable (wrapped in
 * useCallback); give the component a new `key` when it changes.
 */
export function usePagedList<T>(path: (cursor?: string) => string) {
  const load = useCallback(
    (signal: AbortSignal) => api<Page<T>>(path(), { signal }),
    [path]
  );
  const { data: first, error, reload } = useResource(load);
  // Later pages, valid only while the first page they follow is still shown
  const [more, setMore] = useState<Page<T> & { after: Page<T> }>();
  const [busy, setBusy] = useState(false);
  const [moreError, setMoreError] = useState<string>();

  const extra = more && more.after === first ? more : undefined;
  const items = first && [...first.items, ...(extra?.items ?? [])];
  const nextCursor = extra ? extra.nextCursor : first?.nextCursor;

  async function loadMore() {
    if (!first || !nextCursor) return;
    setBusy(true);
    setMoreError(undefined);
    try {
      const page = await api<Page<T>>(path(nextCursor));
      setMore({
        after: first,
        items: [...(extra?.items ?? []), ...page.items],
        nextCursor: page.nextCursor,
      });
    } catch (err) {
      setMoreError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return {
    /** Undefined until the first page has loaded. */
    items,
    error,
    reload,
    hasMore: Boolean(nextCursor),
    loadMore,
    loadingMore: busy,
    moreError,
  };
}
