/**
 * Composition root (#32): the only place that knows both the domain contracts
 * and their implementations. Everything is created once, at app start.
 * Nothing here touches the database, the network or GPS on import –
 * getDb() and the Supabase client are lazy, so the app starts offline too.
 */
import type { EventPackage } from "@/domain/entities/Event";
import type { OutboxMessage } from "@/domain/entities/OutboxMessage";
import type { IsoDateString } from "@/domain/entities/common";
import type { IBadgeRepository } from "@/domain/repositories/IBadgeRepository";
import type { ICheckInRepository } from "@/domain/repositories/ICheckInRepository";
import type { IEventRepository } from "@/domain/repositories/IEventRepository";
import type { IIdGenerator } from "@/domain/repositories/IIdGenerator";
import type { ILocationService } from "@/domain/repositories/ILocationService";
import type { IMessageGateway } from "@/domain/repositories/IMessageGateway";
import type { INetworkService } from "@/domain/repositories/INetworkService";
import type { IOutboxRepository } from "@/domain/repositories/IOutboxRepository";
import type { IPasswordHasher } from "@/domain/repositories/IPasswordHasher";
import type { ISavedPlaceRepository } from "@/domain/repositories/ISavedPlaceRepository";
import type { IScheduleRepository } from "@/domain/repositories/IScheduleRepository";
import type { ITransitRepository } from "@/domain/repositories/ITransitRepository";
import type { IUserRepository } from "@/domain/repositories/IUserRepository";
import type { IWeatherRepository } from "@/domain/repositories/IWeatherRepository";
import { CkanClient } from "@/infrastructure/api/CkanClient";
import { OpenMeteoClient } from "@/infrastructure/api/OpenMeteoClient";
import { SupabaseEventApiClient } from "@/infrastructure/api/SupabaseEventApiClient";
import { SupabaseMessageGateway } from "@/infrastructure/api/SupabaseMessageGateway";
import { getSupabase } from "@/infrastructure/api/supabaseClient";
import { BcryptPasswordHasher } from "@/infrastructure/auth/BcryptPasswordHasher";
import { ExpoIdGenerator } from "@/infrastructure/id/ExpoIdGenerator";
import { ExpoLocationService } from "@/infrastructure/location/ExpoLocationService";
import { NetInfoNetworkService } from "@/infrastructure/network/NetInfoNetworkService";
import { SqliteBadgeRepository } from "@/infrastructure/storage/repositories/SqliteBadgeRepository";
import { SqliteCheckInRepository } from "@/infrastructure/storage/repositories/SqliteCheckInRepository";
import { SqliteEventRepository } from "@/infrastructure/storage/repositories/SqliteEventRepository";
import { SqliteOutboxRepository } from "@/infrastructure/storage/repositories/SqliteOutboxRepository";
import { SqliteSavedPlaceRepository } from "@/infrastructure/storage/repositories/SqliteSavedPlaceRepository";
import { SqliteScheduleRepository } from "@/infrastructure/storage/repositories/SqliteScheduleRepository";
import { SqliteTransitRepository } from "@/infrastructure/storage/repositories/SqliteTransitRepository";
import { SqliteUserRepository } from "@/infrastructure/storage/repositories/SqliteUserRepository";
import { SqliteWeatherRepository } from "@/infrastructure/storage/repositories/SqliteWeatherRepository";
import {
  type EventPackageSource,
  EventPackageDownloader,
} from "@/infrastructure/sync/EventPackageDownloader";
import { AddToScheduleUseCase } from "@/use-cases/AddToScheduleUseCase";
import { CalculateLeaveTimeUseCase } from "@/use-cases/CalculateLeaveTimeUseCase";
import { CheckInUseCase } from "@/use-cases/CheckInUseCase";
import { FetchCrewMessagesUseCase } from "@/use-cases/FetchCrewMessagesUseCase";
import { GetBadgesUseCase } from "@/use-cases/GetBadgesUseCase";
import { GetNearbyStopsUseCase } from "@/use-cases/GetNearbyStopsUseCase";
import { LoginUseCase } from "@/use-cases/LoginUseCase";
import { QueueMessageUseCase } from "@/use-cases/QueueMessageUseCase";
import { RegisterUseCase } from "@/use-cases/RegisterUseCase";
import { RetryMessageUseCase } from "@/use-cases/RetryMessageUseCase";
import { SavePlaceUseCase } from "@/use-cases/SavePlaceUseCase";
import { SyncOutboxUseCase } from "@/use-cases/SyncOutboxUseCase";

