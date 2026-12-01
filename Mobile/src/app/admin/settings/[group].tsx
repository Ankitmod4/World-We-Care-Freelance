import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { adminKey, ImageField, settingsAdmin, useAdminCan, useAdminMutation, useAdminQuery, type SettingsGroup } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme, type AreaName } from "@/theme";
import { AppText, Button, Card, Checkbox, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, SelectField, StatTile, StatusPill, StickyBar, TextField } from "@/ui";

type Value = string | number | boolean;

type Field =
  | { key: string; label: string; kind: "text" | "multiline" | "email" | "url"; hint?: string; placeholder?: string }
  | { key: string; label: string; kind: "secret"; hint?: string }
  | { key: string; label: string; kind: "number"; min: number; max: number; hint?: string }
  | { key: string; label: string; kind: "bool"; hint?: string }
  | { key: string; label: string; kind: "select"; options: readonly { value: string; label: string }[]; hint?: string }
  | { key: string; label: string; kind: "image"; category: string; hint?: string };

interface GroupDef {
  title: string;
  subtitle: string;
  area: AreaName;
  sections: readonly { title: string; hint?: string; fields: readonly Field[] }[];
}

const GROUPS: Record<SettingsGroup, GroupDef> = {
  general: {
    title: "General ⚙️",
    subtitle: "How the site introduces itself",
    area: "admin",
    sections: [
      {
        title: "Identity",
        fields: [
          { key: "general.siteName", label: "Site name", kind: "text" },
          { key: "general.tagline", label: "Tagline", kind: "text" },
          { key: "general.description", label: "Description", kind: "multiline", hint: "Used for search engines and link previews." },
          { key: "general.supportEmail", label: "Support email", kind: "email" },
        ],
      },
      {
        title: "Logo",
        fields: [
          { key: "general.textLogo", label: "Text logo", kind: "text", hint: "Shown when there's no image logo." },
          { key: "general.logoUrl", label: "Logo image", kind: "image", category: "branding" },
          { key: "general.faviconUrl", label: "Favicon", kind: "image", category: "branding" },
          { key: "general.svgLogo", label: "SVG logo markup", kind: "multiline", hint: "Paste SVG code (optional)." },
        ],
      },
    ],
  },
  email: {
    title: "Email delivery ✉️",
    subtitle: "Verification, reset and receipts depend on this",
    area: "notifications",
    sections: [
      {
        title: "Provider",
        fields: [
          { key: "email.enabled", label: "Send emails", kind: "bool", hint: "When off, nothing is sent (verification links included)." },
          { key: "email.provider", label: "Provider", kind: "select", options: [{ value: "resend", label: "Resend" }] },
          { key: "email.resendApiKey", label: "Resend API key", kind: "secret", hint: "Shown masked. Leave as is to keep the current key." },
        ],
      },
      {
        title: "Sender",
        fields: [
          { key: "email.fromEmail", label: "From email", kind: "email" },
          { key: "email.fromName", label: "From name", kind: "text" },
          { key: "email.replyToEmail", label: "Reply-to email", kind: "email" },
        ],
      },
    ],
  },
  storage: {
    title: "Storage & uploads ☁️",
    subtitle: "Where files go and how big they can be",
    area: "search",
    sections: [
      {
        title: "Location",
        fields: [
          { key: "storage.provider", label: "Provider", kind: "select", options: [{ value: "local", label: "Local disk" }] },
          { key: "storage.localPath", label: "Local path", kind: "text" },
          { key: "storage.publicBaseUrl", label: "Public base URL (CDN)", kind: "url", hint: "Prefixed to upload URLs. Leave blank to serve from the site." },
        ],
      },
      {
        title: "Limits",
        fields: [
          { key: "storage.maxFileMB", label: "Max image size (MB)", kind: "number", min: 1, max: 1024 },
          { key: "storage.maxVideoMB", label: "Max video size (MB)", kind: "number", min: 1, max: 100000 },
          { key: "storage.maxVideoSeconds", label: "Max video length (seconds)", kind: "number", min: 0, max: 86400, hint: "0 = no limit." },
        ],
      },
    ],
  },
  cache: {
    title: "Cache ⚡",
    subtitle: "Keeps settings fast to read",
    area: "search",
    sections: [
      {
        title: "Settings cache",
        fields: [
          { key: "cache.enabled", label: "Cache enabled", kind: "bool" },
          { key: "cache.defaultTtlSeconds", label: "Keep for (seconds)", kind: "number", min: 5, max: 3600 },
        ],
      },
    ],
  },
  stream: {
    title: "Streaming server 📡",
    subtitle: "MediaMTX connection and broadcast rules",
    area: "live",
    sections: [
      {
        title: "Rules",
        fields: [
          { key: "stream.enabled", label: "Live streaming on", kind: "bool" },
          { key: "stream.requireEmailVerified", label: "Only members with a confirmed email can go live", kind: "bool" },
          { key: "stream.autoRecord", label: "Record new broadcasts by default", kind: "bool" },
          { key: "stream.defaultVisibility", label: "Default visibility", kind: "select", options: [{ value: "PUBLIC", label: "Public" }, { value: "UNLISTED", label: "Unlisted" }] },
          { key: "stream.maxDurationMin", label: "Max duration (minutes)", kind: "number", min: 5, max: 1440 },
          { key: "stream.maxConcurrentPerUser", label: "Max broadcasts at once per member", kind: "number", min: 1, max: 10 },
          { key: "stream.maxHeight", label: "Max video height (px)", kind: "number", min: 240, max: 2160 },
          { key: "stream.recordingRetentionDays", label: "Keep recordings (days)", kind: "number", min: 0, max: 3650 },
        ],
      },
      {
        title: "Server",
        hint: "Saving needs an owner or admin.",
        fields: [
          { key: "stream.publicUrl", label: "Public URL", kind: "url" },
          { key: "stream.playbackUrl", label: "Playback URL", kind: "url" },
          { key: "stream.pathPrefix", label: "Path prefix", kind: "text", placeholder: "live/" },
          { key: "stream.apiUrl", label: "API URL", kind: "url" },
          { key: "stream.apiUser", label: "API user", kind: "text" },
          { key: "stream.apiPass", label: "API password", kind: "secret", hint: "Shown masked. Leave as is to keep it." },
          { key: "stream.allowedIps", label: "Allowed IPs", kind: "text", hint: "Comma-separated; blank = any." },
        ],
      },
    ],
  },
};

