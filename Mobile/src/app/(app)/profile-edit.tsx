import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { MAX_NAME, makeProfileSchema, type ProfileForm } from "@/features/auth";
import { pickImage, uploadImage } from "@/features/media";
import { useMe, useUpdateProfile } from "@/features/profile";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Avatar, Button, Card, GradientButton, Icon, Page, StickyBar, TextField, toast } from "@/ui";

export default function EditProfileScreen() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const a = useArea("profile");
  const t = useT();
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

  const status = firstError ?? (!changed ? t("mobile.profile.noChanges", "No changes yet") : t("mobile.profile.readyToSave", "Ready to save"));
  const statusTone = firstError ? "danger" : changed ? "success" : "muted";
  const cover = mediaUrl(coverUrl);

  return (
    <Page
      area="profile"
      title={t("mobile.profile.editTitle", "Edit profile")}
      subtitle={t("mobile.profile.editSubtitle", "This is how other members see you.")}
      onBack={() => void leave()}
      back
      footer={
        <StickyBar status={status} statusTone={statusTone}>
          <GradientButton
            title={t("mobile.profile.save", "Save profile")}
            loadingTitle={t("mobile.profile.saving", "Saving…")}
            loading={update.isPending}
            disabled={!changed || !!firstError || uploading !== null}
            gradient={[a.strong, a.deep]}
            onPress={() => void save()}
          />
        </StickyBar>
      }
    >
      {/* Cover + avatar (Design.md §10 media) */}
      <View>
        <Pressable
          onPress={() => void choose("cover")}
          accessibilityRole="button"
          accessibilityLabel={cover ? t("mobile.profile.changeCover", "Change cover photo") : t("mobile.profile.addCover", "Add a cover photo")}
          style={{
            aspectRatio: cover ? 16 / 7 : undefined,
            minHeight: 140,
            padding: cover ? 0 : spacing.lg,
            borderRadius: radius.xl,
            overflow: "hidden",
            borderWidth: cover ? 0 : 1.5,
            borderStyle: "dashed",
            borderColor: alpha(a.color, "66"),
            backgroundColor: tinted(a.color, "0F"),
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.sm,
          }}
        >
          {cover ? (
            <Image source={cover} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
          ) : (
            <>
              <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(a.color, "26") }}>
                <Icon name="add-photo-alternate" size={22} color={a.text} />
              </View>
              <AppText variant="label">{uploading === "cover" ? t("mobile.profile.uploading", "Uploading…") : t("mobile.profile.addCover", "Add a cover photo")}</AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.profile.coverHint", "Optional — otherwise you get a colourful card.")}
              </AppText>
            </>
          )}
          {cover ? (
            <View style={{ position: "absolute", right: spacing.sm, top: spacing.sm, flexDirection: "row", gap: spacing.xs }}>
              <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}>
                <AppText variant="caption" style={{ color: colors.onHero, fontWeight: "700" }}>
                  {uploading === "cover" ? t("mobile.profile.uploading", "Uploading…") : t("mobile.profile.change", "Change")}
                </AppText>
              </View>
            </View>
          ) : null}
        </Pressable>
        {cover ? (
          <Button title={t("mobile.profile.removeCover", "Remove cover")} variant="ghost" size="sm" color={colors.danger} onPress={() => setCoverUrl(null)} style={{ alignSelf: "flex-end" }} />
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: cover ? 0 : spacing.md }}>
          <Pressable
            onPress={() => void choose("avatar")}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.profile.changePhoto", "Change profile photo")}
            style={{ borderRadius: 48, borderWidth: 3, borderColor: colors.surface }}
          >
            <Avatar uri={avatarUrl} name={values.displayName || me.displayName} size={88} color={a.color} />
            <View
              style={{
                position: "absolute",
                right: 0,
                bottom: 0,
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: a.strong,
                borderWidth: 2,
                borderColor: colors.surface,
              }}
            >
              <Icon name="photo-camera" size={16} color={colors.onHero} />
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="label">{uploading === "avatar" ? t("mobile.profile.uploadingPhoto", "Uploading photo…") : t("mobile.profile.photo", "Profile photo")}</AppText>
            {avatarUrl ? (
              <Button title={t("mobile.profile.removePhoto", "Remove photo")} variant="ghost" size="sm" color={colors.danger} onPress={() => setAvatarUrl(null)} style={{ alignSelf: "flex-start" }} />
            ) : (
              <AppText variant="caption" tone="muted">
                {t("mobile.profile.photoHint", "Tap to add one. Without it we show your initials.")}
              </AppText>
            )}
          </View>
        </View>
      </View>

      <Card padding={spacing.lg}>
        <Controller
          control={control}
          name="displayName"
          render={({ field }) => (
            <TextField
              label={t("mobile.profile.displayName", "Display name")}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.displayName?.message}
              hint={`${field.value.trim().length}/${MAX_NAME}`}
              maxLength={MAX_NAME}
              leading={<Icon name="person-outline" size={20} />}
              autoComplete="name"
            />
          )}
        />
        <Controller
          control={control}
          name="bio"
          render={({ field }) => (
            <TextField
              label={t("mobile.profile.bio", "Bio")}
              placeholder={t("mobile.profile.bioPlaceholder", "A line or two about you (optional)")}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.bio?.message}
              hint={`${field.value.length}/600`}
              maxLength={600}
              multiline
              style={{ minHeight: 96, textAlignVertical: "top", paddingVertical: spacing.md }}
            />
          )}
        />
        <Controller
          control={control}
          name="location"
          render={({ field }) => (
            <TextField
              label={t("mobile.profile.location", "Location")}
              placeholder={t("mobile.profile.locationPlaceholder", "City or region (optional)")}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.location?.message}
              maxLength={100}
              leading={<Icon name="place" size={20} />}
            />
          )}
        />
      </Card>
    </Page>
  );
}
