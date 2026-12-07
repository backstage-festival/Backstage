import { fixedItemLayout, fromLayouts, type HeaderMeasure, nextHeaderMeasure, uniformRows } from "../fixedRowLayout";
import { rowLayouts } from "../planRows";

const PAD = 16;
const header = (height: number, level: 0 | 1 | 2 = 0): HeaderMeasure => ({ height, level });
const tentRows = uniformRows(72, 1);

describe("uniformRows", () => {
  it("adds the separator between rows (L-Listy Namiot: 72 + 1 = 73)", () => {
    expect(tentRows(0)).toEqual({ length: 72, offset: 0 });
    expect(tentRows(3)).toEqual({ length: 72, offset: 219 });
  });

  it("without a separator the stride is the row height", () => {
    expect(uniformRows(72)(2)).toEqual({ length: 72, offset: 144 });
  });
});

describe("fromLayouts", () => {
  it("reads precomputed offsets and gives an empty row out of range", () => {
    const rowAt = fromLayouts(rowLayouts([46, 86, 114], (h) => h));
    expect(rowAt(2)).toEqual({ length: 114, offset: 132 });
    expect(rowAt(9)).toEqual({ length: 0, offset: 0 });
  });
});

describe("fixedItemLayout", () => {
  it("at 100 % offsets start after the padding and the header", () => {
    const get = fixedItemLayout<string>({ level: 0, header: header(300), leading: PAD, rowAt: tentRows });
    expect(get?.(null, 0)).toEqual({ index: 0, length: 72, offset: 316 });
    expect(get?.(null, 2)).toEqual({ index: 2, length: 72, offset: 316 + 146 });
  });

  it("is undefined at 150 % and 200 %", () => {
    expect(fixedItemLayout({ level: 1, header: header(300, 1), leading: PAD, rowAt: tentRows })).toBeUndefined();
    expect(fixedItemLayout({ level: 2, header: header(300, 2), leading: PAD, rowAt: tentRows })).toBeUndefined();
  });

  it("is undefined before the header was measured", () => {
    expect(fixedItemLayout({ level: 0, header: null, leading: PAD, rowAt: tentRows })).toBeUndefined();
  });

  it("follows a header height change", () => {
    const before = fixedItemLayout<string>({ level: 0, header: header(300), leading: PAD, rowAt: tentRows });
    const after = fixedItemLayout<string>({ level: 0, header: header(352), leading: PAD, rowAt: tentRows });
    expect(before?.(null, 1).offset).toBe(389);
    expect(after?.(null, 1).offset).toBe(441);
  });

  it("ignores a header measured at another text level (back from 200 % before the new onLayout)", () => {
    // Without the level tag the 200 % header (520) would shift every row by 220.
    expect(fixedItemLayout({ level: 0, header: header(520, 2), leading: PAD, rowAt: tentRows })).toBeUndefined();
  });
});

describe("nextHeaderMeasure", () => {
  it("keeps the same object when nothing changed", () => {
    const previous = header(300);
    expect(nextHeaderMeasure(previous, 300, 0)).toBe(previous);
  });

  it("replaces the measure on a new height or level", () => {
    expect(nextHeaderMeasure(header(300), 310, 0)).toEqual(header(310));
    expect(nextHeaderMeasure(header(300, 2), 300, 0)).toEqual(header(300));
    expect(nextHeaderMeasure(null, 280, 1)).toEqual(header(280, 1));
  });
});
