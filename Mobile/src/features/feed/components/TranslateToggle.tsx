/** "Translate" / "Translated to X · Show original" under a page's title. Hidden when there's no other language. */
import { ActivityIndicator, Pressable } from "react-native";
import { useT } from "@/lib/i18n";
import { AppText, Icon } from "@/ui";
import type { TranslatedFields } from "../hooks/use-feed";

export function TranslateToggle({ tr, color }: { tr: Pick<TranslatedFields, "available" | "showing" | "pending" | "toggle" | "localeName">; color: string }) {
  const t = useT();
  if (!tr.available) return null;
  return (
    <Pressable
      onPress={() => void tr.toggle()}
      disabled={tr.pending}
      accessibilityRole="button"
      accessibilityLabel={
        tr.showing
          ? t("mobile.feed.translatedShowOriginalA11y", "Translated to {language}. Show original", { language: tr.localeName })
          : t("mobile.feed.translateTo", "Translate to {language}", { language: tr.localeName })
      }
      hitSlop={8}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 32 }}
    >
      {tr.pending ? <ActivityIndicator size="small" color={color} /> : <Icon name="translate" size={16} color={color} />}
      <AppText variant="caption" style={{ color, fontWeight: "600", flexShrink: 1 }}>
        {tr.pending
          ? t("mobile.feed.translating", "Translating…")
          : tr.showing
            ? t("mobile.feed.translatedShowOriginal", "Translated to {language} · Show original", { language: tr.localeName })
            : t("mobile.feed.translate", "Translate")}
      </AppText>
    </Pressable>
  );
}
