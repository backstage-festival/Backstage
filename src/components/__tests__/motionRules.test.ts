import type { LeaveNowAlertMode } from "@/types/components";

import { LEAVE_NOW_VIBRATION_PATTERN, screenAnimation, shouldVibrateOnAppear } from "../motionRules";

describe("shouldVibrateOnAppear (board A)", () => {
  const modes: readonly LeaveNowAlertMode[] = ["soundAndVibration", "vibrationOnly", "muted"];

  it("vibrates only with reduced motion, an unmuted alert, outside the preview, once", () => {
    for (const reduceMotion of [false, true]) {
      for (const mode of modes) {
        for (const preview of [false, true]) {
          for (const alreadyVibrated of [false, true]) {
            const expected = reduceMotion && mode !== "muted" && !preview && !alreadyVibrated;
            expect(shouldVibrateOnAppear({ reduceMotion, mode, preview, alreadyVibrated })).toBe(expected);
          }
        }
      }
    }
  });

  it("vibrates for both unmuted modes", () => {
    const base = { reduceMotion: true, preview: false, alreadyVibrated: false };
    expect(shouldVibrateOnAppear({ ...base, mode: "soundAndVibration" })).toBe(true);
    expect(shouldVibrateOnAppear({ ...base, mode: "vibrationOnly" })).toBe(true);
    expect(shouldVibrateOnAppear({ ...base, mode: "muted" })).toBe(false);
  });

  it("uses the short C02 pattern, not a loop", () => {
    expect(LEAVE_NOW_VIBRATION_PATTERN).toEqual([0, 200, 120, 200]);
  });
});

describe("screenAnimation (H05)", () => {
  it("is none under reduced motion", () => {
    expect(screenAnimation(true, "slide_from_right")).toBe("none");
    expect(screenAnimation(true, "fade")).toBe("none");
  });

  it("keeps the route's own animation otherwise", () => {
    expect(screenAnimation(false, "slide_from_right")).toBe("slide_from_right");
    expect(screenAnimation(false, "slide_from_bottom")).toBe("slide_from_bottom");
    expect(screenAnimation(false, "fade")).toBe("fade");
  });
});
