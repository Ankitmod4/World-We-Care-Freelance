/**
 * Room composer: auto-growing input (≤ 2000 chars, counter near the limit),
 * up to 4 photos (uploaded first via POST /api/user/upload), reply chip,
 * "post anonymously" switch when the room allows it, @mention suggestions
 * from the roster and a slow-mode countdown. The share button drops up to 3
 * petitions or campaigns (a group's missions first) into the message as cards.
 */
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { SendButton, useComposerLook } from "@/features/messages/components/Composer";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickImage, uploadImage } from "@/features/media";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, fonts, hitSlopFor, useTheme } from "@/theme";
import { AppText, Avatar, Emoji, Icon, toast, usePageGutter } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { CHAT_BODY_MAX, CHAT_MAX_ATTACHMENTS } from "../api";
import { displayName } from "../format";
import type { SendInput, SendResult } from "../hooks";
import { RefChip } from "./RefCard";
import { SharePickerSheet } from "./SharePickerSheet";

const MAX_REFS = 3;

interface Photo {
  key: string;
  uri: string;
  url?: string;
}

export interface ComposerProps {
  room: M.ChatRoomDetail;
  members: M.ChatMember[];
  meId: string | null;
  replyTo: M.ChatMessage | null;
  onCancelReply: () => void;
  onSend: (input: SendInput) => Promise<SendResult>;
  /** Text to drop into the input (suggested openers). Changes trigger a fill. */
  fill?: { text: string; n: number } | null;
}

const SLOW_RE = /wait (\d+)s/i;