import { withWriteSwitch } from "./devSwitches";

// Supabase is created on the first call, not on import: a missing .env or
// no network must not stop the offline app from starting.
const messageGateway: IMessageGateway = {
  send: (message: OutboxMessage) =>
    new SupabaseMessageGateway(getSupabase()).send(message),
  fetchForCrew: (crewId: string, since: IsoDateString | null) =>
    new SupabaseMessageGateway(getSupabase()).fetchForCrew(crewId, since),
};

const eventSource: EventPackageSource = {
  fetchEventPackage: (eventId: string): Promise<EventPackage> =>
    new SupabaseEventApiClient(getSupabase()).fetchEventPackage(eventId),
};

interface Repositories {
  readonly event: IEventRepository;
  readonly schedule: IScheduleRepository;
  readonly checkIn: ICheckInRepository;
  readonly outbox: IOutboxRepository;
  readonly user: IUserRepository;
  readonly savedPlace: ISavedPlaceRepository;
  readonly transit: ITransitRepository;
  readonly badge: IBadgeRepository;
  readonly weather: IWeatherRepository;
}

interface Services {
  readonly location: ILocationService;
  readonly network: INetworkService;
  readonly passwordHasher: IPasswordHasher;
  readonly ids: IIdGenerator;
  readonly messageGateway: IMessageGateway;
  readonly packageDownloader: EventPackageDownloader;
}
// Messages received from the crew are not a user write: FetchCrewMessagesUseCase
// gets the outbox without the demo switch, so the switch is not spent on a fetch.
const outboxStorage = new SqliteOutboxRepository();
// withWriteSwitch: the demo switch (devSwitches.ts) can fail the next user write.
const repositories: Repositories = {
  event: new SqliteEventRepository(),
  schedule: withWriteSwitch(new SqliteScheduleRepository(), ["add", "remove"]),
  checkIn: withWriteSwitch(new SqliteCheckInRepository(), ["save"]),
  outbox: withWriteSwitch(outboxStorage, ["enqueue"]),
  user: new SqliteUserRepository(),
  savedPlace: withWriteSwitch(new SqliteSavedPlaceRepository(), [
    "save",
    "remove",
  ]),
  transit: new SqliteTransitRepository(),
  badge: new SqliteBadgeRepository(),
  weather: new SqliteWeatherRepository(),
};

const services: Services = {
  location: new ExpoLocationService(),
  network: new NetInfoNetworkService(),
  passwordHasher: new BcryptPasswordHasher(),
  ids: new ExpoIdGenerator(),
  messageGateway,
  packageDownloader: new EventPackageDownloader(
    eventSource,
    new CkanClient(),
    new OpenMeteoClient(),
  ),
};

const useCases = {
  login: new LoginUseCase(repositories.user, services.passwordHasher),
  register: new RegisterUseCase(
    repositories.user,
    services.passwordHasher,
    services.ids,
  ),
  addToSchedule: new AddToScheduleUseCase(
    repositories.event,
    repositories.schedule,
  ),
  checkIn: new CheckInUseCase(
    repositories.event,
    repositories.checkIn,
    services.location,
    services.ids,
  ),
  savePlace: new SavePlaceUseCase(
    repositories.savedPlace,
    services.location,
    services.ids,
  ),
  queueMessage: new QueueMessageUseCase(repositories.outbox, services.ids),
  retryMessage: new RetryMessageUseCase(repositories.outbox),
  syncOutbox: new SyncOutboxUseCase(
    repositories.outbox,
    services.messageGateway,
    services.network,
  ),
  fetchCrewMessages: new FetchCrewMessagesUseCase(
    outboxStorage,
    services.messageGateway,
    services.network,
  ),
  calculateLeaveTime: new CalculateLeaveTimeUseCase(
    repositories.event,
    repositories.schedule,
    services.location,
  ),
  getNearbyStops: new GetNearbyStopsUseCase(
    repositories.transit,
    services.location,
  ),
  getBadges: new GetBadgesUseCase(
    repositories.event,
    repositories.checkIn,
    repositories.badge,
  ),
} as const;

export const container = { repositories, services, useCases } as const;
