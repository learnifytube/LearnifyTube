import {
  createPhoneDesktopHealth,
  type PhoneDesktopAnswer,
  type PhoneDesktopHealthPlatform,
} from "./createPhoneDesktopHealth";

const DESKTOP = "http://192.168.31.120:8384";

type Timer = { at: number; fn: () => void; id: number };

async function flush() {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}

function createHarness({
  savedUrl = DESKTOP as string | null,
  serverUrl = null as string | null,
} = {}) {
  let now = 1_000;
  let nextTimerId = 1;
  const timers = new Map<number, Timer>();
  const state = { serverUrl, savedUrl };
  let foreground = true;
  let lastActivity: number | null = null;
  const connectionListeners = new Set<() => void>();
  const foregroundListeners = new Set<() => void>();
  const probes: Array<{ url: string; timeoutMs: number }> = [];

  let responder: (
    url: string,
    options: { timeoutMs: number },
  ) => Promise<PhoneDesktopAnswer> = async () => "ok";

  const notifyConnection = () => {
    for (const listener of connectionListeners) listener();
  };

  const platform: PhoneDesktopHealthPlatform = {
    getState: () => ({ ...state }),
    setServerUrl: (url) => {
      state.serverUrl = url;
      state.savedUrl = url;
      notifyConnection();
    },
    markOffline: () => {
      state.serverUrl = null;
      notifyConnection();
    },
    onConnectionChange: (listener) => {
      connectionListeners.add(listener);
      return () => connectionListeners.delete(listener);
    },
    isForeground: () => foreground,
    onForegroundChange: (listener) => {
      foregroundListeners.add(listener);
      return () => foregroundListeners.delete(listener);
    },
    whenHydrated: async () => {},
    probeDesktop: (url, options) => {
      probes.push({ url, timeoutMs: options.timeoutMs });
      return responder(url, options);
    },
    lastActivityAt: () => lastActivity,
    now: () => now,
    clock: {
      setTimeout: (fn, ms) => {
        const id = nextTimerId++;
        timers.set(id, { at: now + ms, fn, id });
        return id;
      },
      clearTimeout: (id) => {
        timers.delete(id as number);
      },
    },
  };

  const advance = async (ms: number) => {
    const until = now + ms;
    for (;;) {
      await flush();
      const due = [...timers.values()]
        .filter((timer) => timer.at <= until)
        .sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      timers.delete(due.id);
      now = due.at;
      due.fn();
    }
    now = until;
    await flush();
  };

  const health = createPhoneDesktopHealth(platform);

  return {
    health,
    state,
    probes,
    advance,
    now: () => now,
    recordActivity: () => {
      lastActivity = now;
    },
    setForeground: async (next: boolean) => {
      foreground = next;
      for (const listener of foregroundListeners) listener();
      await flush();
    },
    setManualServerUrl: async (url: string) => {
      platform.setServerUrl(url);
      await flush();
    },
    disconnectManually: async () => {
      state.serverUrl = null;
      state.savedUrl = null;
      notifyConnection();
      await flush();
    },
    desktopRespondsIn: (delayMs: number, answer: PhoneDesktopAnswer = "ok") => {
      responder = (_url, { timeoutMs }) =>
        new Promise((resolve) => {
          if (delayMs > timeoutMs) {
            const id = nextTimerId++;
            timers.set(id, {
              at: now + timeoutMs,
              fn: () => resolve("unreachable"),
              id,
            });
            return;
          }
          const id = nextTimerId++;
          timers.set(id, {
            at: now + delayMs,
            fn: () => resolve(answer),
            id,
          });
        });
    },
    desktopAnswersSequence: (answers: PhoneDesktopAnswer[]) => {
      let index = 0;
      responder = async () =>
        answers[Math.min(index++, answers.length - 1)] ?? "unreachable";
    },
  };
}

