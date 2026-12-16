/**
 * A banned or suspended member's one screen (PDF 9, "account suspension and
 * appeal workflows"). Signing in with the right password gives an appeal
 * token instead of a session; this shows the reason, the appeal and the
 * team's replies, and sends the appeal. GET/POST /api/user/auth/appeal.
 */
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AuthShell } from "@/features/auth";
import { api, errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, GradientButton, TextField } from "@/ui";

interface State {
  status: "BANNED" | "SUSPENDED" | "ACTIVE";
  reason: string | null;
  until: string | null;
  appeal: { ref: string; status: string; createdAt: string; replies: Array<{ from: "MEMBER" | "TEAM"; body: string; at: string }> } | null;
}

export default function AppealScreen() {
  const { spacing, colors } = useTheme();
  const t = useT();
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  const [state, setState] = useState<State | null>(null);
  const [expired, setExpired] = useState(!token);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setState(await api.get<State>("/api/user/auth/appeal", { token }));
    } catch {
      setExpired(true);
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      await api.post<{ ok: true; ref: string }>("/api/user/auth/appeal", { token, message });
      setMessage("");
      setNote(t("mobile.appeal.sent", "Sent. The team will review it; sign in again later to see their reply here."));
      await load();
    } catch (err) {
      if (isApiError(err) && err.status === 401) setExpired(true);
      else setNote(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const back = () => router.replace("/login");
  if (expired || (state && state.status === "ACTIVE")) {
    return (
      <AuthShell title={t("mobile.appeal.title", "Appeal")} onBack={back}>
        <AppText tone="muted" style={{ fontSize: 15, lineHeight: 21 }}>
          {state?.status === "ACTIVE"
            ? t("mobile.appeal.active", "Your account is active again. Sign in.")
            : t("mobile.appeal.expired", "This page has expired. Sign in again with your email and password to see your appeal or send one.")}
        </AppText>
        <GradientButton title={t("mobile.appeal.signIn", "Sign in")} onPress={back} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("mobile.appeal.title", "Appeal")} subtitle={t("mobile.appeal.lede", "Tell the team why this decision should be changed.")} onBack={back}>
      {state ? (
        <View style={{ gap: spacing.md }}>
          <Card color={statusColors.warning} tinted>
            <AppText style={{ fontWeight: "700", fontSize: 15, lineHeight: 20 }}>
              {state.status === "BANNED"
                ? t("mobile.appeal.banned", "Your account is banned.")
                : t("mobile.appeal.suspended", "Your account is suspended until {date}.", { date: state.until ? t.date(state.until) : "" })}
            </AppText>
            {state.reason ? <AppText style={{ fontSize: 14, lineHeight: 20 }}>{t("mobile.appeal.reason", "Reason: {reason}", { reason: state.reason })}</AppText> : null}
          </Card>
          {state.appeal?.replies.map((r, i) => (
            <Card key={i} color={r.from === "TEAM" ? statusColors.gold : undefined} tinted={r.from === "TEAM"}>
              <AppText variant="caption" tone="muted">
                {r.from === "TEAM" ? t("mobile.appeal.fromTeam", "The team") : t("mobile.appeal.fromYou", "You")}
              </AppText>
              <AppText selectable style={{ fontSize: 14.5, lineHeight: 20, color: colors.text }}>
                {r.body}
              </AppText>
            </Card>
          ))}
          <TextField
            label={state.appeal ? t("mobile.appeal.addMore", "Add to your appeal") : t("mobile.appeal.why", "Why should we change this decision?")}
            value={message}
            onChangeText={(v) => setMessage(v.slice(0, 5000))}
            multiline
            style={{ minHeight: 120 }}
          />
          {note ? <AppText tone="muted" accessibilityLiveRegion="polite">{note}</AppText> : null}
          <Button title={t("mobile.appeal.send", "Send appeal")} loading={busy} disabled={message.trim().length < 20} onPress={() => void send()} />
        </View>
      ) : (
        <AppText tone="muted">{t("mobile.appeal.loading", "Loading…")}</AppText>
      )}
    </AuthShell>
  );
}
