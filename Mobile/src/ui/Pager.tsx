import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

/** Previous / next for page-numbered lists (admin lists use page + pageCount). */
export function Pager({ page, pageCount, total, onPage, color }: { page: number; pageCount: number; total?: number; onPage: (p: number) => void; color: string }) {
  const { spacing } = useTheme();
  if (pageCount <= 1) {
    return total !== undefined ? (
      <AppText variant="caption" tone="muted" align="center" style={{ marginVertical: spacing.lg }}>
        {total} total
      </AppText>
    ) : null;
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md, marginVertical: spacing.lg }}>
      <Button title="Previous" icon="chevron-left" variant="secondary" size="sm" color={color} disabled={page <= 1} onPress={() => onPage(page - 1)} />
      <AppText variant="caption" tone="muted">
        Page {page} of {pageCount}
        {total !== undefined ? ` · ${total} total` : ""}
      </AppText>
      <Button title="Next" icon="chevron-right" variant="secondary" size="sm" color={color} disabled={page >= pageCount} onPress={() => onPage(page + 1)} />
    </View>
  );
}
