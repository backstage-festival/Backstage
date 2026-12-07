import { connectionBarText, type ConnectionBarTextInput } from "../connectionBarText";

const input = (overrides: Partial<ConnectionBarTextInput> = {}): ConnectionBarTextInput => ({
  state: "offline",
  detail: "Dane z 14:05",
  compactDetail: "14:05",
  queued: 0,
  done: 0,
  total: 0,
  syncKind: "messages",
  ...overrides,
});

describe("connectionBarText – 100 / 150 % (C03 as drawn)", () => {
  it("offline with a queue", () => {
    expect(connectionBarText(input({ queued: 1 }), false)).toEqual({
      lead: "Offline",
      detail: "Dane z 14:05",
      queue: "1 w kolejce",
      queueIcon: false,
      right: null,
    });
  });

  it("sending messages", () => {
    expect(connectionBarText(input({ state: "syncing", done: 1, total: 3 }), false)).toMatchObject({
      lead: "Wysyłanie 3 wiadomości",
      detail: null,
      queue: null,
      right: "1/3",
    });
  });
});

describe("connectionBarText – 200 % (one line, height 56)", () => {
  it("offline with a queue: the time only and the count next to the clock icon", () => {
    expect(connectionBarText(input({ queued: 3 }), true)).toEqual({
      lead: "Offline",
      detail: "14:05",
      queue: "3",
      queueIcon: true,
      right: null,
    });
  });

  it("nothing queued: no queue, no icon", () => {
    expect(connectionBarText(input({ state: "online", compactDetail: "14:05" }), true)).toMatchObject({
      lead: "Online",
      queue: null,
      queueIcon: false,
    });
  });

  it("without a compact detail keeps the full one", () => {
    expect(connectionBarText(input({ compactDetail: undefined }), true).detail).toBe("Dane z 14:05");
  });

  it("sending messages: „Wysyłanie” + progress (the total is in 1/3)", () => {
    expect(connectionBarText(input({ state: "syncing", done: 1, total: 3 }), true)).toMatchObject({
      lead: "Wysyłanie",
      right: "1/3",
    });
  });

  it("dataset download keeps „Pobieranie danych” (fits: 224 + 40 dp)", () => {
    expect(connectionBarText(input({ state: "syncing", syncKind: "datasets", done: 2, total: 5 }), true)).toMatchObject({
      lead: "Pobieranie danych",
      right: "2/5",
    });
  });

  it("the trailing label stays", () => {
    expect(connectionBarText(input({ trailing: "Odświeżę sam" }), true).right).toBe("Odświeżę sam");
  });
});
