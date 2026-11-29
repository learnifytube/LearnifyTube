import {
  getFfmpegBinaryPathInArchive,
  getFfmpegDownloadUrl,
  requiresExtraction,
} from "./ffmpeg-utils";

describe("ffmpeg-utils", () => {
  it("always uses Apple Silicon arm64 FFmpeg archives on macOS even if process.arch is x64", () => {
    expect(getFfmpegDownloadUrl("darwin", "arm64")).toBe(
      "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-darwin-arm64-gpl.zip"
    );
    expect(getFfmpegDownloadUrl("darwin", "x64")).toBe(
      "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-darwin-arm64-gpl.zip"
    );
    expect(getFfmpegBinaryPathInArchive("darwin", "x64")).toBe(
      "ffmpeg-master-latest-darwin-arm64-gpl/bin/ffmpeg"
    );
  });

  it("resolves Windows and Linux FFmpeg URLs and archive binary paths", () => {
    expect(getFfmpegDownloadUrl("win32", "x64")).toBe(
      "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip"
    );
    expect(getFfmpegBinaryPathInArchive("win32", "x64")).toBe(
      "ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe"
    );

    expect(getFfmpegDownloadUrl("linux", "arm64")).toBe(
      "https://johnvansickle.com/ffmpeg/builds/ffmpeg-git-arm64-static.tar.xz"
    );
    expect(getFfmpegDownloadUrl("linux", "x64")).toBe(
      "https://johnvansickle.com/ffmpeg/builds/ffmpeg-git-amd64-static.tar.xz"
    );
    expect(getFfmpegBinaryPathInArchive("linux", "x64")).toBe("ffmpeg");
    expect(requiresExtraction("darwin")).toBe(true);
  });
});
