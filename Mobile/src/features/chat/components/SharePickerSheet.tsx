/**
 * "Share in chat": pick a petition or campaign to drop into the message as a
 * card. In a group's chat the group's missions and the petitions it backs come
 * first; a search finds any live petition or running campaign by title.
 */
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, GroupHeading, Icon, SearchField } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { chatApi } from "../api";
import { refIcon, refKicker } from "./RefCard";

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setV(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return v;
}

function Row({ r, picked, onPick }: { r: M.ChatRef; picked: boolean; onPick: () => void }) {
  const { spacing, gold, colors } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPick}
      disabled={picked}
      accessibilityRole="button"
      accessibilityState={{ selected: picked }}
      accessibilityLabel={`${refKicker(r)}. ${r.title}`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, opacity: pressed ? 0.7 : 1 })}
    >
      <Icon name={refIcon(r)} size={22} color={gold} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>
          {r.title}
        </AppText>
        <AppText tone="muted" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16 }}>
          {refKicker(r)}
        </AppText>
      </View>
      {picked ? (
        <AppText variant="caption" style={{ color: gold, fontWeight: "700" }}>
          {t("mobile.chat.shareAdded", "Added")}
        </AppText>
      ) : (
        <Icon name="add" size={20} color={colors.textMuted} />
      )}
    </Pressable>
  );
}

export function SharePickerSheet({
  slug,
  inGroup,
  visible,
  picked,
  onPick,
  onClose,
}: {
  slug: string;
  inGroup: boolean;
  visible: boolean;
  picked: M.ChatRef[];
  onPick: (r: M.ChatRef) => void;
  onClose: () => void;
}) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const data = useQuery({
    queryKey: ["chat", "shareables", slug, q],
    queryFn: ({ signal }) => chatApi.shareables(slug, q || undefined, signal),
    enabled: visible,
  });
  const isPicked = (r: M.ChatRef) => picked.some((p) => p.kind === r.kind && p.id === r.id);

  const sections: Array<{ key: string; title: string; items: M.ChatRef[] }> = data.data
    ? [
        ...(inGroup && !q
          ? [
              { key: "missions", title: t("mobile.chat.shareMissions", "This group's missions"), items: data.data.missions },
              { key: "groupPetitions", title: t("mobile.chat.shareGroupPetitions", "Petitions the group backs"), items: data.data.groupPetitions },
            ]
          : []),
        { key: "petitions", title: q ? t("mobile.chat.sharePetitionsFound", "Petitions") : t("mobile.chat.shareNewPetitions", "New petitions"), items: data.data.petitions },
        { key: "campaigns", title: q ? t("mobile.chat.shareCampaignsFound", "Campaigns") : t("mobile.chat.shareNewCampaigns", "Campaigns on now"), items: data.data.campaigns },
      ].filter((s) => s.items.length > 0)
    : [];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.chat.shareClose", "Close")} />
      <View style={{ height: "78%", backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + spacing.sm }}>
        <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          <AppText variant="section" accessibilityRole="header">
            {t("mobile.chat.shareTitle", "Share in chat")}
          </AppText>
          <SearchField value={search} onChangeText={setSearch} label={t("mobile.chat.shareSearch", "Search petitions and campaigns")} placeholder={t("mobile.chat.shareSearch", "Search petitions and campaigns")} returnKeyType="search" />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.lg }}>
          {data.isPending ? (
            <ActivityIndicator color={colors.textMuted} style={{ marginTop: spacing.xl }} />
          ) : data.isError ? (
            <AppText tone="muted" align="center" style={{ marginTop: spacing.xl }}>
              {t("mobile.chat.shareError", "Couldn't load that. Try again in a moment.")}
            </AppText>
          ) : sections.length === 0 ? (
            <AppText tone="muted" align="center" style={{ marginTop: spacing.xl }}>
              {q ? t("mobile.chat.shareNoMatch", "Nothing matches “{q}”.", { q }) : t("mobile.chat.shareNothing", "No live petitions or campaigns right now.")}
            </AppText>
          ) : (
            sections.map((s) => (
              <View key={s.key} style={{ gap: spacing.xs }}>
                <GroupHeading label={s.title} />
                {s.items.map((r) => (
                  <Row
                    key={`${r.kind}:${r.id}`}
                    r={r}
                    picked={isPicked(r)}
                    onPick={() => {
                      onPick(r);
                      onClose();
                    }}
                  />
                ))}
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
