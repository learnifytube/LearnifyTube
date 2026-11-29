import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystemLegacy from "expo-file-system/legacy";
import { videoStream } from "../active-stream";
import { api } from "../api";
import { desktopActivity } from "../desktop-activity";
import { resolveRemoteAssetUrl } from "../remoteAssetUrl";
import { getVideoStorageLocation } from "../storage-location";
import {
  documentsDir,
  ensureDir,
  fileExists,
  isContentUri,
  joinUri,
  removeFile as remove,
} from "../storage-files";
import { useConnectionStore } from "../../stores/connection";
import {
  createHeldAudiobooks,
  type HeldAudiobooksPlatform,
  type HeldBookRecord,
} from "./createHeldAudiobooks";

const STORAGE_KEY = "learnify-held-audiobooks";
const AUDIOBOOKS_DIR = "audiobooks";
// Covers stay in the app's own storage, whatever the Storage location: the
// lock screen loads artwork through java.net.URL, which can't read content://.
const COVERS_DIR = "audiobook-covers";

const saf = FileSystemLegacy.StorageAccessFramework;
const parentUri = (uri: string) => {
  const trimmed = uri.replace(/\/+$/, "");
  return trimmed.slice(0, trimmed.lastIndexOf("/"));
};

// Books go in an `audiobooks` folder of the Storage location, one folder per
// book: beside the `videos` folder in a picked or USB folder, never inside it,
// so the Offline copy scans don't see them.
const bookDir = async (bookId: string) => {
  const location = await getVideoStorageLocation();
  if (location.kind === "saf" && location.directoryUri) {
    return ensureDir(
      await ensureDir(location.directoryUri, AUDIOBOOKS_DIR),
      bookId,
    );
  }
  if (location.kind === "file" && location.directoryUri) {
    return ensureDir(
      await ensureDir(parentUri(location.directoryUri), AUDIOBOOKS_DIR),
      bookId,
    );
  }
  return ensureDir(await ensureDir(documentsDir(), AUDIOBOOKS_DIR), bookId);
};

// Moves a finished temp file into the book's folder; returns its URI.
const place = async (bookId: string, trackId: string, tempUri: string) => {
  const dir = await bookDir(bookId);
  if (isContentUri(dir)) {
    const existing = (await saf.readDirectoryAsync(dir)).find((uri) =>
      decodeURIComponent(uri).endsWith(`/${trackId}`),
    );
    if (existing) await remove(existing);
    const created = await saf.createFileAsync(
      dir,
      trackId,
      "application/octet-stream",
    );
    try {
      await FileSystemLegacy.copyAsync({ from: tempUri, to: created });
    } catch (error) {
      await remove(created).catch(() => {});
      throw error;
    }
    await remove(tempUri);
    return created;
  }
  const dest = joinUri(dir, trackId);
  await remove(dest);
  await FileSystemLegacy.moveAsync({ from: tempUri, to: dest });
  return dest;
};

// Where a Track's fetch lands until it is whole: the app's own storage, which
// the legacy resumable download can append to (a picked folder can't).
const partialUri = async (trackId: string) =>
  joinUri(
    await ensureDir(documentsDir(), AUDIOBOOKS_DIR),
    `${trackId}.download`,
  );

// Fetches url into fileUri, carrying on from the bytes a cut-short fetch left
// there (a Range request for the rest). Aborting, or the desktop dropping,
// keeps those bytes for the next fetch; an error answer deletes them, and a
// desktop that won't resume (200 or 416) gets the whole file fetched again.
const downloadInto = async (
  url: string,
  fileUri: string,
  signal: AbortSignal,
): Promise<void> => {
  const partial = await FileSystemLegacy.getInfoAsync(fileUri);
  // On Android the resume data is the byte count already in the file.
  const resumeFrom =
    partial.exists && partial.size > 0 ? String(partial.size) : undefined;
  let lastBytesWritten = partial.exists ? partial.size : 0;
  const transfer = FileSystemLegacy.createDownloadResumable(
    url,
    fileUri,
    {},
    ({ totalBytesWritten }) => {
      if (totalBytesWritten > lastBytesWritten) {
        lastBytesWritten = totalBytesWritten;
        desktopActivity.record(url);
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
    if (signal.aborted || !result) throw new Error("Fetch cancelled");
    if (result.status === (resumeFrom ? 206 : 200)) {
      desktopActivity.record(url);
      return;
    }
    // The answer's body went into the file: what is there is no good now.
    await remove(fileUri);
    if (resumeFrom && (result.status === 200 || result.status === 416)) {
      return downloadInto(url, fileUri, signal);
    }
    throw new Error(`Track fetch failed: ${result.status}`);
  } finally {
    signal.removeEventListener("abort", pause);
    if (!signal.aborted) {
      await transfer.cancelAsync().catch(() => {});
    }
  }
};

const platform: HeldAudiobooksPlatform = {
  getServerUrl: () => useConnectionStore.getState().serverUrl,
  isPaused: videoStream.isActive,
  onConditionsChange: (listener) => {
    const appStateSubscription = AppState.addEventListener("change", listener);
    const unsubscribeConnection = useConnectionStore.subscribe(
      (state, previous) => {
        if (state.serverUrl !== previous.serverUrl) listener();
      },
    );
    const unsubscribeStream = videoStream.subscribe(listener);
    return () => {
      appStateSubscription.remove();
      unsubscribeConnection();
      unsubscribeStream();
    };
  },
  fetchTrack: async (serverUrl, bookId, trackId, signal) => {
    const tempUri = await partialUri(trackId);
    await downloadInto(
      api.getAudiobookTrackFileUrl(serverUrl, trackId),
      tempUri,
      signal,
    );
    try {
      return await place(bookId, trackId, tempUri);
    } catch (error) {
      await remove(tempUri).catch(() => {});
      throw error;
    }
  },
  fetchCover: async (serverUrl, bookId, coverUrl) => {
    const url = resolveRemoteAssetUrl(serverUrl, coverUrl);
    if (!url) throw new Error("The book has no cover URL");
    // A new name for each cover, so screens caching images by URI show the new one.
    const dest = joinUri(
      await ensureDir(documentsDir(), COVERS_DIR),
      `${bookId}-${Date.now()}`,
    );
    const result = await FileSystemLegacy.downloadAsync(url, dest);
    if (result.status !== 200) {
      await remove(dest).catch(() => {});
      throw new Error(`Cover fetch failed: ${result.status}`);
    }
    return dest;
  },
  exists: fileExists,
  discardPartial: async (trackId) => remove(await partialUri(trackId)),
  remove,
  loadRecords: async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: { books?: HeldBookRecord[] } = JSON.parse(raw);
    return parsed.books ?? [];
  },
  saveRecords: (books) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ books })).catch(
      (error) => {
        console.warn("[HeldAudiobooks] Failed to save held books", error);
      },
    );
  },
};

export const heldAudiobooks = createHeldAudiobooks(platform);
export type {
  Hold,
  HoldReason,
  HeldAudiobooks,
  HeldBookRecord,
} from "./createHeldAudiobooks";
