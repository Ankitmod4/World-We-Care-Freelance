"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import { ReasonModal, useToast, type ReasonRequest } from "../shared";
import { TeacherChangeCard, type TeacherChangeList } from "./parts";

/**
 * The queue of teacher profile changes. A decided card leaves the list;
 * the list reloads so paging stays right.
 */
export function TeacherChangesClient({ initial }: { initial: TeacherChangeList }) {
  const t = useT();
  const toast = useToast();
  const [data, setData] = useState<TeacherChangeList>(initial);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState<ReasonRequest | null>(null);

  const load = useCallback(async (page: number) => {
    setLoading(true);
    const res = await fetch(`/api/admin/education/teacher-profiles?page=${page}&perPage=${initial.perPage}`, { cache: "no-store" }).catch(() => null);
    setLoading(false);
    if (!res?.ok) {
      toast.push(false, t("admin.edu.teachers.loadFailed", "Couldn't load the changes."));
      return;
    }
    const d = (await res.json()) as TeacherChangeList;
    // Past the end after the last card on a page was decided: step back.
    if (d.items.length === 0 && d.page > 1 && d.total > 0) return load(d.page - 1);
    setData(d);
    window.history.replaceState(null, "", d.page > 1 ? `?page=${d.page}` : window.location.pathname);
  }, [initial.perPage, t, toast]);

  const totalPages = Math.max(1, Math.ceil(data.total / data.perPage));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
            <Link href="/admin/education" className="hover:underline">
              {t("admin.edu.title", "Courses")}
            </Link>
          </p>
          <h1 className="mt-1 text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
            {t("admin.edu.teachers.title", "Teacher profile changes")}
            {data.total > 0 && (
              <span className="ml-2 text-[15px] font-normal tabular-nums text-[color:var(--color-text-muted)]">{data.total.toLocaleString()}</span>
            )}
          </h1>
          <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
            {t(
              "admin.edu.teachers.intro",
              "When a verified teacher edits their public profile, it goes live at once. Look at what changed: mark it fine, or put it back with a reason the teacher reads.",
            )}
          </p>
        </div>
      </header>

      <div className={cn("space-y-4 transition-opacity", loading && "opacity-60")}>
        {data.items.length === 0 ? (
          <Card>
            <CardBody className="text-center py-14 px-4">
              <p className="text-[15px] font-medium">{t("admin.edu.teachers.empty.title", "Nothing to look at")}</p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
                {t("admin.edu.teachers.empty.hint", "Every teacher profile change has been looked at.")}
              </p>
            </CardBody>
          </Card>
        ) : (
          data.items.map((item) => (
            <TeacherChangeCard
              key={`${item.teacher.id}:${item.changedAt}`}
              item={item}
              showOpen
              openReason={setModal}
              closeReason={() => setModal(null)}
              notify={(ok, msg) => toast.push(ok, msg)}
              onDone={() => void load(data.page)}
            />
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            {t("admin.edu.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => void load(data.page - 1)} disabled={data.page <= 1 || loading}>
              {t("admin.edu.previous", "Previous")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void load(data.page + 1)} disabled={data.page >= totalPages || loading}>
              {t("admin.edu.next", "Next")}
            </Button>
          </div>
        </div>
      )}

      <ReasonModal request={modal} onClose={() => setModal(null)} />
      {toast.node}
    </div>
  );
}
