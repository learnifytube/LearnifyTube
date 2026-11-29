import {
  buildAppLinks,
  getExpectedUpdateFilename,
  getPlatformDownloadUrl,
   RELEASES_PAGE_URL,
} from "./app-links";

describe("app-links", () => {
  it("builds learnifytube GitHub release URLs with arm64 macOS DMG only", () => {
    const links = buildAppLinks("1.0.94");

    expect(links).toEqual({
      windows:
        "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube-1.0.94.Setup.exe",
      macos:
        "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube-1.0.94-arm64.dmg",
      linux:
        "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube_1.0.94_amd64.deb",
      linuxRpm:
        "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube-1.0.94-1.x86_64.rpm",
      releases: RELEASES_PAGE_URL,
    });
    expect("macosIntel" in links).toBe(false);
  });

  it("always resolves macOS updates to the arm64 DMG so Rosetta installs migrate to Apple Silicon", () => {
    expect(getPlatformDownloadUrl("1.0.94", "darwin")).toBe(
      "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube-1.0.94-arm64.dmg"
    );
    expect(getPlatformDownloadUrl("1.0.94", "win32")).toBe(
      "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube-1.0.94.Setup.exe"
    );
    expect(getPlatformDownloadUrl("1.0.94", "linux")).toBe(
      "https://github.com/learnifytube/LearnifyTube/releases/download/v1.0.94/LearnifyTube_1.0.94_amd64.deb"
    );
  });

  it("uses the arm64 DMG filename on macOS regardless of process.arch", () => {
    expect(getExpectedUpdateFilename("1.0.94", "darwin", "x64")).toBe(
      "LearnifyTube-1.0.94-arm64.dmg"
    );
    expect(getExpectedUpdateFilename("1.0.94", "darwin", "arm64")).toBe(
      "LearnifyTube-1.0.94-arm64.dmg"
    );
    expect(getExpectedUpdateFilename("1.0.94", "win32", "x64")).toBe(
      "LearnifyTube-1.0.94.Setup.exe"
    );
    expect(getExpectedUpdateFilename("1.0.94", "linux", "x64")).toBe(
      "LearnifyTube_1.0.94_amd64.deb"
    );
  });
});
