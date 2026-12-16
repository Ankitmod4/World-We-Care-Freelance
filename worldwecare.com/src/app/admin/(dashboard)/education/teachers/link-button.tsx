"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";

/** "Teacher profile changes" with how many wait, for the Education page's header. */
export function TeacherChangesButton() {
  const t = useT();
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/education/teacher-profiles/count", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ openCount: number }>) : null))
      .then((d) => {
        if (alive && d) setN(d.openCount);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Link href="/admin/education/teachers">
      <Button variant="secondary" size="sm">
        {t("admin.edu.teachers.title", "Teacher profile changes")}
        {n !== null && n > 0 && (
          <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[color:var(--color-warning-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[color:var(--color-warning-ink)]">
            {n.toLocaleString()}
          </span>
        )}
      </Button>
    </Link>
  );
}
