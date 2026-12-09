/** "Translate" / "Show original" as the designs' gold-outline pill, under a page's title. Hidden when there's no other language. */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { Button } from "@/ui";
import type { TranslatedFields } from "../hooks/use-feed";

export function TranslateToggle({ tr, color }: { tr: Pick<TranslatedFields, "available" | "showing" | "pending" | "toggle" | "localeName">; color?: string }) {
  const t = useT();
  void color; // kept for older call sites; the pill is always gold
  if (!tr.available) return null;
  return (
    <View style={{ flexDirection: "row" }}>
      <Button
        variant="tonal"
        size="sm"
        icon={tr.pending ? undefined : "translate"}
        loading={tr.pending}
        loadingTitle={t("mobile.feed.translating", "Translating…")}
        title={tr.showing ? t("mobile.feed.translatedShowOriginalShort", "{language} · Show original", { language: tr.localeName }) : t("mobile.feed.translate", "Translate")}
        accessibilityLabel={
          tr.showing
            ? t("mobile.feed.translatedShowOriginalA11y", "Translated to {language}. Show original", { language: tr.localeName })
            : t("mobile.feed.translateTo", "Translate to {language}", { language: tr.localeName })
        }
        onPress={() => void tr.toggle()}
      />
    </View>
  );
}
