import { useStore } from "zustand";

import {
  mockAuthDeps,
  mockBadgesDeps,
  mockCheckInDeps,
  mockLineupDeps,
  mockMessageDeps,
  mockNetworkService,
  mockPlacesDeps,
  mockScheduleDeps,
  mockSettingsDeps,
  mockTransitDeps,
} from "@/mocks/mockStoreDeps";
import { mockDataPackDeps } from "@/mocks/mockDataPack";

import { type AuthState, createAuthStore } from "./authStore";
import { type BadgesState, createBadgesStore } from "./badgesStore";
import { type CheckInState, createCheckInStore } from "./checkInStore";
import { type ConnectionState, createConnectionStore } from "./connectionStore";
import { createDataPackStore, type DataPackState, shouldAutoStartAfterLoad } from "./dataPackStore";
import { createLineupStore, type LineupState } from "./lineupStore";
import { createMessageStore, type MessageState } from "./messageStore";
import { createPlacesStore, type PlacesState } from "./placesStore";
import { resetOnLogout } from "./resetOnLogout";
import { createScheduleStore, type ScheduleState } from "./scheduleStore";
import { createSettingsStore, type SettingsState } from "./settingsStore";
import { createTransitStore, type TransitState } from "./transitStore";

// TEMP: mock deps until #32 (DI)
export const scheduleStore = createScheduleStore(mockScheduleDeps);
export const messageStore = createMessageStore(mockMessageDeps);
export const checkInStore = createCheckInStore(mockCheckInDeps);
export const authStore = createAuthStore(mockAuthDeps);
export const settingsStore = createSettingsStore(mockSettingsDeps);
export const placesStore = createPlacesStore(mockPlacesDeps);
export const connectionStore = createConnectionStore({
  network: mockNetworkService,
  onOnline: () => {
    void messageStore.getState().sync();
    // S02 „Pobierz samo, gdy wróci zasięg” – dataPackStore is defined below, read at call time.
    void dataPackStore.getState().startIfArmed();
  },
});

// TEMP: mock deps until #32 (DI)
// Event, transit and dataset data, not user data: left out of resetOnLogout on purpose.
export const lineupStore = createLineupStore(mockLineupDeps);
export const transitStore = createTransitStore(mockTransitDeps);
// Datasets on the phone. The download runs here, not in a component – it goes on
// after the S02 modal closes. TODO(#71 Q5): load(mockDataPackEventId) until the
// event comes from the session.
export const dataPackStore = createDataPackStore(mockDataPackDeps);

// App-lifetime subscription: the network came back during load(), when onOnline's
// startIfArmed() was rejected – start once the load ends.
dataPackStore.subscribe((state, previous) => {
  if (shouldAutoStartAfterLoad(previous, state, connectionStore.getState().online)) {
    void dataPackStore.getState().startIfArmed();
  }
});

// TEMP: mock deps until #32 (DI)
export const badgesStore = createBadgesStore(mockBadgesDeps);

// App-lifetime subscription: logout clears the user-scoped stores.
resetOnLogout(authStore, [scheduleStore, messageStore, checkInStore, settingsStore, placesStore, badgesStore]);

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
  StepsReached,
  PackageInfo,
  PackageProgress,
  PackageStep,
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
