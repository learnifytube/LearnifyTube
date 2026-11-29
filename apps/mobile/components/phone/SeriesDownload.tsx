import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fontSize, fontWeight, radius, spacing } from "../../theme";
import { Download } from "../../theme/icons";
import type { phoneSeriesDownload } from "./phoneSeries";

/**
 * The Series screen's Download series button, shown while connected and an
 * Episode is left to pull, plus live progress and how many Episodes are on this phone.
 */
export function SeriesDownload({
  download,
  connected,
  onPress,
}: {
  download: ReturnType<typeof phoneSeriesDownload>;
  connected: boolean;
  onPress: () => void;
}) {
  return (
    <>
      {connected && download.toPull.length > 0 ? (
        <Pressable
          testID="series-download"
          style={styles.button}
          onPress={onPress}
          accessibilityLabel="Download series to this phone"
        >
          <Download size={16} color={colors.foreground} />
          <Text style={styles.text}>Download series</Text>
        </Pressable>
      ) : null}
      {download.status ? (
        <Text
          style={[
            styles.status,
            download.fraction !== null && styles.statusActive,
          ]}
        >
          {download.status}
        </Text>
      ) : null}
      {download.fraction !== null ? (
        <View style={styles.track} testID="series-download-progress">
          <View
            style={[
              styles.fill,
              { width: `${Math.round(download.fraction * 100)}%` },
            ]}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: {
    color: colors.foreground,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },
  status: { color: colors.mutedForeground, fontSize: fontSize.sm },
  statusActive: { color: colors.primary, fontWeight: fontWeight.medium },
  track: {
    height: 4,
    alignSelf: "stretch",
    backgroundColor: colors.border,
    borderRadius: radius.full,
    overflow: "hidden",
    marginTop: 2,
  },
  fill: {
    height: "100%",
    backgroundColor: colors.primary,
    borderRadius: radius.full,
  },
});
