"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "./api";

/**
 * Loads data when a screen appears and again on `reload`. `load` must be stable
 * (defined outside the component). Old data stays visible while reloading.
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState((previous) => ({ data: previous.data, error: errorMessage(err) }));
        }
      });
    return () => controller.abort();
  }, [load, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
