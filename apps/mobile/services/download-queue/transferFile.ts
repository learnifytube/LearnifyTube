import * as FileSystemLegacy from "expo-file-system/legacy";
import { desktopActivity } from "../desktop-activity";

/** The desktop answered HTTP 404: the file is missing there, so retrying now only floods it. */
class TransferNotFoundError extends Error {
  readonly retryable = false;

  constructor(status = 404) {
    super(`Download failed: ${status}`);
    this.name = "TransferNotFoundError";
  }
}

/**
 * Writes the desktop's file at `url` to `destUri`; "missing" when the desktop
 * answered 202 (it lost the file and is fetching it again).
 */
export async function transferFile(
  url: string,
  destUri: string,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<"done" | "missing"> {
  let lastBytesWritten = 0;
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
  );
  const abort = () => {
    transfer.cancelAsync().catch(() => {});
  };
  signal.addEventListener("abort", abort);
  try {
    const result = await transfer.downloadAsync();
    if (signal.aborted) throw new Error("Download cancelled");
    if (result?.status === 202) return "missing";
    if (result?.status === 404) throw new TransferNotFoundError(404);
    if (!result || result.status !== 200) {
      throw new Error(`Download failed: ${result?.status ?? "unknown error"}`);
    }
    desktopActivity.record(url);
    return "done";
  } finally {
    signal.removeEventListener("abort", abort);
    // DownloadResumable.downloadAsync in expo-file-system/legacy leaves its
    // native progress listener attached until cancelAsync removes it.
    await transfer.cancelAsync().catch(() => {});
  }
}
