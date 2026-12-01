import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  campaignsAdmin,
  fromLocalInput,
  GalleryField,
  ImageField,
  orNull,
  readableDateTime,
  toLocalInput,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  type GalleryImage,
} from "@/features/admin";
import { useCountries } from "@/features/auth";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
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
};

const STATUS_OPTIONS: readonly { value: AdminContent.AdminCampaignStatus; label: string }[] = [
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "ARCHIVED", label: "Archived" },
  { value: "PENDING", label: "Pending review" },
  { value: "REJECTED", label: "Rejected" },
];

/** Articles / events attached to the campaign, with move up / down / detach and a search picker. */
function Attachments({ campaign }: { campaign: AdminContent.AdminCampaignDetail }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("campaigns");
  const [q, setQ] = useState("");
  const picker = useAdminQuery(adminKey("attachables", q.trim()), () => campaignsAdmin.attachables(q.trim()), q.trim().length >= 2);
  const key = adminKey("campaign", campaign.id);
  const act = useAdminMutation((b: AdminContent.AdminCampaignAttachmentRequest) => campaignsAdmin.attachments(campaign.id, b), {
    invalidate: [key, ["admin", "campaigns"]],
  });

  const groups = [
    { kind: "articles" as const, label: "Articles 📄", items: campaign.articles.map((x) => ({ id: x.article.id, title: x.article.title, status: x.article.status })) },
    { kind: "events" as const, label: "Events 📅", items: campaign.events.map((x) => ({ id: x.event.id, title: x.event.title, status: x.event.status })) },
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
    <FormSection step={5} title="Attached stories & events" hint="Shown on the campaign page in this order." color={a.strong}>
      {groups.map((g) => (
        <View key={g.kind} style={{ gap: spacing.xs }}>
          <AppText variant="label">{g.label}</AppText>
          {g.items.length === 0 ? (
            <AppText variant="caption" tone="muted">
              None attached.
            </AppText>
          ) : (
            g.items.map((it, i) => (
              <View key={it.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}>
                <AppText style={{ flex: 1 }} numberOfLines={1}>
                  {i + 1}. {it.title}
                </AppText>
                <StatusPill label={it.status.toLowerCase()} color={it.status === "PUBLISHED" || it.status === "APPROVED" ? statusColors.success : statusColors.neutral} />
                <Button title="Up" icon="arrow-upward" variant="ghost" size="sm" color={a.text} disabled={i === 0 || act.isPending} onPress={() => move(g.kind, g.items.map((x) => x.id), i, i - 1)} accessibilityLabel={`Move ${it.title} up`} />
                <Button title="Down" icon="arrow-downward" variant="ghost" size="sm" color={a.text} disabled={i === g.items.length - 1 || act.isPending} onPress={() => move(g.kind, g.items.map((x) => x.id), i, i + 1)} accessibilityLabel={`Move ${it.title} down`} />
                <Button title="Detach" icon="link-off" variant="ghost" size="sm" color={colors.danger} disabled={act.isPending} onPress={() => act.mutate({ action: "detach", kind: g.kind, targetId: it.id })} />
              </View>
            ))
          )}
        </View>
      ))}

      <SearchField value={q} onChangeText={setQ} label="Find articles or events to attach" placeholder="Search articles and events" />
      {q.trim().length >= 2 && picker.data ? (
        <View style={{ gap: spacing.xs }}>
          {[
            ...picker.data.articles.map((x) => ({ kind: "articles" as const, id: x.id, title: x.title, sub: `Article · ${x.status.toLowerCase()}` })),
            ...picker.data.events.map((x) => ({ kind: "events" as const, id: x.id, title: x.title, sub: `Event · ${readableDateTime(x.startsAt)}` })),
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
                <Button title="Attach" icon="add-link" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={act.isPending} onPress={() => act.mutate({ action: "attach", kind: x.kind, targetId: x.id })} />
              </View>
            ))}
          {picker.data.articles.length + picker.data.events.length === 0 ? (
            <AppText variant="caption" tone="muted">
              Nothing matches “{q.trim()}”.
            </AppText>
          ) : null}
        </View>
      ) : null}
    </FormSection>
  );
}

