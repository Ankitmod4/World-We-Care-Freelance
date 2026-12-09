import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { MAX_NAME, makeProfileSchema, type ProfileForm } from "@/features/auth";
import { pickImage, uploadImage } from "@/features/media";
import { SettingsCard, SettingsRow, useMe, useUpdateProfile } from "@/features/profile";
import { useSavePreferences, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { chooseAction, confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, GroupHeading, Icon, Page, TextField, Toggle, toast } from "@/ui";

export default function EditProfileScreen() {
  const { colors, spacing, radius, gold } = useTheme();
  const t = useT();
  const settings = useSettings();
  const savePrefs = useSavePreferences();
  const schema = useMemo(() => makeProfileSchema(t), [t]);
  const me = useMe();
  const update = useUpdateProfile();
  // Media is uploaded as soon as it's picked; the profile only changes on Save.
  const [avatarUrl, setAvatarUrl] = useState<string | null>(me?.avatarUrl ?? null);
  const [coverUrl, setCoverUrl] = useState<string | null>(me?.coverUrl ?? null);
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);

  // Loaded once into local state, so a background refresh never overwrites typing (Design.md §10).
  const { control, handleSubmit, formState, watch } = useForm<ProfileForm>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: { displayName: me?.displayName ?? "", bio: me?.bio ?? "", location: me?.location ?? "" },
  });

  if (!me) return null;

  const values = watch();
  const mediaChanged = avatarUrl !== me.avatarUrl || coverUrl !== me.coverUrl;
  const changed = formState.isDirty || mediaChanged;
  const firstError = formState.errors.displayName?.message ?? formState.errors.bio?.message ?? formState.errors.location?.message;

  const choose = async (kind: "avatar" | "cover") => {
    try {
      const img = await pickImage(kind === "avatar" ? [1, 1] : [3, 1]);
      if (!img) return;
      setUploading(kind);
      const url = await uploadImage(img);
      if (kind === "avatar") setAvatarUrl(url);
      else setCoverUrl(url);
    } catch (e) {
      toast(e instanceof Error ? e.message : errorMessage(e), "error");
    } finally {
      setUploading(null);
    }
  };

  const save = handleSubmit((form) =>
    update.mutate(
      {
        displayName: form.displayName.trim(),
        bio: form.bio.trim() || null,
        location: form.location.trim() || null,
        avatarUrl,
        coverUrl,
      },
      {
        onSuccess: () => {
          toast(t("mobile.profile.saved", "Profile saved"), "success");
          router.back();
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    ),
  );

  const leave = async () => {
    if (changed && !(await confirmAction({ title: t("mobile.profile.discardTitle", "Discard your changes?"), confirmText: t("mobile.profile.discard", "Discard"), destructive: true }))) return;
    router.back();
  };

  const status = firstError ?? (uploading ? (uploading === "avatar" ? t("mobile.profile.uploadingPhoto", "Uploading photo…") : t("mobile.profile.uploading", "Uploading…")) : null);
  const cover = mediaUrl(coverUrl);

  const photoMenu = async () => {
    if (!avatarUrl) return void choose("avatar");
    const pick = await chooseAction({
      title: t("mobile.profile.photo", "Profile photo"),
      choices: [
        { value: "new", label: t("mobile.profile.newPhoto", "Choose a new photo") },
        { value: "remove", label: t("mobile.profile.removePhoto", "Remove photo") },
      ],
    });
    if (pick === "new") void choose("avatar");
    if (pick === "remove") setAvatarUrl(null);
  };

  const toggleAnonymous = (on: boolean) =>
    savePrefs.mutate(
      { anonymousByDefault: on },
      { onSuccess: () => toast(t("mobile.settings.preferencesSaved", "Preferences saved"), "success"), onError: (e) => toast(errorMessage(e), "error") },
    );

  return (
    <Page area="profile" title={t("mobile.profile.editTitle", "Edit profile")} onBack={() => void leave()} back close>
      <View style={{ gap: spacing.md, marginTop: -spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
          <Pressable
            onPress={() => void photoMenu()}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.profile.changePhoto", "Change profile photo")}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
          >
            <Avatar uri={avatarUrl} name={values.displayName || me.displayName} size={80} />
            <View
              style={{
                position: "absolute",
                right: -2,
                bottom: -2,
                width: 28,
                height: 28,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.accent,
                borderWidth: 2,
                borderColor: colors.ground,
              }}
            >
              <Icon name="photo-camera" size={14} color={colors.onAccent} />
            </View>
          </Pressable>
          {cover ? (
            <View style={{ flex: 1, height: 64, borderRadius: radius.lg, overflow: "hidden" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Image source={cover} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: spacing.lg, rowGap: spacing.xs }}>
          <Pressable onPress={() => void choose("cover")} accessibilityRole="button" hitSlop={spacing.sm}>
            <AppText style={{ color: gold, fontSize: 14.5, lineHeight: 20 }}>
              {uploading === "cover" ? t("mobile.profile.uploading", "Uploading…") : cover ? t("mobile.profile.changeCoverShort", "Change cover") : t("mobile.profile.addCoverShort", "Add a cover")}
            </AppText>
          </Pressable>
          {cover ? (
            <Pressable onPress={() => setCoverUrl(null)} accessibilityRole="button" hitSlop={spacing.sm}>
              <AppText tone="muted" style={{ fontSize: 14.5, lineHeight: 20 }}>
                {t("mobile.profile.removeCover", "Remove cover")}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <TextField
            label={t("mobile.profile.name", "Name")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.displayName?.message}
            maxLength={MAX_NAME}
            autoComplete="name"
          />
        )}
      />
      <Controller
        control={control}
        name="bio"
        render={({ field }) => (
          <TextField
            label={t("mobile.profile.bioCount", "Bio {count} / {max}", { count: t.number(field.value.length), max: t.number(600) })}
            placeholder={t("mobile.profile.bioPlaceholder", "A line or two about you (optional)")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.bio?.message}
            maxLength={600}
            multiline
            style={{ minHeight: 44, textAlignVertical: "top" }}
          />
        )}
      />
      <Controller
        control={control}
        name="location"
        render={({ field }) => (
          <TextField
            label={t("mobile.profile.whereYouAre", "Where you are")}
            placeholder={t("mobile.profile.locationPlaceholder", "City or region (optional)")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.location?.message}
            maxLength={100}
            leading={<Icon name="place" size={20} color={colors.textMuted} />}
          />
        )}
      />

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.profile.privacy", "Privacy")} />
        <SettingsCard>
          <SettingsRow
            title={t("mobile.profile.postAnonymously", "Post anonymously by default")}
            trailing={
              <Toggle
                value={settings.data?.settings.anonymousByDefault ?? false}
                onValueChange={toggleAnonymous}
                disabled={!settings.data || savePrefs.isPending}
                accessibilityLabel={t("mobile.profile.postAnonymously", "Post anonymously by default")}
              />
            }
          />
          <SettingsRow title={t("mobile.profile.streakVisibility", "Who sees my streaks")} value={t("mobile.profile.perStreak", "Per streak")} chevron onPress={() => router.push("/progress")} />
          <SettingsRow title={t("mobile.settings.blocked", "Blocked members")} onPress={() => router.push("/settings/blocked")} last />
        </SettingsCard>
      </View>

      <Button
        title={t("mobile.profile.saveShort", "Save")}
        loadingTitle={t("mobile.profile.saving", "Saving…")}
        loading={update.isPending}
        disabled={!changed || !!firstError || uploading !== null}
        onPress={() => void save()}
      />
      {status ? (
        <AppText align="center" style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: firstError ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
          {status}
        </AppText>
      ) : null}
    </Page>
  );
}
