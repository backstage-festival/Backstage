import { getSupabase } from "@/infrastructure/api/supabaseClient";
import { getDb } from "@/infrastructure/storage/database";

import { container } from "../container";

jest.mock("@/infrastructure/storage/database", () => ({ getDb: jest.fn() }));
jest.mock("@/infrastructure/api/supabaseClient", () => ({
  getSupabase: jest.fn(),
}));
jest.mock("@react-native-community/netinfo", () => ({
  fetch: jest.fn(),
  addEventListener: jest.fn(),
}));

describe("DI container", () => {
  it("builds every use case once, with an execute method", () => {
    for (const useCase of Object.values(container.useCases)) {
      expect(typeof useCase.execute).toBe("function");
    }
  });

  it("does not open the database or Supabase on import (offline start)", () => {
    expect(getDb).not.toHaveBeenCalled();
    expect(getSupabase).not.toHaveBeenCalled();
  });
});
