import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  campaignsAdmin,
  categoriesAdmin,
  humanize,
  fromLocalInput,
  GalleryField,
  ImageField,
  orNull,
  petitionsAdmin,
  readableDateTime,
  toLocalInput,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  type GalleryImage,
} from "@/features/admin";
import { MarkdownImageButton } from "@/features/admin/components/AdminFields";
import { useCountries } from "@/features/auth";
import { useDebounced } from "@/features/places";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { alpha, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  DateTimeField,
  ErrorView,
  FormSection,
  GradientButton,
  Icon,
  LedeInput,
  LoadingView,
  Page,
  promptText,
  SearchField,
  SelectField,
  StatusPill,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  title: string;
  summary: string;
  body: string;
  emoji: string;
  categoryId: string;
  coverUrl: string | null;
  photos: GalleryImage[];
  callToAction: string;
  ctaUrl: string;
  status: AdminContent.AdminCampaignStatus;
  startsAt: string;
  endsAt: string;
  countryId: string;
  chatRoomId: string;
  petitionId: string;
}

const EMPTY: Form = {
  title: "",
  summary: "",
  body: "",
  emoji: "",
  categoryId: "",
  coverUrl: null,
  photos: [],
  callToAction: "",
  ctaUrl: "",
  status: "DRAFT",
  startsAt: "",
  endsAt: "",
  countryId: "",
  chatRoomId: "",
  petitionId: "",
};

/** The server accepts https://, http:// or a site path starting with "/". */
const CTA_URL_RE = /^(https?:\/\/|\/)/i;

const STATUS_OPTIONS: readonly { value: AdminContent.AdminCampaignStatus; label: Msg }[] = [
  { value: "DRAFT", label: msg("mobile.admin.campaignsStatusDraft", "Draft") },
  { value: "PUBLISHED", label: msg("mobile.admin.campaignsFilterPublished", "Published") },
  { value: "ARCHIVED", label: msg("mobile.admin.campaignsFilterArchived", "Archived") },
  { value: "PENDING", label: msg("mobile.admin.campaignsFilterPending", "Pending review") },
  { value: "REJECTED", label: msg("mobile.admin.campaignsFilterRejected", "Rejected") },
];

