import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickDefaultLocale, useAppLocales, useI18n, useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon, IconButton, LoadingView, useCardLook } from "@/ui";

/**
 * Glass "🌐 English" pill on the Welcome page. Opens a sheet with the
 * languages the team switched on (same choice as Settings → Language).
 */
export function LanguagePill() {
  const { colors, spacing, scheme, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const card = useCardLook();
  const [open, setOpen] = useState(false);
  const locales = useAppLocales();
  const chosen = useI18n((s) => s.chosen);
  const locale = useI18n((s) => s.locale);
  const setChosen = useI18n((s) => s.setChosen);
  const list = locales.data ?? [];
  const current = list.find((l) => l.code === locale)?.nativeName ?? t("mobile.language.english", "English");
  const deviceDefault = list.find((l) => l.code === pickDefaultLocale(list));
  const dark = scheme === "dark";

  const options = [
    { id: "device", title: t("mobile.language.deviceDefault", "Same as my device"), subtitle: deviceDefault?.nativeName ?? "", on: chosen === null, pick: () => setChosen(null) },
    ...list.map((l) => ({ id: l.code, title: l.nativeName, subtitle: l.name, on: chosen === l.code, pick: () => setChosen(l.code) })),
  ];

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.auth.languageA11y", "Language: {name}. Change", { name: current })}
        hitSlop={6}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.xs + 2,
          height: 32,
          paddingHorizontal: spacing.md,
          borderRadius: 16,
          backgroundColor: dark ? "rgba(255,255,255,0.07)" : colors.surface,
          borderWidth: 1,
          borderColor: dark ? "rgba(255,255,255,0.12)" : colors.border,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Icon name="language" size={13} color={colors.textMuted} />
        <AppText tone="muted" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "500", maxWidth: 140 }}>
          {current}
        </AppText>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t("mobile.auth.close", "Close")} />
        <View
          style={{
            maxHeight: "80%",
            backgroundColor: dark ? "#15132b" : colors.ground,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            paddingTop: spacing.lg,
            paddingBottom: insets.bottom + spacing.lg,
            paddingHorizontal: 18,
            gap: spacing.md,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <AppText display accessibilityRole="header" style={{ flex: 1, fontSize: 24, lineHeight: 29 }}>
              {t("mobile.language.appHeading", "App language")}
            </AppText>
            <IconButton icon="close" tone="glass" label={t("mobile.auth.close", "Close")} onPress={() => setOpen(false)} />
          </View>
          {locales.isPending ? (
            <LoadingView />
          ) : (
            <ScrollView>
              <View style={[card, { padding: spacing.xs }]}>
                {options.map((o) => (
                  <Pressable
                    key={o.id}
                    onPress={() => {
                      o.pick();
                      setOpen(false);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: o.on }}
                    accessibilityLabel={o.subtitle ? `${o.title}, ${o.subtitle}` : o.title}
                    style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.md, borderRadius: 16 }}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{o.title}</AppText>
                      {o.subtitle ? (
                        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                          {o.subtitle}
                        </AppText>
                      ) : null}
                    </View>
                    {o.on ? <Icon name="check" size={20} color={gold} /> : null}
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      </Modal>
    </>
  );
}
