import { router } from "expo-router";
import { useCallback, useEffect, useMemo } from "react";

import { dataPackStore, useConnectionStore, useDataPackStore } from "@/store";
import type { DataPackData } from "@/store/dataPackStore";

import { announcementSnapshot, buildPrepareView, type PrepareActionKind, type PrepareView } from "./prepareRows";
import { usePrepareAnnouncements } from "./usePrepareAnnouncements";
import { useSession } from "./useSession";

export interface PrepareScreen extends PrepareView {
  /** Nothing on the phone could be read – whole-screen error (X-Stan). */
  readonly loadFailed: boolean;
  /** The close button says the download goes on. */
  readonly downloading: boolean;
  readonly onAction: () => void;
  readonly close: () => void;
  readonly reload: () => void;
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
    case "arm":
      store.armAutoStart();
      return;
    case "disarm":
      store.disarmAutoStart();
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
  const downloadedAt = useDataPackStore((state) => state.downloadedAt);
  const stale = useDataPackStore((state) => state.stale);
  const saving = useDataPackStore((state) => state.saving);
  const completedSteps = useDataPackStore((state) => state.completedSteps);
  const totalSteps = useDataPackStore((state) => state.totalSteps);
  const lastError = useDataPackStore((state) => state.lastError);
  const lastStop = useDataPackStore((state) => state.lastStop);
  const autoStartArmed = useDataPackStore((state) => state.autoStartArmed);
  const online = useConnectionStore((state) => state.online);

  // On every open: a merging reload for the same event keeps E10d and „przerwane”.
  useEffect(() => {
    void dataPackStore.getState().load(eventId);
  }, [eventId]);

  const data: DataPackData = useMemo(
    () => ({
      eventId: storeEventId,
      phase,
      datasets,
      downloadedAt,
      stale,
      saving,
      completedSteps,
      totalSteps,
      lastError,
      lastStop,
      autoStartArmed,
    }),
    [
      storeEventId,
      phase,
      datasets,
      downloadedAt,
      stale,
      saving,
      completedSteps,
      totalSteps,
      lastError,
      lastStop,
      autoStartArmed,
    ],
  );
  // „dziś 14:02” needs the clock only when the data changes – no ticking.
  const view = useMemo(() => buildPrepareView(data, online, new Date()), [data, online]);
  const snapshot = useMemo(() => announcementSnapshot(data, view.variant), [data, view.variant]);
  // Only while the modal is mounted; outside it the ConnectionBar live region speaks.
  usePrepareAnnouncements(snapshot);

  const actionKind = view.action?.kind ?? null;
  const onAction = useCallback(() => {
    if (actionKind !== null) runAction(actionKind);
  }, [actionKind]);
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
