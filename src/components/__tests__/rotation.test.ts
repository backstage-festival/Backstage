import { MIN_ROTATION_DEG, nextRotationTarget, shortestRotation } from "../rotation";

describe("shortestRotation", () => {
  it("shortestRotation turns the short way and keeps an unbounded value", () => {
    expect(shortestRotation(350, 10)).toBe(370);
    expect(shortestRotation(10, 350)).toBe(-10);
    expect(shortestRotation(720, 90)).toBe(810);
    expect(shortestRotation(0, 180)).toBe(180);
  });
});

describe("nextRotationTarget (board A)", () => {
  it("turns the shortest way across north", () => {
    expect(nextRotationTarget(350, 10)).toBe(370);
    expect(nextRotationTarget(10, 350)).toBe(-10);
  });

  it("takes +180 for a half turn, both ways", () => {
    expect(nextRotationTarget(0, 180)).toBe(180);
    expect(nextRotationTarget(180, 0)).toBe(360);
  });

  it("keeps the target unbounded, without wrapping", () => {
    expect(nextRotationTarget(710, 20)).toBe(740);
    expect(nextRotationTarget(-350, 340)).toBe(-380);
    expect(nextRotationTarget(370, -10)).toBe(350);
  });

  it("ignores a turn smaller than 2°", () => {
    expect(MIN_ROTATION_DEG).toBe(2);
    expect(nextRotationTarget(40, 41.9)).toBe(40);
    expect(nextRotationTarget(40, 38.5)).toBe(40);
    expect(nextRotationTarget(359, 0.5)).toBe(359);
  });

  it("moves on a turn of exactly 2°", () => {
    expect(nextRotationTarget(40, 42)).toBe(42);
    expect(nextRotationTarget(40, 38)).toBe(38);
    expect(nextRotationTarget(370, 12)).toBe(372);
  });

  it("compares with the previous target, so small steps add up", () => {
    let target = 0;
    for (const angle of [1, 1.5, 2.5]) target = nextRotationTarget(target, angle);
    expect(target).toBe(2.5);
  });
});
