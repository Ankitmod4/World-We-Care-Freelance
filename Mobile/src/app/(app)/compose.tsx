import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useCountries } from "@/features/auth";
import { POST_MAX_CHARS, POST_MAX_IMAGES, useCompose } from "@/features/feed";
import { useMe, useMySettings } from "@/features/profile";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, GlassSurface, Icon, IconButton, LoadingView, Screen, Toggle } from "@/ui";

/**
 * Compose a post (web composer.tsx, expanded): "Posting as X · to Country",
 * the text box with B/I/S, a 5000-character counter, photos (up to 6) OR
 * one video, and the anonymous switch.
 *
 * Waits for settings so the anonymous switch starts at the member's default.
 */
export default function ComposeScreen() {
  const settings = useMySettings();
  if (settings.isPending) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  return (
    <ComposeForm
      anonymousByDefault={settings.data?.anonymousByDefault ?? false}
      countryId={settings.data?.countryId ?? null}
    />
  );
}

type Mark = "**" | "*" | "~~";

function ComposeForm({ anonymousByDefault, countryId }: { anonymousByDefault: boolean; countryId: string | null }) {
  const { colors, glass, radius, spacing, typography } = useTheme();
  const me = useMe();
  const countries = useCountries();
  const c = useCompose({ anonymousByDefault, countryId });
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [sel, setSel] = useState({ start: 0, end: 0 });
  /** Set for one render after a B/I/S tap, to place the cursor; cleared on the next selection change. */
  const [forcedSel, setForcedSel] = useState<{ start: number; end: number } | undefined>(undefined);

  const country = countries.data?.find((x) => x.id === countryId);
  const remaining = POST_MAX_CHARS - c.body.length;
  const name = me?.displayName ?? "you";

  /** Wrap the selection in a marker, or insert an empty pair at the cursor. */
  const applyMark = (mark: Mark) => {
    const { start, end } = sel;
    const before = c.body.slice(0, start);
    const middle = c.body.slice(start, end);
    const after = c.body.slice(end);
    c.setBody(`${before}${mark}${middle}${mark}${after}`);
    const cursor = start + mark.length + middle.length + (middle ? mark.length : 0);
    setForcedSel({ start: cursor, end: cursor });
    input.current?.focus();
  };

  const submit = () =>
    c.post.mutate(undefined, {
      onSuccess: () => router.back(),
    });

  return (
    <Screen edges={["top", "bottom"]} wash="brand">
      {/* Top bar */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }}>
        <Button title="Cancel" variant="ghost" size="sm" onPress={() => router.back()} />
        <AppText variant="subheading" align="center" style={{ flex: 1 }}>
          New post
        </AppText>
        <Button title="Post" size="sm" disabled={!c.canPost} loading={c.post.isPending} onPress={submit} style={{ minWidth: 72 }} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        {/* Who and where */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar name={name} uri={me?.avatarUrl} anonymous={c.anonymous} size={40} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{c.anonymous ? "Posting anonymously" : `Posting as ${name}`}</AppText>
            <AppText variant="caption" tone="muted">
              {c.anonymous
                ? "Readers see “Anonymous member”. Moderators can still see who wrote it."
                : country
                  ? `to ${country.emojiFlag ?? ""} ${country.name}`.replace("  ", " ")
                  : "to everyone"}
            </AppText>
          </View>
        </View>

        {/* Text box + formatting toolbar (web: one radius-12 box, toolbar on a muted strip) */}
        <GlassSurface variant="strong" padding={0}>
          <View
            style={{
              flexDirection: "row",
              gap: 2,
              paddingHorizontal: spacing.xs,
              borderBottomWidth: 1,
              borderColor: glass.divider,
            }}
          >
            <IconButton icon="bold" label="Bold" size={18} onPress={() => applyMark("**")} />
            <IconButton icon="italic" label="Italic" size={18} onPress={() => applyMark("*")} />
            <IconButton icon="strike" label="Strikethrough" size={18} onPress={() => applyMark("~~")} />
          </View>
          <TextInput
            ref={input}
            value={c.body}
            onChangeText={c.setBody}
            selection={forcedSel}
            onSelectionChange={(e) => {
              setSel(e.nativeEvent.selection);
              setForcedSel(undefined);
            }}
            placeholder="What's on your mind? Take your time."
            placeholderTextColor={colors.textSubtle}
            multiline
            autoFocus
            accessibilityLabel="Post text"
            style={[
              typography.body,
              { minHeight: 180, padding: spacing.lg, color: colors.text, textAlignVertical: "top" },
            ]}
          />
          <AppText
            numeric
            variant="caption"
            align="right"
            style={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.sm,
              color: remaining < 0 ? colors.danger : remaining < 100 ? colors.warning : colors.textSubtle,
            }}
          >
            {remaining < 500 ? `${remaining} left` : `${c.body.length} / ${POST_MAX_CHARS}`}
          </AppText>
        </GlassSurface>

        {/* Photos */}
        {c.images.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {c.images.map((img) => (
              <View key={img.uri} style={{ width: "31.8%", height: 112, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
                <Image source={img.url ? mediaUrl(img.url) : img.uri} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                {!img.url && !img.failed ? (
                  <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.35)" }}>
                    <ActivityIndicator color="#fff" />
                  </View>
                ) : null}
                {img.failed ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Upload failed. Tap to retry."
                    onPress={() => void c.retryImage(img)}
                    style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(196,52,47,0.55)" }}
                  >
                    <Icon name="refresh" size={22} color="#fff" />
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                  onPress={() => c.removeImage(img.uri)}
                  hitSlop={8}
                  style={{ position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" }}
                >
                  <Icon name="close" size={13} color="#fff" strokeWidth={2.2} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* Video */}
        {c.video ? (
          <GlassSurface contentStyle={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={{ width: 64, height: 64, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.scrimStrong, alignItems: "center", justifyContent: "center" }}>
              {c.video.posterUrl ? (
                <Image source={mediaUrl(c.video.posterUrl)} style={{ width: "100%", height: "100%" }} contentFit="cover" />
              ) : (
                <Icon name="video" size={24} color="#fff" />
              )}
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <AppText variant="label">
                {c.video.phase === "uploading"
                  ? `Uploading… ${c.video.percent}%`
                  : c.video.phase === "processing"
                    ? `Preparing video… ${c.video.percent}%`
                    : c.video.phase === "ready"
                      ? "Video ready"
                      : "Video failed"}
              </AppText>
              {c.video.phase === "failed" ? (
                <AppText variant="caption" tone="danger">
                  {c.video.error}
                </AppText>
              ) : (
                <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surfaceHover, overflow: "hidden" }}>
                  <View
                    style={{
                      height: 5,
                      width: `${c.video.phase === "ready" ? 100 : c.video.percent}%`,
                      backgroundColor: c.video.phase === "ready" ? colors.success : colors.brand,
                    }}
                  />
                </View>
              )}
            </View>
            <IconButton icon="close" label="Remove video" onPress={c.removeVideo} />
          </GlassSurface>
        ) : null}

        {/* Attach + anonymous */}
        <GlassSurface contentStyle={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              title={c.images.length ? `Photos ${c.images.length}/${POST_MAX_IMAGES}` : "Photo"}
              variant="secondary"
              size="md"
              icon={<Icon name="image" size={18} color={colors.text} />}
              disabled={!!c.video || c.images.length >= POST_MAX_IMAGES}
              onPress={() => void c.pickImages()}
              style={{ flex: 1 }}
            />
            <Button
              title="Video"
              variant="secondary"
              size="md"
              icon={<Icon name="video" size={18} color={colors.text} />}
              disabled={c.images.length > 0 || !!c.video}
              onPress={() => void c.pickVideo()}
              style={{ flex: 1 }}
            />
          </View>
          <AppText variant="caption" tone="subtle">
            Add up to {POST_MAX_IMAGES} photos, or one video. Not both.
          </AppText>
          <View style={{ height: 1, backgroundColor: glass.divider, marginVertical: spacing.xs }} />
          <Toggle
            label="Post anonymously"
            hint="Your name and photo are hidden from other members."
            value={c.anonymous}
            onChange={c.setAnonymous}
          />
        </GlassSurface>
      </ScrollView>
    </Screen>
  );
}
