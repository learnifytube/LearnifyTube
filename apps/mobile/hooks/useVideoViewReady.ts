import { useEffect, useState } from "react";
import type { VideoPlayer } from "expo-video";

/**
 * Waits one turn after each native VideoPlayer is created before mounting
 * VideoView, so expo-video's main-queue setup runs before Fabric attaches
 * the player prop to SurfaceVideoView.
 */
export function useVideoViewReady(
  player: VideoPlayer | null,
  hasSource: boolean,
): boolean {
  const [readyPlayer, setReadyPlayer] = useState<VideoPlayer | null>(null);

  useEffect(() => {
    if (!player || !hasSource) {
      setReadyPlayer(null);
      return;
    }
    const timeout = setTimeout(() => setReadyPlayer(player), 0);
    return () => clearTimeout(timeout);
  }, [player, hasSource]);

  return hasSource && readyPlayer === player;
}
