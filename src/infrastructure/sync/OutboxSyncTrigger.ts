import type { Unsubscribe } from "../../domain/entities/common";
import type { INetworkService } from "../../domain/repositories/INetworkService";

export interface SyncTask {
  execute(): Promise<unknown>;
}

export class OutboxSyncTrigger {
  private unsubscribe: Unsubscribe | null = null;
  private wasOnline: boolean | null = null;

  constructor(
    private readonly networkService: INetworkService,
    private readonly syncTask: SyncTask,
  ) {}

  start(): void {
    if (this.unsubscribe !== null) return;
    this.unsubscribe = this.networkService.onChange((online) => {
      const cameBackOnline = online && this.wasOnline !== true;
      this.wasOnline = online;
      if (cameBackOnline) {
        this.syncTask.execute().catch(() => {
          // failed messages are already marked by SyncOutboxUseCase
        });
      }
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.wasOnline = null;
  }
}