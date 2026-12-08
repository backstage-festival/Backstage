import type { OutboxMessage } from "@/domain/entities/OutboxMessage";

import { container } from "../container";
import { failNextWrite } from "../devSwitches";

const mockRemote: OutboxMessage = {
  id: "remote-1",
  crewId: "crew-mewy",
  authorId: "someone-else",
  body: "Jestem pod Główną",
  status: "sent",
  attempts: 0,
  createdAt: "2027-07-02T18:00:00Z",
  nextAttemptAt: null,
  sentAt: "2027-07-02T18:00:01Z",
};

jest.mock("@/infrastructure/storage/database", () => ({ getDb: jest.fn() }));
jest.mock("@/infrastructure/api/supabaseClient", () => ({
  getSupabase: () => ({}),
}));
jest.mock("@react-native-community/netinfo", () => ({
  fetch: async () => ({ isConnected: true, isInternetReachable: true }),
  addEventListener: jest.fn(),
}));
jest.mock(
  "@/infrastructure/storage/repositories/SqliteOutboxRepository",
  () => ({
    SqliteOutboxRepository: class {
      enqueue = jest.fn(async () => undefined);
      getForCrew = jest.fn(async () => []);
    },
  }),
);
jest.mock("@/infrastructure/api/SupabaseMessageGateway", () => ({
  SupabaseMessageGateway: class {
    fetchForCrew = async () => [mockRemote];
    send = jest.fn();
  },
}));

describe("demo write switch scope", () => {
  it("is not spent on saving messages received from the crew", async () => {
    failNextWrite();

    const result =
      await container.useCases.fetchCrewMessages.execute("crew-mewy");

    expect(result.received).toEqual([mockRemote]);
    // Still armed: the user's own next write (sending a message) fails.
    await expect(
      container.repositories.outbox.enqueue(mockRemote),
    ).rejects.toThrow("Write failed (demo switch).");
  });
});
