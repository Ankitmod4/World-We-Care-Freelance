/**
 * Reactions on a post card, as the designs draw them: text pills
 * ("Proud of you 96", "Comments 4"). The server keeps one total and the
 * viewer's own reaction (no per-reaction breakdown), so the first pill shows
 * your reaction (or "Proud of you" until you pick one) with the total.
 *
 * Tap = react "Proud of you" (or take yours back). Long-press, or the
 * screen-reader action, opens the six reactions as pills. On the post
 * detail every reaction is laid out in one scrolling row instead.
 */
import { useEffect, useState, type ReactNode } from "react";
import { BackHandler, Pressable, ScrollView, View } from "react-native";
import { REACTIONS, reactionOf } from "@/features/content";
import { useT } from "@/lib/i18n";
import { alpha, hitSlopFor, useTheme } from "@/theme";
import { AppText } from "@/ui";
import type { Content as C } from "@/types/api-types";

const DEFAULT_REACTION: C.ContentReactionType = "PROUD";
const PILL = 32;

/** One text pill: glass, or a gold outline when it's yours. */
export function TextPill({
  label,
  count,
  active,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityActions,
  onAccessibilityAction,
  disabled,
  icon,
}: {
  label: string;
  count?: number;
  active?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  accessibilityActions?: { name: string; label: string }[];
  onAccessibilityAction?: (name: string) => void;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const { colors, scheme, radius, motion, gold, spacing } = useTheme();
  const t = useT();
  const dark = scheme === "dark";
  const fg = active ? gold : dark ? "#b9b5d6" : colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction ? (e) => onAccessibilityAction(e.nativeEvent.actionName) : undefined}
      hitSlop={{ top: hitSlopFor(PILL), bottom: hitSlopFor(PILL), left: 2, right: 2 }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + 1,
        minHeight: PILL,
        maxWidth: "100%",
        paddingHorizontal: spacing.md - 2,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? alpha(colors.accent, dark ? "99" : "cc") : dark ? "rgba(255,255,255,0.1)" : colors.border,
        backgroundColor: active ? alpha(colors.accent, dark ? "14" : "1A") : dark ? "rgba(255,255,255,0.05)" : colors.surface,
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      {icon}
      <AppText style={{ fontSize: 13.5, lineHeight: 18, color: fg, flexShrink: 1 }}>{count !== undefined && count > 0 ? t("mobile.feed.pillCount", "{label} {count}", { label, count: t.number(count) }) : label}</AppText>
    </Pressable>
  );
}

export interface ReactionPillsProps {
  reaction: C.ContentReactionType | null;
  count: number;
  onReact: (type: C.ContentReactionType) => void;
  /** Post detail: every reaction in one scrolling row. */
  all?: boolean;
  /** Pills after the reaction (comments). */
  children?: ReactNode;
  /** Right side of the row (share, save). */
  trailing?: ReactNode;
}

export function ReactionPills({ reaction, count, onReact, all, children, trailing }: ReactionPillsProps) {
  const { spacing } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const mine = reactionOf(reaction);
  const main = mine ?? reactionOf(DEFAULT_REACTION)!;

  // Android Back closes the picker, not the page under it.
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open]);

  const pick = (type: C.ContentReactionType) => {
    setOpen(false);
    onReact(type);
  };

  const mainLabel = t.msg(main.label);
  const mainA11y = mine
    ? t.plural(
        "mobile.feed.reactedPillA11y",
        count,
        { one: "You reacted {reaction}. {count} reaction. Tap to take it back, long-press for more reactions.", other: "You reacted {reaction}. {count} reactions. Tap to take it back, long-press for more reactions." },
        { reaction: mainLabel },
      )
    : t.plural(
        "mobile.feed.reactPillA11y",
        count,
        { one: "React {reaction}. {count} reaction. Long-press for more reactions.", other: "React {reaction}. {count} reactions. Long-press for more reactions." },
        { reaction: mainLabel },
      );
  const mainPill = (
    <TextPill
      label={mainLabel}
      count={count}
      active={!!mine}
      onPress={() => pick(main.type)}
      onLongPress={all ? undefined : () => setOpen((o) => !o)}
      accessibilityLabel={mainA11y}
      accessibilityActions={all ? undefined : [{ name: "more", label: t("mobile.content.chooseReaction", "Choose a reaction") }]}
      onAccessibilityAction={all ? undefined : (name) => name === "more" && setOpen(true)}
    />
  );
  const others = REACTIONS.filter((r) => r.type !== main.type);

  if (all) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}>
          {mainPill}
          {others.map((r) => (
            <TextPill key={r.type} label={t.msg(r.label)} onPress={() => pick(r.type)} accessibilityLabel={t("mobile.feed.reactWithA11y", "React {reaction}", { reaction: t.msg(r.label) })} />
          ))}
          {children}
        </ScrollView>
        {trailing}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.sm }}>
        {mainPill}
        {children}
        {trailing ? <View style={{ flexDirection: "row", alignItems: "center", marginLeft: "auto", marginRight: -spacing.xs }}>{trailing}</View> : null}
      </View>
      {open ? (
        <View accessibilityRole="menu" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {REACTIONS.map((r) => (
            <TextPill
              key={r.type}
              label={t.msg(r.label)}
              active={reaction === r.type}
              onPress={() => pick(r.type)}
              accessibilityLabel={reaction === r.type ? t("mobile.content.removeReactionA11y", "Remove {reaction}", { reaction: t.msg(r.label) }) : t.msg(r.label)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
