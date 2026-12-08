"use client";

import { useCallback, useEffect, useState } from "react";
import { RentUnavailableError, buildView, loadRentOverview, type RentView } from "./rent";

export type RentLoadState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "unavailable" }
  | { status: "error" }
  | { status: "empty" }
  | { status: "ready"; view: RentView };

// Loads "Mon loyer" with the student's browser session; `refresh` reloads after an action.
export function useRent() {
  const [state, setState] = useState<RentLoadState>({ status: "loading" });

  const refresh = useCallback(async () => {
    try {
      const data = await loadRentOverview();
      if (!data) return setState({ status: "anonymous" });
      const view = buildView(data);
      setState(view ? { status: "ready", view } : { status: "empty" });
    } catch (error) {
      setState({ status: error instanceof RentUnavailableError ? "unavailable" : "error" });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    void refresh();
  }, [refresh]);

  return { state, refresh, retry };
}
