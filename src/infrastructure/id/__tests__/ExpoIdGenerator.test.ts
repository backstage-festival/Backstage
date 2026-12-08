import { randomUUID } from "expo-crypto";

import { ExpoIdGenerator } from "../ExpoIdGenerator";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(),
}));

describe("ExpoIdGenerator", () => {
  it("returns a new UUID from expo-crypto on every call", () => {
    jest
      .mocked(randomUUID)
      .mockReturnValueOnce("11111111-1111-4111-8111-111111111111")
      .mockReturnValueOnce("22222222-2222-4222-8222-222222222222");
    const ids = new ExpoIdGenerator();

    expect(ids.generate()).toBe("11111111-1111-4111-8111-111111111111");
    expect(ids.generate()).toBe("22222222-2222-4222-8222-222222222222");
  });
});
