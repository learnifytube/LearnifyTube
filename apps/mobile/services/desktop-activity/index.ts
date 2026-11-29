function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function createDesktopActivity(now: () => number = Date.now) {
  const lastSeenByOrigin = new Map<string, number>();

  return {
    /** Records that bytes just arrived from this desktop URL. */
    record: (url: string, at = now()) => {
      const origin = originOf(url);
      if (!origin) return;
      const previous = lastSeenByOrigin.get(origin) ?? -Infinity;
      if (at >= previous) lastSeenByOrigin.set(origin, at);
    },
    /** When bytes last arrived from this desktop URL, or null if none yet. */
    lastSeenAt: (url: string): number | null => {
      const origin = originOf(url);
      return origin ? (lastSeenByOrigin.get(origin) ?? null) : null;
    },
    reset: () => {
      lastSeenByOrigin.clear();
    },
  };
}

export const desktopActivity = createDesktopActivity();
