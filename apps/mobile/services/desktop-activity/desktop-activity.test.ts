import { createDesktopActivity } from "./index";

describe("createDesktopActivity", () => {
  it("keeps the latest timestamp per desktop origin regardless of path or query", () => {
    const activity = createDesktopActivity(() => 500);

    expect(activity.lastSeenAt("http://192.168.31.120:8384")).toBeNull();

    activity.record("http://192.168.31.120:8384/api/episode/e1/file?token=abc", 1_000);
    expect(activity.lastSeenAt("http://192.168.31.120:8384")).toBe(1_000);

    // Out-of-order older timestamps never move lastSeenAt backwards.
    activity.record("http://192.168.31.120:8384/api/events", 800);
    expect(activity.lastSeenAt("http://192.168.31.120:8384")).toBe(1_000);

    activity.record("http://192.168.31.120:8384/api/events", 2_500);
    expect(activity.lastSeenAt("http://192.168.31.120:8384/api/info")).toBe(2_500);
    expect(activity.lastSeenAt("http://192.168.31.99:8384")).toBeNull();
  });

  it("ignores malformed URLs and clears on reset", () => {
    const activity = createDesktopActivity(() => 100);
    activity.record("not a url");
    expect(activity.lastSeenAt("not a url")).toBeNull();

    activity.record("http://desktop.local:8384/api/info", 300);
    activity.reset();
    expect(activity.lastSeenAt("http://desktop.local:8384")).toBeNull();
  });
});
