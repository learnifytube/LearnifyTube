type Timer = unknown;

export type PhoneDesktopAnswer = "ok" | "pairingRequired" | "unreachable";

export type PhoneDesktopHealthPlatform = {
  getState: () => { serverUrl: string | null; savedUrl: string | null };
  setServerUrl: (url: string) => void;
  markOffline: () => void;
  onConnectionChange: (listener: () => void) => () => void;
  isForeground: () => boolean;
  onForegroundChange: (listener: () => void) => () => void;
  whenHydrated: () => Promise<void>;
  /** Probes /api/info with the given timeout; never throws. */
  probeDesktop: (
    url: string,
    options: { timeoutMs: number },
  ) => Promise<PhoneDesktopAnswer>;
  /** When verified bytes last arrived from this desktop URL, or null. */
  lastActivityAt: (url: string) => number | null;
  now: () => number;
  clock: {
    setTimeout: (fn: () => void, ms: number) => Timer;
    clearTimeout: (timer: Timer) => void;
  };
};

const HEALTH_MS = 15_000;
const CONFIRM_RETRY_MS = 2_000;
const DISCONNECTED_TIMEOUT_MS = 4_000;
const CONNECTED_TIMEOUT_MS = 8_000;
// Verified bytes from the connected desktop within this window prove liveness
// without opening a competing TCP socket into a download-saturated Wi-Fi queue.
const RECENT_ACTIVITY_MS = 12_000;
const MAX_CONSECUTIVE_FAILURES = 2;

export function createPhoneDesktopHealth(platform: PhoneDesktopHealthPlatform) {
  const start = () => {
    let running = true;
    let hydrated = false;
    let epoch = 0;
    let failures = 0;
    let timer: Timer | null = null;
    let busy: Promise<void> | null = null;
    let internalMutation = false;

    const clearTimer = () => {
      if (timer !== null) platform.clock.clearTimeout(timer);
      timer = null;
    };

    const schedule = (delayMs: number) => {
      clearTimer();
      if (!running || !hydrated || !platform.isForeground()) return;
      const { serverUrl, savedUrl } = platform.getState();
      if (!serverUrl && !savedUrl) return;
      timer = platform.clock.setTimeout(() => {
        timer = null;
        void runProbe();
      }, delayMs);
    };

    const mutateConnection = (fn: () => void) => {
      internalMutation = true;
      try {
        fn();
      } finally {
        internalMutation = false;
      }
    };

    const probeOnce = async () => {
      if (!running || !hydrated || !platform.isForeground()) return;
      const { serverUrl, savedUrl } = platform.getState();
      const url = serverUrl ?? savedUrl;
      if (!url) return;

      const isConnected = serverUrl === url;
      const startedAt = platform.now();

      if (isConnected) {
        const lastSeen = platform.lastActivityAt(url);
        if (lastSeen !== null && startedAt - lastSeen <= RECENT_ACTIVITY_MS) {
          failures = 0;
          schedule(HEALTH_MS);
          return;
        }
      }

      const startedEpoch = epoch;
      const answer = await platform.probeDesktop(url, {
        timeoutMs: isConnected ? CONNECTED_TIMEOUT_MS : DISCONNECTED_TIMEOUT_MS,
      });
      if (!running || startedEpoch !== epoch || !platform.isForeground()) {
        return;
      }

      if (answer === "ok") {
        failures = 0;
        if (platform.getState().serverUrl !== url) {
          mutateConnection(() => platform.setServerUrl(url));
        }
        schedule(HEALTH_MS);
        return;
      }

      if (answer === "pairingRequired") {
        failures = 0;
        schedule(HEALTH_MS);
        return;
      }

      if (!isConnected) {
        schedule(HEALTH_MS);
        return;
      }

      // If download chunks or SSE heartbeats arrived while /api/info was queued
      // behind Wi-Fi downlink bufferbloat, the desktop is still actively serving.
      const seenDuringProbe = platform.lastActivityAt(url);
      if (seenDuringProbe !== null && seenDuringProbe >= startedAt) {
        failures = 0;
        schedule(HEALTH_MS);
        return;
      }

      failures += 1;
      if (failures < MAX_CONSECUTIVE_FAILURES) {
        schedule(CONFIRM_RETRY_MS);
        return;
      }

      failures = 0;
      mutateConnection(() => platform.markOffline());
      schedule(HEALTH_MS);
    };

    const runProbe = async () => {
      if (busy) return busy;
      clearTimer();
      const current = probeOnce().finally(() => {
        busy = null;
      });
      busy = current;
      await current;
    };

    const unsubscribeForeground = platform.onForegroundChange(() => {
      if (!platform.isForeground()) {
        epoch += 1;
        failures = 0;
        clearTimer();
        return;
      }
      if (!running || !hydrated) return;
      failures = 0;
      void runProbe();
    });

    let previous = platform.getState();
    const unsubscribeConnection = platform.onConnectionChange(() => {
      const next = platform.getState();
      const changed =
        next.serverUrl !== previous.serverUrl ||
        next.savedUrl !== previous.savedUrl;
      previous = next;
      if (!changed || internalMutation || !running || !hydrated) return;

      epoch += 1;
      failures = 0;
      clearTimer();
      if (!next.serverUrl && !next.savedUrl) return;
      if (next.serverUrl) {
        schedule(HEALTH_MS);
        return;
      }
      if (platform.isForeground()) void runProbe();
    });

    void platform.whenHydrated().then(() => {
      if (!running) return;
      hydrated = true;
      previous = platform.getState();
      if (platform.isForeground()) void runProbe();
    });

    return () => {
      running = false;
      epoch += 1;
      clearTimer();
      unsubscribeForeground();
      unsubscribeConnection();
    };
  };

  return { start };
}
