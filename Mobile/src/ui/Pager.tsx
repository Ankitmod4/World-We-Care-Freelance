import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

/** Previous / next for page-numbered lists (admin lists use page + pageCount). */
export function Pager({ page, pageCount, total, onPage, color }: { page: number; pageCount: number; total?: number; onPage: (p: number) => void; color: string }) {
  const { spacing } = useTheme();
  const t = useT();
  if (pageCount <= 1) {
    return total !== undefined ? (
      <AppText variant="caption" tone="muted" align="center" style={{ marginVertical: spacing.lg }}>
        {t("mobile.ui.pagerTotal", "{total} total", { total: t.number(total) })}
      </AppText>
    ) : null;
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md, marginVertical: spacing.lg }}>
      <Button title={t("mobile.ui.previous", "Previous")} icon="chevron-left" variant="secondary" size="sm" color={color} disabled={page <= 1} onPress={() => onPage(page - 1)} />
      <AppText variant="caption" tone="muted">
        {total !== undefined
          ? t("mobile.ui.pageOfTotal", "Page {page} of {pages} · {total} total", { page: t.number(page), pages: t.number(pageCount), total: t.number(total) })
          : t("mobile.ui.pageOf", "Page {page} of {pages}", { page: t.number(page), pages: t.number(pageCount) })}
      </AppText>
      <Button title={t("mobile.ui.next", "Next")} icon="chevron-right" variant="secondary" size="sm" color={color} disabled={page >= pageCount} onPress={() => onPage(page + 1)} />
    </View>
  );
}
