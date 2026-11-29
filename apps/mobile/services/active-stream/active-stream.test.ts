import { createActiveStream } from "./createActiveStream";

describe("Active Stream lease", () => {
  it("tracks concurrent Streams with idempotent release and notifies only on state transitions", () => {
    const activeStream = createActiveStream();
    const transitions: boolean[] = [];
    activeStream.subscribe(() => transitions.push(activeStream.isActive()));

    expect(activeStream.isActive()).toBe(false);

    const releaseFirst = activeStream.acquire();
    expect(activeStream.isActive()).toBe(true);
    expect(transitions).toEqual([true]);

    const releaseSecond = activeStream.acquire();
    expect(activeStream.isActive()).toBe(true);
    expect(transitions).toEqual([true]);

    releaseFirst();
    releaseFirst();
    expect(activeStream.isActive()).toBe(true);
    expect(transitions).toEqual([true]);

    releaseSecond();
    expect(activeStream.isActive()).toBe(false);
    expect(transitions).toEqual([true, false]);
  });
});
