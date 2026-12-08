import type { StoreApi } from "zustand/vanilla";

import { type DataPackData, shouldReloadLineup } from "./dataPackStore";

export interface ReloadTargets {
  /** lineupStore.load – Plan and the ConnectionBar („Dane z …”, „Brak danych”). */
  readonly reloadLineup: (eventId: string) => void;
  /** transitStore.load – Powrót (stops and departures from the package). */
  readonly reloadTransit: () => void;
}

/**
 * After a download saved the package (shouldReloadLineup: downloading / stopped →
 * done), read the stores fed by it again – once per finished download, also a
 * resumed one; never on failure, stop or a load() of the package already there.
 * Returns the unsubscribe function.
 */
export function reloadAfterDownload(
  dataPack: Pick<StoreApi<Pick<DataPackData, "phase" | "eventId">>, "subscribe">,
  { reloadLineup, reloadTransit }: ReloadTargets,
): () => void {
  return dataPack.subscribe((state, previous) => {
    if (!shouldReloadLineup(previous, state)) return;
    if (state.eventId !== null) reloadLineup(state.eventId);
    reloadTransit();
  });
}
