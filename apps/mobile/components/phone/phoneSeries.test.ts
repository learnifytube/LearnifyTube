import type { Episode, Series } from "../../../shared/mobile-sync-contract";
import {
  phoneSeriesDownload,
  phoneSeriesView,
  titleDownloadStatus,
} from "./phoneSeries";

const episode = (id: string, missing = false): Episode => ({
  id,
  title: id,
  number: null,
  durationSeconds: 1000,
  missing,
  captions: [],
  watch: null,
});

const office: Series = {
  id: "office",
  title: "The Office",
  posterUrl: null,
  seasons: [
    {
      id: "s1",
      title: "Season 1",
      number: 1,
      sentToDevices: true,
      episodes: [episode("e1"), episode("e2"), episode("e3")],
    },
    {
      id: "s2",
      title: "Season 2",
      number: 2,
      sentToDevices: false,
      episodes: [episode("e4")],
    },
  ],
};

const episodeIds = (view: ReturnType<typeof phoneSeriesView>) =>
  view.kind === "ready"
    ? view.series.seasons.map((season) =>
        season.episodes.map((item) => item.id),
      )
    : view.kind;

describe("Phone Series screen", () => {
  it("shows every Episode while connected", () => {
    expect(
      episodeIds(
        phoneSeriesView({
          series: office,
          connected: true,
          isHeld: (id) => id === "e1",
        }),
      ),
    ).toEqual([["e1", "e2", "e3"], ["e4"]]);
  });

  it("in Offline mode shows the Episodes this phone holds", () => {
    expect(
      episodeIds(
        phoneSeriesView({
          series: office,
          connected: false,
          isHeld: (id) => id === "e1" || id === "e2",
        }),
      ),
    ).toEqual([["e1", "e2"]]);
  });

  it("in Offline mode plays a held Episode the desktop lost", () => {
    const lost: Series = {
      ...office,
      seasons: [{ ...office.seasons[0], episodes: [episode("e1", true)] }],
    };
    const view = phoneSeriesView({
      series: lost,
      connected: false,
      isHeld: (id) => id === "e1",
    });
    expect(view.kind).toBe("ready");
    expect(
      view.kind === "ready" && view.series.seasons[0].episodes[0].missing,
    ).toBe(false);
  });

  it("in Offline mode Needs the desktop when no Episode is on this phone", () => {
    expect(
      phoneSeriesView({ series: office, connected: false, isHeld: () => false })
        .kind,
    ).toBe("needsDesktop");
  });

  it("isn't available when the catalog doesn't list it", () => {
    expect(
      phoneSeriesView({
        series: undefined,
        connected: true,
        isHeld: () => true,
      }).kind,
    ).toBe("notFound");
  });
});

