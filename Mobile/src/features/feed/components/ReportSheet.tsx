import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText, Button, Icon, Sheet } from "@/ui";
import type { Feed } from "@/types/api-types";
import { REPORT_REASONS } from "../reactions";

const NOTES_MAX = 2000;

/** Report a post or comment: 8 reasons with hints, optional notes (2000), Send. */
export function ReportSheet({
  visible,
  title,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (body: Feed.FeedReportRequest) => void;
}) {
  const { colors, glass, radius, spacing, typography } = useTheme();
  const [reason, setReason] = useState<Feed.FeedReportReason | null>(null);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (visible) {
      setReason(null);
      setNotes("");
    }
  }, [visible]);

  return (
    <Sheet visible={visible} onClose={onClose} title={title} tall>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
        <AppText variant="bodySmall" tone="muted" style={{ marginBottom: spacing.xs }}>
          Reports go to the moderators, not the author. Pick the closest reason.
        </AppText>
        {REPORT_REASONS.map((r) => {
          const selected = reason === r.value;
          return (
            <Pressable
              key={r.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setReason(r.value)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: selected ? colors.brand : glass.edge,
                backgroundColor: selected ? colors.brandTint : pressed ? glass.pressed : glass.card,
              })}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  borderWidth: 2,
                  borderColor: selected ? colors.brand : colors.borderStrong,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selected ? colors.brand : "transparent",
                }}
              >
                {selected ? <Icon name="check" size={14} color={colors.onBrand} strokeWidth={2.4} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="label">{r.label}</AppText>
                <AppText variant="caption" tone="muted">
                  {r.hint}
                </AppText>
              </View>
            </Pressable>
          );
        })}
        <TextInput
          value={notes}
          onChangeText={(t) => setNotes(t.slice(0, NOTES_MAX))}
          placeholder="Anything a moderator should know? (optional)"
          placeholderTextColor={colors.textSubtle}
          multiline
          accessibilityLabel="Notes for the moderators"
          style={[
            typography.bodySmall,
            {
              minHeight: 84,
              marginTop: spacing.xs,
              padding: spacing.md,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: glass.edge,
              backgroundColor: glass.strong,
              color: colors.text,
              textAlignVertical: "top",
            },
          ]}
        />
        <Button
          title="Send report"
          disabled={!reason}
          onPress={() => reason && onSubmit({ reason, notes: notes.trim() || undefined })}
          style={{ marginTop: spacing.xs }}
        />
      </ScrollView>
    </Sheet>
  );
}
