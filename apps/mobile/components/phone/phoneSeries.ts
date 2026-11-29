import type { Series } from "../../../shared/mobile-sync-contract";
import type { Download } from "../../services/download-queue";
import type { MovieHold } from "../../services/held-movies/types";
import {
  heldSeries,
  seriesEpisodes,
} from "../../services/movie-watch/seriesWatch";

export type PhoneSeriesView =
  | { kind: "notFound" }
  | { kind: "needsDesktop" }
  | { kind: "ready"; series: Series };

export type TitleDownloadEntry = Pick<Download, "phase" | "progress">;

/**
 * Download status text for a single Movie or Episode: its Offline copy, live
 * transfer percentage, queued state (with partial progress when resumed), or failure.
 */
export function titleDownloadStatus({
  hasCopy,
  held,
  download,
}: {
  hasCopy: boolean;
  held: boolean;
  download: TitleDownloadEntry | null;
}): string | null {
  if (hasCopy) return "On this phone";
  if (!held && !download) return null;
  if (download?.phase === "failed") return "Download failed";
  if (download?.phase === "transferring") {
    return download.progress !== null
      ? `Downloading ${download.progress}%`
      : "Downloading";
  }
  if (download?.progress !== null && download?.progress !== undefined && download.progress > 0) {
    return `Queued · ${download.progress}%`;
  }
  return "Queued";
}

/**
 * What the phone's Series screen shows: every Episode while connected; in
 * Offline mode only the Episodes this phone holds, else Needs the desktop.
 */
export function phoneSeriesView({
  series,
  connected,
  isHeld,
}: {
  series: Series | undefined;
  connected: boolean;
  /** Whether this phone holds the Episode's Offline copy. */
  isHeld: (episodeId: string) => boolean;
}): PhoneSeriesView {
  if (!series) return { kind: "notFound" };
  if (connected) return { kind: "ready", series };
  const held = heldSeries(series, isHeld);
  return held ? { kind: "ready", series: held } : { kind: "needsDesktop" };
}

/**
 * The Series' Download to this phone: the Episodes it pulls (every one that
 * isn't missing and isn't pulled yet, so the Mirror then never removes the ones
 * the desktop sent), live progress across active transfers, and status text for
 * both the Series screen and the Series Home card.
 */
export function phoneSeriesDownload({
  series,
  holds,
  hasCopy,
  getDownload = () => null,
}: {
  series: Series;
  holds: readonly Pick<MovieHold, "id" | "reasons">[];
  /** Whether this phone has the Episode's Offline copy. */
  hasCopy: (episodeId: string) => boolean;
  /** Active or failed Download queue entry for an Episode, if any. */
  getDownload?: (episodeId: string) => TitleDownloadEntry | null;
}) {
  const episodes = seriesEpisodes(series).filter((episode) => !episode.missing);
  const pulled = new Set(
    holds
      .filter((hold) => hold.reasons.includes("pulled"))
      .map((hold) => hold.id),
  );
  const heldIds = new Set(holds.map((hold) => hold.id));
  const toPull = episodes.filter((episode) => !pulled.has(episode.id));
  const total = episodes.length;
  const onPhone = episodes.filter((episode) => hasCopy(episode.id)).length;
  const pending = episodes.filter(
    (episode) =>
      !hasCopy(episode.id) &&
      (heldIds.has(episode.id) || getDownload(episode.id) !== null),
  );
  const downloads = pending
    .map((episode) => getDownload(episode.id))
    .filter((entry): entry is TitleDownloadEntry => entry !== null);
  const allFailed =
    pending.length > 0 &&
    downloads.length === pending.length &&
    downloads.every((entry) => entry.phase === "failed");
  const downloading = pending.length > 0 && !allFailed;
  const transferring = downloads.filter(
    (entry) => entry.phase === "transferring" && entry.progress !== null,
  );
  const activePercent =
    transferring.length > 0
      ? Math.max(...transferring.map((entry) => entry.progress ?? 0))
      : null;
  const partialUnits = downloads.reduce(
    (sum, entry) => sum + Math.max(0, Math.min(100, entry.progress ?? 0)) / 100,
    0,
  );
  const fraction =
    total > 0 && downloading
      ? Math.min(1, (onPhone + partialUnits) / total)
      : null;
  const prefix =
    activePercent !== null ? `Downloading ${activePercent}%` : "Downloading";
  const status =
    total === 0
      ? null
      : onPhone === total
        ? "On this phone"
        : downloading
          ? `${prefix} · ${onPhone} of ${total} on this phone`
          : allFailed
            ? onPhone > 0
              ? `Download failed · ${onPhone} of ${total} on this phone`
              : "Download failed"
            : onPhone > 0
              ? `${onPhone} of ${total} on this phone`
              : null;
  const cardStatus =
    total === 0
      ? null
      : onPhone === total
        ? "On this phone"
        : downloading
          ? `${prefix} · ${onPhone}/${total}`
          : allFailed
            ? "Download failed"
            : onPhone > 0
              ? `${onPhone} of ${total} on this phone`
              : null;
  return { toPull, total, onPhone, status, cardStatus, fraction };
}
