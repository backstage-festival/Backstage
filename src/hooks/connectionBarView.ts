/**
 * Pure C03 mapper: store values → ConnectionBar props. No React, no stores.
 */
import { formatTime } from "@/components/mappers";
import { toConnectionBarState } from "@/store/connectionStore";
import { strings } from "@/strings";
import type { ConnectionBarProps } from "@/types/components";

export interface ConnectionBarSource {
  readonly online: boolean | null;
  /** The outbox is sending messages. */
  readonly messagesSyncing: boolean;
  readonly queued: number;
  /** Whether any festival data is stored locally (line-up). */
  readonly hasData: boolean;
  /** When the line-up was downloaded („Dane z 14:05”). */
  readonly downloadedAt: string | null;
  /** selectSyncProgress of the data pack: non-null while datasets download. */
  readonly datasetProgress: { readonly done: number; readonly total: number } | null;
}

export type ConnectionBarData = Omit<ConnectionBarProps, "testID" | "announce">;

/**
 * The dataset download (S02, E02b „Pobieranie danych 2/5”) wins over sending
 * messages; both count as syncing only while not offline (toConnectionBarState).
 */
export function toConnectionBarProps(source: ConnectionBarSource): ConnectionBarData {
  const { online, messagesSyncing, queued, hasData, downloadedAt, datasetProgress } = source;
  const downloading = datasetProgress !== null;
  const state = toConnectionBarState({ online, syncing: downloading || messagesSyncing, hasData });
  const time = downloadedAt === null ? null : formatTime(downloadedAt);

  let detail: string;
  let compactDetail: string;
  if (state === "noData" || time === null) {
    detail = strings.connection.noData;
    compactDetail = strings.connection.compact.noData;
  } else {
    detail = state === "offline" ? strings.connection.dataFrom(time) : strings.connection.syncedAt(time);
    compactDetail = time;
  }

  if (state === "syncing" && datasetProgress !== null) {
    return {
      state,
      detail,
      compactDetail,
      queued,
      syncKind: "datasets",
      syncProgress: { done: datasetProgress.done, total: datasetProgress.total },
    };
  }
  return { state, detail, compactDetail, queued };
}
