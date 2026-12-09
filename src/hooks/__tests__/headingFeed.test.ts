import { createHeadingFeed, HEADING_INTERVAL_MS, HEADING_SMOOTHING_FACTOR } from "../headingFeed";

describe("createHeadingFeed", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("uses EMA α = 2/(5+1) and a 100 ms interval", () => {
    expect(HEADING_SMOOTHING_FACTOR).toBeCloseTo(1 / 3, 10);
    expect(HEADING_INTERVAL_MS).toBe(100);
  });

  it("emits the first reading at once", () => {
    const emit = jest.fn();
    const feed = createHeadingFeed(emit);
    feed.push(90);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenLastCalledWith(90);
  });

  it("emits at most once per 100 ms and keeps the last reading", () => {
    const emit = jest.fn();
    const feed = createHeadingFeed(emit, 100, 1);
    feed.push(10);
    jest.advanceTimersByTime(30);
    feed.push(20);
    jest.advanceTimersByTime(30);
    feed.push(30);
    expect(emit).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(39);
    expect(emit).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenLastCalledWith(30);

    // Nothing new: no extra emit.
    jest.advanceTimersByTime(500);
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it("emits at once again after a quiet interval", () => {
    const emit = jest.fn();
    const feed = createHeadingFeed(emit, 100, 1);
    feed.push(10);
    jest.advanceTimersByTime(150);
    feed.push(50);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenLastCalledWith(50);
  });

  it("smooths every reading, also the held ones, across north", () => {
    const emit = jest.fn();
    const feed = createHeadingFeed(emit, 100, 0.5);
    feed.push(350);
    feed.push(10); // 350 + 0.5 · 20 = 0
    feed.push(20); // 0 + 0.5 · 20 = 10
    jest.advanceTimersByTime(100);
    expect(emit).toHaveBeenNthCalledWith(1, 350);
    expect(emit).toHaveBeenNthCalledWith(2, 10);
  });

  it("stop cancels a pending emit and resets the smoother", () => {
    const emit = jest.fn();
    const feed = createHeadingFeed(emit, 100, 0.5);
    feed.push(0);
    feed.push(100);
    feed.stop();
    jest.advanceTimersByTime(200);
    expect(emit).toHaveBeenCalledTimes(1);

    feed.push(200);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenLastCalledWith(200);
  });
});
