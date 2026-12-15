/**
 * Layout pieces shared by the giving screens (petitions, events, campaigns,
 * donate, money) in the Midnight / Pearl designs: a header-less detail page
 * (glass back square + actions), the photo hero with its label pill, the
 * dashed "+ Add a photo" box, a switch card, scrolling chip rows, a big
 * serif number card and the centred result state (thank you, cancelled).
 */
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type DimensionValue } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickImage, uploadImage } from "@/features/media";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaThumbUrl, mediaUrl } from "@/lib/utils/media";
import { fonts, useTheme } from "@/theme";
import { AppText, fallbackArt, Icon, IconButton, IconTile, ProgressBar, PullRefresh, Toggle, toast, useBottomSpace, useCardLook, usePageGutter, type IconName } from "@/ui";

/* ── Header-less page: back (or close) square on the left, icon squares on the right ── */
export interface DetailScrollProps {
  children: ReactNode;
  /** Icon buttons on the right (share, bookmark). */
  right?: ReactNode;
  close?: boolean;
  onBack?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Spoken name of the page (the visible title sits under the photo). */
  accessibilityLabel?: string;
}

export function DetailScroll({ children, right, close, onBack, refreshing, onRefresh, accessibilityLabel }: DetailScrollProps) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const bottom = useBottomSpace();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")));
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        accessibilityLabel={accessibilityLabel}
        contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingHorizontal: gutter, paddingBottom: bottom + spacing.xl, gap: spacing.lg }}
        refreshControl={onRefresh ? <PullRefresh refreshing={!!refreshing} onRefresh={onRefresh} tintColor={gold} colors={[gold]} /> : undefined}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, minHeight: 40 }}>
          <IconButton
            icon={close ? "close" : "chevron-left"}
            label={close ? t("mobile.ui.close", "Close") : t("mobile.ui.goBack", "Go back")}
            tone="glass"
            onPress={back}
          />
          <View style={{ flex: 1 }} />
          {right}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ── Photo hero: rounded photo, dark label pill top-left ── */
export interface PhotoHeroProps {
  uri: string | null | undefined;
  /** Seed for the stand-in scene when there is no photo. */
  fallbackId: string;
  /** "Petition · Education". */
  label?: string | null;
  aspectRatio?: number;
  alt?: string;
  /** Small `-thumb` image (cards). */
  thumb?: boolean;
  radius?: number;
  children?: ReactNode;
}

export function PhotoHero({ uri, fallbackId, label, aspectRatio = 2.16, alt, thumb, radius = 20, children }: PhotoHeroProps) {
  const [failed, setFailed] = useState(false);
  const full = mediaUrl(uri);
  const small = thumb && !failed ? mediaThumbUrl(uri) : undefined;
  const src = small ?? full;
  return (
    <View style={{ width: "100%", aspectRatio, borderRadius: radius, overflow: "hidden", backgroundColor: "#1d1a33" }}>
      <Image
        source={src ?? fallbackArt(fallbackId)}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityLabel={alt}
        transition={150}
        onError={small && small !== full ? () => setFailed(true) : undefined}
      />
      {label ? <PhotoLabel text={label} /> : null}
      {children}
    </View>
  );
}

/** Dark glass pill on a photo ("Petition · Education"). */
export function PhotoLabel({ text }: { text: string }) {
  const { spacing, radius } = useTheme();
  return (
    <View
      style={{
        position: "absolute",
        top: spacing.sm + 2,
        left: spacing.sm + 2,
        maxWidth: "85%",
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
        borderRadius: radius.pill,
        backgroundColor: "rgba(28,24,44,0.78)",
      }}
    >
      <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: "#ffffff" }}>{text}</AppText>
    </View>
  );
}

