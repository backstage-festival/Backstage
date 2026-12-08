/**
 * Store dependencies built from the container (#32) – store/index.ts uses
 * these instead of src/mocks. Thin adapters only: the logic stays in use cases.
 */
import type { FestivalEvent } from "@/domain/entities/Event";
import type { AuthStoreDeps } from "@/store/authStore";
import type { BadgesStoreDeps } from "@/store/badgesStore";
import type { CheckInStoreDeps } from "@/store/checkInStore";
import type { ConnectionStoreDeps } from "@/store/connectionStore";
import type {
  DataPackStoreDeps,
  PackageInfo,
  PackageProgress,
} from "@/store/dataPackStore";
import type { LineupStoreDeps } from "@/store/lineupStore";
import type { MessageStoreDeps } from "@/store/messageStore";
import type { PlacesStoreDeps } from "@/store/placesStore";
import type { ScheduleStoreDeps } from "@/store/scheduleStore";
import type { SettingsStoreDeps } from "@/store/settingsStore";
import type { TransitStoreDeps } from "@/store/transitStore";

import { container } from "./container";
import { withWriteSwitch } from "./devSwitches";
import { settingsStorage } from "./settingsStorage";

const { repositories, services, useCases } = container;

type Download = (
  eventId: string,
  onProgress: (progress: PackageProgress) => void,
) => Promise<void>;

/** Error, not DOMException: Hermes has no DOMException. */
function abortError(): Error {
  const error = new Error("Download aborted.");
  error.name = "AbortError";
  return error;
}

/**
 * The downloader takes no AbortSignal, so the signal is checked before the
 * first request and after every step except "saving". The last check runs
 * after "weather", right before the transaction, so an abort saves nothing.
 * A request already in flight still finishes – fetch is not cancelled.
 */
export function abortableDownload(
  download: Download,
): DataPackStoreDeps["downloadPackage"] {
  return async (eventId, onProgress, signal) => {
    if (signal?.aborted) throw abortError();
    await download(eventId, (progress) => {
      if (progress.step !== "saving" && signal?.aborted) throw abortError();
      onProgress(progress);
    });
  };
}

/** `stale` stays false – nothing tells the phone that a newer package exists. */
export function packageInfoOf(
  event: FestivalEvent | null,
  eventId: string,
): PackageInfo {
  return {
    downloadedAt: event?.id === eventId ? event.downloadedAt : null,
    stale: false,
  };
}

export const authDeps: AuthStoreDeps = {
  login: (login, password) => useCases.login.execute({ login, password }),
  register: (login, password) => useCases.register.execute({ login, password }),
};

export const scheduleDeps: ScheduleStoreDeps = {
  addToSchedule: useCases.addToSchedule,
  loadSchedule: (userId) => repositories.schedule.getForUser(userId),
  removeFromSchedule: (userId, concertId) =>
    repositories.schedule.remove(userId, concertId),
};

export const messageDeps: MessageStoreDeps = {
  queueMessage: useCases.queueMessage,
  retryMessage: useCases.retryMessage,
  syncOutbox: useCases.syncOutbox,
  loadMessages: async (crewId) => {
    try {
      await useCases.fetchCrewMessages.execute(crewId);
    } catch {
      // No connection to Supabase: show the messages already saved on the phone.
    }
    return repositories.outbox.getForCrew(crewId);
  },
};

export const checkInDeps: CheckInStoreDeps = {
  checkIn: useCases.checkIn,
  loadCheckIns: (userId) => repositories.checkIn.getForUser(userId),
};

export const badgesDeps: BadgesStoreDeps = {
  getBadges: useCases.getBadges,
  loadCheckIns: (userId) => repositories.checkIn.getForUser(userId),
  now: () => Date.now(),
};

export const lineupDeps: LineupStoreDeps = {
  loadLineup: async (eventId) => {
    const [event, stages, concerts] = await Promise.all([
      repositories.event.getCurrentEvent(),
      repositories.event.getStages(eventId),
      repositories.event.getConcerts(eventId),
    ]);
    return { event: event?.id === eventId ? event : null, stages, concerts };
  },
};

export const transitDeps: TransitStoreDeps = {
  getNearbyStops: useCases.getNearbyStops,
  loadDepartures: async (stopIds) => {
    const lists = await Promise.all(
      stopIds.map((stopId) => repositories.transit.getDepartures(stopId)),
    );
    return lists.flat();
  },
  loadAlerts: () => repositories.transit.getAlerts(),
};

export const placesDeps: PlacesStoreDeps = {
  savePlace: useCases.savePlace,
  location: services.location,
  loadPlaces: (userId) => repositories.savedPlace.getForUser(userId),
  removePlace: (placeId) => repositories.savedPlace.remove(placeId),
  // save() is an upsert (ON CONFLICT(id) DO UPDATE), so the same id renames.
  renamePlace: (place) => repositories.savedPlace.save(place),
};

export const settingsDeps: SettingsStoreDeps = withWriteSwitch(
  settingsStorage,
  ["saveSetting"],
);

export const dataPackDeps: DataPackStoreDeps = {
  loadPackageInfo: async (eventId) =>
    packageInfoOf(await repositories.event.getCurrentEvent(), eventId),
  downloadPackage: abortableDownload((eventId, onProgress) =>
    services.packageDownloader.download(eventId, onProgress),
  ),
};

export const connectionDeps: Pick<ConnectionStoreDeps, "network"> = {
  network: services.network,
};
