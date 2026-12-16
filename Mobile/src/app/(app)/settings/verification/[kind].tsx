/**
 * One verification application (responder | teacher | organization):
 * where it stands, the team's message, the answers, the documents, what's
 * still missing, the declaration and "Send for review", and its history.
 *
 * GET|PUT /api/user/verifications/[kind], POST …/submit, POST …/withdraw,
 * documents (see features/verification/api.ts). Every reply carries the
 * whole application and goes straight into the cache.
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { CountryPicker } from "@/features/auth";
import {
  DetailField,
  DocumentsSection,
  HistorySection,
  NoteBox,
  VERIFICATION_CONFIG,
  CORE_LIMITS,
  VerificationStatusPill,
  detailsForSave,
  detailsToForm,
  kindFromSlug,
  missingLabel,
  useSaveVerification,
  useSubmitVerification,
  useVerification,
  useWithdrawVerification,
  verifyLabels,
  type FormDetails,
} from "@/features/verification";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, FormSection, LoadingView, Page, TextField, Toggle, toast } from "@/ui";
import type { Verification as V } from "@/types/api-types";

const { common, core, kinds, statuses } = verifyLabels;

interface Form {
  legalName: string;
  /** YYYY-MM-DD as typed. */
  dateOfBirth: string;
  countryId: string;
  about: string;
  details: FormDetails;
}

function toForm(item: V.Application): Form {
  return {
    legalName: item.legalName ?? "",
    dateOfBirth: item.dateOfBirth ?? "",
    countryId: item.countryId ?? "",
    about: item.about ?? "",
    details: detailsToForm(item.details, VERIFICATION_CONFIG[item.kind].fields),
  };
}

