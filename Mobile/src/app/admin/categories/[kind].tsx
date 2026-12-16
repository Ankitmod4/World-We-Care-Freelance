import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  adminKey,
  BROADCAST_RULE,
  BROADCAST_RULES,
  CATEGORY_FEATURES,
  CAVALRY_FIELDS_DEFAULT,
  CAVALRY_SECTION,
  CAVALRY_SECTION_DEFAULTS,
  CAVALRY_SECTIONS,
  categoriesAdmin,
  SAFETY_NOTICE_MAX,
  type AdminCategoryInput,
  type AdminCategoryRow,
  type CavalryCategoryFields,
  type CategoryKind,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme, type AreaName } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  Emoji,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  LoadingView,
  PageList,
  SelectField,
  StatusPill,
  TextField,
  Toggle,
} from "@/ui";

/** `count`: "{count} articles"; `inUse`: the delete warning; `empty`: the empty-state hint. */
/**
 * `nameMax` / `descMax`: the server limits. `blocksDelete`: the server refuses
 * to delete a category that is still in use (retire / hide it instead);
 * article and gratitude categories are deleted and their items un-filed.
 */
const KINDS: Record<CategoryKind, { title: Msg; count: Msg; inUse: Msg; empty: Msg; area: AreaName; emoji: string; nameMax?: number; descMax?: number; blocksDelete: boolean }> = {
  article: {
    title: msg("mobile.admin.categoriesArticleTitle", "Article categories"),
    count: msg("mobile.admin.categoriesArticleCount", "{count} articles"),
    inUse: msg("mobile.admin.categoriesArticleInUse", "{count} articles use it. They are kept but lose this category."),
    empty: msg("mobile.admin.categoriesArticleEmpty", "Create one so members can file their articles."),
    area: "journal",
    emoji: "📄",
    blocksDelete: false,
  },
  event: {
    title: msg("mobile.admin.categoriesEventTitle", "Event categories"),
    count: msg("mobile.admin.categoriesEventCount", "{count} events"),
    inUse: msg("mobile.admin.categoriesEventInUseBlocked", "{count} events use it, so it can’t be deleted. Hide it instead, or move them first."),
    empty: msg("mobile.admin.categoriesEventEmpty", "Create one so members can file their events."),
    area: "events",
    emoji: "📅",
    nameMax: 80,
    descMax: 300,
    blocksDelete: true,
  },
  gratitude: {
    title: msg("mobile.admin.categoriesGratitudeTitle", "Gratitude categories"),
    count: msg("mobile.admin.categoriesGratitudeCount", "{count} entries"),
    inUse: msg("mobile.admin.categoriesGratitudeInUse", "{count} entries use it. They are kept but lose this category."),
    empty: msg("mobile.admin.categoriesGratitudeEmpty", "Create one so members can file their entries."),
    area: "notifications",
    emoji: "💛",
    nameMax: 60,
    descMax: 500,
    blocksDelete: false,
  },
  hero: {
    title: msg("mobile.admin.categoriesHeroTitle", "Hero categories"),
    count: msg("mobile.admin.categoriesHeroCount", "{count} heroes"),
    inUse: msg("mobile.admin.categoriesHeroInUseBlocked", "{count} heroes are filed under it, so it can’t be deleted. Hide it instead."),
    empty: msg("mobile.admin.categoriesHeroEmpty", "Create one so members can file their heroes."),
    area: "social",
    emoji: "⭐",
    nameMax: 80,
    descMax: 300,
    blocksDelete: true,
  },
  live: {
    title: msg("mobile.admin.categoriesLiveTitle", "Live categories"),
    count: msg("mobile.admin.categoriesLiveCount", "{count} streams"),
    inUse: msg("mobile.admin.categoriesLiveInUseBlocked", "{count} streams use it, so it can’t be deleted. Hide it instead, or move them first."),
    empty: msg("mobile.admin.categoriesLiveEmpty", "Create one so members can file their streams."),
    area: "live",
    emoji: "🎥",
    nameMax: 80,
    descMax: 300,
    blocksDelete: true,
  },
  campaign: {
    title: msg("mobile.admin.categoriesCampaignTitle", "Campaign categories"),
    count: msg("mobile.admin.categoriesCampaignCount", "{count} campaigns"),
    inUse: msg("mobile.admin.categoriesCampaignInUseBlocked", "{count} campaigns use it, so it can’t be deleted. Hide it instead, or move them first."),
    empty: msg("mobile.admin.categoriesCampaignEmpty", "Create one so members can file their campaigns."),
    area: "campaigns",
    emoji: "📣",
    nameMax: 80,
    descMax: 300,
    blocksDelete: true,
  },
  petition: {
    title: msg("mobile.admin.categoriesPetitionTitle", "Petition categories"),
    count: msg("mobile.admin.categoriesPetitionCount", "{count} petitions"),
    inUse: msg("mobile.admin.categoriesPetitionInUseBlocked", "{count} petitions use it, so it can’t be deleted. Hide it instead, or move them first."),
    empty: msg("mobile.admin.categoriesPetitionEmpty", "Create one so members can file their petitions."),
    area: "petitions",
    emoji: "📜",
    nameMax: 80,
    descMax: 300,
    blocksDelete: true,
  },
  confession: {
    title: msg("mobile.admin.confess.categoriesTitle", "Confession categories"),
    count: msg("mobile.admin.confess.categoriesCount", "{count} confessions"),
    inUse: msg("mobile.admin.confess.categoriesInUse", "{count} confessions use it. They are kept but lose this category."),
    empty: msg("mobile.admin.confess.categoriesEmpty", "Create one so members can file their confessions."),
    area: "journal",
    emoji: "🤫",
    nameMax: 60,
    descMax: 500,
    blocksDelete: false,
  },
  course: {
    title: msg("mobile.admin.edu.categoriesTitle", "Course subjects"),
    count: msg("mobile.admin.edu.categoriesCount", "{count} courses"),
    inUse: msg("mobile.admin.edu.categoriesInUseBlocked", "{count} courses use it, so it can’t be deleted. Hide it instead."),
    empty: msg("mobile.admin.edu.categoriesEmpty", "Create one so teachers can file their courses."),
    area: "library",
    emoji: "📚",
    nameMax: 80,
    descMax: 300,
    blocksDelete: true,
  },
};

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const EMPTY: AdminCategoryInput = { name: "", description: null, emoji: null, color: null, sortOrder: 0, isActive: true };

