import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Modal, Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Emoji } from "./Emoji";
import { Icon } from "./Icon";
import { SearchField } from "./SearchField";
import { useFieldLook } from "./TextField";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  emoji?: string | null;
  hint?: string | null;
}

export interface SelectFieldProps<T extends string> {
  label: string;
  value: T | "" | null | undefined;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  /** Adds a "None" row that clears the value. */
  onClear?: () => void;
  clearLabel?: string;
  error?: string;
  hint?: string;
  /** Show a search box (long lists such as countries). */
  searchable?: boolean;
  disabled?: boolean;
  /** Draws its own button in place of the labelled field. */
  trigger?: (open: () => void) => ReactNode;
}

/** Dropdown for choosing one of several options in a form (Design.md §6). Opens a sheet. */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder: placeholderProp,
  onClear,
  clearLabel: clearLabelProp,
  error,
  hint,
  searchable,
  disabled,
  trigger,
}: SelectFieldProps<T>) {
  const { colors, spacing, radius, gold } = useTheme();
  const t = useT();
  const placeholder = placeholderProp ?? t("mobile.ui.choose", "Choose…");
  const clearLabel = clearLabelProp ?? t("mobile.ui.none", "None");
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const field = useFieldLook(open, !!error);
  const [q, setQ] = useState("");
  const selected = options.find((o) => o.value === value);
  const wide = width >= 640;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;
  }, [options, q]);

  const close = () => {
    setOpen(false);
    setQ("");
  };

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      {trigger ? (
        trigger(() => setOpen(true))
      ) : (
        <>
          <Pressable
            disabled={disabled}
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
            accessibilityHint={error ?? hint}
            accessibilityState={{ disabled: !!disabled, expanded: open }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              minHeight: 56,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              ...field,
              opacity: disabled ? 0.55 : 1,
            }}
          >
            {selected?.emoji ? <Emoji size="md">{selected.emoji}</Emoji> : null}
            {/* The label sits inside the box, above the value, like TextField. */}
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="fieldLabel" tone="muted" numberOfLines={1} style={{ letterSpacing: 0.3 }}>
                {label}
              </AppText>
              <AppText style={{ fontSize: 16, lineHeight: 22, fontWeight: selected ? "600" : "400" }} tone={selected ? "default" : "subtle"}>
                {selected?.label ?? placeholder}
              </AppText>
            </View>
            <Icon name="expand-more" size={20} color={colors.textMuted} />
          </Pressable>
          {error ? (
            <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: spacing.md }}>
              {error}
            </AppText>
          ) : hint ? (
            <AppText variant="caption" tone="muted" style={{ paddingHorizontal: spacing.md }}>
              {hint}
            </AppText>
          ) : null}
        </>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: wide ? "center" : "flex-end", alignItems: "center" }} onPress={close} accessible={false}>
          <Pressable
            onPress={() => undefined}
            accessible={false}
            style={{
              width: "100%",
              maxWidth: 520,
              maxHeight: "80%",
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xxl,
              borderTopRightRadius: radius.xxl,
              borderBottomLeftRadius: wide ? radius.xxl : 0,
              borderBottomRightRadius: wide ? radius.xxl : 0,
              padding: spacing.lg,
              paddingBottom: (wide ? 0 : insets.bottom) + spacing.lg,
              gap: spacing.md,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <AppText variant="section" style={{ flex: 1 }}>
                {label}
              </AppText>
              <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t("mobile.ui.close", "Close")} hitSlop={spacing.md}>
                <Icon name="close" size={22} />
              </Pressable>
            </View>
            {searchable ? <SearchField value={q} onChangeText={setQ} label={t("mobile.ui.searchLabel", "Search {label}", { label })} placeholder={t("mobile.ui.search", "Search")} /> : null}
            <FlatList
              data={filtered}
              keyExtractor={(o) => o.value}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                onClear ? (
                  <Pressable
                    onPress={() => {
                      onClear();
                      close();
                    }}
                    accessibilityRole="button"
                    style={{ minHeight: 48, justifyContent: "center", borderBottomWidth: 1, borderColor: colors.borderSoft }}
                  >
                    <AppText tone="muted">{clearLabel}</AppText>
                  </Pressable>
                ) : undefined
              }
              renderItem={({ item }) => {
                const active = item.value === value;
                return (
                  <Pressable
                    onPress={() => {
                      onChange(item.value);
                      close();
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, checked: active }}
                    style={{
                      minHeight: 52,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.md,
                      paddingHorizontal: spacing.sm,
                      borderRadius: radius.md,
                      backgroundColor: active ? alpha(colors.brand, "14") : "transparent",
                    }}
                  >
                    {item.emoji ? <Emoji size={18}>{item.emoji}</Emoji> : null}
                    <View style={{ flex: 1 }}>
                      <AppText style={{ fontWeight: active ? "700" : "400" }}>{item.label}</AppText>
                      {item.hint ? (
                        <AppText variant="caption" tone="muted">
                          {item.hint}
                        </AppText>
                      ) : null}
                    </View>
                    {active ? <Icon name="check" size={20} color={gold} /> : null}
                  </Pressable>
                );
              }}
              ListEmptyComponent={<AppText tone="muted">{t("mobile.ui.noMatches", "No matches.")}</AppText>}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
