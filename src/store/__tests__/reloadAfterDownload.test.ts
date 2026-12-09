import { createStore } from "zustand/vanilla";

import type { DataPackData, DataPackPhase } from "../dataPackStore";
import { reloadAfterDownload } from "../reloadAfterDownload";

const EVENT = "event-1";

describe("reloadAfterDownload", () => {
  const setup = () => {
    const store = createStore<Pick<DataPackData, "phase" | "eventId">>()(() => ({ phase: "idle", eventId: EVENT }));
    const reloadLineup = jest.fn<void, [string]>();
    const reloadTransit = jest.fn<void, []>();
    const unsubscribe = reloadAfterDownload(store, { reloadLineup, reloadTransit });
    const go = (...phases: DataPackPhase[]) => phases.forEach((phase) => store.setState({ phase }));
    return { store, reloadLineup, reloadTransit, unsubscribe, go };
  };

  it("a finished download reloads the line-up and transit exactly once", () => {
    const { reloadLineup, reloadTransit, go, store } = setup();
    go("loading", "idle", "downloading", "done");
    store.setState({}); // later sets in "done" (re-renders, other fields) do not reload
    go("done");

    expect(reloadTransit).toHaveBeenCalledTimes(1);
    expect(reloadLineup).toHaveBeenCalledTimes(1);
    expect(reloadLineup).toHaveBeenCalledWith(EVENT);
  });

  it("nothing on failure or stop", () => {
    const { reloadLineup, reloadTransit, go } = setup();
    go("downloading", "failed", "downloading", "stopped");

    expect(reloadTransit).not.toHaveBeenCalled();
    expect(reloadLineup).not.toHaveBeenCalled();
  });

  it("a resumed download and a stopped one that saved anyway reload once each", () => {
    const { reloadTransit, go } = setup();
    go("downloading", "failed", "downloading", "done");
    expect(reloadTransit).toHaveBeenCalledTimes(1);
    go("downloading", "stopped", "done");
    expect(reloadTransit).toHaveBeenCalledTimes(2);
  });

  it("reading a package that was already there (loading → done) does not reload", () => {
    const { reloadTransit, go } = setup();
    go("loading", "done");
    expect(reloadTransit).not.toHaveBeenCalled();
  });

  it("stops after unsubscribe", () => {
    const { reloadTransit, go, unsubscribe } = setup();
    unsubscribe();
    go("downloading", "done");
    expect(reloadTransit).not.toHaveBeenCalled();
  });
});
