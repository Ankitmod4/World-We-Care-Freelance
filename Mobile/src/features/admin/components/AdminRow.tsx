import { memo, type ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { mediaUrl } from "@/lib/utils/media";
import { statusColors, useTheme } from "@/theme";
import { AppText, Card, StatusPill } from "@/ui";

/** Status → colour for every admin status value. */
export function statusColor(status: string): string {
  switch (status) {
    case "PUBLISHED":
    case "APPROVED":
    case "RESOLVED":
    case "ACTIVE":
      return statusColors.success;
    case "PENDING":
    case "DRAFT":
    case "OPEN":
      return statusColors.warning;
    case "REJECTED":
    case "CANCELLED":
    case "REMOVED":
      return statusColors.danger;
    default:
      return statusColors.neutral; // ARCHIVED, CLOSED, DISMISSED, INACTIVE
  }
}

/** "PENDING" → "Pending", "NOT_APPROPRIATE" → "Not appropriate". */
export function humanize(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export interface AdminRowProps {
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  status?: string;
  /** Extra pills after the status. */
  pills?: ReactNode;
  imageUrl?: string | null;
  emoji?: string | null;
  /** Gradient for the art fallback when there is no photo. */
  gradient: readonly [string, string];
  onPress?: () => void;
  /** Footer actions (siblings of the tappable area, never nested). */
  actions?: ReactNode;
}

/** List row card: thumbnail (or gradient art + emoji), title, lines, status pill. */
export const AdminRow = memo(function AdminRow({ title, subtitle, meta, status, pills, imageUrl, emoji, gradient, onPress, actions }: AdminRowProps) {
  const { colors, spacing, radius } = useTheme();
  const src = mediaUrl(imageUrl);
  const box = { width: 72, height: 72, borderRadius: radius.md, overflow: "hidden" as const };

  return (
    <Card padding={spacing.sm + spacing.xxs} color={gradient[0]}>
      <Card onPress={onPress} accessibilityLabel={[title, status ? humanize(status) : null, subtitle].filter(Boolean).join(". ")} padding={0} style={{ borderWidth: 0, backgroundColor: "transparent" }}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          {src ? (
            <Image source={src} style={[box, { backgroundColor: colors.surfaceMuted }]} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <LinearGradient colors={[gradient[0], gradient[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[box, { alignItems: "center", justifyContent: "center" }]}>
              <AppText style={{ fontSize: 28, lineHeight: 34 }}>{emoji ?? "✨"}</AppText>
            </LinearGradient>
          )}
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="cardTitle" numberOfLines={2}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" tone="muted" numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
            {status || pills ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                {status ? <StatusPill label={humanize(status)} color={statusColor(status)} /> : null}
                {pills}
              </View>
            ) : null}
            {meta ? (
              <AppText variant="caption" style={{ color: colors.textSubtle }} numberOfLines={1}>
                {meta}
              </AppText>
            ) : null}
          </View>
        </View>
      </Card>
      {actions ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>{actions}</View> : null}
    </Card>
  );
});
