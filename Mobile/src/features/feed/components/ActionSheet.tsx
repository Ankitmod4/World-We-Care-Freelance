/** Small bottom action sheet for overflow menus (post / comment). */
import { Modal, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";

export interface SheetAction {
  label: string;
  hint?: string;
  icon: IconName;
  destructive?: boolean;
  onPress: () => void;
}

export function ActionSheet({ visible, title, actions, onClose }: { visible: boolean; title: string; actions: SheetAction[]; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.feed.closeMenu", "Close menu")} />
      <View
        style={{
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.lg,
          paddingHorizontal: spacing.lg,
          gap: spacing.xs,
        }}
      >
        <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.sm }} />
        <AppText variant="micro" tone="muted" style={{ textTransform: "uppercase", marginBottom: spacing.xs }}>
          {title}
        </AppText>
        {actions.map((a) => {
          const tint = a.destructive ? colors.danger : colors.text;
          return (
            <Pressable
              key={a.label}
              onPress={() => {
                onClose();
                // iOS can't present the next modal (confirm / report) while this one is dismissing.
                if (Platform.OS === "ios") setTimeout(a.onPress, 350);
                else a.onPress();
              }}
              accessibilityRole="button"
              accessibilityLabel={a.hint ? `${a.label}. ${a.hint}` : a.label}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                minHeight: 52,
                paddingHorizontal: spacing.md,
                borderRadius: radius.lg,
                backgroundColor: pressed ? colors.surfaceHover : "transparent",
              })}
            >
              <View style={{ width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: a.destructive ? colors.dangerSoft : alpha(colors.textMuted, "1F") }}>
                <Icon name={a.icon} size={20} color={tint} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="label" style={{ color: tint }}>
                  {a.label}
                </AppText>
                {a.hint ? (
                  <AppText variant="caption" tone="muted">
                    {a.hint}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.common.cancel", "Cancel")}
          style={{ minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: spacing.xs }}
        >
          <AppText variant="label" tone="muted">
            {t("mobile.common.cancel", "Cancel")}
          </AppText>
        </Pressable>
      </View>
    </Modal>
  );
}