export default function CampaignEditor() {
  const { spacing } = useTheme();
  const a = useArea("campaigns");
  // DELETE refuses MODERATOR (admin-content.md), so the button is hidden for them.
  const canDelete = useAdminCan("deleteContent");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const detail = useAdminQuery(adminKey("campaign", id), () => campaignsAdmin.get(id), !isNew);
  const cats = useAdminQuery(adminKey("campaign-categories"), campaignsAdmin.categories);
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
          }
        : undefined,
    [c],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);

  const startsIso = f.startsAt ? fromLocalInput(f.startsAt) : null;
  const endsIso = f.endsAt ? fromLocalInput(f.endsAt) : null;
  const blocker =
    !f.title.trim()
      ? "Add a title."
      : f.startsAt && !startsIso
        ? "Start date: use YYYY-MM-DD HH:mm."
        : f.endsAt && !endsIso
          ? "End date: use YYYY-MM-DD HH:mm."
          : startsIso && endsIso && endsIso <= startsIso
            ? "It has to end after it starts."
            : f.ctaUrl && !/^https?:\/\//i.test(f.ctaUrl.trim())
              ? "The button link must start with http:// or https://."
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
  };

  const invalidate = [["admin", "campaigns"], ["admin", "campaign", id]];
  const create = useAdminMutation(campaignsAdmin.create, {
    success: "Campaign created ✨",
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/campaigns/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminCampaignUpdateRequest) => campaignsAdmin.update(id, b), { success: "Campaign saved ✨", invalidate, onSuccess: markSaved });
  const review = useAdminMutation((b: AdminContent.AdminCampaignReviewRequest) => campaignsAdmin.review(id, b), {
    success: (r) => (r.status === "PUBLISHED" ? "Approved — it's live 🎉" : "Rejected. The member was told why."),
    invalidate,
    onSuccess: () => router.back(),
  });
  const remove = useAdminMutation(() => campaignsAdmin.remove(id), { success: "Campaign deleted.", invalidate, onSuccess: () => router.replace("/admin/campaigns") });

  const approve = () => {
    if (!f.categoryId) {
      void confirmAction({ title: "Choose a category first", message: "A campaign needs an active category before it can go live.", confirmText: "OK" });
      return;
    }
    review.mutate({ action: "approve", categoryId: f.categoryId });
  };
  const reject = async () => {
    const reason = await promptText({ title: "Why isn't it approved?", message: "The member sees this reason.", confirmText: "Reject", destructive: true, placeholder: "It didn't meet our community guidelines." });
    if (reason !== null) review.mutate({ action: "reject", reason: reason || undefined });
  };
  const del = async () => {
    if (await confirmAction({ title: "Delete this campaign?", message: "This permanently deletes it and its supporters list. Attached articles and events are kept.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !c) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  const pending = c?.status === "PENDING";

  return (
    <Page
      area="campaigns"
      title={isNew ? "New campaign 📣" : "Edit campaign ✏️"}
      subtitle={c ? `/${c.slug} · ${c.supporterCount} supporters` : "Rally people around a cause."}
      back
      onBack={() => void leave()}
      action={c?.status === "PUBLISHED" ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/campaigns/${c.slug}`) } : undefined}
      footer={
        <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? "Create campaign" : "Save changes"}
            loadingTitle="Saving…"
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
            <Icon name="hourglass-top" size={20} color={statusColors.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              Submitted by {c.submitterNameSnapshot ?? "a member"} — waiting for review
            </AppText>
          </View>
          <AppText variant="caption" tone="muted">
            Approving publishes it and notifies the member. Pick a category below first.
          </AppText>
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            <Button title="Approve" icon="check" color={statusColors.success} loading={review.isPending} onPress={approve} />
            <Button title="Reject" icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} />
          </View>
        </Card>
      ) : null}
      {c?.reviewNote ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="label">Review note</AppText>
          <AppText tone="muted">{c.reviewNote}</AppText>
        </Card>
      ) : null}

      <FormSection step={1} title="The basics" color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
          <View style={{ width: 80 }}>
            <TextField label="Emoji" value={f.emoji} onChangeText={(t) => set("emoji", t)} placeholder="📣" maxLength={8} />
          </View>
          <View style={{ flex: 1 }}>
            <TitleInput label="Title" placeholder="Campaign title" value={f.title} onChangeText={(t) => set("title", t)} maxLength={200} color={a.color} />
          </View>
        </View>
        <LedeInput label="Summary" placeholder="One or two lines for cards (optional)" value={f.summary} onChangeText={(t) => set("summary", t)} maxLength={400} color={a.color} />
        <SelectField
          label="Category"
          value={f.categoryId}
          options={(cats.data?.categories ?? []).map((x) => ({ value: x.id, label: x.name, emoji: x.emoji }))}
          onChange={(v) => set("categoryId", v)}
          onClear={() => set("categoryId", "")}
          clearLabel="Uncategorised"
          placeholder="Uncategorised"
          hint="Needed before a campaign can be approved."
        />
        <SelectField label="Status" value={f.status} options={STATUS_OPTIONS} onChange={(v) => set("status", v)} />
      </FormSection>

      <FormSection step={2} title="The story" hint="Markdown supported." color={a.strong}>
        <TextField label="Body" value={f.body} onChangeText={(t) => set("body", t)} multiline placeholder="What is this campaign for, and what should change?" style={{ minHeight: 200, textAlignVertical: "top", paddingVertical: spacing.md }} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label="Button text" value={f.callToAction} onChangeText={(t) => set("callToAction", t)} placeholder="Sign the pledge" />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label="Button link" value={f.ctaUrl} onChangeText={(t) => set("ctaUrl", t)} placeholder="https://…" autoCapitalize="none" keyboardType="url" />
          </View>
        </View>
      </FormSection>

      <FormSection step={3} title="Photos" color={a.strong}>
        <ImageField label="Cover photo" value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="campaigns" color={a.color} hint="Optional — otherwise it gets a 📣 card." />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} category="campaigns" color={a.color} max={10} />
      </FormSection>

      <FormSection step={4} title="When & where" color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label="Starts (optional)" value={f.startsAt} onChangeText={(t) => set("startsAt", t)} placeholder="YYYY-MM-DD HH:mm" hint={startsIso ? readableDateTime(startsIso) : "Your local time"} />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label="Ends (optional)" value={f.endsAt} onChangeText={(t) => set("endsAt", t)} placeholder="YYYY-MM-DD HH:mm" hint={endsIso ? readableDateTime(endsIso) : undefined} />
          </View>
        </View>
        <SelectField
          label="Country"
          value={f.countryId}
          options={(countries.data ?? []).map((x) => ({ value: x.id, label: x.name, emoji: x.emojiFlag }))}
          onChange={(v) => set("countryId", v)}
          onClear={() => set("countryId", "")}
          clearLabel="Everywhere"
          placeholder="Everywhere"
          searchable
        />
        <SelectField
          label="Chat room"
          value={f.chatRoomId}
          options={(rooms.data?.rooms ?? []).map((r) => ({ value: r.id, label: r.name, hint: `/${r.slug}` }))}
          onChange={(v) => set("chatRoomId", v)}
          onClear={() => set("chatRoomId", "")}
          clearLabel="No chat room"
          placeholder="No chat room"
          searchable
        />
      </FormSection>

      {c ? <Attachments campaign={c} /> : (
        <AppText variant="caption" tone="muted" align="center">
          Save the campaign first, then attach articles and events.
        </AppText>
      )}

      {!isNew && canDelete ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">Danger zone ⚠️</AppText>
          <AppText variant="caption" tone="muted">
            Only an owner or admin can delete campaigns.
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete campaign" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
