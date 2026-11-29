/**
 * Ref-counted lease tracking whether one or more network Streams are active,
 * so bulk background Downloads can pause and leave the Wi-Fi link uncontested.
 */
export function createActiveStream() {
  let count = 0;
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of [...listeners]) listener();
  };

  return {
    acquire: () => {
      count += 1;
      if (count === 1) notify();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        count = Math.max(0, count - 1);
        if (count === 0) notify();
      };
    },
    isActive: () => count > 0,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type ActiveStream = ReturnType<typeof createActiveStream>;
