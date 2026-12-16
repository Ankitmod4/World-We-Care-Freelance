"use client";

/**
 * Live-stream categories.
 *
 * Choosing one is REQUIRED to go live, which makes this page load-
 * bearing: with no active category here, nobody can start a broadcast
 * at all. The empty state says so rather than looking like a page
 * nobody has got round to filling in.
 *
 * A category can also belong to a Cavalry section (Rescue or First
 * Responders), which brings its own rules: who may go live, a safety
 * notice shown to broadcasters and viewers, and whether donations go
 * only to verified responders and organisations.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/components/site/locale-context";
import {
  BROADCAST_RULES,
  CAVALRY_SECTIONS,
  SAFETY_NOTICE_MAX,
  SECTION_TONE,
  VERIFIED_TONE,
  cavalryLabels,
  type CavalrySection,
  type LiveBroadcastRule,
} from "../cavalry-labels";

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  streamCount: number;
  liveCount: number;
  section: CavalrySection | null;
  broadcastRule: LiveBroadcastRule;
  safetyNotice: string | null;
  donationsVerifiedOnly: boolean;
  /** New broadcasts start with the content warning ticked. */
  sensitiveDefault?: boolean;
}

/** The Cavalry half of a category form. "" is "no section". */
interface CavalryDraft {
  section: CavalrySection | "";
  broadcastRule: LiveBroadcastRule;
  safetyNotice: string;
  donationsVerifiedOnly: boolean;
  sensitiveDefault: boolean;
}

const EMPTY_CAVALRY: CavalryDraft = {
  section: "",
  broadcastRule: "ANYONE",
  safetyNotice: "",
  donationsVerifiedOnly: false,
  sensitiveDefault: false,
};

/** Request body for the Cavalry fields. Empty section and notice are sent as null to clear them. */
function cavalryBody(d: CavalryDraft) {
  return {
    section: d.section || null,
    broadcastRule: d.broadcastRule,
    safetyNotice: d.safetyNotice.trim() || null,
    donationsVerifiedOnly: d.donationsVerifiedOnly,
    sensitiveDefault: d.sensitiveDefault,
  };
}

interface EditDraft extends CavalryDraft {
  id: string;
  name: string;
  emoji: string;
  color: string;
  description: string;
  sortOrder: string;
}

function toEditDraft(c: Category): EditDraft {
  return {
    id: c.id,
    name: c.name,
    emoji: c.emoji ?? "",
    color: c.color ?? "",
    description: c.description ?? "",
    sortOrder: String(c.sortOrder),
    section: c.section ?? "",
    broadcastRule: c.broadcastRule ?? "ANYONE",
    safetyNotice: c.safetyNotice ?? "",
    donationsVerifiedOnly: c.donationsVerifiedOnly ?? false,
    sensitiveDefault: c.sensitiveDefault ?? false,
  };
}

const LABEL = "mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]";

