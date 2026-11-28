"use client";

import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "./api";

/**
 * Loads data when a screen appears and again on `reload`. `load` must be stable
 * (defined outside the component, or wrapped in useCallback). Old data stays
 * visible while reloading. `settled` counts finished loads, for polling.
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string; settled: number }>({ settled: 0 });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState((p) => ({ data, settled: p.settled + 1 }));
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState((p) => ({ data: p.data, error: errorMessage(err), settled: p.settled + 1 }));
        }
      });
    return () => controller.abort();
  }, [load, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