describe("Phone desktop health", () => {
  it("stays connected during active downloads when Wi-Fi bufferbloat delays /api/info past 4s", async () => {
    const h = createHarness();
    h.desktopRespondsIn(150, "ok");
    const stop = h.health.start();
    await h.advance(200);
    expect(h.state.serverUrl).toBe(DESKTOP);

    // Two 260 MB episode transfers saturate the Wi-Fi downlink queue: new TCP
    // connections to /api/info take ~6.5s while download chunks arrive every 1s.
    h.desktopRespondsIn(6_500, "ok");
    for (let second = 1; second <= 45; second += 1) {
      await h.advance(1_000);
      h.recordActivity();
      expect(h.state.serverUrl).toBe(DESKTOP);
    }

    stop();
  });

  it("stays connected when /api/info takes 6.5s right after downloads finish (within connected timeout)", async () => {
    const h = createHarness();
    h.desktopRespondsIn(150, "ok");
    const stop = h.health.start();
    await h.advance(200);
    expect(h.state.serverUrl).toBe(DESKTOP);

    // Downloads just finished, so no new chunks arrive, and residual router queue
    // delays /api/info to 6.5s (still < 8s connected timeout).
    h.desktopRespondsIn(6_500, "ok");
    await h.advance(25_000);
    expect(h.state.serverUrl).toBe(DESKTOP);

    stop();
  });

  it("retries once before marking the desktop offline on a single transient failure, and marks offline when the retry also fails", async () => {
    const h = createHarness();
    h.desktopAnswersSequence([
      "ok", // initial connect
      "unreachable", // transient miss at 15s
      "ok", // confirmation retry succeeds -> stays connected!
      "unreachable", // genuine outage at +15s
      "unreachable", // confirmation retry also fails -> marks offline!
    ]);
    const stop = h.health.start();
    await flush();
    expect(h.state.serverUrl).toBe(DESKTOP);

    await h.advance(15_000);
    expect(h.state.serverUrl).toBe(DESKTOP);
    await h.advance(2_000);
    expect(h.state.serverUrl).toBe(DESKTOP);

    await h.advance(15_000);
    await h.advance(2_000);
    expect(h.state.serverUrl).toBeNull();

    stop();
  });

  it("stops probing in the background so Android Doze never drops the connection, and checks again on foreground", async () => {
    const h = createHarness();
    h.desktopAnswersSequence(["ok", "unreachable", "unreachable"]);
    const stop = h.health.start();
    await flush();
    expect(h.state.serverUrl).toBe(DESKTOP);
    const probesWhileActive = h.probes.length;

    await h.setForeground(false);
    await h.advance(60_000);
    expect(h.probes).toHaveLength(probesWhileActive);
    expect(h.state.serverUrl).toBe(DESKTOP);

    // Returning to foreground probes immediately; desktop is now unreachable twice -> offline.
    await h.setForeground(true);
    await h.advance(2_500);
    expect(h.state.serverUrl).toBeNull();

    stop();
  });

  it("leaves serverUrl untouched on PairingRequired so only explicit auth handling decides pairing", async () => {
    const h = createHarness();
    h.desktopAnswersSequence(["ok", "pairingRequired"]);
    const stop = h.health.start();
    await flush();
    expect(h.state.serverUrl).toBe(DESKTOP);

    await h.advance(15_000);
    expect(h.state.serverUrl).toBe(DESKTOP);

    stop();
  });

  it("stays connected when /api/info times out (>8s) if download or SSE bytes arrived during the probe", async () => {
    const h = createHarness();
    h.desktopRespondsIn(150, "ok");
    const stop = h.health.start();
    await h.advance(200);
    expect(h.state.serverUrl).toBe(DESKTOP);

    // No activity in the first 15s, so a probe starts at t=15.2s; a heavy download
    // starts 2s into that probe, pushing /api/info RTT to 10s (> 8s timeout) while
    // streaming bytes at t + 3s.
    h.desktopRespondsIn(10_000, "ok");
    await h.advance(15_000);
    await h.advance(3_000);
    h.recordActivity();
    await h.advance(6_000);
    expect(h.state.serverUrl).toBe(DESKTOP);

    stop();
  });

  it("arms health checks when the user pairs on Connect, and stops when they disconnect", async () => {
    const h = createHarness({ savedUrl: null, serverUrl: null });
    const stop = h.health.start();
    await h.advance(30_000);
    expect(h.probes).toHaveLength(0);

    h.desktopAnswersSequence(["unreachable", "unreachable"]);
    await h.setManualServerUrl(DESKTOP);
    expect(h.state.serverUrl).toBe(DESKTOP);

    await h.advance(15_000);
    await h.advance(2_500);
    expect(h.state.serverUrl).toBeNull();

    const probesBeforeDisconnect = h.probes.length;
    await h.disconnectManually();
    await h.advance(60_000);
    expect(h.probes).toHaveLength(probesBeforeDisconnect);

    stop();
  });
});
