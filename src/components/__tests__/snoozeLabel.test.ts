import { strings } from "@/strings";

import { snoozeLabel } from "../snoozeLabel";

describe("snoozeLabel (C02 / C09)", () => {
  it.each([5, 15])("100 %: short „Za %i min”", (minutes) => {
    expect(snoozeLabel(0, minutes)).toBe(`Za ${minutes} min`);
  });

  it.each([5, 15])("150 %: full „Przypomnij za %i min”", (minutes) => {
    expect(snoozeLabel(1, minutes)).toBe(`Przypomnij za ${minutes} min`);
  });

  it.each([5, 15])("200 %: short again, the full one does not fit 360 dp (%i min)", (minutes) => {
    expect(snoozeLabel(2, minutes)).toBe(`Za ${minutes} min`);
  });

  it("TalkBack keeps the full label at every level", () => {
    expect(strings.leaveNow.a11y.snooze(5)).toMatch(/^Przypomnij za 5/);
    expect(strings.leaveNow.a11y.snooze(15)).toMatch(/^Przypomnij za 15/);
  });
});
