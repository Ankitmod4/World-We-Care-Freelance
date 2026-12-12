/** What happened to an application, newest first: who did it, their message and when. */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, FormSection } from "@/ui";
import type { Verification as V } from "@/types/api-types";
import { common, events as eventLabels } from "../labels";

export function HistorySection({ events }: { events: V.Event[] }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const list = events.filter((e) => e.type !== "NOTE").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!list.length) return null;

  return (
    <FormSection title={t.msg(common.history)}>
      <View>
        {list.map((e, i) => {
          const who = e.by === "TEAM" ? t.msg(common.team) : t.msg(common.you);
          const when = t.date(e.createdAt, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
          return (
            <View
              key={e.id}
              style={{
                gap: 2,
                paddingVertical: spacing.sm + 2,
                borderBottomWidth: i < list.length - 1 ? 1 : 0,
                borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
              }}
            >
              <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t.msg(eventLabels[e.type] ?? eventLabels.NOTE)}</AppText>
              <AppText variant="caption" tone="muted">
                {`${who} · ${when}`}
              </AppText>
              {e.message ? <AppText style={{ fontSize: 14, lineHeight: 20, marginTop: spacing.xs }}>{e.message}</AppText> : null}
            </View>
          );
        })}
      </View>
    </FormSection>
  );
}
