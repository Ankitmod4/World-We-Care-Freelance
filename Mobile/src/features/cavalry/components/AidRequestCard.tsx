/**
 * One help request (Rescue) or incident report (First Responders), in the
 * list and on the hub. Kind and urgency on top, then the title and a short
 * excerpt, the photo (only ever there when its author confirmed consent),
 * and where · when · how many helpers. Your own non-open ones get a status pill.
 * With a content warning the photo is blurred here (the detail page has View).
 */
import { memo } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { countryLabel } from "@/features/places";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Emoji, Icon, SensitiveBadge, SensitiveGate, StatusPill, useCardLook } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";
import { AID_STATUS, kindMeta, URGENCY } from "../labels";

/** "Lagos, Nigeria" with the flag, or null. */
export function placeLabel(item: Pick<Cv.AidRequestCard, "city" | "country">, locale: string): string | null {
  const country = item.country ? [item.country.emojiFlag, countryLabel(item.country, locale)].filter(Boolean).join(" ") : null;
  return [item.city, country].filter(Boolean).join(", ") || null;
}

export interface AidRequestCardProps {
  item: Cv.AidRequestCard;
  onPress: () => void;
  /** Hub: no excerpt or photo. */
  compact?: boolean;
}

export const AidRequestCard = memo(function AidRequestCard({ item, onPress, compact }: AidRequestCardProps) {
  const { colors, spacing, radius, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const kind = kindMeta(item.section, item.kind);
  const urgency = URGENCY[item.urgency];
  const status = AID_STATUS[item.status];
  const showStatus = item.status !== "OPEN";
  const place = placeLabel(item, t.locale);
  const photo = compact ? null : mediaUrl(item.photoUrl);
  const helpers =
    item.volunteersNeeded > 0
      ? item.section === "RESCUE"
        ? t("mobile.cavalry.req.volunteersOf", "{count}/{needed} volunteers", { count: t.number(item.volunteerCount), needed: t.number(item.volunteersNeeded) })
        : t("mobile.cavalry.req.respondersOf", "{count}/{needed} responders", { count: t.number(item.volunteerCount), needed: t.number(item.volunteersNeeded) })
      : null;
  // Only in a "near me" list.
  const distance =
    typeof item.distanceKm === "number"
      ? item.distanceKm < 1
        ? t("mobile.cavalry.req.distanceUnder1", "Under 1 km away")
        : t("mobile.cavalry.req.distanceKm", "About {km} km away", { km: Math.round(item.distanceKm) })
      : null;
  const meta = [place, distance, timeAgo(item.createdAt), helpers].filter(Boolean).join(" · ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.cavalry.req.cardA11y", "{kind}, {urgency} urgency: {title}. Open", { kind: t.msg(kind.label), urgency: t.msg(urgency.label), title: item.title })}
      style={({ pressed }) => [card, { padding: spacing.lg - 2, gap: spacing.sm, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Emoji size={16} color={gold}>
            {kind.emoji}
          </Emoji>
          <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>{t.msg(kind.label)}</AppText>
        </View>
        <StatusPill label={t.msg(urgency.label)} color={urgency.color} />
        {showStatus ? <StatusPill label={t.msg(status.label)} color={status.color} /> : null}
        <SensitiveBadge sensitive={item.sensitive} />
      </View>

      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }} numberOfLines={compact ? 2 : 3}>
            {item.title}
          </AppText>
          {compact ? null : (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }} numberOfLines={3}>
              {item.excerpt}
            </AppText>
          )}
        </View>
        {photo ? (
          <SensitiveGate key={item.id} gate={item.contentGate} previewUri={photo} compact rounded={radius.md} style={{ width: 72, height: 72 }}>
            <View style={{ width: 72, height: 72, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
              <Image source={photo} style={{ width: 72, height: 72 }} contentFit="cover" cachePolicy="memory-disk" transition={150} accessibilityIgnoresInvertColors />
            </View>
          </SensitiveGate>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2 }}>
        <AppText tone="muted" style={{ flex: 1, fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
          {meta}
        </AppText>
        {item.updateCount > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityLabel={t.plural("mobile.cavalry.req.updatesA11y", item.updateCount, { one: "{count} update", other: "{count} updates" })}>
            <Icon name="chat-bubble-outline" size={15} color={colors.textMuted} />
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t.number(item.updateCount)}
            </AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});
