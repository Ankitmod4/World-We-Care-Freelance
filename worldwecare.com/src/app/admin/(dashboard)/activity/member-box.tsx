"use client";

/**
 * "Unusual activity" on a member's admin page: shown only when the
 * member is on /admin/activity. Needs members.manage; any failure
 * (403 included) quietly shows nothing.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useT } from "@/components/site/locale-context";
import { useCan } from "@/components/admin/admin-access";
import { Pill, When } from "../confessions/shared";
import { SignalList } from "./client";
import type { Flag, ListResponse } from "./labels";

export function MemberActivityBox({ userId }: { userId: string }) {
  const t = useT();
  const allowed = useCan("members.manage");
  const [flag, setFlag] = useState<Flag | null>(null);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    fetch(`/api/admin/activity?${new URLSearchParams({ userId })}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ListResponse>) : null))
      .then((d) => {
        if (!cancelled) setFlag(d?.items[0] ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [allowed, userId]);

  if (!allowed || !flag) return null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{t("admin.activity.boxTitle", "Unusual activity")}</CardTitle>
          <Pill tone={flag.status === "OPEN" ? "warning" : "neutral"} dot>
            {flag.status === "OPEN" ? t("admin.activity.statusOpen", "Open") : t("admin.activity.statusReviewed", "Reviewed")}
          </Pill>
        </div>
        <CardDescription>
          {t("admin.activity.boxScore", "Score {score}. Nothing happens to them automatically.", {
            score: flag.score.toLocaleString(),
          })}
        </CardDescription>
      </CardHeader>
      <CardBody className="space-y-3">
        <SignalList t={t} flag={flag} />
        {flag.status === "REVIEWED" && (
          <p className="text-[12px] text-[color:var(--color-text-subtle)] break-words">
            {t("admin.activity.reviewedBy", "Reviewed by {name}", { name: flag.reviewedBy ?? t("admin.activity.anAdmin", "an admin") })}
            {flag.reviewedAt && (
              <>
                {" · "}
                <When iso={flag.reviewedAt} withTime />
              </>
            )}
            {flag.reviewNote && ` · “${flag.reviewNote}”`}
          </p>
        )}
        <Link
          href={flag.status === "REVIEWED" ? "/admin/activity?status=REVIEWED" : "/admin/activity"}
          className="inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
        >
          {t("admin.activity.boxLink", "See unusual activity →")}
        </Link>
      </CardBody>
    </Card>
  );
}
