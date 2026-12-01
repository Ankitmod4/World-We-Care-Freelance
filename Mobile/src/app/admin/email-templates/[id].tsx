import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, emailTemplatesAdmin, orNull, useAdminMutation, useAdminQuery, useEditForm } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, ErrorView, FormSection, GradientButton, LoadingView, Page, StickyBar, TextField, TitleInput, toast } from "@/ui";

interface Form {
  slug: string;
  name: string;
  description: string;
  subject: string;
  previewText: string;
  htmlBody: string;
  textBody: string;
  variables: string;
  enabled: boolean;
}
const EMPTY: Form = { slug: "", name: "", description: "", subject: "", previewText: "", htmlBody: "", textBody: "", variables: "", enabled: true };

export default function EmailTemplateEditor() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("notifications");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const key = adminKey("email-template", id);
  const q = useAdminQuery(key, () => emailTemplatesAdmin.get(id), !isNew);
  const tpl = q.data?.item;
  const [testTo, setTestTo] = useState("");

  const loaded = useMemo<Form | undefined>(
    () =>
      tpl
        ? {
            slug: tpl.slug,
            name: tpl.name,
            description: tpl.description ?? "",
            subject: tpl.subject,
            previewText: tpl.previewText ?? "",
            htmlBody: tpl.htmlBody,
            textBody: tpl.textBody ?? "",
            variables: (tpl.variables ?? []).join(", "),
            enabled: tpl.enabled,
          }
        : undefined,
    [tpl],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);
  const vars = f.variables.split(/[,\s]+/).map((v) => v.trim()).filter(Boolean);

  const invalidate = [key, ["admin", "email-templates"]];
  const create = useAdminMutation(emailTemplatesAdmin.create, {
    success: t("mobile.admin.emailTemplates.created", "Template created ✨"),
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/email-templates/[id]", params: { id: r.item.id } });
    },
  });
  const update = useAdminMutation((b: Parameters<typeof emailTemplatesAdmin.update>[1]) => emailTemplatesAdmin.update(id, b), { success: t("mobile.admin.emailTemplates.saved", "Template saved ✨"), invalidate, onSuccess: markSaved });
  const remove = useAdminMutation(() => emailTemplatesAdmin.remove(id), { success: t("mobile.admin.emailTemplates.deleted", "Template deleted."), invalidate: [["admin", "email-templates"]], onSuccess: () => router.replace("/admin/email-templates") });
  const test = useAdminMutation((to: string) => emailTemplatesAdmin.test(id, { to }), {
    invalidate: [],
    onSuccess: (r) => toast(r.ok ? t("mobile.admin.emailTemplates.testSent", "Test sent to {email} 📬", { email: testTo }) : r.status === "skipped" ? t("mobile.admin.emailTemplates.testSkipped", "Skipped — email sending is turned off in Email delivery.") : t("mobile.admin.emailTemplates.testFailed", "Failed: {error}", { error: r.error ? t.server(r.error) : t("mobile.admin.emailTemplates.unknownError", "unknown error") }), r.ok ? "success" : "error"),
  });

  if (!isNew && q.isPending) return <LoadingView />;
  if (!isNew && !tpl) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const blocker = isNew && !/^[a-z0-9_]+$/.test(f.slug)
    ? t("mobile.admin.emailTemplates.slugInvalid", "Slug: lowercase letters, numbers and _ only.")
    : !f.name.trim()
      ? t("mobile.admin.emailTemplates.nameRequired", "Add a name.")
      : !f.subject.trim()
        ? t("mobile.admin.emailTemplates.subjectRequired", "Add a subject.")
        : !f.htmlBody.trim()
          ? t("mobile.admin.emailTemplates.htmlRequired", "The HTML body can't be empty.")
          : null;

  const save = () => {
    if (isNew) {
      create.mutate({
        slug: f.slug,
        name: f.name.trim(),
        subject: f.subject.trim(),
        htmlBody: f.htmlBody,
        ...(f.textBody.trim() ? { textBody: f.textBody } : {}),
        ...(f.previewText.trim() ? { previewText: f.previewText.trim() } : {}),
        ...(f.description.trim() ? { description: f.description.trim() } : {}),
        variables: vars,
      });
    } else {
      update.mutate({
        name: f.name.trim(),
        subject: f.subject.trim(),
        htmlBody: f.htmlBody,
        textBody: orNull(f.textBody),
        previewText: orNull(f.previewText),
        description: orNull(f.description),
        variables: vars,
        enabled: f.enabled,
      });
    }
  };

  const del = async () => {
    if (await confirmAction({ title: t("mobile.admin.emailTemplates.deleteConfirmTitle", "Delete “{name}”?", { name: tpl?.name ?? "" }), message: t("mobile.admin.emailTemplates.deleteConfirmMessage", "Core templates (verification, reset…) are protected by the server and can't be deleted."), confirmText: t("mobile.admin.emailTemplates.delete", "Delete"), destructive: true })) remove.mutate(undefined);
  };

  return (
    <Page
      area="notifications"
      title={isNew ? t("mobile.admin.emailTemplates.newTitle", "New template ✉️") : f.name || t("mobile.admin.emailTemplates.templateFallback", "Template")}
      subtitle={tpl ? t("mobile.admin.emailTemplates.slugSubtitle", "slug: {slug}", { slug: tpl.slug }) : t("mobile.admin.emailTemplates.editorSubtitle", "Emails the platform can send")}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={blocker ?? (dirty ? t("mobile.admin.emailTemplates.readyToSave", "Ready to save ✨") : t("mobile.admin.emailTemplates.noChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty ? "success" : "muted"}>
          <GradientButton title={isNew ? t("mobile.admin.emailTemplates.create", "Create template") : t("mobile.admin.emailTemplates.save", "Save template")} loadingTitle={t("mobile.admin.emailTemplates.saving", "Saving…")} loading={create.isPending || update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={save} />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.admin.emailTemplates.sectionTemplate", "The template")} color={a.strong}>
        {isNew ? <TextField label={t("mobile.admin.emailTemplates.slug", "Slug")} value={f.slug} onChangeText={(v) => set("slug", v.toLowerCase())} placeholder="welcome_back" autoCapitalize="none" hint={t("mobile.admin.emailTemplates.slugHint", "Used by the code to pick this template. Can't change later.")} /> : null}
        <TitleInput label={t("mobile.admin.emailTemplates.name", "Name")} placeholder={t("mobile.admin.emailTemplates.namePlaceholder", "Template name")} value={f.name} onChangeText={(v) => set("name", v)} color={a.color} />
        <TextField label={t("mobile.admin.emailTemplates.description", "Description")} value={f.description} onChangeText={(v) => set("description", v)} placeholder={t("mobile.admin.emailTemplates.descriptionPlaceholder", "When is it sent?")} />
        {!isNew ? <Checkbox checked={f.enabled} onChange={(c) => set("enabled", c)} label={t("mobile.admin.emailTemplates.enabled", "Enabled (when off, this email isn't sent)")} /> : null}
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.emailTemplates.sectionSubject", "Subject & preview")} color={a.strong}>
        <TextField label={t("mobile.admin.emailTemplates.subject", "Subject")} value={f.subject} onChangeText={(v) => set("subject", v)} placeholder={t("mobile.admin.emailTemplates.subjectPlaceholder", "Welcome to {{siteName}}")} />
        <TextField label={t("mobile.admin.emailTemplates.previewText", "Preview text")} value={f.previewText} onChangeText={(v) => set("previewText", v)} placeholder={t("mobile.admin.emailTemplates.previewTextPlaceholder", "Shown after the subject in the inbox")} />
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.emailTemplates.variables", "Variables")} hint={t("mobile.admin.emailTemplates.variablesHint", "Names you can use as {{name}} in the subject and body.")} color={a.strong}>
        <TextField label={t("mobile.admin.emailTemplates.variables", "Variables")} value={f.variables} onChangeText={(v) => set("variables", v)} placeholder="name, siteName, appUrl" autoCapitalize="none" />
        {vars.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {vars.map((v) => (
              <View key={v} style={{ paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: alpha(a.color, "1F") }}>
                <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>{`{{${v}}}`}</AppText>
              </View>
            ))}
          </View>
        ) : null}
      </FormSection>

      <FormSection step={4} title={t("mobile.admin.emailTemplates.sectionBody", "Body")} color={a.strong}>
        <TextField label="HTML" value={f.htmlBody} onChangeText={(v) => set("htmlBody", v)} multiline autoCapitalize="none" autoCorrect={false} style={{ minHeight: 220, textAlignVertical: "top", paddingVertical: spacing.md, fontFamily: "monospace", fontSize: 13 }} />
        <TextField label={t("mobile.admin.emailTemplates.plainText", "Plain text (optional)")} value={f.textBody} onChangeText={(v) => set("textBody", v)} multiline style={{ minHeight: 120, textAlignVertical: "top", paddingVertical: spacing.md }} hint={t("mobile.admin.emailTemplates.plainTextHint", "For email apps that don't show HTML.")} />
      </FormSection>

      {!isNew ? (
        <FormSection title={t("mobile.admin.emailTemplates.sectionTest", "Send a test")} hint={t("mobile.admin.emailTemplates.testHint", "Uses sample values for the variables. Save your changes first.")} color={a.strong}>
          <TextField label={t("mobile.admin.emailTemplates.sendTo", "Send to")} value={testTo} onChangeText={setTestTo} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Button
            title={t("mobile.admin.emailTemplates.sendTest", "Send test email")}
            icon="send"
            variant="tonal"
            color={a.color}
            textColor={a.text}
            loading={test.isPending}
            disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testTo.trim()) || dirty}
            onPress={() => test.mutate(testTo.trim())}
            style={{ alignSelf: "flex-start" }}
          />
        </FormSection>
      ) : null}

      {!isNew ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.emailTemplates.dangerZone", "Danger zone ⚠️")}</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.admin.emailTemplates.deleteTemplate", "Delete template")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
