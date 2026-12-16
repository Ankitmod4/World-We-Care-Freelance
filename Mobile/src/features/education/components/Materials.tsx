/**
 * Learning material pieces: what kind a material is (icon and label), its
 * size, one row in a list, and the teacher's form to add a file or a link or
 * to change one (title, note, class; a link's address).
 *
 * Files are picked before the form opens (the screen does it), so the form
 * only shows what was picked; the title defaults to the file name on the
 * server when left empty. Changing a material sends only what changed.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Icon, IconTile, SelectField, StatusPill, TextField, Toggle, toast, useCardLook, type IconName, type SelectOption } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { MATERIAL_MIME_TYPES, useAddMaterialLink, useUpdateMaterial, useUploadMaterial, type PickedMaterialFile } from "../api";
import { classDay } from "../format";

/* ── kinds ─────────────────────────────────────────────────── */

export type MaterialType = "pdf" | "image" | "word" | "powerpoint" | "excel" | "link" | "video" | "file";

const TYPE_LOOK: Record<MaterialType, { icon: IconName; label: Msg }> = {
  pdf: { icon: "description", label: msg("mobile.edu.materials.typePdf", "PDF") },
  image: { icon: "image", label: msg("mobile.edu.materials.typeImage", "Photo") },
  word: { icon: "article", label: msg("mobile.edu.materials.typeWord", "Word document") },
  powerpoint: { icon: "smart-display", label: msg("mobile.edu.materials.typePowerPoint", "PowerPoint") },
  excel: { icon: "poll", label: msg("mobile.edu.materials.typeExcel", "Excel sheet") },
  link: { icon: "link", label: msg("mobile.edu.materials.typeLink", "Link") },
  video: { icon: "video-library", label: msg("mobile.edu.materials.typeVideo", "Lesson video") },
  file: { icon: "folder-open", label: msg("mobile.edu.materials.typeFile", "File") },
};

