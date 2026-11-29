// Configuration file for application download links and version information

export const RELEASES_PAGE_URL = "https://github.com/learnifytube/LearnifyTube/releases";

export type AppLinks = {
  windows: string;
  macos: string;
  linux: string;
  releases: string;
  linuxRpm: string;
};

// Function to build download URLs based on a version
export const buildAppLinks = (version: string): AppLinks => ({
  windows: `${RELEASES_PAGE_URL}/download/v${version}/LearnifyTube-${version}.Setup.exe`,
  // macOS ships Apple Silicon (arm64) only
  macos: `${RELEASES_PAGE_URL}/download/v${version}/LearnifyTube-${version}-arm64.dmg`,
  linux: `${RELEASES_PAGE_URL}/download/v${version}/LearnifyTube_${version}_amd64.deb`,
  releases: RELEASES_PAGE_URL,
  linuxRpm: `${RELEASES_PAGE_URL}/download/v${version}/LearnifyTube-${version}-1.x86_64.rpm`,
});

export const getPlatformDownloadUrl = (
  version: string,
  platform: NodeJS.Platform = process.platform
): string => {
  const links = buildAppLinks(version);

  switch (platform) {
    case "win32":
      return links.windows;
    case "darwin":
      // Always use the arm64 DMG on macOS so legacy Rosetta installs migrate to Apple Silicon
      return links.macos;
    case "linux":
      return links.linux;
    default:
      return links.releases;
  }
};

export const getExpectedUpdateFilename = (
  version: string,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): string => {
  switch (platform) {
    case "darwin":
      return `LearnifyTube-${version}-arm64.dmg`;
    case "win32":
      return `LearnifyTube-${version}.Setup.exe`;
    case "linux":
      return `LearnifyTube_${version}_amd64.deb`;
    default:
      return `learnifytube-${platform}-${arch}-${version}.zip`;
  }
};
