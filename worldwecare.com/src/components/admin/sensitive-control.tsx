"use client";

/**
 * The moderator's content-warning switch for a post, a broadcast or a
 * help request: PUT /api/admin/content/sensitive (src/lib/sensitive.ts).
 *
 * Adding one LOCKS it (the author can't take it off) and tells the
 * author, with the optional reason. Removing it unlocks it.
 *
 * `sensitive` may be unknown (undefined) where the admin API for that
 * page doesn't say yet; then both actions are offered, and the answer
 * from the server is what is shown afterwards.
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/components/site/locale-context";

export type SensitiveKind = "post" | "stream" | "aid";
export interface SensitiveResult {
  sensitive: boolean;
  sensitiveLocked: boolean;
}

export async function putAdminSensitive(
  kind: SensitiveKind,
  id: string,
  sensitive: boolean,
  reason: string | undefined,
  fallback: string,
): Promise<{ ok: true; data: SensitiveResult } | { ok: false; error: string }> {
  const res = await fetch("/api/admin/content/sensitive", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, id, sensitive, ...(reason ? { reason } : {}) }),
  }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as (Partial<SensitiveResult> & { error?: string }) | null | undefined;
  if (!res?.ok || !d || typeof d.sensitive !== "boolean") return { ok: false, error: d?.error ?? fallback };
  return { ok: true, data: { sensitive: d.sensitive, sensitiveLocked: !!d.sensitiveLocked } };
}

/**
 * `variant="card"`: a status line, buttons and an inline reason field
 * (detail pages). `variant="row"`: small link buttons for a list row,
 * asking for the reason with a prompt like the row's other actions.
 */
export function AdminSensitiveControl({
  kind,
  id,
  sensitive,
  locked,
  onChanged,
  onError,
  variant = "card",
}: {
  kind: SensitiveKind;
  id: string;
  sensitive: boolean | undefined;
  locked?: boolean;
  onChanged: (r: SensitiveResult) => void;
  onError: (message: string) => void;
  variant?: "card" | "row";
}) {
  const t = useT();
  const [value, setValue] = useState<SensitiveResult | null>(
    sensitive === undefined ? null : { sensitive, sensitiveLocked: !!locked },
  );
  // Follow the parent when it reloads with a newer answer.
  const [seen, setSeen] = useState({ sensitive, locked });
  if (seen.sensitive !== sensitive || seen.locked !== locked) {
    setSeen({ sensitive, locked });
    if (sensitive !== undefined) setValue({ sensitive, sensitiveLocked: !!locked });
  }
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"add" | "remove" | null>(null);
  const failed = t("admin.sensitive.failed", "Couldn't change the content warning. Try again.");

  const run = async (on: boolean, why?: string) => {
    setBusy(on ? "add" : "remove");
    const r = await putAdminSensitive(kind, id, on, why?.trim() || undefined, failed);
    setBusy(null);
    if (!r.ok) {
      onError(r.error);
      return;
    }
    setValue(r.data);
    setAsking(false);
    setReason("");
    onChanged(r.data);
  };

  const canAdd = value === null || !value.sensitive;
  const canRemove = value === null || value.sensitive;

  if (variant === "row") {
    return (
      <>
        {canAdd && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              const why = window.prompt(
                t(
                  "admin.sensitive.reasonPrompt",
                  "Add a content warning? Members will see it blurred first, and the author is told. Reason (optional):",
                ),
                "",
              );
              if (why === null) return;
              void run(true, why);
            }}
            className="text-[11.5px] font-medium text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
          >
            {t("admin.sensitive.add", "Add content warning")}
          </button>
        )}
        {canRemove && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void run(false)}
            className="text-[11.5px] font-medium text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
          >
            {t("admin.sensitive.remove", "Remove content warning")}
          </button>
        )}
      </>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
        {value === null
          ? t(
              "admin.sensitive.hint",
              "Blurs photos and video for members until they choose to view them, and hides them from signed-out visitors. Adding one locks it and tells the author.",
            )
          : value.sensitive
            ? value.sensitiveLocked
              ? t("admin.sensitive.onLocked", "Content warning on, added by a moderator. The author can't remove it.")
              : t("admin.sensitive.onAuthor", "Content warning on, added by the author.")
            : t("admin.sensitive.off", "No content warning.")}
      </p>

      {asking ? (
        <div className="space-y-2">
          <Input
            placeholder={t("admin.sensitive.reasonPlaceholder", "Reason for the author (optional)")}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
          />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              disabled={busy !== null}
              onClick={() => {
                setAsking(false);
                setReason("");
              }}
            >
              {t("admin.sensitive.cancel", "Cancel")}
            </Button>
            <Button className="flex-1" loading={busy === "add"} onClick={() => void run(true, reason)}>
              {t("admin.sensitive.confirmAdd", "Add warning")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canAdd && (
            <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => setAsking(true)}>
              {t("admin.sensitive.add", "Add content warning")}
            </Button>
          )}
          {canRemove && (
            <Button size="sm" variant="secondary" loading={busy === "remove"} disabled={busy !== null} onClick={() => void run(false)}>
              {t("admin.sensitive.remove", "Remove content warning")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