/** What a file is, from its type (falls back to the name's extension). */
export function fileType(mime: string | null | undefined, name?: string | null): MaterialType {
  const m = (mime ?? "").toLowerCase();
  const ext = (name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  if (m.startsWith("image/") || ["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  if (m.includes("wordprocessingml") || ext === "docx") return "word";
  if (m.includes("presentationml") || ext === "pptx") return "powerpoint";
  if (m.includes("spreadsheetml") || ext === "xlsx") return "excel";
  return "file";
}

/** A material's kind: a link, or what its file is. */
export const materialType = (m: Pick<Ed.Material, "kind" | "mime" | "fileName">): MaterialType => (m.kind === "LINK" ? "link" : m.kind === "VIDEO" ? "video" : fileType(m.mime, m.fileName));

/** Icon and label for a kind. Translate the label with `t.msg()`. */
export const materialLook = (type: MaterialType) => TYPE_LOOK[type];

/** 1 234 567 → "1.2 MB". */
export function useMaterialSize() {
  const t = useT();
  return (bytes: number) =>
    bytes >= 1024 * 1024
      ? t("mobile.edu.materials.sizeMB", "{n} MB", { n: t.number(bytes / (1024 * 1024), { maximumFractionDigits: 1 }) })
      : t("mobile.edu.materials.sizeKB", "{n} KB", { n: t.number(Math.max(1, Math.round(bytes / 1024))) });
}

/** "example.com" for a link (shown under its title). */
export function linkHost(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/* ── a row ─────────────────────────────────────────────────── */

export interface MaterialRowProps {
  item: Ed.Material;
  onOpen: () => void;
  opening?: boolean;
  /** Hairline under the row (rows stacked inside one card). */
  divider?: boolean;
  /** The teacher's edit and remove (omit for learners). */
  onEdit?: () => void;
  onRemove?: () => void;
  /** Turns the edit and remove buttons off (a form is open or a change is saving). */
  actionsDisabled?: boolean;
}

/** Type icon, title, note and "PDF · 1.2 MB"; tap to open. */
export function MaterialRow({ item, onOpen, opening, divider, onEdit, onRemove, actionsDisabled }: MaterialRowProps) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const size = useMaterialSize();
  const look = materialLook(materialType(item));
  const typeLabel = t.msg(look.label);
  const meta = [typeLabel, item.kind === "LINK" ? linkHost(item.url) : item.video && item.video.status !== "READY" ? item.video.error ?? item.video.message : item.bytes ? size(item.bytes) : null].filter(Boolean).join(" · ");

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <Pressable
        onPress={onOpen}
        disabled={opening}
        accessibilityRole="link"
        accessibilityLabel={t("mobile.edu.materials.openA11y", "{title}, {meta}. Open", { title: item.title, meta })}
        accessibilityHint={item.note ?? undefined}
        accessibilityState={{ busy: !!opening }}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: opening ? 0.5 : pressed ? 0.7 : 1 })}
      >
        <IconTile icon={look.icon} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={2}>
            {item.title}
          </AppText>
          {item.isRecording ? (
            <View style={{ flexDirection: "row" }}>
              <StatusPill label={t("mobile.edu.rec.recordingPill", "Class recording")} color={statusColors.danger} />
            </View>
          ) : null}
          {item.note ? (
            <AppText style={{ fontSize: 13.5, lineHeight: 19 }} numberOfLines={4}>
              {item.note}
            </AppText>
          ) : null}
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={1}>
            {opening ? t("mobile.edu.materials.opening", "Opening…") : meta}
          </AppText>
        </View>
        {onEdit || onRemove ? null : <Icon name="open-in-new" size={18} color={colors.textMuted} />}
      </Pressable>
      {onEdit ? (
        <RowAction icon="edit" label={t("mobile.edu.materials.editA11y", "Change {title}", { title: item.title })} disabled={actionsDisabled} onPress={onEdit} />
      ) : null}
      {onRemove ? (
        <RowAction icon="delete-outline" label={t("mobile.edu.materials.removeA11y", "Remove {title}", { title: item.title })} disabled={actionsDisabled} onPress={onRemove} />
      ) : null}
    </View>
  );
}

