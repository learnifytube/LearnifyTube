import { fireEvent, render, screen } from "@testing-library/react-native";
import { MoviePlayerStatus } from "./MoviePlayerStatus";

describe("MoviePlayerStatus", () => {
  it("shows a loading spinner while an active Stream is buffering", async () => {
    await render(
      <MoviePlayerStatus
        source={{
          kind: "stream",
          uri: "http://desktop:8384/api/episode/e1/file",
        }}
        kind="episode"
        buffering
        playerFailed={false}
        canRetryPlayer
        retry={() => {}}
        onBack={() => {}}
      />,
    );

    expect(screen.getByTestId("movie-player-loading")).toBeTruthy();
  });

  it("renders nothing once a Stream is playing smoothly", async () => {
    const view = await render(
      <MoviePlayerStatus
        source={{
          kind: "stream",
          uri: "http://desktop:8384/api/episode/e1/file",
        }}
        kind="episode"
        buffering={false}
        playerFailed={false}
        canRetryPlayer
        retry={() => {}}
        onBack={() => {}}
      />,
    );

    expect(view.toJSON()).toBeNull();
  });

  it("shows an error and retries when the player fails on a Stream", async () => {
    const retry = jest.fn();
    await render(
      <MoviePlayerStatus
        source={{
          kind: "stream",
          uri: "http://desktop:8384/api/episode/e1/file",
        }}
        kind="episode"
        buffering={false}
        playerFailed
        canRetryPlayer
        retry={retry}
        onBack={() => {}}
      />,
    );

    expect(
      screen.getByText(
        "Couldn't play this episode. Try again when the desktop is around.",
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText("Try again"));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("offers Back when a failed player cannot retry", async () => {
    const onBack = jest.fn();
    await render(
      <MoviePlayerStatus
        source={{
          kind: "offline",
          uri: "file:///movies/e1.mp4",
          resumeAt: null,
        }}
        kind="episode"
        buffering={false}
        playerFailed
        canRetryPlayer={false}
        retry={() => {}}
        onBack={onBack}
      />,
    );

    await fireEvent.press(screen.getByText("Back"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
