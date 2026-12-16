/**
 * Money on a Rescue request posted by a verified rescue organisation:
 *  - everyone else: "Support this rescue" with Donate (hidden while
 *    payments are off, like every DonateButton);
 *  - the organisation itself: what has been given towards it
 *    (GET /api/user/cavalry/requests/[id]/donations).
 * Nothing for any other request.
 */
import { View } from "react-native";
import { DonateButton, money, useDonationsConfig } from "@/features/money";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, GroupHeading, Icon, Skeleton, useCardLook } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";
import { useAidGifts } from "../api";

export function AidGifts({ item }: { item: Cv.AidRequestDetail }) {
  if (item.me.canSeeGifts) return <GiftsForOrganisation id={item.id} />;
  if (item.acceptsDonations && !item.isOwn) return <GiveTowards item={item} />;
  return null;
}

function GiveTowards({ item }: { item: Cv.AidRequestDetail }) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const card = useCardLook();
  const { config } = useDonationsConfig();
  if (!config.enabled) return null;
  return (
    <View style={{ ...card, padding: spacing.md + 2, gap: spacing.sm }}>
      <View style={{ flexDirection: "row", gap: spacing.sm + 2, alignItems: "flex-start" }}>
        <Icon name="volunteer-activism" size={22} color={gold} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "600" }}>{t("mobile.cavalry.gifts.supportTitle", "Support this rescue")}</AppText>
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.cavalry.gifts.supportBlurb", "{name} is a verified rescue organisation. Your gift goes to them, towards this request.", { name: item.authorName })}
          </AppText>
        </View>
      </View>
      <DonateButton kind="rescue" id={item.id} name={item.title} variant="tonal" style={{ alignSelf: "flex-start" }} />
    </View>
  );
}

function GiftsForOrganisation({ id }: { id: string }) {
  const { spacing, colors } = useTheme();
  const t = useT();
  const card = useCardLook();
  const q = useAidGifts(id, true);
  if (q.isError) return null;
  const d = q.data;
  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.cavalry.gifts.title", "Gifts towards this request")} />
      <View style={{ ...card, padding: spacing.md + 2, gap: spacing.sm }}>
        {!d ? (
          <View style={{ gap: spacing.sm }}>
            <Skeleton width={120} height={24} />
            <Skeleton width="70%" height={12} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: spacing.sm }}>
              <AppText variant="title" style={{ fontSize: 24, lineHeight: 30 }}>
                {money(d.totalCents, d.currency)}
              </AppText>
              <AppText tone="muted" style={{ fontSize: 13.5 }}>
                {t.plural("mobile.cavalry.gifts.fromGifts", d.count, { one: "from {count} gift", other: "from {count} gifts" })}
              </AppText>
            </View>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
              {t("mobile.cavalry.gifts.ledgerNote", "Also listed under Money, received. Only you see this.")}
            </AppText>
            {d.items.length === 0 ? (
              <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
                {t("mobile.cavalry.gifts.none", "No gifts yet. Members see a Donate button on this request while it is open.")}
              </AppText>
            ) : (
              d.items.map((g) => (
                <View key={g.id} style={{ flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText style={{ fontWeight: "600" }} numberOfLines={1}>
                      {g.donorName ?? t("mobile.cavalry.gifts.anonymous", "Anonymous")}
                    </AppText>
                    {g.message ? <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>{g.message}</AppText> : null}
                    <AppText tone="muted" style={{ fontSize: 12 }}>
                      {[
                        timeAgo(g.createdAt),
                        g.status === "REFUNDED" ? t("mobile.cavalry.gifts.refunded", "Refunded") : null,
                        g.status === "DISPUTED" ? t("mobile.cavalry.gifts.disputed", "Disputed") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </AppText>
                  </View>
                  <AppText style={{ fontWeight: "600" }}>{money(g.amountCents, g.currency)}</AppText>
                </View>
              ))
            )}
          </>
        )}
      </View>
    </View>
  );
}
