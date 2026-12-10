"use client";

import { useEffect, useState } from "react";
import { CASE_PROGRESS_EVENT, CASE_PROGRESS_PREFIX } from "@/lib/case-study-progress";

export function useCaseClock(ready: boolean) {
  const [state, setState] = useState({ now: 0 });
  useEffect(() => {
    if (!ready) return;
    const refresh = () => setState({ now: Date.now() });
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith(CASE_PROGRESS_PREFIX)) refresh();
    };
    refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener(CASE_PROGRESS_EVENT, refresh);
    window.addEventListener("focus", refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CASE_PROGRESS_EVENT, refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(interval);
    };
  }, [ready]);
  return state.now;
}
