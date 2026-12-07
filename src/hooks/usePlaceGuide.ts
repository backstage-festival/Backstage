import { useCallback, useMemo } from "react";

import { placesStore, selectPlace, usePlacesStore } from "@/store";
import { strings } from "@/strings";
import type { CompassArrowProps } from "@/types/components";

import { guideStatusOf } from "./screenStatus";
import {
  arrowAngle,
  bearingBetween,
  compassA11yLabel,
  compassStateOf,
  distanceBetween,
  formatDistance,
  placeDescription,
  positionWaitStatus,
  walkMinutes,
} from "./tentRows";
import { MOCK_GPS_ACCURACY_M, useHeading, usePosition } from "./useLocation";
import { useNow } from "./useNow";
import { useSession } from "./useSession";
import { useThrottledA11yLabel } from "./useThrottledA11yLabel";
import { usePlacesLoader } from "./useTentScreen";

const t = strings.tent;

/** Clock for the GPS wait: the „Brak sygnału GPS” state shows at most 1 s after POSITION_WAIT_MS. */
const POSITION_TICK_MS = 1000;

export type PlaceGuide =
  | { readonly status: "loading" }
  | { readonly status: "notFound" }
  /** Saved places could not be read – „Ponów” reads them again. */
  | { readonly status: "loadError"; readonly retry: () => void }
  /** No location permission – „Otwórz ustawienia” / „Spróbuj ponownie”. */
  | { readonly status: "noPermission"; readonly retry: () => void }
  /** title: „Twój namiot” for the tent (E07b), otherwise the place name. */
  | {
      readonly status: "ready";
      readonly title: string;
      readonly compass: CompassArrowProps;
      /** compass.state "noFix": „Spróbuj ponownie” starts a new GPS wait. */
      readonly retryPosition: () => void;
    };

/** Selector for a missing route param – no place, without searching the store. */
const noPlace = (): null => null;

/** The only place the 07b screen reads stores and sensors. */
export function usePlaceGuide(placeId: string | null): PlaceGuide {
  usePlacesLoader();
  const { userId } = useSession();
  const place = usePlacesStore(useMemo(() => (placeId === null ? noPlace : selectPlace(placeId)), [placeId]));
  const loadStatus = usePlacesStore((state) => state.loadStatus);
  const { position, permission, waitingSinceMs, retry } = usePosition();
  const { heading, timedOut } = useHeading();
  const now = useNow(POSITION_TICK_MS);
  const positionTimedOut =
    positionWaitStatus({ hasPosition: position !== null, sinceMs: waitingSinceMs, nowMs: now.getTime() }) === "timedOut";

  const view = useMemo(() => {
    if (place === null) return null;
    const distanceM = position === null ? null : distanceBetween(position, place.location);
    const state = compassStateOf({ distanceM, heading, headingTimedOut: timedOut, positionTimedOut });
    const angle = arrowAngle(bearingBetween, position, place.location, heading);
    return {
      label: place.label,
      title: place.type === "tent" ? t.guide.tentTitle : place.label,
      description: placeDescription(place.type),
      state,
      angle,
      distance: distanceM === null ? t.noDistance : formatDistance(distanceM),
      walk: distanceM === null ? null : t.walk(walkMinutes(distanceM)),
      hasDistance: distanceM !== null,
      a11y: compassA11yLabel(state, place.label, distanceM, angle),
    };
  }, [place, position, heading, timedOut, positionTimedOut]);

  // Hooks run on every render, so the throttle gets neutral values without a place.
  const announced = useThrottledA11yLabel(
    view?.a11y ?? "",
    view?.state ?? "calibrating",
    view?.angle ?? 0,
    view?.hasDistance ?? false,
  );

  const reloadPlaces = useCallback(() => {
    void placesStore.getState().load(userId);
  }, [userId]);

  const status = guideStatusOf({ id: placeId, found: view !== null, loadStatus, permissionDenied: permission === "denied" });
  if (status === "loadError") return { status, retry: reloadPlaces };
  if (status === "noPermission") return { status, retry };
  if (status !== "ready") return { status };
  // Narrowing only: „ready” means the place was found.
  if (view === null) return { status: "notFound" };
  return {
    status: "ready",
    title: view.title,
    compass: {
      state: view.state,
      bearingDeg: view.angle,
      headingDeg: heading,
      distance: view.distance,
      walk: view.walk,
      accuracy: t.accuracy(MOCK_GPS_ACCURACY_M),
      targetName: view.label,
      description: view.description,
      accessibilityLabel: announced,
    },
    retryPosition: retry,
  };
}