function isGroup(v: string | undefined): v is SettingsGroup {
  return v === "general" || v === "email" || v === "storage" || v === "cache" || v === "stream";
}
function toRecord(obj: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj));
}
const isMasked = (v: unknown) => typeof v === "string" && v.includes("•");

function CacheExtras() {
  const { spacing } = useTheme();
  const a = useArea("search");
  const q = useAdminQuery(adminKey("settings", "cache"), settingsAdmin.cache);
  const purge = useAdminMutation(() => settingsAdmin.purgeCache(), { success: "Cache cleared.", invalidate: [["admin", "settings", "cache"]] });
  return (
    <FormSection title="Live cache" color={a.strong}>
      {(q.data?.stats ?? []).map((s) => (
        <View key={s.name} style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="label" style={{ flex: 1 }}>
              {s.name}
            </AppText>
            <StatusPill label={s.warm ? "Warm" : "Cold"} color={s.warm ? statusColors.success : statusColors.neutral} />
          </View>
          <AppText variant="caption" tone="muted">
            {s.description} · {s.entries} entries · TTL {s.ttlSeconds}s{s.ageSeconds !== null ? ` · ${s.ageSeconds}s old` : ""}
          </AppText>
        </View>
      ))}
      <Button title="Clear cache now" icon="delete-sweep" variant="secondary" color={a.color} loading={purge.isPending} onPress={() => purge.mutate(undefined)} style={{ alignSelf: "flex-start" }} />
    </FormSection>
  );
}

function StreamHealth() {
  const { spacing } = useTheme();
  const a = useArea("live");
  const check = useAdminMutation(() => settingsAdmin.streamHealth(), { invalidate: [] });
  const h = check.data;
  return (
    <FormSection title="Connection check" color={a.strong}>
      <Button title="Check the streaming server" icon="network-check" variant="tonal" color={a.color} textColor={a.text} loading={check.isPending} onPress={() => check.mutate(undefined)} style={{ alignSelf: "flex-start" }} />
      {h ? (
        <View style={{ gap: spacing.sm }}>
          <StatusPill label={h.ok ? "All good" : h.configured ? "Problem found" : "Not configured"} color={h.ok ? statusColors.success : statusColors.danger} />
          {h.steps.map((s) => (
            <View key={s.step} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
              <Icon name={s.ok ? "check-circle" : "error-outline"} size={18} color={s.ok ? statusColors.success : statusColors.danger} />
              <View style={{ flex: 1 }}>
                <AppText variant="label">{s.label}</AppText>
                {s.detail ? (
                  <AppText variant="caption" tone="muted">
                    {s.detail}
                  </AppText>
                ) : null}
              </View>
            </View>
          ))}
          <AppText variant="caption" tone="muted">
            {h.pathCount ?? "–"} paths · {h.sessionCount ?? "–"} sessions · checked {timeAgo(h.checkedAt)}
          </AppText>
        </View>
      ) : null}
    </FormSection>
  );
}

