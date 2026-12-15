/**
 * Appearance: light / dark / system, the website accent colour and strength,
 * and the profile background (what others see behind your profile header).
 * Choices are staged and saved together with "Save appearance".
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useSession } from "@/features/auth";
import {
  GRADIENT_BACKGROUNDS,
  PATTERN_BACKGROUNDS,
  ProfileBackgroundArt,
  SOLID_BACKGROUNDS,
  profileBackgroundLook,
  type ProfileBackgroundId,
  type ProfileBackgroundLook,
} from "@/features/profile";
import { THEMES, TONES, useAppearance, useLocalAccountPrefs, useSaveAppearance } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { alpha, gradients, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { ART, AppText, Avatar, Button, Card, Emoji, GradientButton, Icon, LoadingView, Page, StickyBar, toast, useCardLook } from "@/ui";
import type { Account } from "@/types/api-types";

interface Draft {
  mode: AppearanceMode;
  themeId: Account.AccountThemeId;
  tone: Account.AccountBrandTone;
  background: ProfileBackgroundId | null;
}

/** Card with an emoji + title row and an optional line under it (the reference's section cards). */
function Section({ emoji, title, hint, children }: { emoji: string; title: string; hint?: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <Card padding={spacing.lg} style={{ gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Emoji size={20}>{emoji}</Emoji>
          <AppText variant="cardTitle" accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24 }}>
            {title}
          </AppText>
        </View>
        {hint ? (
          <AppText variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {children}
    </Card>
  );
}

/* ── Theme: three preview tiles ─────────────────────────────── */

const MOCK = {
  light: { bg: "#FFFFFF", bar: "#E9E6F5", line: "#E2DFF0", accent: "#6748E9" },
  dark: { bg: "#17151F", bar: "#2A2638", line: "#2F2B3E", accent: "#8B7CFF" },
};

function MockScreen({ tone }: { tone: "light" | "dark" }) {
  const m = MOCK[tone];
  return (
    <View style={{ flex: 1, backgroundColor: m.bg, padding: 7, gap: 5 }}>
      <View style={{ width: "55%", height: 5, borderRadius: 3, backgroundColor: m.accent }} />
      <View style={{ height: 14, borderRadius: 4, backgroundColor: m.bar }} />
      <View style={{ width: "70%", height: 4, borderRadius: 2, backgroundColor: m.line }} />
    </View>
  );
}

function ModeTile({ mode, label, emoji, active, onPress }: { mode: AppearanceMode; label: string; emoji: string; active: boolean; onPress: () => void }) {
  const { colors, spacing, motion } = useTheme();
  const card = useCardLook();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        ...card,
        flex: 1,
        minWidth: 92,
        padding: spacing.sm,
        gap: spacing.sm,
        borderRadius: 18,
        borderWidth: active ? 2 : 1,
        borderColor: active ? colors.brand : card.borderColor,
        backgroundColor: active ? alpha(colors.brand, "14") : card.backgroundColor,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <View style={{ height: 66, borderRadius: 12, overflow: "hidden", flexDirection: "row", borderWidth: 1, borderColor: alpha(colors.text, "1A") }}>
        {mode === "system" ? (
          <>
            <MockScreen tone="light" />
            <MockScreen tone="dark" />
          </>
        ) : (
          <MockScreen tone={mode} />
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
        <Emoji size={15}>{emoji}</Emoji>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{label}</AppText>
      </View>
    </Pressable>
  );
}

/* ── Swatches ───────────────────────────────────────────────── */

/** Round accent swatch: a ring + check when chosen. */
function AccentSwatch({ color, label, active, onPress }: { color: string; label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: active ? 3 : 0,
        borderColor: color,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <View style={{ width: active ? 38 : 48, height: active ? 38 : 48, borderRadius: 24, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        {active ? <Icon name="check" size={20} color="#FFFFFF" /> : null}
      </View>
    </Pressable>
  );
}

/** Rounded-rectangle background swatch, 4 to a row. */
function BackgroundSwatch({ look, active, onPress, t }: { look: ProfileBackgroundLook; active: boolean; onPress: () => void; t: TFunction }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: "25%", padding: 5 }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ checked: active }}
        accessibilityLabel={t.msg(look.name)}
        style={({ pressed }) => ({
          height: 56,
          borderRadius: 14,
          overflow: "hidden",
          borderWidth: active ? 3 : 1,
          borderColor: active ? colors.text : alpha(colors.text, "1F"),
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale: pressed ? 0.95 : 1 }],
        })}
      >
        <ProfileBackgroundArt look={look} />
        {active ? (
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={16} color="#FFFFFF" />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

function SwatchGroup({ emoji, title, looks, value, onChange, t }: { emoji: string; title: string; looks: readonly ProfileBackgroundLook[]; value: ProfileBackgroundId | null; onChange: (id: ProfileBackgroundId) => void; t: TFunction }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Emoji size={16}>{emoji}</Emoji>
        <AppText variant="label" style={{ fontSize: 16, lineHeight: 21 }}>
          {title}
        </AppText>
      </View>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
        {looks.map((l) => (
          <BackgroundSwatch key={l.id} look={l} active={value === l.id} onPress={() => onChange(l.id)} t={t} />
        ))}
      </View>
    </View>
  );
}

/* ── Preview ────────────────────────────────────────────────── */

function Preview({ draft }: { draft: Draft }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const user = useSession((s) => s.user);
  const look = profileBackgroundLook(draft.background);
  const theme = THEMES.find((th) => th.id === draft.themeId) ?? THEMES[0]!;
  return (
    <View style={{ borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: alpha(colors.text, "1A"), backgroundColor: colors.surface }}>
      <View style={{ height: 92 }}>
        {look ? <ProfileBackgroundArt look={look} /> : <Image source={ART.cover} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />}
      </View>
      <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: -34 }}>
          <View style={{ borderRadius: 40, borderWidth: 3, borderColor: colors.brand, backgroundColor: colors.surface, padding: 2 }}>
            <Avatar uri={user?.avatarUrl} name={user?.displayName} size={62} />
          </View>
          <LinearGradient colors={gradients[scheme].aurora} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 999, paddingHorizontal: spacing.lg, paddingVertical: 9 }}>
            <AppText style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 15, lineHeight: 20 }}>{t("mobile.appearance.previewFollow", "Get inspired")}</AppText>
          </LinearGradient>
        </View>
        <AppText style={{ fontSize: 20, lineHeight: 26, fontWeight: "700" }}>{user?.displayName}</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: 999, backgroundColor: alpha(theme.swatch, "26") }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.swatch }} />
            <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "700", color: colors.text }}>{t.msg(theme.name)}</AppText>
          </View>
          <View style={{ paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: 999, backgroundColor: alpha(colors.brand, "1F") }}>
            <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "700", color: colors.brandInk }}>{t("mobile.appearance.previewChip", "#worldwecare")}</AppText>
          </View>
        </View>
        <AppText variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
          {t("mobile.appearance.previewHint", "Your profile header shows this background when you have no cover photo. The accent colour is used on the website.")}
        </AppText>
      </View>
    </View>
  );
}

