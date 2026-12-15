"use client";

/**
 * Group categories: add, edit, reorder, retire, delete.
 *
 * Shaped like the confession and live category pages. The thing to
 * get right is delete: the server refuses it while any group (of any
 * status) is filed under the category, so the row says how many there
 * are, and Retire sits beside it doing what is usually wanted — stop
 * offering it, keep it on the groups that have it.
 */

import { useCallback, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import type { AdminGroupCategory } from "@/lib/groups-admin";
import { Pill, useToast } from "../../confessions/shared";

interface Draft {
  name: string;
  emoji: string;
  color: string;
  description: string;
  sortOrder: string;
}

const EMPTY: Draft = { name: "", emoji: "", color: "", description: "", sortOrder: "0" };
const LABEL = "mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]";
const HEX = /^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/;

function toDraft(c: AdminGroupCategory): Draft {
  return {
    name: c.name,
    emoji: c.emoji ?? "",
    color: c.color ?? "",
    description: c.description ?? "",
    sortOrder: String(c.sortOrder),
  };
}

function bodyOf(d: Draft) {
  return {
    name: d.name.trim(),
    emoji: d.emoji.trim() || null,
    color: d.color.trim() || null,
    description: d.description.trim() || null,
    sortOrder: Number.parseInt(d.sortOrder, 10) || 0,
  };
}

async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (res?.ok) return null;
  const d = (await res?.json().catch(() => null)) as { error?: string } | null | undefined;
  return d?.error ?? "";
}

