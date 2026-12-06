import type { INetworkService } from "../../../domain/repositories/INetworkService";
import { OutboxSyncTrigger } from "../OutboxSyncTrigger";

const createNetwork = () => {
  let listener: ((online: boolean) => void) | null = null;
  const unsubscribe = jest.fn();
  const service: INetworkService = {
    isOnline: jest.fn(async () => true),
    onChange: jest.fn((l: (online: boolean) => void) => {
      listener = l;
      return unsubscribe;
    }),
  };
  const emit = (online: boolean) => listener?.(online);
  return { service, emit, unsubscribe };
};

describe("OutboxSyncTrigger", () => {
  it("syncs on start when online", () => {
    const net = createNetwork();
    const task = { execute: jest.fn(async () => undefined) };
    new OutboxSyncTrigger(net.service, task).start();
    net.emit(true);
    expect(task.execute).toHaveBeenCalledTimes(1);
  });

  it("syncs when connection comes back", () => {
    const net = createNetwork();
    const task = { execute: jest.fn(async () => undefined) };
    new OutboxSyncTrigger(net.service, task).start();
    net.emit(false);
    net.emit(true);
    expect(task.execute).toHaveBeenCalledTimes(1);
  });

  it("does not sync twice while staying online", () => {
    const net = createNetwork();
    const task = { execute: jest.fn(async () => undefined) };
    new OutboxSyncTrigger(net.service, task).start();
    net.emit(true);
    net.emit(true);
    expect(task.execute).toHaveBeenCalledTimes(1);
  });

  it("does not sync when offline", () => {
    const net = createNetwork();
    const task = { execute: jest.fn(async () => undefined) };
    new OutboxSyncTrigger(net.service, task).start();
    net.emit(false);
    expect(task.execute).not.toHaveBeenCalled();
  });

  it("swallows sync errors", async () => {
    const net = createNetwork();
    const task = { execute: jest.fn(async () => { throw new Error("db"); }) };
    new OutboxSyncTrigger(net.service, task).start();
    net.emit(true);
    await Promise.resolve();
    expect(task.execute).toHaveBeenCalledTimes(1);
  });

  it("unsubscribes on stop", () => {
    const net = createNetwork();
    const trigger = new OutboxSyncTrigger(net.service, { execute: jest.fn() });
    trigger.start();
    trigger.stop();
    expect(net.unsubscribe).toHaveBeenCalledTimes(1);
  });
});