/* ── Screen ─────────────────────────────────────────────────── */

export default function AppearanceScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const [prefs, setPrefs] = useLocalAccountPrefs();
  const save = useSaveAppearance();
  const server = useAppearance();
  const saved = server.data?.appearance;

  // What's saved (server first, else this device), and what's being edited.
  const current: Draft = useMemo(
    () => ({
      mode: saved?.appearanceMode ?? mode,
      themeId: saved ? (saved.colorThemeId ?? "sky") : prefs.themeId,
      tone: saved ? saved.brandTone : prefs.tone,
      background: saved?.profileBackground ?? null,
    }),
    [saved, mode, prefs.themeId, prefs.tone],
  );
  const [draft, setDraft] = useState<Draft>(current);
  const [touched, setTouched] = useState(false);
  // Until the member changes something, follow what loads from the server.
  useEffect(() => {
    if (!touched) setDraft(current);
  }, [current, touched]);
  // Keep the device in step with the server's saved mode.
  useEffect(() => {
    if (saved && saved.appearanceMode !== useThemeStore.getState().mode) setMode(saved.appearanceMode);
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (patch: Partial<Draft>) => {
    setTouched(true);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const dirty =
    draft.mode !== current.mode || draft.themeId !== current.themeId || draft.tone !== current.tone || draft.background !== current.background;

  const onSave = () => {
    const body: Account.AccountAppearanceRequest = {};
    if (draft.mode !== current.mode) body.appearanceMode = draft.mode;
    if (draft.themeId !== current.themeId) body.colorThemeId = draft.themeId;
    if (draft.tone !== current.tone) body.brandTone = draft.tone;
    if (draft.background !== current.background) body.profileBackground = draft.background;
    // The look changes on this device straight away, even if the network is slow.
    setMode(draft.mode);
    setPrefs({ themeId: draft.themeId, tone: draft.tone });
    save.mutate(body, {
      onSuccess: () => {
        setTouched(false);
        toast(t("mobile.appearance.saved", "Appearance saved"), "success");
      },
      onError: (e) => toast(t("mobile.settings.savedDeviceOnly", "Saved on this device only. {error}", { error: errorMessage(e) }), "error"),
    });
  };

  const modes: readonly { value: AppearanceMode; label: string; emoji: string; hint: string }[] = [
    { value: "light", emoji: "☀️", label: t("mobile.appearance.light", "Light"), hint: t("mobile.appearance.lightHint", "Always light.") },
    { value: "dark", emoji: "🌙", label: t("mobile.appearance.dark", "Dark"), hint: t("mobile.appearance.darkHint", "Always dark.") },
    { value: "system", emoji: "📱", label: t("mobile.appearance.system", "System"), hint: t("mobile.appearance.systemHint", "Follow your device.") },
  ];

  return (
    <Page
      area="profile"
      back
      title={t("mobile.appearance.title", "Appearance 🎨")}
      subtitle={t("mobile.appearance.subtitle", "How the app looks to you, and how your profile looks to others.")}
      refreshing={server.isRefetching}
      onRefresh={() => void server.refetch()}
      footer={
        <StickyBar status={dirty ? t("mobile.appearance.unsaved", "You have changes that aren't saved yet.") : undefined}>
          <GradientButton
            title={t("mobile.appearance.save", "Save appearance")}
            loadingTitle={t("mobile.appearance.saving", "Saving…")}
            icon="check"
            loading={save.isPending}
            disabled={!dirty}
            onPress={onSave}
          />
        </StickyBar>
      }
    >
      {server.isLoading ? (
        <LoadingView />
      ) : server.isError ? (
        <Card padding={spacing.lg}>
          <AppText variant="caption" tone="muted">
            {t("mobile.settings.appearanceLoadFailed", "Couldn't load your saved choices, so this shows what this device remembers. {error}", { error: errorMessage(server.error) })}
          </AppText>
          <Button title={t("mobile.settings.tryAgain", "Try again")} variant="secondary" size="sm" onPress={() => void server.refetch()} />
        </Card>
      ) : null}

      <Section emoji="🌗" title={t("mobile.appearance.theme", "Theme")}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: spacing.sm }}>
          {modes.map((m) => (
            <ModeTile key={m.value} mode={m.value} label={m.label} emoji={m.emoji} active={draft.mode === m.value} onPress={() => edit({ mode: m.value })} />
          ))}
        </View>
        <AppText tone="muted" style={{ fontSize: 15, lineHeight: 20 }}>
          {modes.find((m) => m.value === draft.mode)?.hint}
        </AppText>
      </Section>

      <Section emoji="💧" title={t("mobile.appearance.accent", "Accent colour")} hint={t("mobile.appearance.accentHint", "Used for buttons, links and highlights on worldwecare.com.")}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          {THEMES.map((th) => (
            <AccentSwatch key={th.id} color={th.swatch} label={`${t.msg(th.name)}. ${t.msg(th.blurb)}`} active={draft.themeId === th.id} onPress={() => edit({ themeId: th.id })} />
          ))}
        </View>
        <View style={{ borderRadius: 16, borderWidth: 1.5, borderStyle: "dashed", borderColor: alpha(colors.text, "33"), padding: spacing.md, gap: spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Emoji size={18}>✨</Emoji>
            <AppText variant="label" style={{ flex: 1, fontSize: 16, lineHeight: 21 }}>
              {t("mobile.appearance.strength", "Colour strength")}
            </AppText>
          </View>
          <AppText variant="caption" tone="muted">
            {t("mobile.appearance.strengthHint", "How deep the accent colour runs, from lightest to deepest.")}
          </AppText>
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {TONES.map((tn) => {
              const on = draft.tone === tn.value;
              return (
                <Pressable
                  key={tn.value}
                  onPress={() => edit({ tone: tn.value })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.brand : alpha(colors.text, "26"), backgroundColor: on ? colors.brand : "transparent" }}
                >
                  <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: on ? "#FFFFFF" : colors.text }}>{t.msg(tn.label)}</AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Section>

      <Section emoji="🖼️" title={t("mobile.appearance.background", "Profile background")} hint={t("mobile.appearance.backgroundHint", "Shown behind your profile header when you have no cover photo.")}>
        <Pressable
          onPress={() => edit({ background: null })}
          accessibilityRole="radio"
          accessibilityState={{ checked: draft.background === null }}
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            minHeight: 48,
            paddingHorizontal: spacing.lg,
            borderRadius: 999,
            borderWidth: draft.background === null ? 3 : 1,
            borderColor: draft.background === null ? colors.brand : alpha(colors.text, "26"),
          }}
        >
          <Icon name="block" size={20} color={colors.danger} />
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{t("mobile.appearance.none", "None")}</AppText>
        </Pressable>
        <SwatchGroup emoji="🟧" title={t("mobile.appearance.solid", "Solid")} looks={SOLID_BACKGROUNDS} value={draft.background} onChange={(id) => edit({ background: id })} t={t} />
        <SwatchGroup emoji="🌈" title={t("mobile.appearance.gradient", "Gradient")} looks={GRADIENT_BACKGROUNDS} value={draft.background} onChange={(id) => edit({ background: id })} t={t} />
        <SwatchGroup emoji="🔷" title={t("mobile.appearance.pattern", "Pattern")} looks={PATTERN_BACKGROUNDS} value={draft.background} onChange={(id) => edit({ background: id })} t={t} />
      </Section>

      <Section emoji="👀" title={t("mobile.appearance.preview", "Preview")}>
        <Preview draft={draft} />
      </Section>
    </Page>
  );
}
