/**
 * Feed country filter: one chip ("🌍 Everywhere ▾") that opens a searchable
 * sheet. Once chosen, the chip shows the flag + name with an ✕ to clear.
 */
import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCountries } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Emoji, Chip, ErrorView, Icon, LoadingView, SearchField } from "@/ui";

export interface CountryFilterProps {
  value: string;
  onChange: (countryId: string) => void;
  /** Heading of the sheet. Defaults to "Posts from…". */
  title?: string;
  /** Draw your own control instead of the chip; call `open` to show the sheet. */
  renderTrigger?: (open: () => void, selected: { name: string; emojiFlag?: string | null } | undefined) => ReactNode;
}

export function CountryFilter({ value, onChange, title, renderTrigger }: CountryFilterProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("feed");
  const color = a.color;
  const insets = useSafeAreaInsets();
  const t = useT();
  const countries = useCountries();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const selected = countries.data?.find((c) => c.id === value);

  const rows = useMemo(() => {
    const all = countries.data ?? [];
    const s = q.trim().toLowerCase();
    const list = s ? all.filter((c) => c.name.toLowerCase().includes(s)) : all;
    return [{ id: "", name: t("mobile.feed.everywhere", "Everywhere"), emojiFlag: "🌍" }, ...list];
  }, [countries.data, q, t]);

  const pick = (id: string) => {
    setOpen(false);
    setQ("");
    onChange(id);
  };

  return (
    <View style={{ flexDirection: "row" }}>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true), selected)
      ) : selected ? (
        <Chip label={selected.name} emoji={selected.emojiFlag ?? "📍"} color={color} activeColor={a.strong} active onPress={() => setOpen(true)} onClear={() => onChange("")} />
      ) : (
        <Chip label={t("mobile.feed.everywhereChip", "Everywhere ▾")} emoji="🌍" color={color} textColor={a.text} onPress={() => setOpen(true)} />
      )}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t("mobile.feed.close", "Close")} />
        <View
          style={{
            maxHeight: "75%",
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingTop: spacing.md,
            paddingHorizontal: spacing.lg,
            gap: spacing.md,
          }}
        >
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          <AppText variant="section" accessibilityRole="header">
            {title ?? t("mobile.feed.countryFilterTitle", "Posts from… 🌍")}
          </AppText>
          <SearchField label={t("mobile.feed.searchCountries", "Search countries")} value={q} onChangeText={setQ} placeholder={t("mobile.feed.searchCountries", "Search countries")} />
          {countries.isPending ? (
            <LoadingView />
          ) : countries.isError ? (
            <ErrorView error={countries.error} onRetry={() => void countries.refetch()} />
          ) : (
            <FlatList
              data={rows}
              keyExtractor={(c) => c.id || "all"}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg }}
              renderItem={({ item }) => {
                const on = item.id === value;
                return (
                  <Pressable
                    onPress={() => pick(item.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={item.name}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.md,
                      minHeight: 48,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.lg,
                      backgroundColor: on ? alpha(color, "1F") : pressed ? colors.surfaceHover : "transparent",
                    })}
                  >
                    <Emoji size="md">{item.emojiFlag ?? "📍"}</Emoji>
                    <AppText style={{ flex: 1 }} variant={on ? "label" : "body"}>
                      {item.name}
                    </AppText>
                    {on ? <Icon name="check" size={20} color={color} /> : null}
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}
