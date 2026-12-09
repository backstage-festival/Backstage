import { useStore } from "zustand";

import {
  authDeps,
  badgesDeps,
  checkInDeps,
  connectionDeps,
  dataPackDeps,
  lineupDeps,
  messageDeps,
  placesDeps,
  scheduleDeps,
  settingsDeps,
  transitDeps,
} from "@/di/storeDeps";

import { type AuthState, createAuthStore } from "./authStore";
import { type BadgesState, createBadgesStore } from "./badgesStore";
import { type CheckInState, createCheckInStore } from "./checkInStore";
import { type ConnectionState, createConnectionStore } from "./connectionStore";
import {
  createDataPackStore,
  type DataPackState,
  shouldAutoStartAfterLoad,
} from "./dataPackStore";
import { createLineupStore, type LineupState } from "./lineupStore";
import { createMessageStore, type MessageState } from "./messageStore";
import { createPlacesStore, type PlacesState } from "./placesStore";
import { reloadAfterDownload } from "./reloadAfterDownload";
import { resetOnLogout } from "./resetOnLogout";
import { createScheduleStore, type ScheduleState } from "./scheduleStore";
import { createSettingsStore, type SettingsState } from "./settingsStore";
import { createTransitStore, type TransitState } from "./transitStore";

export const scheduleStore = createScheduleStore(scheduleDeps);
export const messageStore = createMessageStore(messageDeps);
export const checkInStore = createCheckInStore(checkInDeps);
export const authStore = createAuthStore(authDeps);
export const settingsStore = createSettingsStore(settingsDeps);
export const placesStore = createPlacesStore(placesDeps);
export const connectionStore = createConnectionStore({
  ...connectionDeps,
  onOnline: () => {
    void messageStore.getState().sync();
    // S02 „Pobierz samo, gdy wróci zasięg” – dataPackStore is defined below, read at call time.
    void dataPackStore.getState().startIfArmed();
  },
});
// Event, transit and dataset data, not user data: left out of resetOnLogout on purpose.
export const lineupStore = createLineupStore(lineupDeps);
export const transitStore = createTransitStore(transitDeps);
// Datasets on the phone. The download runs here, not in a component – it goes on
// after the S02 modal closes.
export const dataPackStore = createDataPackStore(dataPackDeps);

// App-lifetime subscriptions on the data pack. Here, not in a hook: they run whether
// or not the tabs are mounted (the download goes on after the S02 modal closes), and
// this file is where stores are wired to each other.

// The network came back during load(), when onOnline's startIfArmed() was
// rejected – start once the load ends.
dataPackStore.subscribe((state, previous) => {
  if (
    shouldAutoStartAfterLoad(previous, state, connectionStore.getState().online)
  ) {
    void dataPackStore.getState().startIfArmed();
  }
});

// A download just saved the package: read the line-up (Plan, ConnectionBar) and the
// stops and departures (Powrót) again – once per finished download, not on failure or stop.
reloadAfterDownload(dataPackStore, {
  reloadLineup: (eventId) => void lineupStore.getState().load(eventId),
  reloadTransit: () => void transitStore.getState().load(),
});

export const badgesStore = createBadgesStore(badgesDeps);

// App-lifetime subscription: logout clears the user-scoped stores.
resetOnLogout(authStore, [
  scheduleStore,
  messageStore,
  checkInStore,
  settingsStore,
  placesStore,
  badgesStore,
]);

export function useScheduleStore<T>(selector: (state: ScheduleState) => T): T {
  return useStore(scheduleStore, selector);
}

export function useMessageStore<T>(selector: (state: MessageState) => T): T {
  return useStore(messageStore, selector);
}

export function useBadgesStore<T>(selector: (state: BadgesState) => T): T {
  return useStore(badgesStore, selector);
}

export function useCheckInStore<T>(selector: (state: CheckInState) => T): T {
  return useStore(checkInStore, selector);
}

export function useConnectionStore<T>(
  selector: (state: ConnectionState) => T,
): T {
  return useStore(connectionStore, selector);
}

export function useAuthStore<T>(selector: (state: AuthState) => T): T {
  return useStore(authStore, selector);
}

export function useLineupStore<T>(selector: (state: LineupState) => T): T {
  return useStore(lineupStore, selector);
}

export function usePlacesStore<T>(selector: (state: PlacesState) => T): T {
  return useStore(placesStore, selector);
}

export function useSettingsStore<T>(selector: (state: SettingsState) => T): T {
  return useStore(settingsStore, selector);
}

export function useDataPackStore<T>(selector: (state: DataPackState) => T): T {
  return useStore(dataPackStore, selector);
}

export function useTransitStore<T>(selector: (state: TransitState) => T): T {
  return useStore(transitStore, selector);
}

export { selectIsSignedIn } from "./authStore";
export type { AuthError, SessionUser } from "./authStore";
export { selectEarnedCount, selectIsBadgeNew } from "./badgesStore";
export type { BadgesError } from "./badgesStore";
export { selectIsCheckedIn, selectIsCheckInPending } from "./checkInStore";
export type { CheckInError } from "./checkInStore";
export { toConnectionBarState } from "./connectionStore";
export {
  PACKAGE_ROWS,
  selectDataset,
  selectDoneCount,
  selectPackagePercent,
  selectSyncProgress,
} from "./dataPackStore";
export type {
  DataPackError,
  DataPackPhase,
  DatasetEntry,
  DatasetKind,
  DownloadFailure,
  PackageInfo,
  PackageProgress,
  PackageStep,
  StepsReached,
} from "./dataPackStore";
export { selectHasLineup } from "./lineupStore";
export type { Lineup, LineupError } from "./lineupStore";
export {
  selectDeliveryState,
  selectIsMessagePending,
  selectQueuedCount,
} from "./messageStore";
export type { MessageError } from "./messageStore";
export {
  LOCAL_PLACE_ID_PREFIX,
  selectIsPlacePending,
  selectIsSavingPosition,
  selectPlace,
  selectTentPlace,
} from "./placesStore";
export type { PlacesError } from "./placesStore";
export { selectIsPlanned, selectIsSchedulePending } from "./scheduleStore";
export type { ScheduleError } from "./scheduleStore";
export { DEFAULT_SETTINGS, selectIsSettingPending } from "./settingsStore";
export type {
  AccessibilitySettings,
  LeaveNowAlertSetting,
  SettingKey,
  SettingsError,
  SnoozeMinutes,
} from "./settingsStore";
export {
  departsAtMs,
  selectDepartureState,
  selectTransitFreshness,
  selectUpcomingDepartures,
} from "./transitStore";
export type { TransitError } from "./transitStore";