function StorageExtras({ bodyLimitMB }: { bodyLimitMB: number | undefined }) {
  const { spacing } = useTheme();
  const a = useArea("search");
  const limits = useAdminQuery(adminKey("video-limits"), settingsAdmin.videoLimits);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      <StatTile emoji="📦" value={bodyLimitMB !== undefined ? `${bodyLimitMB} MB` : "–"} label="Server upload ceiling" color={a.color} />
      <StatTile emoji="🎬" value={limits.data ? `${limits.data.maxMB} MB` : "–"} label="Video limit in force" color={a.color} />
      <StatTile emoji="⏱️" value={limits.data ? (limits.data.maxSeconds ? `${limits.data.maxSeconds}s` : "No limit") : "–"} label="Video length" color={a.color} />
    </View>
  );
}

export default function SettingsGroupScreen() {
  const { spacing } = useTheme();
  const params = useLocalSearchParams<{ group: string }>();
  const group: SettingsGroup = isGroup(params.group) ? params.group : "general";
  const def = GROUPS[group];
  const a = useArea(def.area);
  const key = adminKey("settings", group);
  // PUT /api/admin/settings/stream refuses MODERATOR; every other group is open to all roles.
  const canStream = useAdminCan("streamSettings");
  const readOnly = group === "stream" && !canStream;

  const q = useAdminQuery(key, async () => {
    switch (group) {
      case "general": {
        const r = await settingsAdmin.general();
        return { values: toRecord(r.values), meta: {} as Record<string, unknown> };
      }
      case "email": {
        const r = await settingsAdmin.email();
        return { values: toRecord(r.values), meta: { hasKey: r.hasKey } as Record<string, unknown> };
      }
      case "storage": {
        const r = await settingsAdmin.storage();
        return { values: toRecord(r.values), meta: { bodyLimitMB: r.bodyLimitMB } as Record<string, unknown> };
      }
      case "cache": {
        const r = await settingsAdmin.cache();
        return { values: toRecord(r.values), meta: {} as Record<string, unknown> };
      }
      case "stream": {
        const r = await settingsAdmin.stream();
        return { values: toRecord(r.values), meta: { hasPass: r.hasPass } as Record<string, unknown> };
      }
    }
  });

  const fields = useMemo(() => def.sections.flatMap((s) => s.fields), [def]);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [base, setBase] = useState<Record<string, Value>>({});

  // Load once per group so a refetch never overwrites what's being typed.
  useEffect(() => {
    if (!q.data) return;
    const v: Record<string, Value> = {};
    for (const f of fields) {
      const raw = q.data.values[f.key];
      if (f.kind === "bool") v[f.key] = raw === true;
      else if (f.kind === "number") v[f.key] = typeof raw === "number" ? raw : Number(raw ?? 0) || 0;
      else v[f.key] = typeof raw === "string" ? raw : raw === undefined || raw === null ? "" : String(raw);
    }
    setValues(v);
    setBase(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.dataUpdatedAt, group]);

  const changed = Object.keys(values).filter((k) => values[k] !== base[k]);
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.kind === "number" && (typeof v !== "number" || !Number.isFinite(v) || v < f.min || v > f.max)) errors[f.key] = `Between ${f.min} and ${f.max}.`;
    if (f.kind === "email" && typeof v === "string" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.key] = "Not a valid email.";
    if (f.kind === "url" && typeof v === "string" && v && !/^https?:\/\//i.test(v)) errors[f.key] = "Must start with http:// or https://";
  }
  const blocker = Object.values(errors)[0] ?? null;

  const save = useAdminMutation((body: Record<string, Value>) => settingsAdmin.saveGroup(group, body), {
    success: (r) => `Saved ${r.updated} setting${r.updated === 1 ? "" : "s"} ✨`,
    invalidate: [key, ["admin", "video-limits"]],
    onSuccess: () => setBase(values),
  });

  const submit = async () => {
    const body: Record<string, Value> = {};
    for (const k of changed) {
      const v = values[k];
      if (v === undefined) continue;
      const f = fields.find((x) => x.key === k);
      if (f?.kind === "secret" && (isMasked(v) || v === "")) continue; // never send the masked read-back
      body[k] = v;
    }
    if (group === "email" && body["email.enabled"] === false && !(await confirmAction({ title: "Turn email off?", message: "Verification and password-reset emails stop being sent.", confirmText: "Turn off", destructive: true }))) return;
    save.mutate(body);
  };

  const set = (k: string, v: Value) => setValues((prev) => ({ ...prev, [k]: v }));

  const renderField = (f: Field) => {
    const v = values[f.key];
    switch (f.kind) {
      case "bool":
        return <Checkbox key={f.key} checked={v === true} onChange={(c) => set(f.key, c)} label={f.label} />;
      case "number":
        return (
          <TextField
            key={f.key}
            label={f.label}
            value={typeof v === "number" ? String(v) : ""}
            onChangeText={(t) => set(f.key, Number(t.replace(/[^\d]/g, "")) || 0)}
            keyboardType="number-pad"
            hint={f.hint ?? `${f.min}–${f.max}`}
            error={errors[f.key]}
          />
        );
      case "select":
        return <SelectField key={f.key} label={f.label} value={typeof v === "string" ? v : ""} options={f.options} onChange={(x) => set(f.key, x)} hint={f.hint} />;
      case "image":
        return <ImageField key={f.key} label={f.label} value={typeof v === "string" && v ? v : null} onChange={(u) => set(f.key, u ?? "")} category={f.category} color={a.color} aspect={[3, 1]} hint={f.hint} />;
      case "secret":
        return (
          <TextField
            key={f.key}
            label={f.label}
            value={typeof v === "string" ? v : ""}
            onChangeText={(t) => set(f.key, t)}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={!isMasked(v)}
            hint={f.hint}
            leading={<Icon name="key" size={18} />}
          />
        );
      default:
        return (
          <TextField
            key={f.key}
            label={f.label}
            value={typeof v === "string" ? v : ""}
            onChangeText={(t) => set(f.key, t)}
            placeholder={f.kind === "text" || f.kind === "multiline" ? f.placeholder : undefined}
            multiline={f.kind === "multiline"}
            autoCapitalize={f.kind === "email" || f.kind === "url" ? "none" : "sentences"}
            keyboardType={f.kind === "email" ? "email-address" : f.kind === "url" ? "url" : "default"}
            hint={f.hint}
            error={errors[f.key]}
            style={f.kind === "multiline" ? { minHeight: 90, textAlignVertical: "top", paddingVertical: spacing.md } : undefined}
          />
        );
    }
  };

  if (q.isPending) return <LoadingView />;
  if (!q.data) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const meta = q.data.meta;

  return (
    <Page
      area={def.area}
      title={def.title}
      subtitle={def.subtitle}
      footer={
        changed.length && !readOnly ? (
          <StickyBar status={blocker ?? `${changed.length} change${changed.length === 1 ? "" : "s"} · ready to save ✨`} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title="Save settings" loadingTitle="Saving…" loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
          </StickyBar>
        ) : undefined
      }
    >
      {readOnly ? (
        <Card color={statusColors.neutral} tinted>
          <AppText variant="label">Read-only: only an owner or admin can change the streaming settings.</AppText>
        </Card>
      ) : null}
      {group === "email" ? (
        <Card color={meta.hasKey ? statusColors.success : statusColors.warning} tinted>
          <AppText variant="label">{meta.hasKey ? "An API key is saved." : "No API key yet — emails can't be sent."}</AppText>
        </Card>
      ) : null}
      {group === "stream" && meta.hasPass === false ? (
        <Card color={statusColors.warning} tinted>
          <AppText variant="label">No API password saved yet.</AppText>
        </Card>
      ) : null}
      {group === "storage" ? <StorageExtras bodyLimitMB={typeof meta.bodyLimitMB === "number" ? meta.bodyLimitMB : undefined} /> : null}

      {def.sections.map((s, i) => (
        <FormSection key={s.title} step={i + 1} title={s.title} hint={s.hint} color={a.strong}>
          {s.fields.map(renderField)}
        </FormSection>
      ))}

      {group === "cache" ? <CacheExtras /> : null}
      {group === "stream" ? <StreamHealth /> : null}
    </Page>
  );
}
