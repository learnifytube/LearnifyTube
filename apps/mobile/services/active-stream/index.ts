import { createActiveStream } from "./createActiveStream";

/** Active Video, Movie, or Episode Streams from the desktop. */
export const videoStream = createActiveStream();

/** Active Audiobook Track HTTP Streams from the desktop. */
export const bookStream = createActiveStream();

/** True while any Video, Movie, Episode, or Audiobook is Streaming over Wi-Fi. */
export const anyMediaStreaming = () =>
  videoStream.isActive() || bookStream.isActive();

/** Calls `listener` whenever `anyMediaStreaming()` changes. */
export function onAnyMediaStreamChange(listener: () => void) {
  const stopVideo = videoStream.subscribe(listener);
  const stopBook = bookStream.subscribe(listener);
  return () => {
    stopVideo();
    stopBook();
  };
}

export { createActiveStream, type ActiveStream } from "./createActiveStream";
