import * as FileSystemLegacy from "expo-file-system/legacy";
import { desktopActivity } from "../desktop-activity";
import { removeFile } from "../storage-files";

/** The desktop answered HTTP 404: the file is missing there, so retrying now only floods it. */
class TransferNotFoundError extends Error {
  readonly retryable = false;

  constructor(status = 404) {
    super(`Download failed: ${status}`);
    this.name = "TransferNotFoundError";
  }
}

/**
 * Writes the desktop's file at `url` to `destUri`, resuming with a byte-range
 * request when an earlier cut-short transfer left partial bytes on disk;
 * returns `"missing"` when the desktop answered 202 (fetching it again).
 */
export async function transferFile(
  url: string,
  destUri: string,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<"done" | "missing"> {
  const partial = await FileSystemLegacy.getInfoAsync(destUri);
  const resumeFrom =
    partial.exists && partial.size > 0 ? String(partial.size) : undefined;
  let lastBytesWritten = partial.exists ? partial.size : 0;
  const transfer = FileSystemLegacy.createDownloadResumable(
    url,
    destUri,
    {},
    ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
      if (totalBytesWritten > lastBytesWritten) {
        lastBytesWritten = totalBytesWritten;
        desktopActivity.record(url);
      }
      if (totalBytesExpectedToWrite > 0) {
        onProgress(
          Math.round((totalBytesWritten / totalBytesExpectedToWrite) * 100),
        );
      }
    },
    resumeFrom,
  );
  const pause = () => {
    transfer.pauseAsync().catch(() => {});
  };
  signal.addEventListener("abort", pause);
  try {
    const result = await transfer.downloadAsync();
    if (signal.aborted) throw new Error("Download cancelled");
    if (result?.status === 202) {
      await removeFile(destUri);
      return "missing";
    }
    if (result?.status === 404) {
      await removeFile(destUri);
      throw new TransferNotFoundError(404);
    }
    if (result?.status === (resumeFrom ? 206 : 200)) {
      desktopActivity.record(url);
      return "done";
    }
    await removeFile(destUri);
    if (resumeFrom && (result?.status === 200 || result?.status === 416)) {
      return transferFile(url, destUri, onProgress, signal);
    }
    throw new Error(`Download failed: ${result?.status ?? "unknown error"}`);
  } finally {
    signal.removeEventListener("abort", pause);
    // Guarantees the JS progress subscription is removed even if pauseAsync raced startup;
    // networkTaskCancelAsync only cancels the OkHttp call and never deletes destUri.
    await transfer.cancelAsync().catch(() => {});
  }
}
