/**
 * Compass readings → smoothed, throttled heading for useHeading. No React:
 * timers only, so it is testable with jest fake timers.
 */
import { HeadingSmoother } from "@/domain/utils/headingSmoother";

/**
 * Board A / C06: „średnia krocząca z 5 odczytów”. HeadingSmoother is an EMA;
 * α = 2 / (N + 1) with N = 5 gives an EMA whose centre of mass matches a
 * 5-reading moving average.
 */
export const HEADING_SMOOTHING_FACTOR = 1 / 3;

/** Board A: the compass takes a reading at most every 100 ms. */
export const HEADING_INTERVAL_MS = 100;

export interface HeadingFeed {
  /** One raw sensor reading, degrees clockwise from north. */
  readonly push: (degrees: number) => void;
  /** Cancels a pending emit and resets the smoother. */
  readonly stop: () => void;
}

/**
 * Every reading goes into the smoother; `emit` gets the smoothed value at
 * most once per `intervalMs`. The first reading is emitted at once, a reading
 * inside the interval is held and emitted when the interval ends, always with
 * the latest smoothed value – the last reading is never lost.
 */
export function createHeadingFeed(
  emit: (heading: number) => void,
  intervalMs: number = HEADING_INTERVAL_MS,
  smoothingFactor: number = HEADING_SMOOTHING_FACTOR,
): HeadingFeed {
  const smoother = new HeadingSmoother(smoothingFactor);
  let latest: number | null = null;
  let lastEmitMs: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    if (latest === null) return;
    lastEmitMs = Date.now();
    const value = latest;
    latest = null;
    emit(value);
  };

  return {
    push: (degrees) => {
      latest = smoother.update(degrees);
      if (timer !== null) return;
      const wait = lastEmitMs === null ? 0 : lastEmitMs + intervalMs - Date.now();
      if (wait <= 0) flush();
      else timer = setTimeout(flush, wait);
    },
    stop: () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      latest = null;
      lastEmitMs = null;
      smoother.reset();
    },
  };
}