export function GroupCategoriesClient({ initial }: { initial: AdminGroupCategory[] }) {
  const t = useT();
  const toast = useToast();
  const [cats, setCats] = useState<AdminGroupCategory[]>(initial);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<(Draft & { id: string }) | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const failed = t("admin.groups.cat.failed", "That didn't work. Try again.");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/group-categories", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setError(t("admin.groups.cat.loadFailed", "Couldn't load the categories."));
      return;
    }
    const d = (await res.json()) as { categories: AdminGroupCategory[] };
    setCats(d.categories ?? []);
  }, [t]);

  const badColour = (c: string) => c.trim() !== "" && !HEX.test(c.trim());

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim() || busy) return;
    if (badColour(draft.color)) {
      setError(t("admin.groups.cat.badColour", "Write the colour as a hex code, like #0ea5e9."));
      return;
    }
    setBusy("new");
    setError(null);
    const err = await send("/api/admin/group-categories", "POST", bodyOf(draft));
    setBusy(null);
    if (err !== null) {
      setError(err || failed);
      return;
    }
    setDraft(EMPTY);
    toast.push(true, t("admin.groups.cat.added", "Category added."));
    await load();
  };

  const saveEdit = async () => {
    if (!edit) return;
    if (!edit.name.trim()) {
      setEditError(t("admin.groups.cat.nameRequired", "Give the category a name."));
      return;
    }
    if (badColour(edit.color)) {
      setEditError(t("admin.groups.cat.badColour", "Write the colour as a hex code, like #0ea5e9."));
      return;
    }
    setBusy(edit.id);
    setEditError(null);
    const err = await send(`/api/admin/group-categories/${edit.id}`, "PATCH", bodyOf(edit));
    setBusy(null);
    if (err !== null) {
      setEditError(err || failed);
      return;
    }
    setEdit(null);
    toast.push(true, t("admin.groups.cat.saved", "Saved."));
    await load();
  };

  const toggleActive = async (c: AdminGroupCategory) => {
    setBusy(c.id);
    setError(null);
    const err = await send(`/api/admin/group-categories/${c.id}`, "PATCH", { isActive: !c.isActive });
    setBusy(null);
    if (err !== null) {
      setError(err || failed);
      return;
    }
    toast.push(
      true,
      c.isActive
        ? t("admin.groups.cat.retiredToast", "Retired. Groups filed under it keep it.")
        : t("admin.groups.cat.restoredToast", "Offered again."),
    );
    await load();
  };

  const remove = async (c: AdminGroupCategory) => {
    if (!window.confirm(t("admin.groups.cat.deleteConfirm", "Delete \"{name}\"? This can't be undone.", { name: c.name }))) return;
    setBusy(c.id);
    setError(null);
    const err = await send(`/api/admin/group-categories/${c.id}`, "DELETE");
    setBusy(null);
    if (err !== null) {
      setError(err || failed);
      return;
    }
    if (edit?.id === c.id) setEdit(null);
    toast.push(true, t("admin.groups.cat.deleted", "Category deleted."));
    await load();
  };

  const activeCount = cats.filter((c) => c.isActive).length;

  return (
    <div className="space-y-5 p-4 sm:p-6 lg:p-8">
      <div>
        <Link
          href="/admin/groups"
          className="text-[13px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
        >
          ← {t("admin.groups.cat.back", "Groups")}
        </Link>
        <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">
          {t("admin.groups.cat.title", "Group categories")}
        </h1>
        <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)] max-w-2xl">
          {t(
            "admin.groups.cat.intro",
            "What a group is about. Members pick one when they create a group, and browse groups by them in the app. Retired ones are no longer offered, but groups filed under them keep them.",
          )}
        </p>
      </div>

      {activeCount === 0 && (
        <div className="rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
          {t(
            "admin.groups.cat.noneActive",
            "No active categories. Members can't create a group until there is at least one.",
          )}
        </div>
      )}

      {error && (
        <p className="rounded-xl bg-[color:var(--color-danger)]/10 px-3 py-2 text-[13px] text-[color:var(--color-danger)]">{error}</p>
      )}

      {/* New category */}
      <Card>
        <CardBody className="p-4">
          <form onSubmit={create}>
            <DraftFields
              value={draft}
              onChange={setDraft}
              nameLabel={t("admin.groups.cat.new", "New category")}
              namePlaceholder={t("admin.groups.cat.namePlaceholder", "Animals, Recovery, Neighbourhood…")}
              trailing={
                <Button type="submit" loading={busy === "new"} disabled={!draft.name.trim()}>
                  {t("admin.groups.cat.add", "Add")}
                </Button>
              }
            />
          </form>
        </CardBody>
      </Card>

      {/* The list */}
      <Card>
        <CardBody className="p-0">
          {cats.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-[color:var(--color-text-subtle)]">
              {t("admin.groups.cat.empty", "No categories yet. The first one you add appears in the new-group form in the app.")}
            </p>
          ) : (
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {cats.map((c) => (
                <li key={c.id}>
                  <div className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !c.isActive && "opacity-60")}>
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-surface-muted)] text-[15px]"
                      style={c.color ? { backgroundColor: `${c.color}1f`, color: c.color } : undefined}
                      aria-hidden
                    >
                      {c.emoji ?? "•"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium">
                        <span className="truncate">{c.name}</span>
                        {!c.isActive && <Pill>{t("admin.groups.cat.retired", "Retired")}</Pill>}
                        {c.color && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-normal text-[color:var(--color-text-subtle)] tabular-nums">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                            {c.color}
                          </span>
                        )}
                      </p>
                      <p className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                        /{c.slug}
                        {" · "}
                        {t("admin.groups.cat.orderN", "Order {n}", { n: c.sortOrder })}
                        {" · "}
                        {t("admin.groups.cat.liveN", "Live: {n}", { n: c.liveGroups })}
                        {" · "}
                        {t("admin.groups.cat.totalN", "All groups: {n}", { n: c.totalGroups })}
                      </p>
                      {c.description && (
                        <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)] break-words">{c.description}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditError(null);
                          setEdit(edit?.id === c.id ? null : { id: c.id, ...toDraft(c) });
                        }}
                        aria-expanded={edit?.id === c.id}
                        className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                      >
                        {edit?.id === c.id ? t("admin.groups.cat.close", "Close") : t("admin.groups.cat.edit", "Edit")}
                      </button>
                      <button
                        type="button"
                        disabled={busy === c.id}
                        onClick={() => void toggleActive(c)}
                        className="text-[12.5px] font-medium text-[color:var(--color-text-muted)] hover:underline disabled:opacity-50"
                      >
                        {c.isActive ? t("admin.groups.cat.retire", "Retire") : t("admin.groups.cat.restore", "Restore")}
                      </button>
                      {c.totalGroups === 0 ? (
                        <button
                          type="button"
                          disabled={busy === c.id}
                          onClick={() => void remove(c)}
                          className="text-[12.5px] font-medium text-[color:var(--color-danger)] hover:underline disabled:opacity-50"
                        >
                          {t("admin.groups.cat.delete", "Delete")}
                        </button>
                      ) : (
                        <span
                          className="text-[12.5px] font-medium text-[color:var(--color-text-subtle)] cursor-not-allowed"
                          title={t("admin.groups.cat.inUse", "Groups use it. Retire it instead.")}
                        >
                          {t("admin.groups.cat.delete", "Delete")}
                        </span>
                      )}
                    </div>
                  </div>

                  {edit?.id === c.id && (
                    <div className="border-t border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] px-4 py-4">
                      <DraftFields
                        value={edit}
                        onChange={(next) => setEdit({ ...edit, ...next })}
                        nameLabel={t("admin.groups.cat.name", "Name")}
                      />
                      {editError && <p className="mt-2 text-[12.5px] text-[color:var(--color-danger)]">{editError}</p>}
                      <div className="mt-3 flex justify-end gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setEdit(null)}>
                          {t("admin.groups.cat.cancel", "Cancel")}
                        </Button>
                        <Button size="sm" onClick={() => void saveEdit()} loading={busy === c.id}>
                          {t("admin.groups.cat.save", "Save changes")}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <p className="px-1 text-[12px] leading-relaxed text-[color:var(--color-text-muted)]">
        {t(
          "admin.groups.cat.footnote",
          "Retire stops a category being offered when a group is created and in the browse tiles, while every group already filed under it keeps it. Delete is only possible while no group uses it.",
        )}
      </p>

      {toast.node}
    </div>
  );
}

