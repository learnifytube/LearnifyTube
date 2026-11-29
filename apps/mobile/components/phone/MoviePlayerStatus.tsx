import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { MovieKind } from "../../../shared/mobile-sync-contract";
import type {
  PlaybackFailure,
  PlaybackSourceKind,
} from "../../services/playback-source";
import { colors, fontSize, fontWeight, spacing } from "../../theme";

function failureText(failure: PlaybackFailure | null, kind: MovieKind) {
  const what = kind === "episode" ? "episode" : "movie";
  if (failure?.kind === "notOnThisTV") {
    return `This ${what} needs the desktop.`;
  }
  return `Couldn't play this ${what}. Try again when the desktop is around.`;
}

/**
 * Over the phone Movie player: a spinner while preparing or buffering, or why
 * it can't play with Try again (or Back when there's no way to retry).
 */
export function MoviePlayerStatus({
  source,
  kind,
  buffering = false,
  playerFailed = false,
  canRetryPlayer = false,
  retry,
  onBack,
}: {
  source: PlaybackSourceKind;
  kind: MovieKind;
  buffering?: boolean;
  playerFailed?: boolean;
  canRetryPlayer?: boolean;
  retry: () => void;
  onBack: () => void;
}) {
  if (source.kind === "failed" || playerFailed) {
    const canRetry =
      source.kind === "failed" ? source.canRetry : canRetryPlayer;
    const failure = source.kind === "failed" ? source.failure : null;
    return (
      <View style={styles.center} pointerEvents="box-none">
        <Text style={styles.status}>{failureText(failure, kind)}</Text>
        <Pressable
          style={styles.button}
          onPress={canRetry ? retry : onBack}
        >
          <Text style={styles.buttonText}>
            {canRetry ? "Try again" : "Back"}
          </Text>
        </Pressable>
      </View>
    );
  }
  if (source.kind === "preparing" || buffering) {
    return (
      <View style={styles.center} pointerEvents="none">
        <ActivityIndicator
          testID="movie-player-loading"
          size="large"
          color={colors.foreground}
        />
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  status: {
    color: colors.foreground,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  button: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 10,
  },
  buttonText: {
    color: colors.primaryForeground,
    fontWeight: fontWeight.semibold,
  },
});