describe("Phone Series Download to this phone", () => {
  const withMissing: Series = {
    ...office,
    seasons: [
      ...office.seasons,
      {
        id: "s3",
        title: "Season 3",
        number: 3,
        sentToDevices: false,
        episodes: [episode("e5", true)],
      },
    ],
  };
  const ids = (download: ReturnType<typeof phoneSeriesDownload>) =>
    download.toPull.map((item) => item.id);

  it("pulls every Episode that isn't missing", () => {
    const download = phoneSeriesDownload({
      series: withMissing,
      holds: [],
      hasCopy: () => false,
    });
    expect(ids(download)).toEqual(["e1", "e2", "e3", "e4"]);
    expect(download).toMatchObject({ total: 4, onPhone: 0, status: null });
  });

  it("leaves out Episodes already pulled, and keeps the ones the desktop sent", () => {
    const download = phoneSeriesDownload({
      series: withMissing,
      holds: [
        { id: "e1", reasons: ["pulled"] },
        { id: "e2", reasons: ["mirrored"] },
      ],
      hasCopy: (id) => id === "e1" || id === "e2",
    });
    expect(ids(download)).toEqual(["e2", "e3", "e4"]);
    expect(download).toMatchObject({
      total: 4,
      onPhone: 2,
      status: "2 of 4 on this phone",
    });
  });

  it("has nothing to pull once every Episode is pulled", () => {
    const download = phoneSeriesDownload({
      series: withMissing,
      holds: ["e1", "e2", "e3", "e4"].map((id) => ({
        id,
        reasons: ["pulled" as const],
      })),
      hasCopy: (id) => id !== "e4",
    });
    expect(ids(download)).toEqual([]);
    expect(download).toMatchObject({
      total: 4,
      onPhone: 3,
      status: "Downloading · 3 of 4 on this phone",
    });
  });

  it("says On this phone once every Episode has arrived", () => {
    const download = phoneSeriesDownload({
      series: office,
      holds: [],
      hasCopy: () => true,
    });
    expect(download.status).toBe("On this phone");
    expect(download.cardStatus).toBe("On this phone");
    expect(download.fraction).toBeNull();
  });

  it("shows live Downloading percentage and progress fraction for mirrored and pulled Series", () => {
    const mirroredStart = phoneSeriesDownload({
      series: office,
      holds: ["e1", "e2", "e3"].map((id) => ({
        id,
        reasons: ["mirrored" as const],
      })),
      hasCopy: () => false,
      getDownload: (id) =>
        id === "e1"
          ? { phase: "transferring", progress: 42 }
          : id === "e2"
            ? { phase: "transferring", progress: 18 }
            : { phase: "queued", progress: null },
    });
    expect(mirroredStart).toMatchObject({
      total: 4,
      onPhone: 0,
      status: "Downloading 42% · 0 of 4 on this phone",
      cardStatus: "Downloading 42% · 0/4",
    });
    expect(mirroredStart.fraction).toBeCloseTo((0.42 + 0.18) / 4);

    const midWay = phoneSeriesDownload({
      series: office,
      holds: ["e1", "e2", "e3", "e4"].map((id) => ({
        id,
        reasons: ["pulled" as const],
      })),
      hasCopy: (id) => id === "e1" || id === "e2",
      getDownload: (id) =>
        id === "e3"
          ? { phase: "transferring", progress: 65 }
          : id === "e4"
            ? { phase: "queued", progress: null }
            : null,
    });
    expect(midWay).toMatchObject({
      total: 4,
      onPhone: 2,
      status: "Downloading 65% · 2 of 4 on this phone",
      cardStatus: "Downloading 65% · 2/4",
    });
    expect(midWay.fraction).toBeCloseTo(2.65 / 4);
  });

  it("reports Download failed when every remaining Episode failed", () => {
    const failed = phoneSeriesDownload({
      series: office,
      holds: ["e1", "e2"].map((id) => ({ id, reasons: ["pulled" as const] })),
      hasCopy: (id) => id === "e1",
      getDownload: (id) =>
        id === "e2" ? { phase: "failed", progress: null } : null,
    });
    expect(failed).toMatchObject({
      status: "Download failed · 1 of 4 on this phone",
      cardStatus: "Download failed",
      fraction: null,
    });
  });
});

describe("Title Download status", () => {
  it("distinguishes On this phone, live transfer percentage, Queued, and Download failed", () => {
    expect(
      titleDownloadStatus({ hasCopy: true, held: true, download: null }),
    ).toBe("On this phone");
    expect(
      titleDownloadStatus({
        hasCopy: false,
        held: true,
        download: { phase: "transferring", progress: 42 },
      }),
    ).toBe("Downloading 42%");
    expect(
      titleDownloadStatus({
        hasCopy: false,
        held: true,
        download: { phase: "transferring", progress: null },
      }),
    ).toBe("Downloading");
    expect(
      titleDownloadStatus({
        hasCopy: false,
        held: true,
        download: { phase: "queued", progress: 72 },
      }),
    ).toBe("Queued · 72%");
    expect(
      titleDownloadStatus({
        hasCopy: false,
        held: true,
        download: { phase: "queued", progress: null },
      }),
    ).toBe("Queued");
    expect(
      titleDownloadStatus({
        hasCopy: false,
        held: true,
        download: { phase: "failed", progress: null },
      }),
    ).toBe("Download failed");
    expect(
      titleDownloadStatus({ hasCopy: false, held: false, download: null }),
    ).toBeNull();
  });
});