/** Name, emoji, colour, order and description. The same block in the add form and the edit form. */
function DraftFields({
  value,
  onChange,
  nameLabel,
  namePlaceholder,
  trailing,
}: {
  value: Draft;
  onChange: (next: Draft) => void;
  nameLabel: string;
  namePlaceholder?: string;
  trailing?: React.ReactNode;
}) {
  const t = useT();
  const set = (patch: Partial<Draft>) =>
    onChange({
      name: value.name,
      emoji: value.emoji,
      color: value.color,
      description: value.description,
      sortOrder: value.sortOrder,
      ...patch,
    });
  const colourOk = HEX.test(value.color.trim());
  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-[180px] flex-1">
          <span className={LABEL}>{nameLabel}</span>
          <Input value={value.name} onChange={(e) => set({ name: e.target.value })} placeholder={namePlaceholder} maxLength={80} />
        </label>
        <label className="block w-20">
          <span className={LABEL}>{t("admin.groups.cat.emoji", "Emoji")}</span>
          <Input value={value.emoji} onChange={(e) => set({ emoji: e.target.value })} placeholder="🐾" maxLength={8} />
        </label>
        <label className="block w-32">
          <span className={LABEL}>{t("admin.groups.cat.colour", "Colour")}</span>
          <div className="relative">
            <Input
              value={value.color}
              onChange={(e) => set({ color: e.target.value })}
              placeholder="#0ea5e9"
              maxLength={7}
              className="pr-8"
            />
            <span
              className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border border-[color:var(--color-border)]"
              style={colourOk ? { backgroundColor: value.color.trim() } : undefined}
              aria-hidden
            />
          </div>
        </label>
        <label className="block w-20">
          <span className={LABEL}>{t("admin.groups.cat.order", "Order")}</span>
          <Input value={value.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} inputMode="numeric" />
        </label>
        {trailing}
      </div>
      <label className="mt-2 block">
        <span className={LABEL}>{t("admin.groups.cat.description", "Description, shown under the tile")}</span>
        <Input
          value={value.description}
          onChange={(e) => set({ description: e.target.value })}
          maxLength={300}
          placeholder={t("admin.groups.cat.descriptionPlaceholder", "Shelters, rescues and the people who foster.")}
        />
      </label>
    </>
  );
}
