import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, ErrorView, Icon, LoadingView, PageBackground, SearchField, useCardLook, useFieldLook } from "@/ui";
import type { Country } from "../api/auth-api";
import { countryLabel } from "@/features/places/format";
import { useCountries } from "../hooks/use-auth";

interface Props {
  value: string;
  onChange: (countryId: string) => void;
  error?: string;
  /** Replace the form-field trigger (e.g. a filter chip). Gets `open` and the selected country. */
  renderTrigger?: (p: { open: () => void; selected: Country | undefined }) => ReactNode;
}

/** Country field styled like TextField; opens a searchable full-screen list. */
export function CountryPicker({ value, onChange, error, renderTrigger }: Props) {
  const { colors, spacing, gold } = useTheme();
  const field = useFieldLook(false, !!error);
  const card = useCardLook();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const countries = useCountries();

  // Names in the app language (Intl.DisplayNames on the ISO code, English fallback), sorted by that label.
  const localized = useMemo(
    () =>
      (countries.data ?? [])
        .map((c) => ({ ...c, label: countryLabel(c, t.locale) }))
        .sort((x, y) => x.label.localeCompare(y.label, t.locale)),
    [countries.data, t],
  );
  const selected = localized.find((c) => c.id === value);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? localized.filter((c) => c.label.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) : localized;
  }, [localized, search]);

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      {renderTrigger ? (
        renderTrigger({ open: () => setOpen(true), selected })
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={selected ? t("mobile.auth.countrySelectedA11y", "Country: {name}. Change", { name: selected.label }) : t("mobile.auth.countryChoose", "Choose your country")}
            onPress={() => setOpen(true)}
            style={[field, { minHeight: 53, flexDirection: "row", alignItems: "center", gap: spacing.md - 1, paddingLeft: spacing.md + 3, paddingRight: spacing.md + 2, borderWidth: error ? 1.2 : 1 }]}
          >
            <Icon name="public" size={18} color={colors.textMuted} />
            <View style={{ flex: 1, minWidth: 0, paddingTop: spacing.sm, paddingBottom: spacing.xs + 1 }}>
              <AppText tone="muted" numberOfLines={1} style={{ fontSize: 10.5, lineHeight: 14, fontWeight: "500", letterSpacing: 0.4 }}>
                {t("mobile.auth.country", "Country")}
              </AppText>
              <AppText tone={selected ? "default" : "muted"} style={{ fontSize: 14.5, lineHeight: 21, letterSpacing: -0.1, fontWeight: "600" }}>
                {selected ? `${selected.emojiFlag ? `${selected.emojiFlag} ` : ""}${selected.label}` : t("mobile.auth.countryChoose", "Choose your country")}
              </AppText>
            </View>
            <Icon name="expand-more" size={20} color={colors.textMuted} />
          </Pressable>
          {error ? (
            <AppText tone="danger" style={{ paddingHorizontal: spacing.sm - 2, fontSize: 12, lineHeight: 16 }}>
              {error}
            </AppText>
          ) : null}
        </>
      )}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.ground, padding: spacing.lg, gap: spacing.md }}>
          <PageBackground />
          <AppText display accessibilityRole="header" style={{ fontSize: 24, lineHeight: 29 }}>
            {t("mobile.auth.countryChoose", "Choose your country")}
          </AppText>
          <SearchField
            value={search}
            onChangeText={setSearch}
            placeholder={t("mobile.auth.countrySearchPlaceholder", "Type a country")}
            label={t("mobile.auth.countrySearch", "Search countries")}
            autoFocus
          />
          {countries.isPending ? (
            <LoadingView />
          ) : countries.isError ? (
            <ErrorView error={countries.error} onRetry={() => countries.refetch()} />
          ) : (
            <FlatList
              style={[card, { flex: 1, paddingHorizontal: spacing.md }]}
              data={filtered}
              keyExtractor={(c) => c.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isSelected = item.id === value;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      onChange(item.id);
                      setOpen(false);
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.md,
                      minHeight: 48,
                      borderBottomWidth: 1,
                      borderColor: colors.borderSoft,
                      paddingHorizontal: spacing.xs,
                    }}
                  >
                    <AppText>{item.emojiFlag ?? ""}</AppText>
                    <AppText style={{ flex: 1, fontWeight: isSelected ? "600" : "400" }}>{item.label}</AppText>
                    {isSelected ? <Icon name="check" size={20} color={gold} /> : null}
                  </Pressable>
                );
              }}
            />
          )}
          <Button title={t("mobile.auth.close", "Close")} variant="secondary" onPress={() => setOpen(false)} />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
