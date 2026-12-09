// TODO(#32): mock deps until DI wires EventPackageDownloader.
/**
 * In-memory event package download for S02 „Przygotuj się”, shaped like
 * EventPackageDownloader: one call, progress after each step, nothing saved
 * before the "saving" step, the abort signal checked before each step and
 * before the save. Start state = E02a: package downloaded on 28.06, 19:12 and
 * stale. Dev switches: failNextDownload(step), setMockStepDelay(),
 * saveNextDespiteAbort().
 */
import type { DataPackStoreDeps, PackageInfo, PackageStep } from "@/store/dataPackStore";
import { PACKAGE_STEPS } from "@/store/dataPackStore";

import { demoEvent } from "./demoData";
import { MOCK_DELAY_MS } from "./mockStoreDeps";

/** TODO(#71 Q5): the event comes from the session. */
export const mockDataPackEventId = demoEvent.id;

export const DEFAULT_MOCK_STEP_DELAY_MS = 700;

const initialInfo = (): PackageInfo => ({ downloadedAt: "2027-06-28T19:12:00+02:00", stale: true });

let info = initialInfo();
let stepDelayMs = DEFAULT_MOCK_STEP_DELAY_MS;
/** undefined = not armed. */
let failAt: PackageStep | undefined;
let ignoreAbort = false;

/** Makes the next download drop the connection once, during `step` (E10d). */
export function failNextDownload(step: PackageStep): void {
  failAt = step;
}

/** How long each step takes (default 700 ms). */
export function setMockStepDelay(ms: number): void {
  stepDelayMs = Math.max(0, ms);
}

/**
 * Race for the dev panel: the next download ignores the abort and saves anyway,
 * as if „Przerwij” came while the transaction was already running.
 */
export function saveNextDespiteAbort(): void {
  ignoreAbort = true;
}

/** Back to E02a (dev menu, tests). */
export function resetMockDataPack(): void {
  info = initialInfo();
  stepDelayMs = DEFAULT_MOCK_STEP_DELAY_MS;
  failAt = undefined;
  ignoreAbort = false;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const namedError = (name: string, message: string): Error => {
  const error = new Error(message);
  error.name = name;
  return error;
};

export const mockDataPackDeps: DataPackStoreDeps = {
  loadPackageInfo: async (eventId) => {
    await wait(MOCK_DELAY_MS);
    return eventId === mockDataPackEventId ? { ...info } : { downloadedAt: null, stale: false };
  },

  downloadPackage: async (eventId, onProgress, signal) => {
    const failing = failAt;
    failAt = undefined;
    const raceAbort = ignoreAbort;
    ignoreAbort = false;
    const checkAbort = () => {
      // Error, not DOMException: Hermes has no DOMException.
      if (signal?.aborted && !raceAbort) throw namedError("AbortError", "Download aborted.");
    };
    const total = PACKAGE_STEPS.length;
    for (const [index, step] of PACKAGE_STEPS.entries()) {
      await wait(stepDelayMs);
      // After each step's delay – for "saving" that is right before the write.
      checkAbort();
      if (step === failing) throw namedError("NetworkError", "Mock connection dropped (failNextDownload).");
      // As the downloader: the package is written in the "saving" step only.
      if (step === "saving" && eventId === mockDataPackEventId) {
        info = { downloadedAt: new Date().toISOString(), stale: false };
      }
      onProgress({ step, completed: index + 1, total });
    }
  },
};