function isKind(v: string | undefined): v is CategoryKind {
  return v === "article" || v === "event" || v === "gratitude" || v === "hero" || v === "live" || v === "campaign" || v === "petition" || v === "confession" || v === "course";
}

export default function CategoriesScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const params = useLocalSearchParams<{ kind: string }>();
  const kind: CategoryKind = isKind(params.kind) ? params.kind : "article";
  const meta = KINDS[kind];
  const features = CATEGORY_FEATURES[kind];
  const a = useArea(meta.area);
  const key = adminKey("categories", kind);
  const list = useAdminQuery(key, () => categoriesAdmin.list(kind));

  const [editing, setEditing] = useState<{ id: string | null; v: AdminCategoryInput } | null>(null);
  // Rescue / First Responders admins edit only their own section's live
  // categories (the server lists only those and refuses the rest).
  const allSections = useAdminCan("live");
  const canRescue = useAdminCan("rescue");
  const canResponders = useAdminCan("responders");
  const mySections = allSections ? CAVALRY_SECTIONS : CAVALRY_SECTIONS.filter((s) => (s === "RESCUE" ? canRescue : canResponders));
  /** A blank form; kinds with the cavalry feature start as an ordinary category anyone can stream in (or in a section admin's own section). */
  const blank = (sortOrder: number): AdminCategoryInput => ({
    ...EMPTY,
    sortOrder,
    ...(features.cavalry
      ? { cavalry: !allSections && mySections[0] ? { ...CAVALRY_FIELDS_DEFAULT, section: mySections[0], ...CAVALRY_SECTION_DEFAULTS[mySections[0]] } : CAVALRY_FIELDS_DEFAULT }
      : {}),
  });

  const save = useAdminMutation(
    ({ id, v }: { id: string | null; v: AdminCategoryInput }) => (id ? categoriesAdmin.update(kind, id, v) : categoriesAdmin.create(kind, v)),
    { success: t("mobile.admin.categoriesSaved", "Category saved"), invalidate: [key], onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation((c: AdminCategoryRow) => categoriesAdmin.update(kind, c.id, { ...toInput(c), isActive: !c.isActive }), {
    success: t("mobile.admin.categoriesUpdated", "Updated."),
    invalidate: [key],
  });
  const remove = useAdminMutation((id: string) => categoriesAdmin.remove(kind, id), {
    success: (r) =>
      r.orphaned
        ? t.plural("mobile.admin.categoriesDeletedOrphaned", r.orphaned, { one: "Deleted. {count} entry is now uncategorised.", other: "Deleted. {count} entries are now uncategorised." })
        : t("mobile.admin.categoriesDeleted", "Category deleted."),
    invalidate: [key],
  });

  function toInput(c: AdminCategoryRow): AdminCategoryInput {
    return {
      name: c.name,
      description: c.description,
      emoji: c.emoji,
      color: c.color ?? null,
      sortOrder: c.sortOrder,
      isActive: c.isActive ?? true,
      // Carried through so a show/hide toggle never resets them.
      ...(c.cavalry ? { cavalry: c.cavalry } : {}),
    };
  }

  const del = async (c: AdminCategoryRow) => {
    const ok = await confirmAction({
      title: t("mobile.admin.categoriesDeleteConfirmTitle", "Delete “{name}”?", { name: c.name }),
      message: c.count ? t.msg(meta.inUse, { count: t.number(c.count) }) : t("mobile.admin.categoriesDeleteUnused", "Nothing uses it yet."),
      confirmText: t("mobile.admin.categoriesDelete", "Delete"),
      destructive: true,
    });
    if (ok) remove.mutate(c.id);
  };

  const v = editing?.v;
  const errors = v
    ? {
        name: !v.name.trim()
          ? t("mobile.admin.categoriesNameRequired", "Name is required.")
          : meta.nameMax && v.name.trim().length > meta.nameMax
            ? t("mobile.admin.categoriesNameTooLong", "Keep the name under {max} characters.", { max: meta.nameMax })
            : undefined,
        description:
          meta.descMax && (v.description ?? "").trim().length > meta.descMax
            ? t("mobile.admin.categoriesDescriptionTooLong", "Keep the description under {max} characters.", { max: meta.descMax })
            : undefined,
        color: features.color && v.color && !HEX_RE.test(v.color) ? t("mobile.admin.categoriesColorInvalid", "Use a hex colour like #14B8A6.") : undefined,
        safetyNotice:
          (v.cavalry?.safetyNotice ?? "").trim().length > SAFETY_NOTICE_MAX
            ? t("mobile.admin.cavalry.noticeTooLong", "Keep the safety notice under {max} characters.", { max: t.number(SAFETY_NOTICE_MAX) })
            : undefined,
      }
    : {};
  const invalid = !!errors.name || !!errors.color || !!errors.description || !!errors.safetyNotice;
  const patch = (p: Partial<AdminCategoryInput>) => setEditing((e) => (e ? { ...e, v: { ...e.v, ...p } } : e));
  const patchCavalry = (p: Partial<CavalryCategoryFields>) =>
    setEditing((e) => (e ? { ...e, v: { ...e.v, cavalry: { ...(e.v.cavalry ?? CAVALRY_FIELDS_DEFAULT), ...p } } } : e));
  /** On a new category, picking a section also fills in that section's usual rules. */
  const pickSection = (section: CavalryCategoryFields["section"]) =>
    patchCavalry(section && !editing?.id ? { section, ...CAVALRY_SECTION_DEFAULTS[section] } : { section });
  const cav = features.cavalry ? v?.cavalry : undefined;

  return (
    <>
      <PageList
        area={meta.area}
        title={t.msg(meta.title)}
        subtitle={
          list.data
            ? t.plural("mobile.admin.categoriesSubtitle", list.data.length, { one: "{count} category · sorted by order, then name", other: "{count} categories · sorted by order, then name" })
            : undefined
        }
        action={{ label: t("mobile.admin.categoriesNew", "New"), icon: "add", onPress: () => setEditing({ id: null, v: blank((list.data?.length ?? 0) * 10) }) }}
        data={list.data ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c }) => {
          const tint = c.color && HEX_RE.test(c.color) && c.color.length === 7 ? c.color : a.color;
          const section = c.cavalry?.section ? CAVALRY_SECTION[c.cavalry.section] : null;
          const rule = c.cavalry && c.cavalry.broadcastRule !== "ANYONE" ? BROADCAST_RULE[c.cavalry.broadcastRule] : null;
          return (
            <Card color={tint}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tint, "26") }}>
                  <Emoji size={22}>{c.emoji ?? meta.emoji}</Emoji>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="cardTitle">{c.name}</AppText>
                  {c.description ? (
                    <AppText variant="caption" tone="muted">
                      {c.description}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" style={{ color: colors.textSubtle }}>
                    {[
                      t.msg(meta.count, { count: t.number(c.count) }),
                      c.secondary ? t.msg(c.secondary.label, { count: t.number(c.secondary.value) }) : null,
                      t("mobile.admin.categoriesOrder", "order {n}", { n: c.sortOrder }),
                      `/${c.slug}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </AppText>
                  {section || rule || c.cavalry?.donationsVerifiedOnly || c.cavalry?.sensitiveDefault ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xxs }}>
                      {section ? <StatusPill emoji={section.emoji} label={t.msg(section.label)} color={section.color} /> : null}
                      {rule ? <StatusPill emoji="🔒" label={t("mobile.admin.cavalry.liveRulePill", "Go live: {who}", { who: t.msg(rule.short) })} color={statusColors.neutral} /> : null}
                      {c.cavalry?.donationsVerifiedOnly ? (
                        <StatusPill emoji="✅" label={t("mobile.admin.cavalry.donationsVerifiedPill", "Donations: verified only")} color={statusColors.success} />
                      ) : null}
                      {c.cavalry?.sensitiveDefault ? <StatusPill label={t("mobile.admin.sensitive.categoryPill", "Content warning by default")} color={statusColors.warning} /> : null}
                    </View>
                  ) : null}
                </View>
                {c.isActive === false ? <StatusPill label={t("mobile.admin.categoriesHidden", "Hidden")} color={statusColors.neutral} /> : null}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
                <Button title={t("mobile.admin.categoriesEdit", "Edit")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => setEditing({ id: c.id, v: toInput(c) })} />
                {features.active ? (
                  <Button
                    title={c.isActive === false ? t("mobile.admin.categoriesShowInPickers", "Show in pickers") : t("mobile.admin.categoriesHideFromPickers", "Hide from pickers")}
                    icon={c.isActive === false ? "visibility" : "visibility-off"}
                    variant="tonal"
                    size="sm"
                    color={a.color}
                    textColor={a.text}
                    disabled={toggle.isPending}
                    onPress={() => toggle.mutate(c)}
                  />
                ) : null}
                <Button
                  title={t("mobile.admin.categoriesDelete", "Delete")}
                  icon="delete-outline"
                  variant="ghost"
                  size="sm"
                  color={colors.danger}
                  disabled={remove.isPending || (meta.blocksDelete && c.count > 0)}
                  onPress={() => void del(c)}
                />
              </View>
              {meta.blocksDelete && c.count > 0 ? (
                <AppText variant="caption" tone="muted">
                  {t.msg(meta.inUse, { count: t.number(c.count) })}
                </AppText>
              ) : null}
            </Card>
          );
        }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => list.refetch()} />
          ) : (
            <EmptyState emoji={meta.emoji} title={t("mobile.admin.categoriesEmptyTitle", "No categories yet")}
              message={t.msg(meta.empty)}
              color={a.color}
              actionLabel={t("mobile.admin.categoriesNewCategory", "New category")} onAction={() => setEditing({ id: null, v: blank(0) })} />
          )
        }
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setEditing(null)}
          accessible={false}
        >
          <Pressable
            onPress={() => undefined}
            accessible={false}
            style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}
          >
            {v ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {editing?.id ? t("mobile.admin.categoriesEditCategory", "Edit category") : t("mobile.admin.categoriesNewCategory", "New category")}
                  </AppText>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel={t("mobile.admin.categoriesClose", "Close")} hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  <View style={{ width: 96 }}>
                    <TextField label={t("mobile.admin.categoriesEmoji", "Emoji")} value={v.emoji ?? ""} onChangeText={(x) => patch({ emoji: x.trim() ? x : null })} placeholder="🙂" maxLength={8} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField
                      label={t("mobile.admin.categoriesName", "Name")}
                      value={v.name}
                      onChangeText={(x) => patch({ name: x })}
                      maxLength={meta.nameMax}
                      error={errors.name}
                      hint={editing?.id ? t("mobile.admin.categoriesRenameHint", "Renaming changes the URL slug.") : undefined}
                    />
                  </View>
                </View>
                <TextField
                  label={t("mobile.admin.categoriesDescription", "Description")}
                  value={v.description ?? ""}
                  onChangeText={(x) => patch({ description: x.trim() ? x : null })}
                  maxLength={meta.descMax}
                  error={errors.description}
                  multiline
                  placeholder={t("mobile.admin.categoriesOptional", "Optional")}
                />
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  {features.color ? (
                    <View style={{ flex: 1 }}>
                      <TextField
                        label={t("mobile.admin.categoriesColour", "Colour")}
                        value={v.color ?? ""}
                        onChangeText={(x) => patch({ color: x.trim() ? x.trim() : null })}
                        placeholder="#14B8A6"
                        autoCapitalize="none"
                        error={errors.color}
                        leading={<View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: v.color && HEX_RE.test(v.color) ? v.color : colors.border }} />}
                      />
                    </View>
                  ) : null}
                  <View style={{ width: 120 }}>
                    <TextField label={t("mobile.admin.categoriesOrderLabel", "Order")} value={String(v.sortOrder)} onChangeText={(x) => patch({ sortOrder: Number(x.replace(/[^\d-]/g, "")) || 0 })} keyboardType="number-pad" />
                  </View>
                </View>
                {cav ? (
                  <View style={{ gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.md }}>
                    <AppText variant="label">{t("mobile.admin.cavalry.formHeading", "Rescue and First Responders")}</AppText>
                    <SelectField
                      label={t("mobile.admin.cavalry.sectionLabel", "Section")}
                      value={cav.section}
                      options={mySections.map((s) => ({ value: s, label: t.msg(CAVALRY_SECTION[s].label), emoji: CAVALRY_SECTION[s].emoji }))}
                      onChange={pickSection}
                      onClear={allSections ? () => pickSection(null) : undefined}
                      clearLabel={t("mobile.admin.cavalry.sectionNone", "None (an ordinary category)")}
                      placeholder={t("mobile.admin.cavalry.sectionNone", "None (an ordinary category)")}
                      hint={t("mobile.admin.cavalry.sectionHint", "Categories in a section are listed on its Cavalry page.")}
                    />
                    <SelectField
                      label={t("mobile.admin.cavalry.ruleLabel", "Who can go live")}
                      value={cav.broadcastRule}
                      options={BROADCAST_RULES.map((r) => ({ value: r, label: t.msg(BROADCAST_RULE[r].label) }))}
                      onChange={(r) => patchCavalry({ broadcastRule: r })}
                      hint={t("mobile.admin.cavalry.ruleHint", "Members who don't qualify are told to apply under Settings → Verification.")}
                    />
                    <TextField
                      label={t("mobile.admin.cavalry.noticeLabel", "Safety notice")}
                      value={cav.safetyNotice ?? ""}
                      onChangeText={(x) => patchCavalry({ safetyNotice: x.trim() ? x : null })}
                      maxLength={SAFETY_NOTICE_MAX}
                      error={errors.safetyNotice}
                      hint={t("mobile.admin.cavalry.noticeHint", "Shown to broadcasters before they go live and to viewers above the player. {count} of {max} characters.", {
                        count: t.number((cav.safetyNotice ?? "").length),
                        max: t.number(SAFETY_NOTICE_MAX),
                      })}
                      multiline
                      placeholder={t("mobile.admin.categoriesOptional", "Optional")}
                    />
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                      <View style={{ flex: 1, gap: spacing.xxs }}>
                        <AppText variant="label">{t("mobile.admin.cavalry.donationsLabel", "Donations only to verified responders and organisations")}</AppText>
                        <AppText variant="caption" tone="muted">
                          {cav.donationsVerifiedOnly
                            ? t("mobile.admin.cavalry.donationsOn", "On: other members' streams here can't take donations.")
                            : t("mobile.admin.cavalry.donationsOff", "Off: any stream here can take donations.")}
                        </AppText>
                      </View>
                      <Toggle
                        value={cav.donationsVerifiedOnly}
                        onValueChange={(x) => patchCavalry({ donationsVerifiedOnly: x })}
                        accessibilityLabel={t("mobile.admin.cavalry.donationsLabel", "Donations only to verified responders and organisations")}
                      />
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                      <View style={{ flex: 1, gap: spacing.xxs }}>
                        <AppText variant="label">{t("mobile.admin.sensitive.categoryLabel", "New broadcasts start with a content warning")}</AppText>
                        <AppText variant="caption" tone="muted">
                          {cav.sensitiveDefault
                            ? t("mobile.admin.sensitive.categoryOn", "On: the “Content warning” box starts ticked. The broadcaster can untick it.")
                            : t("mobile.admin.sensitive.categoryOff", "Off: the broadcaster can tick it when their stream may show injury, violence or death.")}
                        </AppText>
                      </View>
                      <Toggle
                        value={cav.sensitiveDefault}
                        onValueChange={(x) => patchCavalry({ sensitiveDefault: x })}
                        accessibilityLabel={t("mobile.admin.sensitive.categoryLabel", "New broadcasts start with a content warning")}
                      />
                    </View>
                  </View>
                ) : null}
                {features.active ? <Checkbox checked={v.isActive} onChange={(c) => patch({ isActive: c })} label={t("mobile.admin.categoriesShowInMemberPickers", "Show in members' pickers")} /> : null}
                {features.active && !editing?.id && (kind === "gratitude" || kind === "hero" || kind === "confession") ? (
                  <AppText variant="caption" tone="muted">
                    {t("mobile.admin.categoriesStartVisibleHint", "New categories start visible; you can hide them after saving.")}
                  </AppText>
                ) : null}
                <GradientButton
                  title={editing?.id ? t("mobile.admin.categoriesSave", "Save category") : t("mobile.admin.categoriesCreate", "Create category")}
                  loadingTitle={t("mobile.admin.categoriesSaving", "Saving…")}
                  loading={save.isPending}
                  disabled={invalid}
                  gradient={[a.strong, a.deep]}
                  onPress={() => editing && save.mutate({ id: editing.id, v: { ...v, name: v.name.trim() } })}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
