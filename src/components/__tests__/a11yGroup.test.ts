import { A11Y_GROUP, a11yGroupProps } from "../a11yGroup";

describe("a11yGroupProps", () => {
  it("is one accessible group on every platform (TalkBack groups the subtree)", () => {
    expect(a11yGroupProps()).toEqual({ accessible: true });
    expect(A11Y_GROUP).toEqual({ accessible: true });
  });

  it("does not use screenReaderFocusable – it did not group on Android", () => {
    expect(A11Y_GROUP).not.toHaveProperty("screenReaderFocusable");
  });
});
