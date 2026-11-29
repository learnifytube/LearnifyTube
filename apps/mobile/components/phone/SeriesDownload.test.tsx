import { render, screen } from "@testing-library/react-native";
import { SeriesDownload } from "./SeriesDownload";

describe("SeriesDownload", () => {
  it("renders live percentage status and progress bar while Episodes are downloading", async () => {
    await render(
      <SeriesDownload
        connected
        onPress={() => {}}
        download={{
          toPull: [],
          total: 24,
          onPhone: 16,
          status: "Downloading 42% · 16 of 24 on this phone",
          cardStatus: "Downloading 42% · 16/24",
          fraction: 16.42 / 24,
        }}
      />,
    );

    expect(
      screen.getByText("Downloading 42% · 16 of 24 on this phone"),
    ).toBeTruthy();
    expect(screen.getByTestId("series-download-progress")).toBeTruthy();
  });

  it("hides the progress bar once every Episode is on this phone", async () => {
    await render(
      <SeriesDownload
        connected
        onPress={() => {}}
        download={{
          toPull: [],
          total: 24,
          onPhone: 24,
          status: "On this phone",
          cardStatus: "On this phone",
          fraction: null,
        }}
      />,
    );

    expect(screen.getByText("On this phone")).toBeTruthy();
    expect(screen.queryByTestId("series-download-progress")).toBeNull();
  });
});