export function AdminLiveCategoriesClient() {
  const t = useT();
  const C = cavalryLabels(t);
  const [cats, setCats] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [cavalry, setCavalry] = useState<CavalryDraft>(EMPTY_CAVALRY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditDraft | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  /** "all", or the Cavalry sections a Rescue / First Responders admin may edit. */
  const [sections, setSections] = useState<"all" | CavalrySection[]>("all");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/live-categories", { cache: "no-store" });
    const d = (await res.json().catch(() => ({ categories: [] }))) as {
      categories: Category[];
      sections?: "all" | CavalrySection[];
    };
    setCats(d.categories ?? []);
    const allowed = d.sections ?? "all";
    setSections(allowed);
    // A section admin's new categories start in their own section.
    if (allowed !== "all" && allowed[0]) {
      const first = allowed[0];
      setCavalry((c) => (c.section ? c : { ...c, section: first, ...SECTION_DEFAULTS[first] }));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    const res = await fetch("/api/admin/live-categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        emoji: emoji || null,
        color: color || null,
        description: description || null,
        sortOrder: Number.parseInt(sortOrder, 10) || 0,
        ...cavalryBody(cavalry),
      }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    setSaving(false);
    if (!res.ok) {
      setError(d.error ?? "Create failed");
      return;
    }
    setName("");
    setEmoji("");
    setColor("");
    setDescription("");
    setSortOrder("0");
    setCavalry(sections !== "all" && sections[0] ? { ...EMPTY_CAVALRY, section: sections[0], ...SECTION_DEFAULTS[sections[0]] } : EMPTY_CAVALRY);
    void load();
  };

  const patch = async (id: string, body: Record<string, unknown>) => {
    setError(null);
    const res = await fetch(`/api/admin/live-categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setError(d.error ?? "Update failed");
      return;
    }
    void load();
  };

  const startEdit = (c: Category) => {
    setEditError(null);
    setEdit(edit?.id === c.id ? null : toEditDraft(c));
  };

  const saveEdit = async () => {
    if (!edit) return;
    if (!edit.name.trim()) {
      setEditError(t("admin.cavalry.edit.nameRequired", "Give the category a name."));
      return;
    }
    setEditSaving(true);
    setEditError(null);
    const res = await fetch(`/api/admin/live-categories/${edit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: edit.name,
        emoji: edit.emoji || null,
        color: edit.color || null,
        description: edit.description || null,
        sortOrder: Number.parseInt(edit.sortOrder, 10) || 0,
        ...cavalryBody(edit),
      }),
    }).catch(() => null);
    setEditSaving(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setEditError(d?.error ?? "Update failed");
      return;
    }
    setEdit(null);
    void load();
  };

  const remove = async (c: Category) => {
    if (!window.confirm(`Delete "${c.name}"? Retiring keeps it on past broadcasts.`)) return;
    setError(null);
    const res = await fetch(`/api/admin/live-categories/${c.id}`, { method: "DELETE" });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setError(d.error ?? "Delete failed");
      return;
    }
    if (edit?.id === c.id) setEdit(null);
    void load();
  };

  const activeCount = cats?.filter((c) => c.isActive).length ?? 0;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Live categories</h1>
          <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
            Streamers must pick one before they can go live, and viewers browse by them.
          </p>
        </div>
        <Link href="/admin/live">
          <Button variant="secondary" size="sm">Back to live</Button>
        </Link>
      </div>

      {cats !== null && activeCount === 0 && (
        <div className="rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
          No active categories — <strong>nobody can start a broadcast right now</strong>,
          because choosing one is required. Add at least one below.
        </div>
      )}

      <Card>
        <CardBody className="p-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-[180px] flex-1">
              <span className={LABEL}>New category</span>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Check-ins"
              />
            </label>
            <label className="block w-20">
              <span className={LABEL}>Emoji</span>
              <Input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="☕" />
            </label>
            <label className="block w-28">
              <span className={LABEL}>Colour</span>
              <Input
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="#0ea5e9"
              />
            </label>
            <label className="block w-20">
              <span className={LABEL}>Order</span>
              <Input
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                inputMode="numeric"
              />
            </label>
            <Button onClick={create} loading={saving}>Add</Button>
          </div>
          <label className="mt-2 block">
            <span className={LABEL}>
              Description — shown under the picker when it&apos;s selected
            </span>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Quiet company while you get on with your day."
            />
          </label>
          <CavalryFields value={cavalry} onChange={setCavalry} isNew sections={sections} />
          {error && (
            <p className="mt-2 text-[12.5px] text-[color:var(--color-danger)]">{error}</p>
          )}
        </CardBody>
      </Card>

      {cats === null ? (
        <p className="text-[13px] text-[color:var(--color-text-subtle)]">Loading…</p>
      ) : cats.length === 0 ? (
        <Card>
          <CardBody>
            <p className="py-4 text-center text-[14px] text-[color:var(--color-text-muted)]">
              No categories yet.
            </p>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="divide-y divide-[color:var(--color-border-soft)] p-0">
            {cats.map((c) => (
              <div key={c.id}>
                <div
                  className={`flex items-center gap-3 px-4 py-3 ${c.isActive ? "" : "opacity-60"}`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px]"
                    style={
                      c.color
                        ? { backgroundColor: `${c.color}1f`, color: c.color }
                        : undefined
                    }
                  >
                    {c.emoji ?? "•"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium">
                      <span className="truncate">{c.name}</span>
                      {!c.isActive && (
                        <span className="rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--color-text-subtle)]">
                          Retired
                        </span>
                      )}
                      {c.liveCount > 0 && (
                        <span className="rounded-full bg-[color:var(--color-danger)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-on-danger)]">
                          {c.liveCount} live
                        </span>
                      )}
                      {c.section && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${SECTION_TONE[c.section]}`}
                        >
                          {C.sections[c.section]}
                        </span>
                      )}
                      {c.broadcastRule && c.broadcastRule !== "ANYONE" && (
                        <span className="rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--color-text-muted)]">
                          {C.ruleShort[c.broadcastRule]}
                        </span>
                      )}
                      {c.donationsVerifiedOnly && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${VERIFIED_TONE}`}
                        >
                          {C.verifiedDonations}
                        </span>
                      )}
                      {c.sensitiveDefault && (
                        <span className="rounded-full bg-[color:var(--color-warning-soft)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--color-warning-ink)]">
                          {t("admin.sensitive.categoryBadge", "Content warning")}
                        </span>
                      )}
                    </p>
                    <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                      /{c.slug} · order {c.sortOrder} · {c.streamCount}{" "}
                      {c.streamCount === 1 ? "broadcast" : "broadcasts"}
                      {c.description ? ` · ${c.description}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    aria-expanded={edit?.id === c.id}
                    className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                  >
                    {edit?.id === c.id
                      ? t("admin.cavalry.edit.close", "Close")
                      : t("admin.cavalry.edit.open", "Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void patch(c.id, { isActive: !c.isActive })}
                    className="text-[12.5px] font-medium text-[color:var(--color-text-muted)] hover:underline"
                  >
                    {c.isActive ? "Retire" : "Restore"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(c)}
                    className="text-[12.5px] font-medium text-[color:var(--color-danger)] hover:underline"
                  >
                    Delete
                  </button>
                </div>

                {edit?.id === c.id && (
                  <div className="border-t border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] px-4 py-4">
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="block min-w-[180px] flex-1">
                        <span className={LABEL}>{t("admin.cavalry.edit.name", "Name")}</span>
                        <Input
                          value={edit.name}
                          onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                        />
                      </label>
                      <label className="block w-20">
                        <span className={LABEL}>{t("admin.cavalry.edit.emoji", "Emoji")}</span>
                        <Input
                          value={edit.emoji}
                          onChange={(e) => setEdit({ ...edit, emoji: e.target.value })}
                        />
                      </label>
                      <label className="block w-28">
                        <span className={LABEL}>{t("admin.cavalry.edit.colour", "Colour")}</span>
                        <Input
                          value={edit.color}
                          onChange={(e) => setEdit({ ...edit, color: e.target.value })}
                          placeholder="#0ea5e9"
                        />
                      </label>
                      <label className="block w-20">
                        <span className={LABEL}>{t("admin.cavalry.edit.order", "Order")}</span>
                        <Input
                          value={edit.sortOrder}
                          onChange={(e) => setEdit({ ...edit, sortOrder: e.target.value })}
                          inputMode="numeric"
                        />
                      </label>
                    </div>
                    <label className="mt-2 block">
                      <span className={LABEL}>
                        {t(
                          "admin.cavalry.edit.description",
                          "Description — shown under the picker when it's selected",
                        )}
                      </span>
                      <Input
                        value={edit.description}
                        onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                      />
                    </label>
                    <CavalryFields
                      value={edit}
                      onChange={(next) => setEdit({ ...edit, ...next })}
                      sections={sections}
                    />
                    {editError && (
                      <p className="mt-2 text-[12.5px] text-[color:var(--color-danger)]">
                        {editError}
                      </p>
                    )}
                    <div className="mt-3 flex justify-end gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setEdit(null)}>
                        {t("admin.cavalry.edit.cancel", "Cancel")}
                      </Button>
                      <Button size="sm" onClick={() => void saveEdit()} loading={editSaving}>
                        {t("admin.cavalry.edit.save", "Save changes")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  );
}

/**
 * Section, who can go live, safety notice and the donations rule.
 * The same block in the create form and the edit form.
 */
/** A new category in a section starts with that section's usual rules (as in the app). */
const SECTION_DEFAULTS: Record<CavalrySection, Pick<CavalryDraft, "broadcastRule" | "donationsVerifiedOnly" | "sensitiveDefault">> = {
  RESCUE: { broadcastRule: "ANYONE", donationsVerifiedOnly: true, sensitiveDefault: false },
  FIRST_RESPONDERS: { broadcastRule: "VERIFIED_RESPONDER", donationsVerifiedOnly: true, sensitiveDefault: true },
};

function CavalryFields({
  value,
  onChange,
  isNew = false,
  sections = "all",
}: {
  value: CavalryDraft;
  onChange: (next: CavalryDraft) => void;
  /** Picking a section on a new category fills in its usual rules. */
  isNew?: boolean;
  /** Section admins can only pick their own section (and never "None"). */
  sections?: "all" | CavalrySection[];
}) {
  const t = useT();
  const C = cavalryLabels(t);
  const set = (patch: Partial<CavalryDraft>) =>
    onChange({
      section: value.section,
      broadcastRule: value.broadcastRule,
      safetyNotice: value.safetyNotice,
      donationsVerifiedOnly: value.donationsVerifiedOnly,
      sensitiveDefault: value.sensitiveDefault,
      ...patch,
    });
  const noticeLength = value.safetyNotice.length;

  return (
    <div className="mt-3 space-y-3 border-t border-[color:var(--color-border-soft)] pt-3">
      <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
        {t("admin.cavalry.form.heading", "Cavalry (Rescue and First Responders)")}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="block sm:w-48">
          <span className={LABEL}>{t("admin.cavalry.form.section", "Section")}</span>
          <Select
            value={value.section}
            onChange={(v) => {
              const section = v as CavalrySection | "";
              set(isNew && section ? { section, ...SECTION_DEFAULTS[section] } : { section });
            }}
          >
            {sections === "all" && <option value="">{t("admin.cavalry.form.sectionNone", "None")}</option>}
            {CAVALRY_SECTIONS.filter((s) => sections === "all" || sections.includes(s)).map((s) => (
              <option key={s} value={s}>
                {C.sections[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="block min-w-0 flex-1">
          <span className={LABEL}>{t("admin.cavalry.form.rule", "Who can go live")}</span>
          <Select
            value={value.broadcastRule}
            onChange={(v) => set({ broadcastRule: v as LiveBroadcastRule })}
          >
            {BROADCAST_RULES.map((r) => (
              <option key={r} value={r}>
                {C.rules[r]}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
        {t(
          "admin.cavalry.form.ruleHint",
          "Members are verified as responders or organisations under Admin → Verifications.",
        )}{" "}
        <Link href="/admin/verifications" className="text-[color:var(--color-brand)] hover:underline">
          {t("admin.cavalry.form.ruleHintLink", "Open verifications")}
        </Link>
      </p>
      <label className="block">
        <span className="mb-1 flex items-baseline justify-between gap-2 text-[12px] font-medium text-[color:var(--color-text-muted)]">
          <span>
            {t(
              "admin.cavalry.form.notice",
              "Safety notice — shown to broadcasters before they go live and to viewers above the player",
            )}
          </span>
          <span
            className={`shrink-0 tabular-nums ${
              noticeLength > SAFETY_NOTICE_MAX
                ? "text-[color:var(--color-danger)]"
                : "text-[color:var(--color-text-subtle)]"
            }`}
          >
            {t("admin.cavalry.form.noticeCount", "{n} / {max}", {
              n: noticeLength,
              max: SAFETY_NOTICE_MAX,
            })}
          </span>
        </span>
        <Textarea
          rows={3}
          value={value.safetyNotice}
          maxLength={SAFETY_NOTICE_MAX}
          invalid={noticeLength > SAFETY_NOTICE_MAX}
          onChange={(e) => set({ safetyNotice: e.target.value })}
          placeholder={t(
            "admin.cavalry.form.noticePlaceholder",
            "e.g. Stay at a safe distance. Never put yourself in danger to film.",
          )}
        />
      </label>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium">
            {t(
              "admin.cavalry.form.donations",
              "Donations only to verified responders and organisations",
            )}
          </p>
          <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
            {t(
              "admin.cavalry.form.donationsHint",
              "When on, viewers can donate on a stream here only if its owner is a verified first responder or rescue organisation.",
            )}
          </p>
        </div>
        <Switch
          checked={value.donationsVerifiedOnly}
          onChange={(next) => set({ donationsVerifiedOnly: next })}
          label={t(
            "admin.cavalry.form.donations",
            "Donations only to verified responders and organisations",
          )}
        />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={value.sensitiveDefault}
          onChange={(e) => set({ sensitiveDefault: e.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
        />
        <span className="min-w-0">
          <span className="block text-[13px] font-medium">
            {t("admin.sensitive.categoryDefault", "New broadcasts start with a content warning")}
          </span>
          <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]">
            {t(
              "admin.sensitive.categoryDefaultHint",
              "The go-live form starts with \"Content warning\" ticked. The broadcaster can untick it.",
            )}
          </span>
        </span>
      </label>
    </div>
  );
}

/** A native select, styled like the admin filter selects. */
function Select({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] pl-3 pr-9 text-sm text-[color:var(--color-text)] focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2 text-[color:var(--color-text-subtle)]"
        viewBox="0 0 12 12"
        fill="none"
        aria-hidden
      >
        <path
          d="M3 5l3 3 3-3"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
