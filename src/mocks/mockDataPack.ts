// TEMP: mock deps until #32 (DI)
/**
 * In-memory dataset download for S02 „Przygotuj się”. Sizes and the start state
 * follow E02a: line-up downloaded on 28.06 and stale, the rest not downloaded.
 * Bytes arrive in chunks every ~100 ms; abort and resume work like the real
 * resumable download. Dev switches: failNextDownload(), setMockDownloadSpeed().
 */
import type { DataPackStoreDeps, DatasetInfo, DatasetKind } from "@/store/dataPackStore";

import { demoEvent } from "./demoData";
import { MOCK_DELAY_MS } from "./mockStoreDeps";

/** TODO(#71 Q5): the event comes from the session. */
export const mockDataPackEventId = demoEvent.id;

const MB = 1_000_000;
export const MOCK_CHUNK_INTERVAL_MS = 100;
/** E10d: the connection drops at ~64 % of the dataset (11,5 / 18 MB). */
const FAIL_AT = 0.64;

const initialDatasets = (): DatasetInfo[] => [
  { kind: "lineup", sizeBytes: 0.3 * MB, downloadedAt: "2027-06-28T19:12:00+02:00", validTo: null, stale: true },
  { kind: "map", sizeBytes: 18 * MB, downloadedAt: null, validTo: null, stale: false },
  { kind: "stops", sizeBytes: 0.2 * MB, downloadedAt: null, validTo: null, stale: false },
  { kind: "departures", sizeBytes: 1.1 * MB, downloadedAt: null, validTo: "2027-07-04T23:59:59+02:00", stale: false },
  { kind: "weather", sizeBytes: 0.1 * MB, downloadedAt: null, validTo: "2027-07-04T23:59:59+02:00", stale: false },
];

let datasets = initialDatasets();
/** Bytes per second. */
let speed = 1 * MB;
/** undefined = not armed, null = the next dataset whatever its kind. */
let failArmed: DatasetKind | null | undefined;

/** Makes the next download (or the next one of `kind`) drop the connection once – E10d. */
export function failNextDownload(kind?: DatasetKind): void {
  failArmed = kind ?? null;
}

/** Download speed in bytes per second (default 1 MB/s). */
export function setMockDownloadSpeed(bytesPerSecond: number): void {
  speed = Math.max(1, bytesPerSecond);
}

/** Back to E02a (dev menu, tests). */
export function resetMockDataPack(): void {
  datasets = initialDatasets();
  speed = 1 * MB;
  failArmed = undefined;
}

const namedError = (name: string, message: string): Error => {
  const error = new Error(message);
  error.name = name;
  return error;
};

export const mockDataPackDeps: DataPackStoreDeps = {
  loadDatasets: (eventId) =>
    new Promise((resolve) => {
      setTimeout(() => resolve(eventId === mockDataPackEventId ? [...datasets] : []), MOCK_DELAY_MS);
    }),

  downloadDataset: (_eventId, kind, { signal, resumeFromBytes, onBytes }) =>
    new Promise((resolve, reject) => {
      const info = datasets.find((item) => item.kind === kind);
      if (info === undefined) {
        reject(new Error(`Unknown dataset ${kind}.`));
        return;
      }
      if (signal.aborted) {
        reject(namedError("AbortError", "Download aborted."));
        return;
      }
      const shouldFail = failArmed === null || failArmed === kind;
      if (shouldFail) failArmed = undefined;
      const failAt = Math.max(resumeFromBytes, info.sizeBytes * FAIL_AT);
      let done = Math.min(Math.max(0, resumeFromBytes), info.sizeBytes);

      const onAbort = () => {
        clearInterval(timer);
        reject(namedError("AbortError", "Download aborted."));
      };
      const timer = setInterval(() => {
        done = Math.min(info.sizeBytes, done + (speed * MOCK_CHUNK_INTERVAL_MS) / 1000);
        if (shouldFail && done >= failAt) {
          clearInterval(timer);
          signal.removeEventListener("abort", onAbort);
          onBytes(failAt);
          reject(namedError("NetworkError", "Mock connection dropped (failNextDownload)."));
          return;
        }
        onBytes(done);
        if (done >= info.sizeBytes) {
          clearInterval(timer);
          signal.removeEventListener("abort", onAbort);
          const downloadedAt = new Date().toISOString();
          datasets = datasets.map((item) => (item.kind === kind ? { ...item, downloadedAt, stale: false } : item));
          resolve({ downloadedAt });
        }
      }, MOCK_CHUNK_INTERVAL_MS);
      signal.addEventListener("abort", onAbort, { once: true });
    }),
};
