import { strings } from "@/strings";

describe("strings.tabs.queued (C10 · crew tab with a queue)", () => {
  it.each([
    [1, "Ekipa, 1 wiadomość w kolejce, 3 z 5"],
    [2, "Ekipa, 2 wiadomości w kolejce, 3 z 5"],
    [5, "Ekipa, 5 wiadomości w kolejce, 3 z 5"],
    [12, "Ekipa, 12 wiadomości w kolejce, 3 z 5"],
    [22, "Ekipa, 22 wiadomości w kolejce, 3 z 5"],
  ] as const)("%i → %p", (n, expected) => {
    expect(strings.tabs.queued("Ekipa", n, 3, 5)).toBe(expected);
  });

  it("never says „karta” – TalkBack adds the role word itself", () => {
    expect(strings.tabs.queued("Ekipa", 2, 3, 5)).not.toMatch(/karta/i);
  });
});
