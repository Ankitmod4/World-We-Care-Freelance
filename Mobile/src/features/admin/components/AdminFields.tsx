/**
 * Form fields shared by the admin editors: image upload, gallery, opening hours.
 * Images go to POST /api/admin/upload (multipart: file + category), or to the
 * member endpoint POST /api/user/upload when no category is given.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { pickImage, uploadImage } from "@/features/media";
import { errorMessage } from "@/lib/api";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, useTheme } from "@/theme";
import { AppText, Button, Checkbox, Icon, TextField, toast } from "@/ui";
import type { AdminContent } from "@/types/api-types";

/** With a category it's an admin upload; without one it goes to the member endpoint. */
async function pickAndUpload(category: string | undefined, aspect: [number, number]): Promise<string | null> {
  const img = await pickImage(aspect);
  if (!img) return null;
  return uploadImage(img, category ? { admin: { category } } : {});
}

export interface ImageFieldProps {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  /** Admin upload folder, e.g. "articles", "events", "places". Omit for a member upload. */
  category?: string;
  color: string;
  aspect?: [number, number];
  hint?: string;
}

/** Large dashed "Add a cover photo" box; Change / Remove pills once set (Design.md §10 media). */
export function ImageField({ label, value, onChange, category, color, aspect = [16, 9], hint }: ImageFieldProps) {
  const { colors, spacing, radius } = useTheme();
  const [busy, setBusy] = useState(false);
  const src = mediaUrl(value);

  const choose = async () => {
    try {
      setBusy(true);
      const url = await pickAndUpload(category, aspect);
      if (url) onChange(url);
    } catch (e) {
      toast(e instanceof Error ? e.message : errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      <AppText variant="label">{label}</AppText>
      <Pressable
        onPress={() => void choose()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={src ? `Change ${label}` : `Add ${label}`}
        style={{
          aspectRatio: aspect[0] / aspect[1],
          maxHeight: 260,
          borderRadius: radius.lg,
          overflow: "hidden",
          borderWidth: src ? 0 : 1.5,
          borderStyle: "dashed",
          borderColor: alpha(color, "66"),
          backgroundColor: alpha(color, "0F"),
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.xs,
        }}
      >
        {src ? (
          <Image source={src} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
        ) : (
          <>
            <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "26") }}>
              <Icon name="add-photo-alternate" size={22} color={color} />
            </View>
            <AppText variant="label">{busy ? "Uploading…" : `Add ${label.toLowerCase()}`}</AppText>
            {hint ? (
              <AppText variant="caption" tone="muted" align="center">
                {hint}
              </AppText>
            ) : null}
          </>
        )}
        {src ? (
          <View style={{ position: "absolute", top: spacing.sm, right: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}>
            <AppText variant="caption" style={{ color: colors.onHero, fontWeight: "700" }}>
              {busy ? "Uploading…" : "Change"}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      {src ? <Button title="Remove" icon="delete-outline" variant="ghost" size="sm" color={colors.danger} onPress={() => onChange(null)} style={{ alignSelf: "flex-end" }} /> : null}
    </View>
  );
}

export interface GalleryImage {
  url: string;
  alt?: string | null;
}

/** Up to `max` extra photos with alt text. */
export function GalleryField({ value, onChange, category, color, max = 10 }: { value: GalleryImage[]; onChange: (v: GalleryImage[]) => void; category?: string; color: string; max?: number }) {
  const { colors, spacing, radius } = useTheme();
  const [busy, setBusy] = useState(false);

  const add = async () => {
    try {
      setBusy(true);
      const url = await pickAndUpload(category, [4, 3]);
      if (url) onChange([...value, { url, alt: "" }]);
    } catch (e) {
      toast(e instanceof Error ? e.message : errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label">
        Gallery ({value.length}/{max})
      </AppText>
      {value.map((p, i) => (
        <View key={`${p.url}-${i}`} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
          <Image source={mediaUrl(p.url)} style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <TextField
              label={`Photo ${i + 1} description`}
              placeholder="Describe the photo (alt text)"
              value={p.alt ?? ""}
              onChangeText={(t) => onChange(value.map((x, j) => (j === i ? { ...x, alt: t } : x)))}
            />
          </View>
          <Pressable onPress={() => onChange(value.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} hitSlop={spacing.md}>
            <Icon name="close" size={20} color={colors.danger} />
          </Pressable>
        </View>
      ))}
      {value.length < max ? <Button title={busy ? "Uploading…" : "Add photo"} icon="add-photo-alternate" variant="tonal" size="sm" color={color} disabled={busy} onPress={() => void add()} style={{ alignSelf: "flex-start" }} /> : null}
    </View>
  );
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 7 rows (day 0 = Sunday): open/close times "HH:mm" or closed. */
export function HoursField({ value, onChange, color }: { value: AdminContent.AdminPlaceHour[]; onChange: (v: AdminContent.AdminPlaceHour[]) => void; color: string }) {
  const { spacing } = useTheme();
  const row = (day: number) => value.find((h) => h.day === day);
  const set = (day: number, patch: Partial<AdminContent.AdminPlaceHour>) => {
    const others = value.filter((h) => h.day !== day);
    const cur = row(day) ?? { day };
    onChange([...others, { ...cur, ...patch, day }].sort((a, b) => a.day - b.day));
  };
  const clear = (day: number) => onChange(value.filter((h) => h.day !== day));

  return (
    <View style={{ gap: spacing.sm }}>
      {DAYS.map((name, day) => {
        const h = row(day);
        const bad = (t?: string) => !!t && !TIME_RE.test(t);
        return (
          <View key={name} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <AppText variant="label" style={{ flex: 1 }}>
                {name}
              </AppText>
              {h ? (
                <Button title="Clear" variant="ghost" size="sm" color={color} onPress={() => clear(day)} />
              ) : (
                <Button title="Add hours" variant="tonal" size="sm" color={color} onPress={() => set(day, { opens: "09:00", closes: "17:00" })} />
              )}
            </View>
            {h ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}>
                  <TextField label="Opens" placeholder="09:00" value={h.opens ?? ""} onChangeText={(t) => set(day, { opens: t })} error={bad(h.opens) ? "Use HH:mm" : undefined} editable={!h.closed} maxLength={5} />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField label="Closes" placeholder="17:00" value={h.closes ?? ""} onChangeText={(t) => set(day, { closes: t })} error={bad(h.closes) ? "Use HH:mm" : undefined} editable={!h.closed} maxLength={5} />
                </View>
              </View>
            ) : null}
            {h ? <Checkbox checked={!!h.closed} onChange={(c) => set(day, { closed: c })} label="Closed all day" /> : null}
          </View>
        );
      })}
    </View>
  );
}
