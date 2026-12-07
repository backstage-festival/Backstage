import type { OutboxMessage } from "../../domain/entities/OutboxMessage";
import type { IMessageGateway } from "../../domain/repositories/IMessageGateway";
import type { INetworkService } from "../../domain/repositories/INetworkService";
import type { IOutboxRepository } from "../../domain/repositories/IOutboxRepository";
import { FetchCrewMessagesUseCase } from "../FetchCrewMessagesUseCase";

const message = (
  id: string,
  overrides: Partial<OutboxMessage> = {},
): OutboxMessage => ({
  id,
  crewId: "crew-1",
  authorId: "user-2",
  body: id,
  status: "sent",
  attempts: 0,
  createdAt: "2027-07-02T21:50:00.000Z",
  nextAttemptAt: null,
  sentAt: "2027-07-02T21:51:00.000Z",
  ...overrides,
});

describe("FetchCrewMessagesUseCase", () => {
  let outboxRepo: jest.Mocked<IOutboxRepository>;
  let gateway: jest.Mocked<IMessageGateway>;
  let network: jest.Mocked<INetworkService>;
  let useCase: FetchCrewMessagesUseCase;

  beforeEach(() => {
    outboxRepo = {
      enqueue: jest.fn().mockResolvedValue(undefined),
      getQueued: jest.fn(),
      getForCrew: jest.fn().mockResolvedValue([]),
      markSent: jest.fn(),
      markFailed: jest.fn(),
      resetAttempts: jest.fn(),
    };
    gateway = {
      send: jest.fn(),
      fetchForCrew: jest.fn().mockResolvedValue([]),
    };
    network = {
      isOnline: jest.fn().mockResolvedValue(true),
      onChange: jest.fn(),
    };

    useCase = new FetchCrewMessagesUseCase(outboxRepo, gateway, network);
  });

  it("does nothing while offline", async () => {
    network.isOnline.mockResolvedValue(false);

    await expect(useCase.execute("crew-1")).resolves.toEqual({
      offline: true,
      received: [],
    });
    expect(gateway.fetchForCrew).not.toHaveBeenCalled();
    expect(outboxRepo.enqueue).not.toHaveBeenCalled();
  });

  it("asks the server for the whole crew history", async () => {
    await useCase.execute("crew-1");

    expect(gateway.fetchForCrew).toHaveBeenCalledWith("crew-1", null);
  });

  it("saves a new message and returns it", async () => {
    const incoming = message("m1");
    gateway.fetchForCrew.mockResolvedValue([incoming]);

    const result = await useCase.execute("crew-1");

    expect(result).toEqual({ offline: false, received: [incoming] });
    expect(outboxRepo.enqueue).toHaveBeenCalledWith(incoming);
  });

  it("skips a message that is already on the phone", async () => {
    const known = message("m1");
    outboxRepo.getForCrew.mockResolvedValue([known]);
    gateway.fetchForCrew.mockResolvedValue([known]);

    const result = await useCase.execute("crew-1");

    expect(result).toEqual({ offline: false, received: [] });
    expect(outboxRepo.enqueue).not.toHaveBeenCalled();
  });

  it("saves only the new ones when the server returns old and new", async () => {
    const known = message("m1");
    const fresh = message("m2");
    outboxRepo.getForCrew.mockResolvedValue([known]);
    gateway.fetchForCrew.mockResolvedValue([known, fresh]);

    const result = await useCase.execute("crew-1");

    expect(result.received).toEqual([fresh]);
    expect(outboxRepo.enqueue).toHaveBeenCalledTimes(1);
    expect(outboxRepo.enqueue).toHaveBeenCalledWith(fresh);
  });

  it("passes a server error on to the caller", async () => {
    gateway.fetchForCrew.mockRejectedValue(new Error("timeout"));

    await expect(useCase.execute("crew-1")).rejects.toThrow("timeout");
    expect(outboxRepo.enqueue).not.toHaveBeenCalled();
  });
});