/* ── "+ Add a photo": dashed glass box; the photo with Change / Remove once chosen ── */
export function PhotoPick({ value, onChange, label, aspect = [16, 9], height = 90 }: { value: string | null; onChange: (url: string | null) => void; label?: string; aspect?: [number, number]; height?: DimensionValue }) {
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const src = mediaUrl(value);
  const dark = scheme === "dark";
  const name = label ?? t("mobile.causes.photo", "photo");

  const choose = async () => {
    try {
      setBusy(true);
      const img = await pickImage(aspect);
      if (!img) return;
      onChange(await uploadImage(img, {}));
    } catch (e) {
      toast(e instanceof Error ? e.message : errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  if (src) {
    return (
      <View style={{ width: "100%", aspectRatio: aspect[0] / aspect[1], maxHeight: 240, borderRadius: radius.card, overflow: "hidden" }}>
        <Image source={src} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityLabel={name} />
        <View style={{ position: "absolute", top: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.xs }}>
          {[
            { key: "change", text: busy ? t("mobile.causes.uploading", "Uploading…") : t("mobile.causes.change", "Change"), onPress: () => void choose(), a11y: t("mobile.causes.changePhotoA11y", "Change the {name}", { name }) },
            { key: "remove", text: t("mobile.causes.remove", "Remove"), onPress: () => onChange(null), a11y: t("mobile.causes.removePhotoA11y", "Remove the {name}", { name }) },
          ].map((b) => (
            <Pressable
              key={b.key}
              onPress={b.onPress}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={b.a11y}
              hitSlop={6}
              style={{ minHeight: 32, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}
            >
              <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", color: "#ffffff" }}>{b.text}</AppText>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => void choose()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.causes.addPhotoA11y", "Add a {name}", { name })}
      style={({ pressed }) => ({
        height,
        minHeight: 80,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.card,
        borderWidth: 1.5,
        borderStyle: "dashed",
        borderColor: dark ? "rgba(255,255,255,0.16)" : "#d9d2ec",
        backgroundColor: dark ? "rgba(255,255,255,0.04)" : colors.surface,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <AppText tone="muted" style={{ fontSize: 15, lineHeight: 20 }}>
        {busy ? t("mobile.causes.uploading", "Uploading…") : t("mobile.causes.addPhoto", "+ Add a photo")}
      </AppText>
    </Pressable>
  );
}

/* ── Card with a line of text and a switch ── */
export function SwitchCard({ label, hint, value, onValueChange, disabled }: { label: string; hint?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2, minHeight: 56 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20 }}>{label}</AppText>
        {hint ? (
          <AppText variant="caption" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <Toggle value={value} onValueChange={onValueChange} accessibilityLabel={label} disabled={disabled} />
    </View>
  );
}

/* ── Small gold UPPERCASE label ("HEALTH", "AVAILABLE TO WITHDRAW") ── */
export function GoldLabel({ children, color }: { children: string; color?: string }) {
  const { gold, typography } = useTheme();
  return <AppText style={[typography.group, { fontSize: 11.5, color: color ?? gold, textTransform: "uppercase" }]}>{children}</AppText>;
}

/* ── Horizontal chip row that bleeds to the screen edges ── */
export function ChipRow({ children, accessibilityLabel }: { children: ReactNode; accessibilityLabel?: string }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel}
      style={{ marginHorizontal: -gutter, flexGrow: 0 }}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: gutter, alignItems: "center" }}
    >
      {children}
    </ScrollView>
  );
}

/* ── "7,842 signed · Goal 10,000" card: big serif gold number, muted words, gold bar, a line under ── */
export function BigStatCard({
  value,
  label,
  progress,
  inner,
  legend,
  footer,
  accessibilityLabel,
}: {
  value: string;
  label?: string;
  progress?: number | null;
  /** A second fill inside the bar (see ProgressBar). */
  inner?: { value: number; color: string } | null;
  /** Shown under the bar, e.g. what the colours mean. */
  legend?: ReactNode;
  footer?: string | null;
  accessibilityLabel?: string;
}) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={{ ...card, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: spacing.md }}>
        <AppText style={{ fontFamily: fonts.display, fontWeight: "700", fontSize: 36, lineHeight: 42, color: gold, fontVariant: ["tabular-nums"] }}>{value}</AppText>
        {label ? (
          <AppText tone="muted" style={{ fontSize: 15, lineHeight: 20, flexShrink: 1 }}>
            {label}
          </AppText>
        ) : null}
      </View>
      {progress !== undefined && progress !== null ? <ProgressBar value={progress} height={7} inner={inner} /> : null}
      {legend ?? null}
      {footer ? (
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19, marginTop: progress != null ? -spacing.xxs : 0 }}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

/* ── Row inside a card: violet tile + gold icon, title, sub-line, trailing ── */
export function TileRow({ icon, title, sub, trailing, onPress, accessibilityLabel, divider }: { icon: IconName; title: string; sub?: string | null; trailing?: ReactNode; onPress?: () => void; accessibilityLabel?: string; divider?: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const body = (
    <>
      <IconTile icon={icon} size={46} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "600" }}>{title}</AppText>
        {sub ? (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
            {sub}
          </AppText>
        ) : null}
      </View>
      {trailing ?? (onPress ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null)}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: divider ? 1 : 0,
    borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
  };
  if (!onPress) return <View style={style} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? [title, sub].filter(Boolean).join(". ")} style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}

/* ── Result state (thank you / cancelled / sent): big mark, serif title, line, buttons ── */
export interface ResultStateProps {
  icon: IconName;
  /** "gold" = gold disc with a dark icon (thank you); "tile" = violet rounded square, gold icon. */
  mark?: "gold" | "tile";
  title: string;
  /** Gold end of the title ("Maya!"). */
  accent?: string;
  message?: string;
  children?: ReactNode;
}

export function ResultState({ icon, mark = "tile", title, accent, message, children }: ResultStateProps) {
  const { colors, spacing, gradients, gold, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const bottom = useBottomSpace();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 110, paddingBottom: bottom + spacing.xl, paddingHorizontal: gutter }}>
      <View style={{ alignItems: "center", gap: spacing.md }}>
        {mark === "gold" ? (
          <LinearGradient colors={[gradients.gold[0], gradients.gold[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 100, height: 100, borderRadius: 50, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={42} color={colors.onAccent} />
          </LinearGradient>
        ) : (
          <IconTile icon={icon} size={90} />
        )}
        <AppText style={[typography.title, { fontSize: 32, lineHeight: 38, marginTop: spacing.sm }]} align="center" accessibilityRole="header">
          {title}
          {accent ? <AppText style={[typography.title, { fontSize: 32, lineHeight: 38, color: gold }]}>{` ${accent}`}</AppText> : null}
        </AppText>
        {message ? (
          <AppText tone="muted" align="center" style={{ fontSize: 15, lineHeight: 19, maxWidth: 300 }}>
            {message}
          </AppText>
        ) : null}
      </View>
      {children ? <View style={{ gap: spacing.md, marginTop: spacing.xl }}>{children}</View> : null}
    </ScrollView>
  );
}
