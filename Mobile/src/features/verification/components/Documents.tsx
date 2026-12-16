/**
 * The application's private documents: the list (open, remove) and the
 * upload box (what it is, an optional description, then a PDF or a photo).
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, FormSection, IconTile, SelectField, TextField, toast } from "@/ui";
import type { Verification as V } from "@/types/api-types";
import {
  openVerificationDocument,
  pickDocumentFile,
  pickDocumentPhoto,
  useRemoveVerificationDocument,
  useUploadVerificationDocument,
  type PickedFile,
} from "../api";
import { CORE_LIMITS, VERIFICATION_CONFIG } from "../config";
import { common, documents as docLabels } from "../labels";
import { NoteBox } from "./Bits";

/** 1 234 567 → "1.2 MB". */
function useFileSize() {
  const t = useT();
  return (bytes: number) =>
    bytes >= 1024 * 1024
      ? t("mobile.verify.sizeMB", "{n} MB", { n: t.number(bytes / (1024 * 1024), { maximumFractionDigits: 1 }) })
      : t("mobile.verify.sizeKB", "{n} KB", { n: t.number(Math.max(1, Math.round(bytes / 1024))) });
}

function DocumentRow({ doc, canRemove, divider }: { doc: V.Document; canRemove: boolean; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const size = useFileSize();
  const remove = useRemoveVerificationDocument();
  const [opening, setOpening] = useState(false);
  const typeLabel = t.msg(docLabels[doc.type]?.label ?? docLabels.OTHER.label);
  const sub = [doc.label, doc.originalName, size(doc.bytes)].filter(Boolean).join(" · ");

  const open = async () => {
    if (opening) return;
    setOpening(true);
    try {
      await openVerificationDocument(doc.id);
    } catch (err) {
      toast(errorMessage(err, t("mobile.verify.openFailed", "Couldn't open the document. Try again.")), "error");
    } finally {
      setOpening(false);
    }
  };

  const onRemove = async () => {
    const ok = await confirmAction({ title: t.msg(common.removeConfirm), message: sub, confirmText: t.msg(common.remove), destructive: true });
    if (ok) remove.mutate(doc.id, { onError: (err) => toast(errorMessage(err), "error") });
  };

  return (
    <View
      style={{
        gap: spacing.sm,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessible accessibilityLabel={`${typeLabel}. ${sub}`}>
        <IconTile icon={doc.mime === "application/pdf" ? "description" : "image"} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{typeLabel}</AppText>
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {doc.pending ? `${t("mobile.verify.docInUpdate", "In your update")} · ${sub}` : sub}
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={t.msg(common.open)}
          icon="open-in-new"
          variant="secondary"
          size="sm"
          loading={opening}
          onPress={() => void open()}
          accessibilityLabel={`${t.msg(common.open)}: ${typeLabel}`}
        />
        {canRemove ? (
          <Button
            title={t.msg(common.remove)}
            icon="delete-outline"
            variant="danger"
            size="sm"
            loading={remove.isPending}
            onPress={() => void onRemove()}
            accessibilityLabel={`${t.msg(common.remove)}: ${typeLabel}`}
          />
        ) : null}
      </View>
    </View>
  );
}

function UploadBox({ item }: { item: V.Application }) {
  const { spacing } = useTheme();
  const t = useT();
  const upload = useUploadVerificationDocument(item.kind);
  const [type, setType] = useState<V.DocType | "">("");
  const [label, setLabel] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const required = new Set<V.DocType>(item.requiredDocuments);

  const options = VERIFICATION_CONFIG[item.kind].documentTypes.map((d) => {
    const hint = t.msg(docLabels[d].hint);
    return {
      value: d,
      label: t.msg(docLabels[d].label),
      hint: required.has(d) ? `${t.msg(common.required)} · ${hint}` : hint,
    };
  });

  const send = async (from: "file" | "photo") => {
    if (!type || upload.isPending) return;
    let file: PickedFile | null;
    try {
      file = from === "file" ? await pickDocumentFile() : await pickDocumentPhoto();
    } catch {
      toast(t("mobile.verify.pickFailed", "Couldn't open the picker. Try again."), "error");
      return;
    }
    if (!file) return;
    setProgress(0);
    upload.mutate(
      { file, type, label, onProgress: setProgress },
      {
        onSuccess: () => {
          setType("");
          setLabel("");
          toast(t("mobile.verify.uploaded", "Document added."), "success");
        },
        onError: (err) => toast(errorMessage(err, t("mobile.verify.uploadFailed", "Couldn't upload the document.")), "error"),
        onSettled: () => setProgress(null),
      },
    );
  };

  const busyTitle =
    progress !== null && progress > 0
      ? t("mobile.verify.uploadingPercent", "Uploading… {percent}%", { percent: t.number(Math.round(progress * 100)) })
      : t("mobile.verify.uploading", "Uploading…");

  return (
    <View style={{ gap: spacing.md }}>
      <SelectField
        label={t.msg(common.documentType)}
        value={type}
        options={options}
        onChange={setType}
        placeholder={t.msg(common.pickOne)}
        hint={type ? t.msg(docLabels[type].hint) : undefined}
        disabled={upload.isPending}
      />
      <TextField
        label={t.msg(common.documentLabel)}
        value={label}
        onChangeText={setLabel}
        maxLength={CORE_LIMITS.documentLabelMax}
        editable={!upload.isPending}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={t("mobile.verify.uploadFile", "PDF or file")}
          icon="description"
          variant="secondary"
          style={{ flexGrow: 1 }}
          disabled={!type || upload.isPending}
          onPress={() => void send("file")}
          accessibilityHint={type ? undefined : t("mobile.verify.chooseTypeFirst", "Choose what the document is first.")}
        />
        <Button
          title={t("mobile.verify.uploadPhoto", "Photo")}
          icon="photo-library"
          variant="secondary"
          style={{ flexGrow: 1 }}
          disabled={!type || upload.isPending}
          onPress={() => void send("photo")}
          accessibilityHint={type ? undefined : t("mobile.verify.chooseTypeFirst", "Choose what the document is first.")}
        />
      </View>
      {upload.isPending ? (
        <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
          {busyTitle}
        </AppText>
      ) : !type ? (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.verify.chooseTypeFirst", "Choose what the document is first.")}
        </AppText>
      ) : null}
    </View>
  );
}

/** The documents card on an application's page. */
export function DocumentsSection({ item, limits }: { item: V.Application; limits: V.Limits | undefined }) {
  const { spacing } = useTheme();
  const t = useT();
  const maxMB = limits?.maxMB ?? 10;
  const full = !!limits && item.documents.length >= limits.maxDocuments;
  const storageOff = limits?.storageReady === false;

  return (
    <FormSection title={t.msg(common.documents)} hint={t.msg(common.documentsHint, { mb: t.number(maxMB) })}>
      {item.documents.length ? (
        <View>
          {item.documents.map((d, i) => (
            <DocumentRow key={d.id} doc={d} canRemove={item.canEdit && (item.status !== "APPROVED" || d.pending)} divider={i < item.documents.length - 1} />
          ))}
        </View>
      ) : (
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {t("mobile.verify.noDocuments", "No documents yet.")}
        </AppText>
      )}

      {item.canEdit ? (
        storageOff ? (
          <NoteBox tone="warning" icon="warning-amber">
            {t.msg(common.storageOff)}
          </NoteBox>
        ) : full ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.verify.documentsFull", "You've added the most documents allowed ({max}). Remove one to add another.", { max: t.number(limits?.maxDocuments ?? 0) })}
          </AppText>
        ) : (
          <View style={{ gap: spacing.md, paddingTop: spacing.xs }}>
            <AppText variant="label">{t.msg(common.upload)}</AppText>
            <UploadBox item={item} />
          </View>
        )
      ) : null}

      <NoteBox tone="neutral" icon="lock-outline">
        {t.msg(common.privacy)}
      </NoteBox>
    </FormSection>
  );
}
