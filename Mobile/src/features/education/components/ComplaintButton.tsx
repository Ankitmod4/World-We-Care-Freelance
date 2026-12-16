/**
 * "Report this course" / "Report this teacher": a quiet button for the end of
 * the page and a short sheet (what's wrong, what happened). It opens a
 * complaint with the team: a support ticket of kind COMPLAINT, category COURSE
 * or TEACHER, linked to the course or teacher (POST /api/user/support/tickets).
 * The member follows it, and gets replies, under Help & support. The
 * Education team sees it too. Leave it off the member's own course and their
 * own teacher page (the button hides itself on the teacher's own page).
 */
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { SUPPORT_LIMITS, useCreateTicket } from "@/features/support";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField, toast } from "@/ui";

type Kind = "COURSE" | "TEACHER";

export interface ComplaintButtonProps {
  kind: Kind;
  /** The course id, or the teacher's user id. */
  targetId: string;
  /** The course title or the teacher's name. */
  name: string;
}

export function ComplaintButton({ kind, targetId, name }: ComplaintButtonProps) {
  const { colors } = useTheme();
  const t = useT();
  const myId = useSession((s) => s.user?.id);
  const [open, setOpen] = useState(false);
  if (kind === "TEACHER" && myId === targetId) return null;
  const title = kind === "COURSE" ? t("mobile.edu.complain.course", "Report this course") : t("mobile.edu.complain.teacher", "Report this teacher");
  return (
    <>
      <Button title={title} icon="flag" variant="ghost" size="sm" color={colors.textMuted} style={{ alignSelf: "center" }} onPress={() => setOpen(true)} />
      {open ? <ComplaintSheet kind={kind} targetId={targetId} name={name} title={title} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ComplaintSheet({ kind, targetId, name, title, onClose }: ComplaintButtonProps & { title: string; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("library");
  const insets = useSafeAreaInsets();
  const t = useT();
  const create = useCreateTicket();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState<{ id: string; ref: string } | null>(null);
  const text = details.trim();
  const tooShort = text.length < SUPPORT_LIMITS.bodyMin;

  const reasons: { value: string; label: string; hint: string }[] =
    kind === "COURSE"
      ? [
          { value: "misleading", label: t("mobile.edu.complain.cMisleading", "Not what it says"), hint: t("mobile.edu.complain.cMisleadingHint", "The description, price or level is misleading.") },
          { value: "classes", label: t("mobile.edu.complain.cClasses", "Classes didn't happen"), hint: t("mobile.edu.complain.cClassesHint", "Cancelled, missed or much shorter than promised.") },
          { value: "content", label: t("mobile.edu.complain.cContent", "Inappropriate content"), hint: t("mobile.edu.complain.cContentHint", "Offensive, unsafe or copied material.") },
          { value: "safety", label: t("mobile.edu.complain.cSafety", "A safety concern"), hint: t("mobile.edu.complain.cSafetyHint", "Something put a learner, or a child, at risk.") },
          { value: "other", label: t("mobile.edu.complain.other", "Something else"), hint: t("mobile.edu.complain.otherHint", "Tell us below.") },
        ]
      : [
          { value: "behaviour", label: t("mobile.edu.complain.tBehaviour", "How they behaved"), hint: t("mobile.edu.complain.tBehaviourHint", "Rude, unfair or unprofessional with learners.") },
          { value: "qualifications", label: t("mobile.edu.complain.tQualifications", "Misleading profile"), hint: t("mobile.edu.complain.tQualificationsHint", "Qualifications or experience that aren't true.") },
          { value: "contact", label: t("mobile.edu.complain.tContact", "Unwanted contact"), hint: t("mobile.edu.complain.tContactHint", "Messages or requests outside the course.") },
          { value: "safety", label: t("mobile.edu.complain.tSafety", "A safety concern"), hint: t("mobile.edu.complain.tSafetyHint", "Something put a learner, or a child, at risk.") },
          { value: "other", label: t("mobile.edu.complain.other", "Something else"), hint: t("mobile.edu.complain.otherHint", "Tell us below.") },
        ];

  const send = async () => {
    if (!reason || tooShort || create.isPending) return;
    const what = reasons.find((r) => r.value === reason)?.label ?? "";
    try {
      const r = await create.mutateAsync({
        kind: "COMPLAINT",
        category: kind,
        targetType: kind,
        targetId,
        subject: `${what}: ${name}`.slice(0, SUPPORT_LIMITS.subjectMax),
        body: text.slice(0, SUPPORT_LIMITS.bodyMax),
      });
      setSent({ id: r.ticket.id, ref: r.ticket.ref });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityLabel={t("mobile.edu.complain.close", "Close")} accessibilityRole="button" />
      <View
        style={{
          maxHeight: "90%",
          width: "100%",
          maxWidth: 640,
          alignSelf: "center",
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.xl,
          borderTopRightRadius: radius.xl,
          paddingBottom: insets.bottom + spacing.md,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.sm }}>
          <Icon name="flag" size={22} color={a.text} />
          <View style={{ flex: 1 }}>
            <AppText variant="section">{title}</AppText>
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {name}
            </AppText>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.edu.complain.close", "Close")}
            style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="close" size={22} />
          </Pressable>
        </View>

        {sent ? (
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }} accessibilityLiveRegion="polite">
            <AppText variant="label">{t("mobile.edu.complain.sentTitle", "Thanks. Our team will look into it.")}</AppText>
            <AppText tone="muted">
              {t("mobile.edu.complain.sentBody", "Your reference is {ref}. You'll get our replies under Help & support, and you can add to it there.", { ref: sent.ref })}
            </AppText>
            <GradientButton
              title={t("mobile.edu.complain.open", "Open it")}
              icon="arrow-forward"
              gradient={[a.strong, a.deep]}
              onPress={() => {
                onClose();
                router.push({ pathname: "/support/[id]", params: { id: sent.id } } as Href);
              }}
            />
            <Button title={t("mobile.edu.complain.done", "Done")} variant="ghost" color={colors.textMuted} onPress={onClose} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
            <AppText variant="label">{t("mobile.edu.complain.whatsWrong", "What's wrong?")}</AppText>
            <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
              {reasons.map((r) => {
                const on = reason === r.value;
                return (
                  <Pressable
                    key={r.value}
                    onPress={() => setReason(r.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${r.label}. ${r.hint}`}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.md,
                      minHeight: 52,
                      paddingVertical: spacing.sm,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.lg,
                      borderWidth: 1.5,
                      borderColor: on ? a.color : colors.border,
                      backgroundColor: on ? alpha(a.color, "14") : "transparent",
                    }}
                  >
                    <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={on ? a.text : colors.textMuted} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="label">{r.label}</AppText>
                      <AppText variant="caption" tone="muted">
                        {r.hint}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              label={t("mobile.edu.complain.details", "What happened?")}
              value={details}
              onChangeText={(v) => setDetails(v.slice(0, SUPPORT_LIMITS.bodyMax))}
              multiline
              placeholder={t("mobile.edu.complain.detailsPlaceholder", "When it happened and what you saw. Only our team reads this.")}
              hint={
                tooShort
                  ? t("mobile.edu.complain.minChars", "At least {count} characters.", { count: t.number(SUPPORT_LIMITS.bodyMin) })
                  : t("mobile.edu.complain.private", "The teacher isn't told who sent it.")
              }
              style={{ minHeight: 110, textAlignVertical: "top" }}
            />
            <GradientButton
              title={t("mobile.edu.complain.send", "Send")}
              icon="send"
              loadingTitle={t("mobile.edu.complain.sending", "Sending…")}
              loading={create.isPending}
              disabled={!reason || tooShort}
              gradient={[a.strong, a.deep]}
              onPress={() => void send()}
            />
            <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={colors.textMuted} onPress={onClose} />
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
