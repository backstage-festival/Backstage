import { useCallback, useEffect, useState } from "react";

import { container } from "@/di/container";
import type { Coordinates, Unsubscribe } from "@/domain/entities/common";
import type { ILocationService } from "@/domain/repositories/ILocationService";

import { createHeadingFeed } from "./headingFeed";

// From the DI container (#32) – screens never touch src/infrastructure.
const locationService: ILocationService = container.services.location;

/** Known gap: ILocationService returns no GPS accuracy (GpsFix.accuracyMeters is not exposed), so the UI shows a fixed value. */
export const MOCK_GPS_ACCURACY_M = 8;

/** C06: no heading within this time → the phone has no compass („Brak kompasu”). */
export const HEADING_WAIT_MS = 3000;

export type LocationPermission = "unknown" | "granted" | "denied";

/**
 * Subscribes to a watcher that resolves asynchronously. If the screen unmounts
 * before the subscription resolves, it is cancelled as soon as it arrives.
 */
function subscribe(
  start: () => Promise<Unsubscribe>,
  isActive: () => boolean,
): { stop: () => void } {
  let unsubscribe: Unsubscribe | null = null;
  start()
    .then((stop) => {
      if (isActive()) unsubscribe = stop;
      else stop();
    })
    .catch(() => undefined);
  return {
    stop: () => {
      unsubscribe?.();
      unsubscribe = null;
    },
  };
}

export interface PositionWatch {
  readonly position: Coordinates | null;
  readonly permission: LocationPermission;
  /**
   * When the current wait for a fix started (Date.now() once the permission is
   * granted); null before that and right after retry(). Read by positionWaitStatus.
   */
  readonly waitingSinceMs: number | null;
  /** Ask for the permission and start watching again (a new wait). */
  readonly retry: () => void;
}

/** Live GPS position while the screen is mounted. */
export function usePosition(): PositionWatch {
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [permission, setPermission] = useState<LocationPermission>("unknown");
  const [waitingSinceMs, setWaitingSinceMs] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let watch: { stop: () => void } | null = null;
    locationService
      .requestPermissions()
      .catch(() => false)
      .then((granted) => {
        if (!active) return;
        setPermission(granted ? "granted" : "denied");
        if (!granted) return;
        // The wait counts from here: time spent in the permission dialog is not GPS time.
        setWaitingSinceMs(Date.now());
        watch = subscribe(
          () =>
            locationService.watchPosition((next) => {
              if (active) setPosition(next);
            }),
          () => active,
        );
      });
    return () => {
      active = false;
      watch?.stop();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setWaitingSinceMs(null);
    setAttempt((n) => n + 1);
  }, []);
  return { position, permission, waitingSinceMs, retry };
}

export interface HeadingWatch {
  /** Degrees clockwise from north; null until the first reading. */
  readonly heading: number | null;
  readonly timedOut: boolean;
}

/**
 * Live compass heading, smoothed (HeadingSmoother, EMA ≈ 5 readings) and
 * updated at most every 100 ms (board A). One smoother per subscription,
 * reset when the screen stops watching.
 */
export function useHeading(): HeadingWatch {
  const [heading, setHeading] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) setTimedOut(true);
    }, HEADING_WAIT_MS);
    const feed = createHeadingFeed((degrees) => {
      if (active) setHeading(degrees);
    });
    const watch = subscribe(
      () =>
        locationService.watchHeading((degrees) => {
          if (!active) return;
          clearTimeout(timer);
          feed.push(degrees);
        }),
      () => active,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      watch.stop();
      feed.stop();
    };
  }, []);

  return { heading, timedOut: heading === null && timedOut };
}
