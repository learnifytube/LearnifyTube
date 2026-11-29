type SupportedPlatform = NodeJS.Platform;

/**
 * Get the download URL for ffmpeg based on platform
 * Using static builds from:
 * - macOS: https://github.com/BtbN/FFmpeg-Builds/releases (Apple Silicon arm64)
 * - Windows: https://github.com/BtbN/FFmpeg-Builds/releases
 * - Linux: https://johnvansickle.com/ffmpeg/ (static builds)
 */
export const getFfmpegDownloadUrl = (
  platform: SupportedPlatform,
  arch: string = process.arch
): string => {
  switch (platform) {
    case "win32":
      return "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip";
    case "darwin":
      // Always download native Apple Silicon (arm64) FFmpeg on macOS, even if process.arch is x64 under Rosetta
      return "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-darwin-arm64-gpl.zip";
    case "linux":
    default: {
      const linuxArch = arch === "arm64" ? "arm64" : "amd64";
      return `https://johnvansickle.com/ffmpeg/builds/ffmpeg-git-${linuxArch}-static.tar.xz`;
    }
  }
};

/**
 * Check if the platform requires extracting from archive
 */
export const requiresExtraction = (_platform: SupportedPlatform): boolean => true;

/**
 * Get the path to ffmpeg binary inside the archive
 */
export const getFfmpegBinaryPathInArchive = (
  platform: SupportedPlatform,
  _arch: string = process.arch
): string => {
  switch (platform) {
    case "win32":
      return "ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe";
    case "darwin":
      return "ffmpeg-master-latest-darwin-arm64-gpl/bin/ffmpeg";
    case "linux":
    default:
      return "ffmpeg";
  }
};
