import { useEffect } from "react";
import { getAppSurface } from "../core/hooks/useAppSurface";
import { phoneDesktopHealth } from "../services/phone-desktop-health";

/** Phone only: /info (plus verified desktop traffic) decides connected vs Offline mode. */
export function usePhoneDesktopHealth() {
  useEffect(() => {
    if (getAppSurface() === "tv") return;
    return phoneDesktopHealth.start();
  }, []);
}