export function Composer({ room, members, meId, replyTo, onCancelReply, onSend, fill }: ComposerProps) {
  const { colors, spacing, radius, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [mentioned, setMentioned] = useState<M.ChatMember[]>([]);
  const [refs, setRefs] = useState<M.ChatRef[]>([]);
  const [sharing, setSharing] = useState(false);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (fill) setText(fill.text);
  }, [fill]);

  // Slow-mode countdown tick.
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  const wait = Math.max(0, Math.ceil((until - now) / 1000));

  const slow = room.slowModeSeconds > 0 && !room.isModerator;
  const trimmed = text.trim();
  const over = trimmed.length > CHAT_BODY_MAX;
  const uploading = photos.some((p) => !p.url);
  const ready = (trimmed.length > 0 || photos.some((p) => p.url) || refs.length > 0) && !over && !uploading && wait === 0;
  const look = useComposerLook(over);

  // "@ali" at the end of the text → roster suggestions.
  const mentionQuery = /(?:^|\s)@([^\s@]{0,30})$/.exec(text)?.[1];
  const suggestions = useMemo(() => {
    if (mentionQuery === undefined) return [];
    const q = mentionQuery.toLowerCase();
    return members.filter((m) => m.userId !== meId && m.userName.toLowerCase().includes(q)).slice(0, 6);
  }, [mentionQuery, members, meId]);

  const pickMention = (m: M.ChatMember) => {
    setText((s) => s.replace(/@([^\s@]{0,30})$/, `@${m.userName} `));
    setMentioned((list) => (list.some((x) => x.userId === m.userId) ? list : [...list, m]));
  };

  const addPhoto = async () => {
    if (photos.length >= CHAT_MAX_ATTACHMENTS) return toast(t("mobile.chat.photoLimit", "Up to {max} photos per message.", { max: t.number(CHAT_MAX_ATTACHMENTS) }), "info");
    const picked = await pickImage([4, 3]);
    if (!picked) return;
    const key = `${Date.now()}`;
    setPhotos((p) => [...p, { key, uri: picked.uri }]);
    try {
      const url = await uploadImage(picked);
      setPhotos((p) => p.map((x) => (x.key === key ? { ...x, url } : x)));
    } catch (e) {
      setPhotos((p) => p.filter((x) => x.key !== key));
      toast(!isApiError(e) && e instanceof Error ? e.message : errorMessage(e), "error");
    }
  };

  const submit = () => {
    if (!ready) return;
    const input: SendInput = {
      body: trimmed,
      isAnonymous: room.allowAnonymous && anon,
      replyTo: replyTo ? { id: replyTo.id, authorName: displayName(replyTo), body: replyTo.body } : null,
      attachments: photos.flatMap((p) => (p.url ? [{ url: p.url }] : [])),
      mentions: mentioned.filter((m) => trimmed.includes(`@${m.userName}`)).map((m) => m.userId),
      refs,
    };
    // Optimistic: clear right away; the timeline shows the "sending" copy.
    setText("");
    setPhotos([]);
    setMentioned([]);
    setRefs([]);
    onCancelReply();
    if (slow) setUntil(Date.now() + room.slowModeSeconds * 1000);
    setNow(Date.now());
    void onSend(input).then((r) => {
      if (r.ok) return;
      const s = r.error ? SLOW_RE.exec(r.error) : null;
      if (s?.[1]) {
        setUntil(Date.now() + Number(s[1]) * 1000);
        setNow(Date.now());
      } else if (slow) setUntil(0);
    });
  };

  const sendLabel = wait
    ? t.plural("mobile.chat.slowModeWaitA11y", wait, { one: "Slow mode, wait {count} second", other: "Slow mode, wait {count} seconds" })
    : uploading
      ? t("mobile.chat.photosUploading", "Photos are uploading")
      : t("mobile.chat.sendMessage", "Send message");

  return (
    <View style={{ paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md), paddingHorizontal: gutter, gap: spacing.sm }}>
      {suggestions.length ? (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs }}>
          {suggestions.map((m) => (
            <Pressable
              key={m.userId}
              onPress={() => pickMention(m)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.chat.mentionA11y", "Mention {name}", { name: m.userName })}
              style={{ ...look, flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.pill }}
            >
              <Avatar uri={m.userAvatar} name={m.userName} size={24} />
              <AppText variant="label" style={{ color: colors.text }}>
                @{m.userName}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {replyTo ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.sm, borderLeftWidth: 3, borderLeftColor: gold, backgroundColor: alpha(gold, "14"), borderRadius: radius.sm }}>
          <View style={{ flex: 1, paddingVertical: spacing.xs }}>
            <AppText variant="caption" style={{ fontWeight: "700", color: gold }}>
              {t("mobile.chat.replyingTo", "Replying to {name}", { name: displayName(replyTo) })}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {replyTo.body || t("mobile.chat.photoPreview", "Photo")}
            </AppText>
          </View>
          <Pressable onPress={onCancelReply} accessibilityRole="button" accessibilityLabel={t("mobile.chat.cancelReply", "Cancel reply")} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={18} />
          </Pressable>
        </View>
      ) : null}

      {photos.length ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {photos.map((p, i) => (
            <View key={p.key} style={{ width: 64, height: 64, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
              <Image source={p.url ? mediaUrl(p.url) : p.uri} style={{ width: "100%", height: "100%" }} contentFit="cover" />
              {!p.url ? (
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: colors.scrim }}>
                  <ActivityIndicator color={colors.onHero} />
                </View>
              ) : null}
              <Pressable
                onPress={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                accessibilityRole="button"
                accessibilityLabel={t("mobile.chat.removePhotoA11y", "Remove photo {n}", { n: t.number(i + 1) })}
                hitSlop={hitSlopFor(22)}
                style={{ position: "absolute", top: 2, right: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.glassOnMedia, alignItems: "center", justifyContent: "center" }}
              >
                <Icon name="close" size={14} color={colors.onHero} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {refs.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {refs.map((r) => (
            <RefChip key={`${r.kind}:${r.id}`} r={r} onRemove={() => setRefs((list) => list.filter((x) => !(x.kind === r.kind && x.id === r.id)))} />
          ))}
        </View>
      ) : null}

      <SharePickerSheet
        slug={room.slug}
        inGroup={room.tier === "GROUP"}
        visible={sharing}
        picked={refs}
        onPick={(r) => setRefs((list) => (list.length >= MAX_REFS || list.some((x) => x.kind === r.kind && x.id === r.id) ? list : [...list, r]))}
        onClose={() => setSharing(false)}
      />

      <View style={[look, { flexDirection: "row", alignItems: "flex-end", minHeight: 54, paddingLeft: spacing.xs, paddingRight: 7, paddingVertical: 7, gap: 2 }]}>
        <Pressable
          onPress={() => void addPhoto()}
          disabled={photos.length >= CHAT_MAX_ATTACHMENTS}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.chat.addPhotoA11y", "Add a photo, {count} of {max}", { count: t.number(photos.length), max: t.number(CHAT_MAX_ATTACHMENTS) })}
          accessibilityState={{ disabled: photos.length >= CHAT_MAX_ATTACHMENTS }}
          hitSlop={hitSlopFor(38)}
          style={({ pressed }) => ({ width: 38, height: 38, alignItems: "center", justifyContent: "center", opacity: photos.length >= CHAT_MAX_ATTACHMENTS ? 0.4 : pressed ? 0.6 : 1 })}
        >
          <Icon name="add-photo-alternate" size={21} color={colors.textMuted} />
        </Pressable>
        <Pressable
          onPress={() => (refs.length >= MAX_REFS ? toast(t("mobile.chat.refLimit", "Up to {max} shares per message.", { max: t.number(MAX_REFS) }), "info") : setSharing(true))}
          accessibilityRole="button"
          accessibilityLabel={room.tier === "GROUP" ? t("mobile.chat.shareA11yGroup", "Share a mission, petition or campaign") : t("mobile.chat.shareA11y", "Share a petition or campaign")}
          hitSlop={hitSlopFor(38)}
          style={({ pressed }) => ({ width: 38, height: 38, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="add-link" size={21} color={refs.length ? gold : colors.textMuted} />
        </Pressable>
        {room.allowAnonymous ? (
          <Pressable
            onPress={() => setAnon((v) => !v)}
            accessibilityRole="switch"
            accessibilityState={{ checked: anon }}
            accessibilityLabel={t("mobile.chat.postAnonymously", "Post anonymously")}
            hitSlop={hitSlopFor(38)}
            style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: anon ? alpha(gold, "26") : "transparent" }}
          >
            <Emoji size={19} color={anon ? gold : colors.textMuted}>🕶️</Emoji>
          </Pressable>
        ) : null}
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          numberOfLines={Platform.OS === "web" ? 1 : undefined}
          placeholder={
            anon
              ? t("mobile.chat.placeholderAnon", "Write anonymously…")
              : room.tier === "PUBLIC" || room.tier === "GROUP"
                ? t("mobile.chat.placeholderKind", "Write something kind...")
                : t("mobile.chat.placeholderCalm", "Share gently…")
          }
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t("mobile.chat.messageInput", "Message")}
          accessibilityHint={anon ? t("mobile.chat.postingAnonymously", "Posting anonymously") : undefined}
          style={{ flex: 1, minWidth: 0, minHeight: 38, maxHeight: 132, paddingHorizontal: spacing.xs, paddingTop: 9, paddingBottom: 9, color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20 }}
        />
        <SendButton onPress={submit} disabled={!ready} label={sendLabel}>
          {wait ? (
            <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: "#ffffff", fontVariant: ["tabular-nums"] }}>{wait}</AppText>
          ) : undefined}
        </SendButton>
      </View>

      {slow || anon || trimmed.length > CHAT_BODY_MAX - 200 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xs }}>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {[
              anon ? t("mobile.chat.anonHidden", "Your name and photo are hidden") : null,
              slow
                ? wait
                  ? t("mobile.chat.slowModeWait", "Slow mode — wait {seconds}s", { seconds: t.number(wait) })
                  : t("mobile.chat.slowModeEvery", "Slow mode: one message every {seconds}s", { seconds: t.number(room.slowModeSeconds) })
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </AppText>
          {trimmed.length > CHAT_BODY_MAX - 200 ? (
            <AppText variant="caption" style={{ color: over ? colors.danger : colors.textMuted, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
              {`${t.number(trimmed.length)}/${t.number(CHAT_BODY_MAX)}`}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
