import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";

import { dataPackStore, useConnectionStore, useDataPackStore } from "@/store";
import type { DataPackData } from "@/store/dataPackStore";

import { buildPrepareView, type PrepareActionKind, type PrepareView } from "./prepareRows";
import { useSession } from "./useSession";

/** The „ok. 20 s” estimate and the percent move once a second while downloading. */
export const PREPARE_TICK_MS = 1_000;

export interface PrepareScreen extends PrepareView {
  /** Nothing on the phone could be read – whole-screen error (X-Stan). */
  readonly loadFailed: boolean;
  /** The close button says the download goes on. */
  readonly downloading: boolean;
  readonly onAction: () => void;
  readonly close: () => void;
  readonly reload: () => void;
}

/** Clock that ticks only while `active` – no re-renders when nothing moves. */
function useDownloadClock(active: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(new Date()), PREPARE_TICK_MS);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

const close = (): void => router.back();
const toPlan = (): void => router.replace("/(tabs)");

const runAction = (kind: PrepareActionKind): void => {
  const store = dataPackStore.getState();
  switch (kind) {
    case "start":
      void store.start();
      return;
    case "stop":
      store.stop();
      return;
    case "retry":
      void store.retry();
      return;
    case "toPlan":
      toPlan();
      return;
    case "none":
      return;
  }
};

/**
 * The only place S02 reads stores. The download lives in dataPackStore, so
 * closing the modal (router.back) does not stop it.
 */
export function usePrepareScreen(): PrepareScreen {
  const { eventId } = useSession();
  // Separate selectors (Zustand 5): each returns a stable reference from the store.
  const storeEventId = useDataPackStore((state) => state.eventId);
  const phase = useDataPackStore((state) => state.phase);
  const datasets = useDataPackStore((state) => state.datasets);
  const lastError = useDataPackStore((state) => state.lastError);
  const online = useConnectionStore((state) => state.online);
  const now = useDownloadClock(phase === "downloading");

  // On every open: a merging reload for the same event keeps progress and E10d.
  useEffect(() => {
    void dataPackStore.getState().load(eventId);
  }, [eventId]);

  const view = useMemo(() => {
    const data: DataPackData = { eventId: storeEventId, phase, datasets, lastError };
    return buildPrepareView(data, online, now);
  }, [storeEventId, phase, datasets, lastError, online, now]);

  const actionKind = view.action?.kind ?? "none";
  const onAction = useCallback(() => runAction(actionKind), [actionKind]);
  const reload = useCallback(() => {
    void dataPackStore.getState().load(eventId);
  }, [eventId]);

  return {
    ...view,
    loadFailed: view.variant === "loading" && lastError?.kind === "loadFailed",
    downloading: phase === "downloading",
    onAction,
    close,
    reload,
  };
}