/** Articles / events attached to the campaign, with move up / down / detach and a search picker. */
function Attachments({ campaign }: { campaign: AdminContent.AdminCampaignDetail }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const [q, setQ] = useState("");
  // Debounced; an empty search lists the 12 most recent articles and events.
  const query = useDebounced(q.trim(), 300);
  const picker = useAdminQuery(adminKey("attachables", query), () => campaignsAdmin.attachables(query));
  const key = adminKey("campaign", campaign.id);
  const act = useAdminMutation((b: AdminContent.AdminCampaignAttachmentRequest) => campaignsAdmin.attachments(campaign.id, b), {
    invalidate: [key, ["admin", "campaigns"]],
  });

  const groups = [
    { kind: "articles" as const, label: t("mobile.admin.campaignsAttachedArticles", "Articles 📄"), items: campaign.articles.map((x) => ({ id: x.article.id, title: x.article.title, status: x.article.status })) },
    { kind: "events" as const, label: t("mobile.admin.campaignsAttachedEvents", "Events 📅"), items: campaign.events.map((x) => ({ id: x.event.id, title: x.event.title, status: x.event.status })) },
  ];

  const move = (kind: "articles" | "events", ids: string[], from: number, to: number) => {
    if (to < 0 || to >= ids.length) return;
    const next = [...ids];
    const [m] = next.splice(from, 1);
    if (m === undefined) return;
    next.splice(to, 0, m);
    act.mutate({ action: "reorder", kind, ids: next });
  };

  const attachedIds = new Set([...campaign.articles.map((x) => x.article.id), ...campaign.events.map((x) => x.event.id)]);

  return (
    <FormSection
      step={5}
      title={t("mobile.admin.campaignsAttachmentsTitle", "Attached stories & events")}
      hint={t("mobile.admin.campaignsAttachmentsHint", "Shown on the campaign page in this order.")} color={a.strong}>
      {groups.map((g) => (
        <View key={g.kind} style={{ gap: spacing.xs }}>
          <AppText variant="label">{g.label}</AppText>
          {g.items.length === 0 ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.campaignsNoneAttached", "None attached.")}
            </AppText>
          ) : (
            g.items.map((it, i) => (
              <View key={it.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}>
                <AppText style={{ flex: 1 }} numberOfLines={1}>
                  {t("mobile.admin.campaignsAttachedItem", "{n}. {title}", { n: i + 1, title: it.title })}
                </AppText>
                <StatusPill label={humanize(it.status).toLowerCase()} color={it.status === "PUBLISHED" || it.status === "APPROVED" ? statusColors.success : statusColors.neutral} />
                <Button
                  title={t("mobile.admin.campaignsMoveUp", "Up")}
                  icon="arrow-upward"
                  variant="ghost"
                  size="sm"
                  color={a.text}
                  disabled={i === 0 || act.isPending}
                  onPress={() => move(g.kind, g.items.map((x) => x.id), i, i - 1)}
                  accessibilityLabel={t("mobile.admin.campaignsMoveUpA11y", "Move {title} up", { title: it.title })}
                />
                <Button
                  title={t("mobile.admin.campaignsMoveDown", "Down")}
                  icon="arrow-downward"
                  variant="ghost"
                  size="sm"
                  color={a.text}
                  disabled={i === g.items.length - 1 || act.isPending}
                  onPress={() => move(g.kind, g.items.map((x) => x.id), i, i + 1)}
                  accessibilityLabel={t("mobile.admin.campaignsMoveDownA11y", "Move {title} down", { title: it.title })}
                />
                <Button title={t("mobile.admin.campaignsDetach", "Detach")} icon="link-off" variant="ghost" size="sm" color={colors.danger} disabled={act.isPending} onPress={() => act.mutate({ action: "detach", kind: g.kind, targetId: it.id })} />
              </View>
            ))
          )}
        </View>
      ))}

      <SearchField
        value={q}
        onChangeText={setQ}
        label={t("mobile.admin.campaignsAttachSearchLabel", "Find articles or events to attach")}
        placeholder={t("mobile.admin.campaignsAttachSearchPlaceholder", "Search articles and events")}
      />
      {picker.data ? (
        <View style={{ gap: spacing.xs }}>
          {!query ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.campaignsAttachRecent", "Recent articles and events — search to find others.")}
            </AppText>
          ) : null}
          {[
            ...picker.data.articles.map((x) => ({ kind: "articles" as const, id: x.id, title: x.title, sub: t("mobile.admin.campaignsPickerArticle", "Article · {status}", { status: humanize(x.status).toLowerCase() }) })),
            ...picker.data.events.map((x) => ({ kind: "events" as const, id: x.id, title: x.title, sub: t("mobile.admin.campaignsPickerEventStatus", "Event · {date} · {status}", { date: readableDateTime(x.startsAt), status: humanize(x.status).toLowerCase() }) })),
          ]
            .filter((x) => !attachedIds.has(x.id))
            .map((x) => (
              <View key={`${x.kind}-${x.id}`} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: alpha(a.color, "40") }}>
                <View style={{ flex: 1 }}>
                  <AppText numberOfLines={1}>{x.title}</AppText>
                  <AppText variant="caption" tone="muted">
                    {x.sub}
                  </AppText>
                </View>
                <Button title={t("mobile.admin.campaignsAttach", "Attach")} icon="add-link" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={act.isPending} onPress={() => act.mutate({ action: "attach", kind: x.kind, targetId: x.id })} />
              </View>
            ))}
          {picker.data.articles.length + picker.data.events.length === 0 ? (
            <AppText variant="caption" tone="muted">
              {query
                ? t("mobile.admin.campaignsAttachNoMatch", "Nothing matches “{query}”.", { query })
                : t("mobile.admin.campaignsAttachNothing", "No articles or events yet.")}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </FormSection>
  );
}

