import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, ErrorView, Icon, LoadingView, TextField } from "@/ui";
import { useCountries } from "../hooks/use-auth";

interface Props {
  value: string;
  onChange: (countryId: string) => void;
  error?: string;
}

/** Country field styled like TextField; opens a searchable full-screen list. */
export function CountryPicker({ value, onChange, error }: Props) {
  const { colors, radius, spacing } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const countries = useCountries();

  const selected = countries.data?.find((c) => c.id === value);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = countries.data ?? [];
    return q ? all.filter((c) => c.name.toLowerCase().includes(q)) : all;
  }, [countries.data, search]);

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      <AppText variant="label">{t("mobile.auth.country", "Country")}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selected ? t("mobile.auth.countrySelectedA11y", "Country: {name}. Change", { name: selected.name }) : t("mobile.auth.countryChoose", "Choose your country")}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          borderWidth: 1.5,
          borderRadius: radius.lg,
          borderColor: error ? colors.danger : colors.border,
          backgroundColor: colors.surfaceMuted,
        }}
      >
        {selected?.emojiFlag ? <AppText>{selected.emojiFlag}</AppText> : <Icon name="public" size={20} />}
        <AppText style={{ flex: 1 }} tone={selected ? "default" : "subtle"} numberOfLines={1}>
          {selected ? selected.name : t("mobile.auth.countryChoose", "Choose your country")}
        </AppText>
        <Icon name="expand-more" size={22} />
      </Pressable>
      {error ? (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      ) : null}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.ground, padding: spacing.lg, gap: spacing.md }}>
          <TextField
            label={t("mobile.auth.countrySearch", "Search countries")}
            placeholder={t("mobile.auth.countrySearchPlaceholder", "Type a country")}
            value={search}
            onChangeText={setSearch}
            leading={<Icon name="search" size={20} />}
            autoFocus
          />
          {countries.isPending ? (
            <LoadingView />
          ) : countries.isError ? (
            <ErrorView error={countries.error} onRetry={() => countries.refetch()} />
          ) : (
            <FlatList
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
                    }}
                  >
                    <AppText>{item.emojiFlag ?? ""}</AppText>
                    <AppText style={{ flex: 1 }} tone={isSelected ? "brand" : "default"}>
                      {item.name}
                    </AppText>
                    {isSelected ? <Icon name="check" size={20} color={colors.brand} /> : null}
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
