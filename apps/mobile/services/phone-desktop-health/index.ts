import { AppState } from "react-native";
import { api, PairingRequiredError } from "../api";
import { desktopActivity } from "../desktop-activity";
import { useConnectionStore } from "../../stores/connection";
import {
  createPhoneDesktopHealth,
  type PhoneDesktopHealthPlatform,
} from "./createPhoneDesktopHealth";

const whenHydrated = () =>
  new Promise<void>((resolve) => {
    if (useConnectionStore.persist.hasHydrated()) {
      resolve();
      return;
    }
    const unsubscribe = useConnectionStore.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });

const platform: PhoneDesktopHealthPlatform = {
  getState: () => {
    const { serverUrl, savedUrl } = useConnectionStore.getState();
    return { serverUrl, savedUrl };
  },
  setServerUrl: (url) => useConnectionStore.getState().setServerUrl(url),
  markOffline: () => useConnectionStore.getState().markOffline(),
  onConnectionChange: (listener) =>
    useConnectionStore.subscribe((state, previous) => {
      if (
        state.serverUrl !== previous.serverUrl ||
        state.savedUrl !== previous.savedUrl
      ) {
        listener();
      }
    }),
  isForeground: () => AppState.currentState === "active",
  onForegroundChange: (listener) => {
    const subscription = AppState.addEventListener("change", listener);
    return () => subscription.remove();
  },
  whenHydrated,
  probeDesktop: async (url, { timeoutMs }) => {
    try {
      await api.getInfo(url, { timeoutMs });
      return "ok";
    } catch (error) {
      if (error instanceof PairingRequiredError) return "pairingRequired";
      return "unreachable";
    }
  },
  lastActivityAt: (url) => desktopActivity.lastSeenAt(url),
  now: Date.now,
  clock: {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (timer) =>
      clearTimeout(timer as ReturnType<typeof setTimeout>),
  },
};

export const phoneDesktopHealth = createPhoneDesktopHealth(platform);