export default function CampaignEditor() {
  const { spacing } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("campaigns");
  // DELETE refuses MODERATOR (admin-content.md), so the button is hidden for them.
  const canDelete = useAdminCan("deleteContent");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const detail = useAdminQuery(adminKey("campaign", id), () => campaignsAdmin.get(id), !isNew);
  const cats = useAdminQuery(adminKey("categories", "campaign"), () => categoriesAdmin.list("campaign"));
  const petitions = useAdminQuery(adminKey("petitions", "ALL", ""), () => petitionsAdmin.list({ status: "ALL" }));
  const rooms = useAdminQuery(adminKey("attachables", ""), () => campaignsAdmin.attachables(""));
  const countries = useCountries();
  const c = detail.data?.campaign;

  const loaded = useMemo<Form | undefined>(
    () =>
      c
        ? {
            title: c.title,
            summary: c.summary ?? "",
            body: c.body ?? "",
            emoji: c.emoji ?? "",
            categoryId: c.categoryId ?? "",
            coverUrl: c.coverUrl,
            photos: (c.photos ?? []).map((p) => ({ url: p.url, alt: p.alt })),
            callToAction: c.callToAction ?? "",
            ctaUrl: c.ctaUrl ?? "",
            status: c.status,
            startsAt: toLocalInput(c.startsAt),
            endsAt: toLocalInput(c.endsAt),
            countryId: c.countryId ?? "",
            chatRoomId: c.chatRoomId ?? "",
            petitionId: c.petitionId ?? "",
          }
        : undefined,
    [c],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);
  // Cursor in the body, so "Insert image" lands where the admin is typing.
  const bodySel = useRef<{ start: number; end: number } | null>(null);
  const insertInBody = (snippet: string) => {
    const sel = bodySel.current;
    const at = sel ? Math.min(sel.start, f.body.length) : f.body.length;
    const end = sel ? Math.min(sel.end, f.body.length) : f.body.length;
    const before = f.body.slice(0, at);
    set("body", `${before}${before && !before.endsWith("\n") ? "\n\n" : ""}${snippet}\n${f.body.slice(end)}`);
  };
  const selectedCat = cats.data?.find((x) => x.id === f.categoryId);

  const startsIso = f.startsAt ? fromLocalInput(f.startsAt) : null;
  const endsIso = f.endsAt ? fromLocalInput(f.endsAt) : null;
  const blocker =
    !f.title.trim()
      ? t("mobile.admin.campaignsNeedTitle", "Add a title.")
      : f.startsAt && !startsIso
        ? t("mobile.admin.campaignsStartFormat", "Start date: use YYYY-MM-DD HH:mm.")
        : f.endsAt && !endsIso
          ? t("mobile.admin.campaignsEndFormat", "End date: use YYYY-MM-DD HH:mm.")
          : startsIso && endsIso && endsIso <= startsIso
            ? t("mobile.admin.campaignsEndAfterStart", "It has to end after it starts.")
            : f.ctaUrl.trim() && !CTA_URL_RE.test(f.ctaUrl.trim())
              ? t("mobile.admin.campaignsCtaUrlInvalidPath", "The button link must start with https:// or be a path beginning with /.")
              : isNew && !f.categoryId
                ? t("mobile.admin.campaignsNeedCategory", "Choose what this campaign is about.")
                : f.status === "PUBLISHED" && !f.categoryId
                  ? t("mobile.admin.campaignsNeedCategoryToPublish", "Choose a category before publishing.")
                  : selectedCat?.isActive === false && (isNew || f.status === "PUBLISHED")
                    ? t("mobile.admin.campaignsCategoryHidden", "That category is hidden. Pick another.")
                    : null;

  const body: AdminContent.AdminCampaignWriteRequest = {
    title: f.title.trim(),
    summary: orNull(f.summary),
    body: orNull(f.body),
    emoji: orNull(f.emoji),
    categoryId: f.categoryId || null,
    coverUrl: f.coverUrl,
    photos: f.photos.length ? f.photos.map((p) => ({ url: p.url, alt: orNull(p.alt ?? "") })) : null,
    callToAction: orNull(f.callToAction),
    ctaUrl: orNull(f.ctaUrl),
    status: f.status,
    startsAt: startsIso,
    endsAt: endsIso,
    countryId: f.countryId || null,
    chatRoomId: f.chatRoomId || null,
    petitionId: f.petitionId || null,
  };

  const invalidate = [["admin", "campaigns"], ["admin", "campaign", id]];
  const create = useAdminMutation(campaignsAdmin.create, {
    success: t("mobile.admin.campaignsCreated", "Campaign created ✨"),
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/campaigns/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminCampaignUpdateRequest) => campaignsAdmin.update(id, b), {
    success: t("mobile.admin.campaignsSaved", "Campaign saved ✨"),
    invalidate,
    onSuccess: markSaved,
  });
  const review = useAdminMutation((b: AdminContent.AdminCampaignReviewRequest) => campaignsAdmin.review(id, b), {
    success: (r) =>
      r.status === "PUBLISHED" ? t("mobile.admin.campaignsApprovedToast", "Approved — it's live 🎉") : t("mobile.admin.campaignsRejectedToast", "Rejected. The member was told why."),
    invalidate,
    onSuccess: () => router.back(),
  });
  const remove = useAdminMutation(() => campaignsAdmin.remove(id), {
    success: t("mobile.admin.campaignsDeleted", "Campaign deleted."),
    invalidate,
    onSuccess: () => router.replace("/admin/campaigns"),
  });

  const approve = async () => {
    if (!f.categoryId) {
      void confirmAction({
        title: t("mobile.admin.campaignsChooseCategoryTitle", "Choose a category first"),
        message: t("mobile.admin.campaignsChooseCategoryMessage", "A campaign needs an active category before it can go live."),
        confirmText: t("mobile.admin.campaignsOk", "OK"),
      });
      return;
    }
    const note = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.campaignsApproveTitle", "Approve and publish?"),
      message: t("mobile.admin.campaignsApproveMessage", "It goes live and the member is notified. Add a note for the record (optional)."),
      confirmText: t("mobile.admin.campaignsApprove", "Approve"),
    });
    if (note !== null) review.mutate({ action: "approve", categoryId: f.categoryId, reason: note ? note.slice(0, 2000) : undefined });
  };
  const reject = async () => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.campaignsRejectTitle", "Why isn't it approved?"),
      message: t("mobile.admin.campaignsRejectMessage", "The member sees this reason."),
      confirmText: t("mobile.admin.campaignsReject", "Reject"),
      destructive: true,
      placeholder: t("mobile.admin.campaignsRejectPlaceholder", "It didn't meet our community guidelines."),
    });
    if (reason !== null) review.mutate({ action: "reject", reason: reason ? reason.slice(0, 2000) : undefined });
  };
  const del = async () => {
    if (await confirmAction({
        title: t("mobile.admin.campaignsDeleteConfirmTitle", "Delete this campaign?"),
        message: t("mobile.admin.campaignsDeleteConfirmMessage", "This permanently deletes it and its supporters list. Attached articles and events are kept."),
        confirmText: t("mobile.admin.campaignsDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !c) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  const pending = c?.status === "PENDING";

  return (
    <Page
      area="campaigns"
      title={isNew ? t("mobile.admin.campaignsNewTitle", "New campaign 📣") : t("mobile.admin.campaignsEditTitle", "Edit campaign ✏️")}
      subtitle={
        c
          ? t("mobile.admin.campaignsEditSubtitle", "/{slug} · {count} supporters", { slug: c.slug, count: t.number(c.supporterCount) })
          : t("mobile.admin.campaignsNewSubtitle", "Rally people around a cause.")
      }
      back
      onBack={() => void leave()}
      action={c?.status === "PUBLISHED" ? { label: t("mobile.admin.campaignsView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/campaigns/${c.slug}`) } : undefined}
      footer={
        <StickyBar
          status={blocker ?? (dirty ? t("mobile.admin.campaignsReadyToSave", "Ready to save ✨") : t("mobile.admin.campaignsNoChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? t("mobile.admin.campaignsCreate", "Create campaign") : t("mobile.admin.campaignsSaveChanges", "Save changes")}
            loadingTitle={t("mobile.admin.campaignsSaving", "Saving…")}
            loading={create.isPending || update.isPending}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={() => (isNew ? create.mutate(body) : update.mutate(body))}
          />
        </StickyBar>
      }
    >
      {pending && c ? (
        <Card color={statusColors.warning} tinted>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
            <Icon name="hourglass-top" size={20} color={stText.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {t("mobile.admin.campaignsSubmittedBy", "Submitted by {name} — waiting for review", {
                name: c.submitterNameSnapshot ?? t("mobile.admin.campaignsAMember", "a member"),
              })}
            </AppText>
          </View>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.campaignsApproveHint", "Approving publishes it and notifies the member. Pick a category below first.")}
          </AppText>
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            <Button title={t("mobile.admin.campaignsApprove", "Approve")} icon="check" color={statusColors.success} loading={review.isPending} onPress={() => void approve()} />
            <Button title={t("mobile.admin.campaignsReject", "Reject")} icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} />
          </View>
        </Card>
      ) : null}
      {c?.reviewNote ? (
        <Card color={c.status === "REJECTED" ? statusColors.danger : statusColors.neutral} tinted>
          <AppText variant="label">{t("mobile.admin.campaignsReviewNote", "Review note")}</AppText>
          <AppText tone="muted">{c.reviewNote}</AppText>
        </Card>
      ) : null}

      <FormSection step={1} title={t("mobile.admin.campaignsSectionBasics", "The basics")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
          <View style={{ width: 80 }}>
            <TextField label={t("mobile.admin.campaignsEmoji", "Emoji")} value={f.emoji} onChangeText={(v) => set("emoji", v)} placeholder="📣" maxLength={8} />
          </View>
          <View style={{ flex: 1 }}>
            <TitleInput
              label={t("mobile.admin.campaignsFieldTitle", "Title")}
              placeholder={t("mobile.admin.campaignsFieldTitlePlaceholder", "Campaign title")} value={f.title} onChangeText={(v) => set("title", v)} maxLength={200} color={a.color} />
          </View>
        </View>
        <LedeInput
          label={t("mobile.admin.campaignsSummary", "Summary")}
          placeholder={t("mobile.admin.campaignsSummaryPlaceholder", "One or two lines for cards (optional)")} value={f.summary} onChangeText={(v) => set("summary", v)} maxLength={400} color={a.color} />
        <SelectField
          label={t("mobile.admin.campaignsCategory", "Category")}
          value={f.categoryId}
          options={(cats.data ?? [])
            .filter((x) => x.isActive !== false || x.id === f.categoryId)
            .map((x) => ({ value: x.id, label: x.isActive === false ? t("mobile.admin.campaignsCategoryHiddenLabel", "{name} (hidden)", { name: x.name }) : x.name, emoji: x.emoji }))}
          onChange={(v) => set("categoryId", v)}
          onClear={() => set("categoryId", "")}
          clearLabel={t("mobile.admin.campaignsUncategorised", "Uncategorised")}
          placeholder={t("mobile.admin.campaignsUncategorised", "Uncategorised")}
          hint={t("mobile.admin.campaignsCategoryHintRequired", "Required. It must be visible before the campaign can be published or approved.")}
        />
        <SelectField
          label={t("mobile.admin.campaignsStatus", "Status")}
          value={f.status}
          options={STATUS_OPTIONS.map((o) => ({ value: o.value, label: t.msg(o.label) }))} onChange={(v) => set("status", v)} />
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.campaignsSectionStory", "The story")} hint={t("mobile.admin.campaignsMarkdownHint", "Markdown supported.")} color={a.strong}>
        <TextField
          label={t("mobile.admin.campaignsBody", "Body")}
          value={f.body}
          onChangeText={(v) => set("body", v)}
          onSelectionChange={(e) => {
            bodySel.current = e.nativeEvent.selection;
          }}
          maxLength={40000}
          multiline
          placeholder={t("mobile.admin.campaignsBodyPlaceholder", "What is this campaign for, and what should change?")} style={{ minHeight: 200, textAlignVertical: "top", paddingVertical: spacing.md }} />
        <MarkdownImageButton category="campaigns" color={a.color} onInsert={insertInBody} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField
              label={t("mobile.admin.campaignsButtonText", "Button text")}
              value={f.callToAction}
              onChangeText={(v) => set("callToAction", v)}
              maxLength={120}
              placeholder={t("mobile.admin.campaignsButtonTextPlaceholder", "Sign the pledge")}
            />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField
              label={t("mobile.admin.campaignsButtonLink", "Button link")}
              value={f.ctaUrl}
              onChangeText={(v) => set("ctaUrl", v)}
              placeholder="https://… or /petitions/…"
              autoCapitalize="none"
              keyboardType="url"
              maxLength={500}
            />
          </View>
        </View>
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.campaignsSectionPhotos", "Photos")} color={a.strong}>
        <ImageField
          label={t("mobile.admin.campaignsCoverPhoto", "Cover photo")}
          value={f.coverUrl}
          onChange={(u) => set("coverUrl", u)}
          category="campaigns"
          color={a.color}
          hint={t("mobile.admin.campaignsCoverHint", "Optional — otherwise it gets a 📣 card.")}
        />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} category="campaigns" color={a.color} max={10} />
      </FormSection>

      <FormSection step={4} title={t("mobile.admin.campaignsSectionWhen", "When & where")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <DateTimeField
              label={t("mobile.admin.campaignsStarts", "Starts (optional)")}
              mode="datetime"
              value={startsIso ? new Date(startsIso) : null}
              onChange={(d) => set("startsAt", d ? toLocalInput(d.toISOString()) : "")}
              color={a.strong}
              clearable
              hint={startsIso ? readableDateTime(startsIso) : t("mobile.admin.campaignsLocalTime", "Your local time")}
            />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <DateTimeField
              label={t("mobile.admin.campaignsEnds", "Ends (optional)")}
              mode="datetime"
              value={endsIso ? new Date(endsIso) : null}
              onChange={(d) => set("endsAt", d ? toLocalInput(d.toISOString()) : "")}
              minimumDate={startsIso ? new Date(startsIso) : null}
              color={a.strong}
              clearable
              hint={endsIso ? readableDateTime(endsIso) : undefined}
            />
          </View>
        </View>
        <SelectField
          label={t("mobile.admin.campaignsCountry", "Country")}
          value={f.countryId}
          options={(countries.data ?? []).map((x) => ({ value: x.id, label: x.name, emoji: x.emojiFlag }))}
          onChange={(v) => set("countryId", v)}
          onClear={() => set("countryId", "")}
          clearLabel={t("mobile.admin.campaignsEverywhere", "Everywhere")}
          placeholder={t("mobile.admin.campaignsEverywhere", "Everywhere")}
          searchable
        />
        <SelectField
          label={t("mobile.admin.campaignsChatRoom", "Chat room")}
          value={f.chatRoomId}
          options={(rooms.data?.rooms ?? []).map((r) => ({ value: r.id, label: r.name, hint: `/${r.slug}` }))}
          onChange={(v) => set("chatRoomId", v)}
          onClear={() => set("chatRoomId", "")}
          clearLabel={t("mobile.admin.campaignsNoChatRoom", "No chat room")}
          placeholder={t("mobile.admin.campaignsNoChatRoom", "No chat room")}
          searchable
        />
        <SelectField
          label={t("mobile.admin.campaignsPetition", "Linked petition")}
          value={f.petitionId}
          options={[
            ...(petitions.data?.petitions ?? []).map((x) => ({ value: x.id, label: x.title, hint: `${humanize(x.status)} · ${x.target}` })),
            // Keep a linked petition that isn't among the first 200 rows selectable.
            ...(f.petitionId && petitions.data && !petitions.data.petitions.some((x) => x.id === f.petitionId) ? [{ value: f.petitionId, label: f.petitionId }] : []),
          ]}
          onChange={(v) => set("petitionId", v)}
          onClear={() => set("petitionId", "")}
          clearLabel={t("mobile.admin.campaignsNoPetition", "No petition")}
          placeholder={t("mobile.admin.campaignsNoPetition", "No petition")}
          hint={t("mobile.admin.campaignsPetitionHint", "Shown on the campaign page as its petition.")}
          searchable
        />
      </FormSection>

      {c ? <Attachments campaign={c} /> : (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.admin.campaignsSaveFirst", "Save the campaign first, then attach articles and events.")}
        </AppText>
      )}

      {!isNew && canDelete ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.campaignsDangerZone", "Danger zone ⚠️")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.campaignsDeleteOwnerOnly", "Only an owner or admin can delete campaigns.")}
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.admin.campaignsDeleteCampaign", "Delete campaign")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
