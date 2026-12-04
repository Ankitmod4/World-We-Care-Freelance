import { memo, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { getT, msg, useT, type Msg } from "@/lib/i18n";
import { mediaThumbUrl, mediaUrl } from "@/lib/utils/media";
import { statusColors, useArtFill, useTheme } from "@/theme";
import { AppText, Card, Emoji, StatusPill } from "@/ui";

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

/** Enum values shown as labels, so they can be translated (anything else falls back to humanizing the value). */
const ENUM_LABEL: Record<string, Msg> = {
  PUBLISHED: msg("mobile.admin.status.published", "Published"),
  APPROVED: msg("mobile.admin.status.approved", "Approved"),
  RESOLVED: msg("mobile.admin.status.resolved", "Resolved"),
  ACTIVE: msg("mobile.admin.status.active", "Active"),
  PENDING: msg("mobile.admin.status.pending", "Pending"),
  DRAFT: msg("mobile.admin.status.draft", "Draft"),
  OPEN: msg("mobile.admin.status.open", "Open"),
  REJECTED: msg("mobile.admin.status.rejected", "Rejected"),
  CANCELLED: msg("mobile.admin.status.cancelled", "Cancelled"),
  REMOVED: msg("mobile.admin.status.removed", "Removed"),
  ARCHIVED: msg("mobile.admin.status.archived", "Archived"),
  CLOSED: msg("mobile.admin.status.closed", "Closed"),
  DISMISSED: msg("mobile.admin.status.dismissed", "Dismissed"),
  INACTIVE: msg("mobile.admin.status.inactive", "Inactive"),
  BANNED: msg("mobile.admin.status.banned", "Banned"),
  MUTED: msg("mobile.admin.status.muted", "Muted"),
  HIDDEN: msg("mobile.admin.status.hidden", "Hidden"),
  REQUESTED: msg("mobile.admin.status.requested", "Requested"),
  PAID: msg("mobile.admin.status.paid", "Paid"),
  SUCCEEDED: msg("mobile.admin.status.succeeded", "Succeeded"),
  FAILED: msg("mobile.admin.status.failed", "Failed"),
  REFUNDED: msg("mobile.admin.status.refunded", "Refunded"),
  DISPUTED: msg("mobile.admin.status.disputed", "Disputed"),
  SENT: msg("mobile.admin.status.sent", "Sent"),
  QUEUED: msg("mobile.admin.status.queued", "Queued"),
  SPAM: msg("mobile.admin.status.spam", "Spam"),
  HARASSMENT: msg("mobile.admin.status.harassment", "Harassment"),
  HATE_SPEECH: msg("mobile.admin.status.hateSpeech", "Hate speech"),
  SELF_HARM: msg("mobile.admin.status.selfHarm", "Self harm"),
  MISINFORMATION: msg("mobile.admin.status.misinformation", "Misinformation"),
  ADULT_CONTENT: msg("mobile.admin.status.adultContent", "Adult content"),
  OFF_TOPIC: msg("mobile.admin.status.offTopic", "Off topic"),
  OTHER: msg("mobile.admin.status.other", "Other"),
  PUBLIC: msg("mobile.admin.status.public", "Public"),
  UNLISTED: msg("mobile.admin.status.unlisted", "Unlisted"),
  PRIVATE: msg("mobile.admin.status.private", "Private"),
  CRISIS: msg("mobile.admin.status.crisis", "Crisis"),
  SUPPORT: msg("mobile.admin.status.support", "Support"),
  BANK: msg("mobile.admin.status.bankTransfer", "Bank"),
  CHECK: msg("mobile.admin.status.chequePayment", "Check"),
  CAVALRY: msg("mobile.admin.status.cavalry", "Cavalry"),
};

/** "PENDING" → "Pending", "NOT_APPROPRIATE" → "Not appropriate" (translated for known values). */
export function humanize(value: string): string {
  const known = ENUM_LABEL[value];
  if (known) return getT().msg(known);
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
  const artFill = useArtFill();
  useT(); // re-render (and re-translate status labels) when the app language changes
  // The small "-thumb" upload first; the full image if it has none (older uploads).
  const [failed, setFailed] = useState<string | null>(null);
  const full = mediaUrl(imageUrl);
  const thumb = failed === imageUrl ? undefined : mediaThumbUrl(imageUrl);
  const src = thumb ?? full;
  const box = { width: 72, height: 72, borderRadius: radius.md, overflow: "hidden" as const };

  return (
    <Card padding={spacing.sm + spacing.xxs} color={gradient[0]}>
      <Card onPress={onPress} accessibilityLabel={[title, status ? humanize(status) : null, subtitle].filter(Boolean).join(". ")} padding={0} style={{ borderWidth: 0, backgroundColor: "transparent" }}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          {src ? (
            <Image
              source={src}
              style={[box, { backgroundColor: colors.surfaceMuted }]}
              contentFit="cover"
              cachePolicy="memory-disk"
              onError={thumb && thumb !== full ? () => setFailed(imageUrl ?? null) : undefined}
            />
          ) : (
            <LinearGradient colors={artFill(gradient)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[box, { alignItems: "center", justifyContent: "center" }]}>
              <Emoji size={28} color={colors.onHero}>
                {emoji ?? "✨"}
              </Emoji>
            </LinearGradient>
          )}
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="cardTitle">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" tone="muted">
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
              <AppText variant="caption" style={{ color: colors.textSubtle }}>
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
