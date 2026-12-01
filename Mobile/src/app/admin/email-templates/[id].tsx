import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, emailTemplatesAdmin, orNull, useAdminMutation, useAdminQuery, useEditForm } from "@/features/admin";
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
  const a = useArea("notifications");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const key = adminKey("email-template", id);
  const q = useAdminQuery(key, () => emailTemplatesAdmin.get(id), !isNew);
  const t = q.data?.item;
  const [testTo, setTestTo] = useState("");

  const loaded = useMemo<Form | undefined>(
    () =>
      t
        ? {
            slug: t.slug,
            name: t.name,
            description: t.description ?? "",
            subject: t.subject,
            previewText: t.previewText ?? "",
            htmlBody: t.htmlBody,
            textBody: t.textBody ?? "",
            variables: (t.variables ?? []).join(", "),
            enabled: t.enabled,
          }
        : undefined,
    [t],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);
  const vars = f.variables.split(/[,\s]+/).map((v) => v.trim()).filter(Boolean);

  const invalidate = [key, ["admin", "email-templates"]];
  const create = useAdminMutation(emailTemplatesAdmin.create, {
    success: "Template created ✨",
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/email-templates/[id]", params: { id: r.item.id } });
    },
  });
  const update = useAdminMutation((b: Parameters<typeof emailTemplatesAdmin.update>[1]) => emailTemplatesAdmin.update(id, b), { success: "Template saved ✨", invalidate, onSuccess: markSaved });
  const remove = useAdminMutation(() => emailTemplatesAdmin.remove(id), { success: "Template deleted.", invalidate: [["admin", "email-templates"]], onSuccess: () => router.replace("/admin/email-templates") });
  const test = useAdminMutation((to: string) => emailTemplatesAdmin.test(id, { to }), {
    invalidate: [],
    onSuccess: (r) => toast(r.ok ? `Test sent to ${testTo} 📬` : r.status === "skipped" ? "Skipped — email sending is turned off in Email delivery." : `Failed: ${r.error ?? "unknown error"}`, r.ok ? "success" : "error"),
  });

  if (!isNew && q.isPending) return <LoadingView />;
  if (!isNew && !t) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const blocker = isNew && !/^[a-z0-9_]+$/.test(f.slug)
    ? "Slug: lowercase letters, numbers and _ only."
    : !f.name.trim()
      ? "Add a name."
      : !f.subject.trim()
        ? "Add a subject."
        : !f.htmlBody.trim()
          ? "The HTML body can't be empty."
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
    if (await confirmAction({ title: `Delete “${t?.name}”?`, message: "Core templates (verification, reset…) are protected by the server and can't be deleted.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  return (
    <Page
      area="notifications"
      title={isNew ? "New template ✉️" : f.name || "Template"}
      subtitle={t ? `slug: ${t.slug}` : "Emails the platform can send"}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty ? "success" : "muted"}>
          <GradientButton title={isNew ? "Create template" : "Save template"} loadingTitle="Saving…" loading={create.isPending || update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={save} />
        </StickyBar>
      }
    >
      <FormSection step={1} title="The template" color={a.strong}>
        {isNew ? <TextField label="Slug" value={f.slug} onChangeText={(v) => set("slug", v.toLowerCase())} placeholder="welcome_back" autoCapitalize="none" hint="Used by the code to pick this template. Can't change later." /> : null}
        <TitleInput label="Name" placeholder="Template name" value={f.name} onChangeText={(v) => set("name", v)} color={a.color} />
        <TextField label="Description" value={f.description} onChangeText={(v) => set("description", v)} placeholder="When is it sent?" />
        {!isNew ? <Checkbox checked={f.enabled} onChange={(c) => set("enabled", c)} label="Enabled (when off, this email isn't sent)" /> : null}
      </FormSection>

      <FormSection step={2} title="Subject & preview" color={a.strong}>
        <TextField label="Subject" value={f.subject} onChangeText={(v) => set("subject", v)} placeholder="Welcome to {{siteName}}" />
        <TextField label="Preview text" value={f.previewText} onChangeText={(v) => set("previewText", v)} placeholder="Shown after the subject in the inbox" />
      </FormSection>

      <FormSection step={3} title="Variables" hint="Names you can use as {{name}} in the subject and body." color={a.strong}>
        <TextField label="Variables" value={f.variables} onChangeText={(v) => set("variables", v)} placeholder="name, siteName, appUrl" autoCapitalize="none" />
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

      <FormSection step={4} title="Body" color={a.strong}>
        <TextField label="HTML" value={f.htmlBody} onChangeText={(v) => set("htmlBody", v)} multiline autoCapitalize="none" autoCorrect={false} style={{ minHeight: 220, textAlignVertical: "top", paddingVertical: spacing.md, fontFamily: "monospace", fontSize: 13 }} />
        <TextField label="Plain text (optional)" value={f.textBody} onChangeText={(v) => set("textBody", v)} multiline style={{ minHeight: 120, textAlignVertical: "top", paddingVertical: spacing.md }} hint="For email apps that don't show HTML." />
      </FormSection>

      {!isNew ? (
        <FormSection title="Send a test" hint="Uses sample values for the variables. Save your changes first." color={a.strong}>
          <TextField label="Send to" value={testTo} onChangeText={setTestTo} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Button
            title="Send test email"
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
          <AppText variant="cardTitle">Danger zone ⚠️</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete template" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
