import React from "react";
import { act, render, screen } from "@testing-library/react-native";

type FakePlayer = {
  source: unknown;
  firstFrameGeneratorReady: boolean;
  loop: boolean;
  timeUpdateEventInterval: number;
  staysActiveInBackground: boolean;
  showNowPlayingNotification: boolean;
  currentTime: number;
  duration: number;
  status: string;
  playing: boolean;
  playCalls: number;
  play: () => void;
  pause: () => void;
  replace: (next: unknown) => void;
  addListener: () => { remove: () => void };
};

const mockCreatedPlayers: FakePlayer[] = [];
const mockPropSetErrors: string[] = [];
let mockCurrentEpisodeId = "ep-mkv-1";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: mockCurrentEpisodeId, kind: "episode" }),
}));

jest.mock("expo", () => ({
  useEvent: (_emitter: unknown, _event: string, initial: unknown) => initial,
  useEventListener: () => {},
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock("./playerOrientation", () => ({
  holdPlayerOrientation: () => () => {},
  followFullScreenBars: () => () => {},
  toggleFullScreen: jest.fn(),
}));

jest.mock("../../services/book-player", () => ({
  bookPlayer: { pause: jest.fn() },
}));

jest.mock("../../services/device-mirror", () => ({
  deviceMirror: { syncNow: jest.fn() },
}));

jest.mock("../../services/series-last-episode", () => ({
  seriesLastEpisodes: { episodeStarted: jest.fn() },
}));

jest.mock("../../services/offline-copy", () => ({
  movieOfflineCopy: { useLookup: () => () => null },
}));

jest.mock("../../services/held-movies", () => ({
  heldMovies: { useHolds: () => [] },
}));

jest.mock("../../services/playback-source", () => ({
  phoneEpisodePlaybackSource: {
    useSource: ({ videoId }: { videoId: string }) => ({
      source: {
        kind: "stream",
        uri: `http://desktop:8384/api/episode/${videoId}/file?token=REDACTED`,
      },
      retry: jest.fn(),
    }),
  },
  phoneMoviePlaybackSource: {
    useSource: () => ({
      source: { kind: "preparing", progress: null },
      retry: jest.fn(),
    }),
  },
}));

jest.mock("expo-video", () => {
  const ReactActual = jest.requireActual("react");
  const RN = jest.requireActual("react-native");

  return {
    useVideoPlayer: (source: unknown, setup?: (player: FakePlayer) => void) => {
      const key = JSON.stringify(source);
      const ref = ReactActual.useRef(null);
      if (!ref.current || ref.current.key !== key) {
        const player: FakePlayer = {
          source,
          // Mirrors VideoPlayer.kt: firstFrameEventGenerator is initialized
          // asynchronously via appContext.mainQueue.launch { ... }.
          firstFrameGeneratorReady: false,
          loop: false,
          timeUpdateEventInterval: 0,
          staysActiveInBackground: false,
          showNowPlayingNotification: false,
          currentTime: 0,
          duration: 1369,
          status: "readyToPlay",
          playing: false,
          playCalls: 0,
          play() {
            this.playCalls += 1;
            this.playing = true;
          },
          pause() {
            this.playing = false;
          },
          replace(next: unknown) {
            this.source = next;
          },
          addListener: () => ({ remove: () => {} }),
        };
        mockCreatedPlayers.push(player);
        setTimeout(() => {
          player.firstFrameGeneratorReady = true;
        }, 0);
        setup?.(player);
        ref.current = { key, player };
      }
      return ref.current.player;
    },
    VideoView: ({ player }: { player: FakePlayer }) => {
      const [attached, setAttached] = ReactActual.useState(null);
      const lastPropRef = ReactActual.useRef(undefined);
      // Mirrors Fabric ConcreteViewProp("player") -> VideoView.setVideoPlayer:
      // runs only when the `player` prop changes, and aborts before attaching
      // the surface if `firstFrameEventGenerator` isn't initialized yet.
      if (lastPropRef.current !== player) {
        lastPropRef.current = player;
        if (!player.firstFrameGeneratorReady) {
          mockPropSetErrors.push(
            "UninitializedPropertyAccessException: lateinit property firstFrameEventGenerator has not been initialized",
          );
        } else {
          setAttached(player);
        }
      }
      return ReactActual.createElement(
        RN.View,
        attached ? { testID: "attached-video-surface" } : undefined,
      );
    },
  };
});

import MoviePlayerScreen from "../../app/(mobile)/movie-player";

describe("MoviePlayerScreen MKV surface attachment", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockCurrentEpisodeId = "ep-mkv-1";
    mockCreatedPlayers.length = 0;
    mockPropSetErrors.length = 0;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("initializes a single VideoPlayer for an immediate MKV stream and attaches VideoView only after main-queue init", async () => {
    await render(<MoviePlayerScreen />);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });

    expect(mockPropSetErrors).toEqual([]);
    expect(screen.getByTestId("attached-video-surface")).toBeTruthy();
    expect(mockCreatedPlayers).toHaveLength(1);
    expect(mockCreatedPlayers[0]?.source).toMatchObject({
      uri: "http://desktop:8384/api/episode/ep-mkv-1/file?token=REDACTED",
    });
  });

  it("waits for the new VideoPlayer's main-queue init when advancing to the next MKV episode", async () => {
    const view = await render(<MoviePlayerScreen />);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });

    mockCurrentEpisodeId = "ep-mkv-2";
    await view.rerender(<MoviePlayerScreen />);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });

    expect(mockPropSetErrors).toEqual([]);
    expect(screen.getByTestId("attached-video-surface")).toBeTruthy();
    expect(mockCreatedPlayers).toHaveLength(2);
    expect(mockCreatedPlayers[1]?.source).toMatchObject({
      uri: "http://desktop:8384/api/episode/ep-mkv-2/file?token=REDACTED",
    });
  });
});
