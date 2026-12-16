/**
 * Search from the top bar: the field that replaces the bar's buttons, and the
 * panel of suggestions under it, grouped by kind (people, rooms, places…).
 */
import { useMemo } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { appRouteFor, openWebPath } from "@/lib/utils/web-path";
import { alpha, areas, hitSlopFor, useTheme } from "@/theme";
import { AppText, Avatar, Emoji, Icon } from "@/ui";
import { Skeleton } from "@/ui/Motion";
import type { Account } from "@/types/api-types";
import { SEARCH_KINDS, useSearch } from "../search";

/** How many suggestions each kind shows in the panel. The full page shows all. */
const PER_KIND = 3;

const kindOf = (k: Account.AccountSearchKind) => SEARCH_KINDS.find((x) => x.kind === k) ?? SEARCH_KINDS[0]!;

/** Opens a result: a member's profile in the app, anything else by its site path. */
export function openSearchHit(hit: Account.AccountSearchHit) {
  if (hit.kind === "member") router.push(`/u/${hit.id}`);
  else openWebPath(hit.href);
}

export function SearchHitRow({ hit, onOpen }: { hit: Account.AccountSearchHit; onOpen?: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const k = kindOf(hit.kind);
  const color = areas[k.area].color;
  const subtitle = hit.onlineLabel ? t("mobile.search.online", "Online") : hit.anonymous ? t("mobile.feed.anonymousMember", "Anonymous member") : hit.subtitle;

  return (
    <Pressable
      onPress={() => {
        onOpen?.();
        openSearchHit(hit);
      }}
      accessibilityRole="button"
      accessibilityLabel={[hit.title, t.msg(k.label), subtitle].filter(Boolean).join(". ")}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: pressed ? colors.surfaceHover : "transparent",
      })}
    >
      {hit.kind === "member" ? (
        <Avatar uri={hit.avatarUrl} name={hit.title} size={40} color={color} />
      ) : (
        <View style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "1F") }}>
          <Emoji size={20} color={color}>
            {hit.emoji}
          </Emoji>
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="label" numberOfLines={1}>
          {hit.title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Icon name={hit.kind === "member" || appRouteFor(hit.href) ? "chevron-right" : "open-in-new"} size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

/** The search box that sits in the top bar while searching. */
export function TopSearchField({ value, onChangeText, onSubmit }: { value: string; onChangeText: (s: string) => void; onSubmit: () => void }) {
  const { colors, spacing, radius, typography } = useTheme();
  const t = useT();
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        height: 42,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
      }}
    >
      <Icon name="search" size={18} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        autoFocus
        accessibilityLabel={t("mobile.search.fieldLabel", "Search World We Care")}
        placeholder={t("mobile.search.barPlaceholder", "Search World We Care")}
        placeholderTextColor={colors.textSubtle}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={[typography.body, { flex: 1, minWidth: 0, color: colors.text, paddingVertical: 0 }]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} accessibilityRole="button" accessibilityLabel={t("mobile.ui.clearSearch", "Clear search")} hitSlop={hitSlopFor(18)}>
          <Icon name="cancel" size={18} color={colors.textSubtle} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Heading({ emoji, label, color }: { emoji: string; label: string; color: string }) {
  const { spacing } = useTheme();
  return (
    <View accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.xxs }}>
      <Emoji size={14} color={color}>
        {emoji}
      </Emoji>
      <AppText variant="pill" style={{ color, letterSpacing: 0.8, textTransform: "uppercase" }}>
        {label}
      </AppText>
    </View>
  );
}

function LoadingRows() {
  const { spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing.md, padding: spacing.sm, paddingTop: spacing.lg }}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Skeleton width={40} height={40} rounded={radius.md} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Skeleton width="50%" height={14} />
            <Skeleton width="75%" />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Suggestions under the top bar. `onClose` runs before any navigation. */
export function QuickSearchPanel({ query, onClose }: { query: string; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const search = useSearch(query);
  const typed = query.trim();

  const groups = useMemo(() => {
    const hits = search.data?.hits ?? [];
    return SEARCH_KINDS.map((k) => ({ k, hits: hits.filter((h) => h.kind === k.kind) })).filter((g) => g.hits.length);
  }, [search.data]);

  const seeAll = () => {
    onClose();
    router.push({ pathname: "/search", params: { q: typed } });
  };

  let body;
  if (!search.enabled) {
    // Nothing typed yet: shortcuts to each section.
    body = (
      <View style={{ padding: spacing.sm, gap: spacing.md }}>
        <AppText variant="caption" tone="muted">
          {typed
            ? t("mobile.search.keepTyping", "Keep typing — two letters or more.")
            : t("mobile.search.barHint", "Find people, chat rooms, places, events, live streams, campaigns, petitions, town heroes and articles.")}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {SEARCH_KINDS.map((k) => {
            const color = areas[k.area].color;
            return (
              <Pressable
                key={k.kind}
                onPress={() => {
                  onClose();
                  openWebPath(k.browse);
                }}
                accessibilityRole="button"
                accessibilityLabel={t("mobile.search.browseA11y", "Browse {section}", { section: t.msg(k.label) })}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.xs,
                  minHeight: 40,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.pill,
                  borderWidth: 1,
                  borderColor: alpha(color, "55"),
                  backgroundColor: pressed ? alpha(color, "33") : alpha(color, "14"),
                })}
              >
                <Emoji size={16} color={color}>
                  {k.emoji}
                </Emoji>
                <AppText variant="label">{t.msg(k.label)}</AppText>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  } else if (!search.data) {
    body = search.isError ? (
      <AppText tone="muted" style={{ padding: spacing.md }}>
        {t("mobile.search.failed", "Search didn't work. Check your connection and try again.")}
      </AppText>
    ) : (
      <LoadingRows />
    );
  } else if (!groups.length) {
    body = (
      <View style={{ padding: spacing.md, gap: spacing.xs }}>
        <AppText variant="label">{t("mobile.search.noResults", "Nothing for “{query}”", { query: search.q })}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.search.noResultsMessage", "Try a different word or a shorter search.")}
        </AppText>
      </View>
    );
  } else {
    body = (
      <View>
        {groups.map(({ k, hits }) => (
          <View key={k.kind}>
            <Heading emoji={k.emoji} label={t.msg(k.label)} color={areas[k.area].color} />
            {hits.slice(0, PER_KIND).map((hit) => (
              <SearchHitRow key={`${hit.kind}-${hit.id}`} hit={hit} onOpen={onClose} />
            ))}
          </View>
        ))}
        <Pressable
          onPress={seeAll}
          accessibilityRole="button"
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.xs,
            minHeight: 44,
            marginTop: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: pressed ? colors.surfaceHover : colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          })}
        >
          <Icon name="search" size={16} color={areas.search.color} />
          <AppText variant="label" style={{ color: areas.search.color }}>
            {t("mobile.search.seeAll", "See all results for “{query}”", { query: search.q })}
          </AppText>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: spacing.sm, paddingBottom: spacing.xxxl }}>
      {body}
    </ScrollView>
  );
}
