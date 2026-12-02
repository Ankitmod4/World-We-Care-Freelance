import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { adminKey, ImageField, settingsAdmin, useAdminCan, useAdminMutation, useAdminQuery, type SettingsGroup } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme, type AreaName } from "@/theme";
import { AppText, Button, Card, Checkbox, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, SelectField, StatTile, StatusPill, StickyBar, TextField } from "@/ui";

type Value = string | number | boolean;

type Field =
  | { key: string; label: Msg; kind: "text" | "multiline" | "email" | "url"; hint?: Msg; placeholder?: string | Msg }
  | { key: string; label: Msg; kind: "secret"; hint?: Msg }
  | { key: string; label: Msg; kind: "number"; min: number; max: number; hint?: Msg }
  | { key: string; label: Msg; kind: "bool"; hint?: Msg }
  | { key: string; label: Msg; kind: "select"; options: readonly { value: string; label: string | Msg }[]; hint?: Msg }
  | { key: string; label: Msg; kind: "image"; category: string; hint?: Msg };

interface GroupDef {
  title: Msg;
  subtitle: Msg;
  area: AreaName;
  sections: readonly { title: Msg; hint?: Msg; fields: readonly Field[] }[];
}

const GROUPS: Record<SettingsGroup, GroupDef> = {
  general: {
    title: msg("mobile.admin.settings.general.title", "General ⚙️"),
    subtitle: msg("mobile.admin.settings.general.subtitle", "How the site introduces itself"),
    area: "admin",
    sections: [
      {
        title: msg("mobile.admin.settings.general.sectionIdentity", "Identity"),
        fields: [
          { key: "general.siteName", label: msg("mobile.admin.settings.general.siteName", "Site name"), kind: "text" },
          { key: "general.tagline", label: msg("mobile.admin.settings.general.tagline", "Tagline"), kind: "text" },
          { key: "general.description", label: msg("mobile.admin.settings.general.description", "Description"), kind: "multiline", hint: msg("mobile.admin.settings.general.descriptionHint", "Used for search engines and link previews.") },
          { key: "general.supportEmail", label: msg("mobile.admin.settings.general.supportEmail", "Support email"), kind: "email" },
        ],
      },
      {
        title: msg("mobile.admin.settings.general.sectionLogo", "Logo"),
        fields: [
          { key: "general.textLogo", label: msg("mobile.admin.settings.general.textLogo", "Text logo"), kind: "text", hint: msg("mobile.admin.settings.general.textLogoHint", "Shown when there's no image logo.") },
          { key: "general.logoUrl", label: msg("mobile.admin.settings.general.logoUrl", "Logo image"), kind: "image", category: "logos" },
          { key: "general.faviconUrl", label: msg("mobile.admin.settings.general.faviconUrl", "Favicon"), kind: "image", category: "favicons" },
          { key: "general.svgLogo", label: msg("mobile.admin.settings.general.svgLogo", "SVG logo markup"), kind: "multiline", hint: msg("mobile.admin.settings.general.svgLogoHint", "Paste SVG code (optional).") },
        ],
      },
    ],
  },
  email: {
    title: msg("mobile.admin.settings.email.title", "Email delivery ✉️"),
    subtitle: msg("mobile.admin.settings.email.subtitle", "Verification, reset and receipts depend on this"),
    area: "notifications",
    sections: [
      {
        title: msg("mobile.admin.settings.email.sectionProvider", "Provider"),
        fields: [
          { key: "email.enabled", label: msg("mobile.admin.settings.email.enabled", "Send emails"), kind: "bool", hint: msg("mobile.admin.settings.email.enabledHint", "When off, nothing is sent (verification links included).") },
          { key: "email.provider", label: msg("mobile.admin.settings.email.provider", "Provider"), kind: "select", options: [{ value: "resend", label: "Resend" }] },
          { key: "email.resendApiKey", label: msg("mobile.admin.settings.email.resendApiKey", "Resend API key"), kind: "secret", hint: msg("mobile.admin.settings.email.resendApiKeyHint", "Shown masked. Leave as is to keep the current key.") },
        ],
      },
      {
        title: msg("mobile.admin.settings.email.sectionSender", "Sender"),
        fields: [
          { key: "email.fromEmail", label: msg("mobile.admin.settings.email.fromEmail", "From email"), kind: "email" },
          { key: "email.fromName", label: msg("mobile.admin.settings.email.fromName", "From name"), kind: "text" },
          { key: "email.replyToEmail", label: msg("mobile.admin.settings.email.replyToEmail", "Reply-to email"), kind: "email" },
        ],
      },
    ],
  },
  storage: {
    title: msg("mobile.admin.settings.storage.title", "Storage & uploads ☁️"),
    subtitle: msg("mobile.admin.settings.storage.subtitle", "Where files go and how big they can be"),
    area: "search",
    sections: [
      {
        title: msg("mobile.admin.settings.storage.sectionLocation", "Location"),
        fields: [
          { key: "storage.provider", label: msg("mobile.admin.settings.storage.provider", "Provider"), kind: "select", options: [{ value: "local", label: msg("mobile.admin.settings.storage.providerOptionLocalDisk", "Local disk") }] },
          { key: "storage.localPath", label: msg("mobile.admin.settings.storage.localPath", "Local path"), kind: "text" },
          { key: "storage.publicBaseUrl", label: msg("mobile.admin.settings.storage.publicBaseUrl", "Public base URL (CDN)"), kind: "url", hint: msg("mobile.admin.settings.storage.publicBaseUrlHint", "Prefixed to upload URLs. Leave blank to serve from the site.") },
        ],
      },
      {
        title: msg("mobile.admin.settings.storage.sectionLimits", "Limits"),
        fields: [
          { key: "storage.maxFileMB", label: msg("mobile.admin.settings.storage.maxFileMB", "Max image size (MB)"), kind: "number", min: 1, max: 1024 },
          { key: "storage.maxVideoMB", label: msg("mobile.admin.settings.storage.maxVideoMB", "Max video size (MB)"), kind: "number", min: 1, max: 100000 },
          { key: "storage.maxVideoSeconds", label: msg("mobile.admin.settings.storage.maxVideoSeconds", "Max video length (seconds)"), kind: "number", min: 0, max: 86400, hint: msg("mobile.admin.settings.storage.maxVideoSecondsHint", "0 = no limit.") },
        ],
      },
    ],
  },
  cache: {
    title: msg("mobile.admin.settings.cache.title", "Cache ⚡"),
    subtitle: msg("mobile.admin.settings.cache.subtitle", "Keeps settings fast to read"),
    area: "search",
    sections: [
      {
        title: msg("mobile.admin.settings.cache.sectionSettingsCache", "Settings cache"),
        fields: [
          { key: "cache.enabled", label: msg("mobile.admin.settings.cache.enabled", "Cache enabled"), kind: "bool" },
          { key: "cache.defaultTtlSeconds", label: msg("mobile.admin.settings.cache.defaultTtlSeconds", "Keep for (seconds)"), kind: "number", min: 5, max: 3600 },
        ],
      },
    ],
  },
  stream: {
    title: msg("mobile.admin.settings.stream.title", "Streaming server 📡"),
    subtitle: msg("mobile.admin.settings.stream.subtitle", "MediaMTX connection and broadcast rules"),
    area: "live",
    sections: [
      {
        title: msg("mobile.admin.settings.stream.sectionRules", "Rules"),
        fields: [
          { key: "stream.enabled", label: msg("mobile.admin.settings.stream.enabled", "Live streaming on"), kind: "bool" },
          { key: "stream.requireEmailVerified", label: msg("mobile.admin.settings.stream.requireEmailVerified", "Only members with a confirmed email can go live"), kind: "bool" },
          { key: "stream.autoRecord", label: msg("mobile.admin.settings.stream.autoRecord", "Record new broadcasts by default"), kind: "bool" },
          { key: "stream.defaultVisibility", label: msg("mobile.admin.settings.stream.defaultVisibility", "Default visibility"), kind: "select", options: [{ value: "PUBLIC", label: msg("mobile.admin.settings.stream.defaultVisibilityOptionPublic", "Public") }, { value: "UNLISTED", label: msg("mobile.admin.settings.stream.defaultVisibilityOptionUnlisted", "Unlisted") }] },
          { key: "stream.maxDurationMin", label: msg("mobile.admin.settings.stream.maxDurationMin", "Max duration (minutes)"), kind: "number", min: 5, max: 1440 },
          { key: "stream.maxConcurrentPerUser", label: msg("mobile.admin.settings.stream.maxConcurrentPerUser", "Max broadcasts at once per member"), kind: "number", min: 1, max: 10 },
          { key: "stream.maxHeight", label: msg("mobile.admin.settings.stream.maxHeight", "Max video height (px)"), kind: "number", min: 240, max: 2160 },
          { key: "stream.recordingRetentionDays", label: msg("mobile.admin.settings.stream.recordingRetentionDays", "Keep recordings (days)"), kind: "number", min: 0, max: 3650 },
        ],
      },
      {
        title: msg("mobile.admin.settings.stream.sectionServer", "Server"),
        hint: msg("mobile.admin.settings.stream.sectionServerHint", "Saving needs an owner or admin."),
        fields: [
          { key: "stream.publicUrl", label: msg("mobile.admin.settings.stream.publicUrl", "Public URL"), kind: "url" },
          { key: "stream.playbackUrl", label: msg("mobile.admin.settings.stream.playbackUrl", "Playback URL"), kind: "url" },
          { key: "stream.pathPrefix", label: msg("mobile.admin.settings.stream.pathPrefix", "Path prefix"), kind: "text", placeholder: "live/" },
          { key: "stream.apiUrl", label: msg("mobile.admin.settings.stream.apiUrl", "API URL"), kind: "url" },
          { key: "stream.apiUser", label: msg("mobile.admin.settings.stream.apiUser", "API user"), kind: "text" },
          { key: "stream.apiPass", label: msg("mobile.admin.settings.stream.apiPass", "API password"), kind: "secret", hint: msg("mobile.admin.settings.stream.apiPassHint", "Shown masked. Leave as is to keep it.") },
          { key: "stream.allowedIps", label: msg("mobile.admin.settings.stream.allowedIps", "Allowed IPs"), kind: "text", hint: msg("mobile.admin.settings.stream.allowedIpsHint", "Comma-separated; blank = any.") },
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
  const t = useT();
  const a = useArea("search");
  const q = useAdminQuery(adminKey("settings", "cache"), settingsAdmin.cache);
  const purge = useAdminMutation(() => settingsAdmin.purgeCache(), { success: t("mobile.admin.settings.form.cacheCleared", "Cache cleared."), invalidate: [["admin", "settings", "cache"]] });
  return (
    <FormSection title={t("mobile.admin.settings.form.liveCache", "Live cache")} color={a.strong}>
      {(q.data?.stats ?? []).map((s) => (
        <View key={s.name} style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="label" style={{ flex: 1 }}>
              {s.name}
            </AppText>
            <StatusPill label={s.warm ? t("mobile.admin.settings.form.warm", "Warm") : t("mobile.admin.settings.form.cold", "Cold")} color={s.warm ? statusColors.success : statusColors.neutral} />
          </View>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.settings.form.cacheStats", "{description} · {entries} entries · TTL {ttl}s", { description: s.description, entries: t.number(s.entries), ttl: s.ttlSeconds })}
            {s.ageSeconds !== null ? t("mobile.admin.settings.form.cacheAge", " · {age}s old", { age: s.ageSeconds }) : ""}
          </AppText>
        </View>
      ))}
      <Button title={t("mobile.admin.settings.form.clearCache", "Clear cache now")} icon="delete-sweep" variant="secondary" color={a.color} loading={purge.isPending} onPress={() => purge.mutate(undefined)} style={{ alignSelf: "flex-start" }} />
    </FormSection>
  );
}

function StreamHealth() {
  const { spacing } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("live");
  const check = useAdminMutation(() => settingsAdmin.streamHealth(), { invalidate: [] });
  const h = check.data;
  return (
    <FormSection title={t("mobile.admin.settings.form.connectionCheck", "Connection check")} color={a.strong}>
      <Button title={t("mobile.admin.settings.form.checkStream", "Check the streaming server")} icon="network-check" variant="tonal" color={a.color} textColor={a.text} loading={check.isPending} onPress={() => check.mutate(undefined)} style={{ alignSelf: "flex-start" }} />
      {h ? (
        <View style={{ gap: spacing.sm }}>
          <StatusPill label={h.ok ? t("mobile.admin.settings.form.allGood", "All good") : h.configured ? t("mobile.admin.settings.form.problemFound", "Problem found") : t("mobile.admin.settings.form.notConfigured", "Not configured")} color={h.ok ? statusColors.success : statusColors.danger} />
          {h.steps.map((s) => (
            <View key={s.step} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
              <Icon name={s.ok ? "check-circle" : "error-outline"} size={18} color={s.ok ? stText.success : stText.danger} />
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
            {t("mobile.admin.settings.form.streamStats", "{paths} paths · {sessions} sessions · checked {ago}", { paths: h.pathCount ?? "–", sessions: h.sessionCount ?? "–", ago: timeAgo(h.checkedAt) })}
          </AppText>
        </View>
      ) : null}
    </FormSection>
  );
}

function StorageExtras({ bodyLimitMB }: { bodyLimitMB: number | undefined }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("search");
  const limits = useAdminQuery(adminKey("video-limits"), settingsAdmin.videoLimits);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      <StatTile emoji="📦" value={bodyLimitMB !== undefined ? t("mobile.admin.settings.form.mb", "{size} MB", { size: t.number(bodyLimitMB) }) : "–"} label={t("mobile.admin.settings.form.uploadCeiling", "Server upload ceiling")} color={a.color} />
      <StatTile emoji="🎬" value={limits.data ? t("mobile.admin.settings.form.mb", "{size} MB", { size: t.number(limits.data.maxMB) }) : "–"} label={t("mobile.admin.settings.form.videoLimit", "Video limit in force")} color={a.color} />
      <StatTile emoji="⏱️" value={limits.data ? (limits.data.maxSeconds ? t("mobile.admin.settings.form.seconds", "{seconds}s", { seconds: t.number(limits.data.maxSeconds) }) : t("mobile.admin.settings.form.noLimit", "No limit")) : "–"} label={t("mobile.admin.settings.form.videoLength", "Video length")} color={a.color} />
    </View>
  );
}

export default function SettingsGroupScreen() {
  const { spacing } = useTheme();
  const t = useT();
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
  // The video size cap can't exceed this build's request-body limit (the server says the same).
  const bodyLimit = q.data?.meta.bodyLimitMB;
  const maxFor = (f: Extract<Field, { kind: "number" }>) => (f.key === "storage.maxVideoMB" && typeof bodyLimit === "number" ? bodyLimit : f.max);
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.kind === "number" && (typeof v !== "number" || !Number.isFinite(v) || v < f.min || v > maxFor(f))) errors[f.key] = t("mobile.admin.settings.form.between", "Between {min} and {max}.", { min: f.min, max: maxFor(f) });
    if (f.kind === "email" && typeof v === "string" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[f.key] = t("mobile.admin.settings.form.invalidEmail", "Not a valid email.");
    if (f.kind === "url" && typeof v === "string" && v && !/^https?:\/\//i.test(v)) errors[f.key] = t("mobile.admin.settings.form.invalidUrl", "Must start with http:// or https://");
  }
  const blocker = Object.values(errors)[0] ?? null;

  const save = useAdminMutation((body: Record<string, Value>) => settingsAdmin.saveGroup(group, body), {
    success: (r) => t.plural("mobile.admin.settings.form.saved", r.updated, { one: "Saved {count} setting ✨", other: "Saved {count} settings ✨" }),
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
    if (group === "email" && body["email.enabled"] === false && !(await confirmAction({ title: t("mobile.admin.settings.form.emailOffTitle", "Turn email off?"), message: t("mobile.admin.settings.form.emailOffMessage", "Verification and password-reset emails stop being sent."), confirmText: t("mobile.admin.settings.form.turnOff", "Turn off"), destructive: true }))) return;
    save.mutate(body);
  };

  const set = (k: string, v: Value) => setValues((prev) => ({ ...prev, [k]: v }));

  const renderField = (f: Field) => {
    const v = values[f.key];
    switch (f.kind) {
      case "bool":
        return <Checkbox key={f.key} checked={v === true} onChange={(c) => set(f.key, c)} label={t.msg(f.label)} />;
      case "number":
        return (
          <TextField
            key={f.key}
            label={t.msg(f.label)}
            value={typeof v === "number" ? String(v) : ""}
            onChangeText={(x) => set(f.key, Number(x.replace(/[^\d]/g, "")) || 0)}
            keyboardType="number-pad"
            hint={f.hint ? t.msg(f.hint) : `${f.min}–${maxFor(f)}`}
            error={errors[f.key]}
          />
        );
      case "select":
        return <SelectField key={f.key} label={t.msg(f.label)} value={typeof v === "string" ? v : ""} options={f.options.map((o) => ({ value: o.value, label: typeof o.label === "string" ? o.label : t.msg(o.label) }))} onChange={(x) => set(f.key, x)} hint={f.hint ? t.msg(f.hint) : undefined} />;
      case "image":
        return <ImageField key={f.key} label={t.msg(f.label)} value={typeof v === "string" && v ? v : null} onChange={(u) => set(f.key, u ?? "")} category={f.category} color={a.color} aspect={[3, 1]} hint={f.hint ? t.msg(f.hint) : undefined} />;
      case "secret":
        return (
          <TextField
            key={f.key}
            label={t.msg(f.label)}
            value={typeof v === "string" ? v : ""}
            onChangeText={(x) => set(f.key, x)}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={!isMasked(v)}
            hint={f.hint ? t.msg(f.hint) : undefined}
            leading={<Icon name="key" size={18} />}
          />
        );
      default:
        return (
          <TextField
            key={f.key}
            label={t.msg(f.label)}
            value={typeof v === "string" ? v : ""}
            onChangeText={(x) => set(f.key, x)}
            placeholder={(f.kind === "text" || f.kind === "multiline") && f.placeholder ? (typeof f.placeholder === "string" ? f.placeholder : t.msg(f.placeholder)) : undefined}
            multiline={f.kind === "multiline"}
            autoCapitalize={f.kind === "email" || f.kind === "url" ? "none" : "sentences"}
            keyboardType={f.kind === "email" ? "email-address" : f.kind === "url" ? "url" : "default"}
            hint={f.hint ? t.msg(f.hint) : undefined}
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
      title={t.msg(def.title)}
      subtitle={t.msg(def.subtitle)}
      footer={
        changed.length && !readOnly ? (
          <StickyBar status={blocker ?? t.plural("mobile.admin.settings.form.changesReady", changed.length, { one: "{count} change · ready to save ✨", other: "{count} changes · ready to save ✨" })} statusTone={blocker ? "danger" : "success"}>
            <GradientButton title={t("mobile.admin.settings.form.save", "Save settings")} loadingTitle={t("mobile.admin.settings.form.saving", "Saving…")} loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
          </StickyBar>
        ) : undefined
      }
    >
      {readOnly ? (
        <Card color={statusColors.neutral} tinted>
          <AppText variant="label">{t("mobile.admin.settings.form.readOnly", "Read-only: only an owner or admin can change the streaming settings.")}</AppText>
        </Card>
      ) : null}
      {group === "email" ? (
        <Card color={meta.hasKey ? statusColors.success : statusColors.warning} tinted>
          <AppText variant="label">{meta.hasKey ? t("mobile.admin.settings.form.apiKeySaved", "An API key is saved.") : t("mobile.admin.settings.form.noApiKey", "No API key yet — emails can't be sent.")}</AppText>
        </Card>
      ) : null}
      {group === "stream" && meta.hasPass === false ? (
        <Card color={statusColors.warning} tinted>
          <AppText variant="label">{t("mobile.admin.settings.form.noApiPassword", "No API password saved yet.")}</AppText>
        </Card>
      ) : null}
      {group === "storage" ? <StorageExtras bodyLimitMB={typeof meta.bodyLimitMB === "number" ? meta.bodyLimitMB : undefined} /> : null}

      {def.sections.map((s, i) => (
        <FormSection key={s.title.key} step={i + 1} title={t.msg(s.title)} hint={s.hint ? t.msg(s.hint) : undefined} color={a.strong}>
          {s.fields.map(renderField)}
        </FormSection>
      ))}

      {group === "cache" ? <CacheExtras /> : null}
      {group === "stream" ? <StreamHealth /> : null}
    </Page>
  );
}
