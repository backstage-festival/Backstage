import { useEffect, useMemo } from "react";

import {
  connectionStore,
  selectDoneCount,
  selectHasLineup,
  selectQueuedCount,
  useConnectionStore,
  useDataPackStore,
  useLineupStore,
  useMessageStore,
} from "@/store";

import { type ConnectionBarData, toConnectionBarProps } from "./connectionBarView";
import { useSession } from "./useSession";

/**
 * Starts the network subscription once for the app lifetime (A12 in #71).
 * Called from the root layout; the cleanup stops it.
 */
export function useConnectionMonitor(): void {
  useEffect(() => connectionStore.getState().start(), []);
}

/**
 * Reads the festival line-up once the tabs mount: Plan shows it and the
 * ConnectionBar needs to know whether any data is on the phone, whichever
 * tab opens first.
 */
export function useLineupLoader(): void {
  const { eventId } = useSession();
  const load = useLineupStore((state) => state.load);
  useEffect(() => {
    void load(eventId);
  }, [load, eventId]);
}

/**
 * C03 props for the bar above the tab bar (and at the bottom of the S02 modal).
 * The dataset download lives in dataPackStore, so the bar keeps showing it
 * after the modal closes.
 */
export function useConnectionBar(): ConnectionBarData {
  const online = useConnectionStore((state) => state.online);
  const messagesSyncing = useMessageStore((state) => state.syncing);
  // Queued + stale; the count does not depend on the clock, so no `now` tick here.
  const queued = useMessageStore((state) => selectQueuedCount(state));
  // TODO(#32): hasData / downloadedAt still come from the line-up only – the mock
  // data pack does not feed lineupStore.
  const hasData = useLineupStore(selectHasLineup);
  const downloadedAt = useLineupStore((state) => state.event?.downloadedAt ?? null);
  // Primitives, not selectSyncProgress (a new object per call would loop in Zustand 5).
  const downloading = useDataPackStore((state) => state.phase === "downloading");
  const datasetsDone = useDataPackStore(selectDoneCount);
  const datasetsTotal = useDataPackStore((state) => state.datasets.length);

  return useMemo(
    () =>
      toConnectionBarProps({
        online,
        messagesSyncing,
        queued,
        hasData,
        downloadedAt,
        datasetProgress: downloading ? { done: datasetsDone, total: datasetsTotal } : null,
      }),
    [online, messagesSyncing, queued, hasData, downloadedAt, downloading, datasetsDone, datasetsTotal],
  );
}