function RowAction({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({ padding: 6, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={19} color={colors.textMuted} />
    </Pressable>
  );
}

/* ── the teacher's form ────────────────────────────────────── */

/** An https link the server will take. */
function isHttpsUrl(v: string): boolean {
  if (!/^https:\/\/\S+$/i.test(v)) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export interface MaterialFormProps {
  /** The course's slug or id (the API takes either). */
  courseId: string;
  limits: Ed.MaterialLimits;
  /** The course's classes, for "Which class is it for?". */
  sessions: readonly Pick<Ed.Session, "id" | "title" | "startsAt" | "status" | "recorded">[];
  /** A picked file to add. */
  file?: PickedMaterialFile;
  /** Add a link (when neither `file` nor `editing` is given). */
  editing?: Ed.Material;
  onDone: () => void;
  /** Pick another file (shown with `file`). */
  onPickAgain?: () => void;
}

/** Add a file or a link, or change one. Drawn inline on the materials page. */
export function MaterialForm({ courseId, limits, sessions, file, editing, onDone, onPickAgain }: MaterialFormProps) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const size = useMaterialSize();
  const upload = useUploadMaterial(courseId);
  const addLink = useAddMaterialLink(courseId);
  const update = useUpdateMaterial(courseId);
  const busy = upload.isPending || addLink.isPending || update.isPending;

  const isLink = editing ? editing.kind === "LINK" : !file;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [url, setUrl] = useState(editing?.url ?? "");
  const firstSession = editing?.session?.id ?? "";
  const [sessionId, setSessionId] = useState(firstSession);
  const [recording, setRecording] = useState(editing?.isRecording ?? false);
  const [progress, setProgress] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const tTitle = title.trim();
  const tNote = note.trim();
  const tUrl = url.trim();
  const tooBig = !!file?.size && file.size > limits.fileMaxMb * 1024 * 1024;
  const wrongType = !!file && !(MATERIAL_MIME_TYPES as readonly string[]).includes(file.mimeType) && fileType(file.mimeType, file.name) === "file";
  const blocker = tooBig
    ? t("mobile.edu.materials.fileTooBig", "That file is over {mb} MB. Choose a smaller one.", { mb: t.number(limits.fileMaxMb) })
    : wrongType
      ? t("mobile.edu.materials.fileType", "Send a PDF, a photo (JPEG, PNG or WebP), or a Word, PowerPoint or Excel file.")
      : (file ? tTitle.length > 0 && tTitle.length < 2 : tTitle.length < 2)
        ? t("mobile.edu.materials.needTitle", "Give the material a title.")
        : isLink && !isHttpsUrl(tUrl)
          ? t("mobile.edu.materials.needHttps", "The link must start with https://.")
          : null;

  // Classes that aren't cancelled, plus the one it's on now whatever its state.
  const sessionOptions: SelectOption<string>[] = sessions
    .filter((s) => s.status !== "CANCELLED" || s.id === firstSession)
    .map((s) => ({ value: s.id, label: s.title, hint: classDay(t, s.startsAt) }));
  if (editing?.session && !sessionOptions.some((o) => o.value === editing.session?.id)) {
    sessionOptions.unshift({ value: editing.session.id, label: editing.session.title, hint: classDay(t, editing.session.startsAt) });
  }

  // A recording belongs to a class marked recorded that has started (or the one it's already on).
  const picked = sessions.find((s) => s.id === sessionId);
  const canRecord =
    (!!picked && picked.recorded && picked.status !== "CANCELLED" && new Date(picked.startsAt).getTime() <= Date.now()) ||
    (!!editing?.isRecording && sessionId === firstSession && !!sessionId);
  const isRecording = recording && canRecord;

  const onError = (err: unknown) => setServerError(errorMessage(err));

  const save = () => {
    if (blocker || busy) return;
    setServerError(null);
    if (editing) {
      const body: Ed.MaterialUpdateInput = {
        ...(tTitle !== editing.title ? { title: tTitle } : {}),
        ...(tNote !== (editing.note ?? "") ? { note: tNote || null } : {}),
        ...(sessionId !== firstSession ? { sessionId: sessionId || null } : {}),
        ...(editing.kind === "LINK" && tUrl !== (editing.url ?? "") ? { url: tUrl } : {}),
        ...(isRecording !== editing.isRecording ? { isRecording } : {}),
      };
      if (!Object.keys(body).length) {
        onDone();
        return;
      }
      update.mutate(
        { materialId: editing.id, body },
        {
          onSuccess: () => {
            toast(t("mobile.edu.materials.saved", "Material saved."), "success");
            onDone();
          },
          onError,
        },
      );
      return;
    }
    const done = () => {
      toast(t("mobile.edu.materials.added", "Material added. Your students have been told."), "success");
      onDone();
    };
    if (file) {
      setProgress(0);
      upload.mutate(
        { file, title: tTitle || undefined, note: tNote || undefined, sessionId: sessionId || undefined, isRecording: isRecording || undefined, onProgress: setProgress },
        { onSuccess: done, onError, onSettled: () => setProgress(null) },
      );
      return;
    }
    addLink.mutate({ title: tTitle, url: tUrl, ...(tNote ? { note: tNote } : {}), ...(sessionId ? { sessionId } : {}), ...(isRecording ? { isRecording: true } : {}) }, { onSuccess: done, onError });
  };

  const heading = editing
    ? t("mobile.edu.materials.editTitle", "Change material")
    : file
      ? t("mobile.edu.materials.addFileTitle", "Add a file")
      : t("mobile.edu.materials.addLinkTitle", "Add a link");
  const uploading =
    progress !== null && progress > 0
      ? t("mobile.edu.materials.uploadingPercent", "Uploading… {percent}%", { percent: t.number(Math.round(progress * 100)) })
      : t("mobile.edu.materials.uploading", "Uploading…");

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <AppText accessibilityRole="header" style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
        {heading}
      </AppText>

      {file ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <IconTile icon={materialLook(fileType(file.mimeType, file.name)).icon} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
              {file.name}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
              {[t.msg(materialLook(fileType(file.mimeType, file.name)).label), file.size ? size(file.size) : null].filter(Boolean).join(" · ")}
            </AppText>
          </View>
          {onPickAgain ? <Button title={t("mobile.edu.materials.pickAgain", "Change")} variant="secondary" size="xs" disabled={busy} onPress={onPickAgain} /> : null}
        </View>
      ) : null}

      <TextField
        label={file ? t("mobile.edu.materials.titleOptional", "Title (optional)") : t("mobile.edu.materials.titleLabel", "Title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, limits.titleMax))}
        maxLength={limits.titleMax}
        editable={!busy}
        placeholder={file ? file.name.replace(/\.[a-z0-9]{1,5}$/i, "") : t("mobile.edu.materials.titlePlaceholder", "e.g. Week 1 reading")}
        hint={file ? t("mobile.edu.materials.titleHint", "Left empty, the file name is used.") : undefined}
      />
      {isLink ? (
        <TextField
          label={t("mobile.edu.materials.urlLabel", "Link (https)")}
          value={url}
          onChangeText={setUrl}
          editable={!busy}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          hint={t("mobile.edu.materials.urlHint", "A video, a shared folder, an article… Only your students see it.")}
        />
      ) : null}
      <TextField
        label={t("mobile.edu.materials.noteLabel", "Note (optional)")}
        value={note}
        onChangeText={(v) => setNote(v.slice(0, limits.noteMax))}
        editable={!busy}
        multiline
        placeholder={t("mobile.edu.materials.notePlaceholder", "e.g. Read pages 1–10 before the class")}
        hint={`${t.number(note.length)} / ${t.number(limits.noteMax)}`}
        style={{ minHeight: 72 }}
      />
      <SelectField
        label={t("mobile.edu.materials.classLabel", "Which class is it for?")}
        value={sessionId}
        options={sessionOptions}
        onChange={setSessionId}
        onClear={() => setSessionId("")}
        clearLabel={t("mobile.edu.materials.noClass", "General (the whole course)")}
        placeholder={t("mobile.edu.materials.noClass", "General (the whole course)")}
        disabled={busy || (!sessionOptions.length && !sessionId)}
        hint={sessionOptions.length ? undefined : t("mobile.edu.materials.noClassesHint", "Add classes to the course to put material under one of them.")}
      />
      {canRecord ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }}>{t("mobile.edu.rec.isRecording", "This is the class recording")}</AppText>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
              {t("mobile.edu.rec.isRecordingHint", "It shows under Recordings on the class page. Only enrolled students see it.")}
            </AppText>
          </View>
          <Toggle value={recording} onValueChange={setRecording} disabled={busy} accessibilityLabel={t("mobile.edu.rec.isRecording", "This is the class recording")} />
        </View>
      ) : null}

      {busy && file ? (
        <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
          {uploading}
        </AppText>
      ) : serverError || blocker ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: serverError || tooBig || wrongType ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
          {serverError ?? blocker}
        </AppText>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={editing ? t("mobile.edu.materials.save", "Save") : file ? t("mobile.edu.materials.upload", "Upload") : t("mobile.edu.materials.addLinkButton", "Add link")}
          icon={editing ? "check" : file ? "cloud-upload" : "add-link"}
          size="sm"
          loading={busy}
          disabled={!!blocker}
          onPress={save}
        />
        <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} />
      </View>
    </View>
  );
}