/** Digits typed into the date of birth → "YYYY-MM-DD" with the dashes put in. */
function typeDate(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join("-");
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The team's message explains these statuses. */
const NOTE_TONE: Partial<Record<V.Status, "warning" | "danger">> = { NEEDS_INFO: "warning", REJECTED: "danger", SUSPENDED: "danger" };

function Application({ item, limits, refreshing, onRefresh }: { item: V.Application; limits: V.Limits | undefined; refreshing: boolean; onRefresh: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  const kind = item.kind;
  const cfg = VERIFICATION_CONFIG[kind];
  const org = kind === "ORGANIZATION";
  const save = useSaveVerification(kind);
  const submit = useSubmitVerification(kind);
  const withdraw = useWithdrawVerification(kind);

  const saved = useMemo(() => toForm(item), [item]);
  const [form, setForm] = useState<Form>(saved);
  const [declared, setDeclared] = useState(false);
  const [dobTouched, setDobTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const locked = !item.canEdit;
  // Approved: changes become an update the team reviews; name, birth date and country stay as verified.
  const approved = item.status === "APPROVED";
  const identityLocked = locked || item.identityLocked;
  const busy = save.isPending || submit.isPending || sending;

  const dobInvalid = cfg.minAge !== null && form.dateOfBirth.trim() !== "" && !DATE_RE.test(form.dateOfBirth.trim());
  const dobError = dobInvalid && dobTouched ? t("mobile.verify.dobFormat", "Use the format YYYY-MM-DD, for example 1990-04-23.") : undefined;

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFormError(null);
  };
  const setDetail = (key: string, value: FormDetails[string]) => {
    setForm((f) => ({ ...f, details: { ...f.details, [key]: value } }));
    setFormError(null);
  };

  /** PUT the whole form. Returns the saved application, or null (the reason is shown). */
  const saveDraft = async (): Promise<V.Application | null> => {
    if (dobInvalid) {
      setDobTouched(true);
      toast(t("mobile.verify.dobFormat", "Use the format YYYY-MM-DD, for example 1990-04-23."), "error");
      return null;
    }
    try {
      const r = await save.mutateAsync({
        legalName: form.legalName.trim(),
        ...(cfg.minAge !== null ? { dateOfBirth: form.dateOfBirth.trim() || null } : {}),
        countryId: form.countryId || null,
        about: form.about.trim() || null,
        details: detailsForSave(form.details, cfg.fields),
      });
      setForm(toForm(r.item));
      setFormError(null);
      return r.item;
    } catch (err) {
      const m = errorMessage(err, t("mobile.verify.saveFailed", "Couldn't save your answers."));
      setFormError(m);
      toast(m, "error");
      return null;
    }
  };

  const onSave = async () => {
    if (await saveDraft()) toast(t.msg(common.saved), "success");
  };

  /** Saves first (a rejected one becomes a draft again), then sends it if nothing is missing. */
  const onSubmit = async () => {
    if (!declared || busy) return;
    setSending(true);
    try {
      let current: V.Application = item;
      if (dirty || item.status === "REJECTED") {
        const s = await saveDraft();
        if (!s) return;
        current = s;
      }
      if (!current.canSubmit) {
        toast(t("mobile.verify.notReady", "Some answers or documents are still missing. See the list above."), "error");
        return;
      }
      await submit.mutateAsync();
      setDeclared(false);
      toast(t.msg(common.submitted), "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSending(false);
    }
  };

  const onWithdraw = async () => {
    const ok = await confirmAction({ title: t.msg(common.withdraw), message: t.msg(common.withdrawConfirm), confirmText: t.msg(common.withdraw), destructive: true });
    if (ok) withdraw.mutate(undefined, { onError: (err) => toast(errorMessage(err), "error") });
  };

  const leave = async () => {
    if (dirty && !locked) {
      const ok = await confirmAction({
        title: t("mobile.verify.leaveTitle", "Leave without saving?"),
        message: t("mobile.verify.leaveMessage", "Your changes to this application aren't saved yet."),
        confirmText: t("mobile.verify.leave", "Leave"),
        destructive: true,
      });
      if (!ok) return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/settings/verification" as Href);
  };

  const statusKey = item.status ?? "NONE";
  const noteTone = item.status ? NOTE_TONE[item.status] : undefined;
  const canTrySubmit =
    item.canSubmit || (dirty && item.canEdit) || (item.status === "REJECTED" && item.missing.length === 0);
  const legalName = org ? core.legalNameOrganization : core.legalName;
  const about = org ? core.aboutOrganization : core.about;

  return (
    <Page area="profile" back title={t.msg(kinds[kind].title)} onBack={() => void leave()} refreshing={refreshing} onRefresh={onRefresh}>
      <AppText tone="muted" style={{ marginTop: -spacing.xs, fontSize: 14.5, lineHeight: 21 }}>
        {t.msg(kinds[kind].blurb)}
      </AppText>

      {/* Where it stands */}
      <Card padding={spacing.lg}>
        <VerificationStatusPill status={item.status} />
        <AppText style={{ fontSize: 14.5, lineHeight: 21 }}>{t.msg(statuses[statusKey].hint)}</AppText>
        {approved ? (
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
            {item.update?.submittedAt
              ? t("mobile.verify.updateWaiting", "Your update is waiting for review. You stay verified meanwhile.")
              : item.update
                ? t("mobile.verify.updateDraft", "You've started an update. Send it for review when it's ready; you stay verified meanwhile.")
                : t("mobile.verify.updateHow", "Something changed, such as a new qualification or a background check to work with children? Change your answers or add a document, then send the update for review. You stay verified while the team looks at it.")}
          </AppText>
        ) : null}
        {item.canWithdraw ? (
          <Button
            title={approved ? t("mobile.verify.withdrawUpdate", "Take the update back to change it") : t.msg(common.withdraw)}
            icon="undo"
            variant="secondary"
            size="sm"
            loading={withdraw.isPending}
            onPress={() => void onWithdraw()}
            style={{ alignSelf: "flex-start", marginTop: spacing.xs }}
          />
        ) : null}
      </Card>

      {noteTone && item.decisionNote ? (
        <NoteBox tone={noteTone} icon="chat-bubble-outline" title={t.msg(common.messageFromTeam)}>
          {item.decisionNote}
        </NoteBox>
      ) : null}

      {/* The answers */}
      <FormSection title={t("mobile.verify.answers", "Your answers")}>
        {item.status === "SUBMITTED" ? (
          <NoteBox tone="neutral" icon="lock-outline">
            {t.msg(common.lockedSubmitted)}
          </NoteBox>
        ) : null}
        <View style={{ gap: spacing.md, opacity: locked ? 0.7 : 1 }} accessibilityState={{ disabled: locked }}>
          <TextField
            label={t.msg(legalName.label)}
            hint={t.msg(legalName.hint)}
            value={form.legalName}
            onChangeText={(v) => set("legalName", v)}
            maxLength={CORE_LIMITS.legalNameMax}
            autoComplete="name"
            textContentType="name"
            editable={!identityLocked}
          />
          {cfg.minAge !== null ? (
            <TextField
              label={t.msg(core.dateOfBirth.label)}
              hint={t.msg(core.dateOfBirth.hint)}
              error={dobError}
              value={form.dateOfBirth}
              onChangeText={(v) => set("dateOfBirth", typeDate(v))}
              onBlur={() => setDobTouched(true)}
              placeholder={t("mobile.verify.datePlaceholder", "YYYY-MM-DD")}
              keyboardType="number-pad"
              maxLength={10}
              autoComplete="birthdate-full"
              editable={!identityLocked}
            />
          ) : null}
          <View style={{ gap: spacing.xs + spacing.xxs, pointerEvents: identityLocked ? "none" : "auto", opacity: identityLocked && !locked ? 0.7 : 1 }}>
            <CountryPicker value={form.countryId} onChange={(id) => set("countryId", id)} />
            <AppText variant="caption" tone="muted" style={{ paddingHorizontal: spacing.md }}>
              {t.msg(core.countryId.hint)}
            </AppText>
          </View>
          <TextField
            label={t.msg(about.label)}
            hint={
              form.about.trim().length < CORE_LIMITS.aboutMin
                ? t.msg(about.hint)
                : t("mobile.verify.charCount", "{count}/{max} characters", { count: t.number(form.about.length), max: t.number(CORE_LIMITS.aboutMax) })
            }
            value={form.about}
            onChangeText={(v) => set("about", v)}
            multiline
            maxLength={CORE_LIMITS.aboutMax}
            editable={!locked}
            style={{ minHeight: 120, textAlignVertical: "top" }}
          />
          {cfg.fields.map((f) => (
            <DetailField key={f.key} field={f} value={form.details[f.key]} onChange={(v) => setDetail(f.key, v)} disabled={locked} />
          ))}
        </View>
        {item.canEdit ? (
          <View style={{ gap: spacing.sm }}>
            {formError ? (
              <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
                {formError}
              </AppText>
            ) : null}
            <Button
              title={t.msg(common.save)}
              icon="save"
              variant="secondary"
              loading={save.isPending && !sending}
              disabled={busy || !dirty}
              onPress={() => void onSave()}
            />
          </View>
        ) : null}
      </FormSection>

      <DocumentsSection item={item} limits={limits} />

      {item.canEdit && item.missing.length ? (
        <NoteBox tone="warning" icon="info-outline" title={t.msg(common.stillNeeded)}>
          <View style={{ gap: 2 }} accessibilityRole="list">
            {item.missing.map((m) => (
              <AppText key={m} style={{ fontSize: 14, lineHeight: 20 }}>
                {`•  ${t.msg(missingLabel(m, kind))}`}
              </AppText>
            ))}
          </View>
        </NoteBox>
      ) : null}

      {item.canEdit ? (
        <Card padding={spacing.lg}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <AppText style={{ flex: 1, fontSize: 14.5, lineHeight: 21 }}>{t.msg(common.declaration)}</AppText>
            <Toggle value={declared} onValueChange={setDeclared} accessibilityLabel={t.msg(common.declaration)} disabled={busy} />
          </View>
          <Button
            title={approved ? t("mobile.verify.sendUpdate", "Send the update for review") : t.msg(common.submit)}
            icon="send"
            loading={sending}
            disabled={!declared || !canTrySubmit || busy}
            onPress={() => void onSubmit()}
            style={{ marginTop: spacing.sm }}
            accessibilityHint={!declared ? t("mobile.verify.tickFirst", "Confirm the declaration first.") : undefined}
          />
          {dirty ? (
            <AppText variant="caption" tone="muted" align="center">
              {t("mobile.verify.savesFirst", "Your changes are saved first.")}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <HistorySection events={item.events} />
    </Page>
  );
}

function KindScreen({ kind }: { kind: V.Kind }) {
  const t = useT();
  const q = useVerification(kind);
  if (!q.data) {
    return (
      <Page area="profile" back title={t.msg(kinds[kind].title)}>
        {q.isPending ? <LoadingView /> : <ErrorView error={q.error} onRetry={() => void q.refetch()} />}
      </Page>
    );
  }
  return <Application item={q.data.item} limits={q.data.limits} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}

export default function VerificationKindScreen() {
  const t = useT();
  const { kind: slug } = useLocalSearchParams<{ kind: string }>();
  const kind = kindFromSlug(typeof slug === "string" ? slug : null);
  if (!kind) {
    return (
      <Page area="profile" back title={t.msg(common.title)}>
        <EmptyState
          emoji="🔍"
          title={t("mobile.verify.notFoundTitle", "We couldn't find that")}
          message={t("mobile.verify.notFoundMessage", "There's no verification of that kind. Choose one from the list.")}
          actionLabel={t.msg(common.title)}
          onAction={() => router.replace("/settings/verification" as Href)}
        />
      </Page>
    );
  }
  return <KindScreen key={kind} kind={kind} />;
}
