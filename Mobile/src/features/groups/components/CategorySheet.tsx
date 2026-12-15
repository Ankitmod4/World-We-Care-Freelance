/**
 * "Explore by category" on the Groups list: a bottom sheet with every
 * category as a two-column grid (line icon, name, how many groups), and
 * "All groups" on top. Replaces a long sideways row of chips that hid
 * most categories off the edge of the screen.
 */
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Emoji, Icon } from "@/ui";
import type { Groups as G } from "@/types/api-types";

export function CategorySheet({
  visible,
  categories,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  categories: G.Category[];
  /** The chosen category's slug, or "" for all. */
  selected: string;
  onSelect: (slug: string) => void;
  onClose: () => void;
}) {
  const { colors, spacing, radius, gold } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  // Two columns, or one on very narrow phones so long names ("Neighbourhood") never split mid-word.
  const twoUp = width >= 360;
  const t = useT();
  const pick = (slug: string) => {
    onSelect(slug);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.groups.closeCategories", "Close categories")} />
      <View
        style={{
          maxHeight: height * 0.8,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.md,
        }}
      >
        <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.md }} />
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          <AppText variant="cardTitle" accessibilityRole="header" style={{ flex: 1 }}>
            {t("mobile.groups.exploreTitle", "Explore by category")}
          </AppText>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("mobile.common.close", "Close")}>
            <Icon name="close" size={22} color={colors.textMuted} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm }} showsVerticalScrollIndicator={false}>
          <Tile
            label={t("mobile.groups.allGroups", "All groups")}
            icon="category"
            active={!selected}
            wide
            onPress={() => pick("")}
            gold={gold}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.sm }} accessibilityRole="radiogroup">
            {categories.map((c) => (
              <Tile
                key={c.slug}
                label={c.name}
                emoji={c.emoji}
                sub={
                  c.groupCount
                    ? t.plural("mobile.groups.groupCount", c.groupCount, { one: "{count} group", other: "{count} groups" }, { count: t.number(c.groupCount) })
                    : t("mobile.groups.noGroupsYet", "None yet")
                }
                active={selected === c.slug}
                wide={!twoUp}
                onPress={() => pick(c.slug)}
                gold={gold}
              />
            ))}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Tile({
  label,
  sub,
  emoji,
  icon,
  active,
  wide,
  onPress,
  gold,
}: {
  label: string;
  sub?: string;
  emoji?: string | null;
  icon?: "category";
  active: boolean;
  wide?: boolean;
  onPress: () => void;
  gold: string;
}) {
  const { colors, spacing, radius, scheme } = useTheme();
  const edge = scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={[label, sub].filter(Boolean).join(". ")}
      style={({ pressed }) => ({
        width: wide ? "100%" : "48.5%",
        minHeight: 60,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingLeft: spacing.md,
        paddingRight: spacing.sm,
        paddingVertical: spacing.sm,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: active ? gold : edge,
        backgroundColor: active ? alpha(gold, "22") : pressed ? colors.surfaceHover : "transparent",
      })}
    >
      {emoji ? (
        <Emoji size={20} color={gold}>
          {emoji}
        </Emoji>
      ) : icon ? (
        <Icon name={icon} size={20} color={gold} />
      ) : null}
      <View style={{ flex: 1, gap: 1 }}>
        <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: active ? "700" : "500", color: active ? gold : colors.text }} numberOfLines={3} textBreakStrategy="simple">
          {label}
        </AppText>
        {sub ? (
          <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16 }} numberOfLines={1}>
            {sub}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
