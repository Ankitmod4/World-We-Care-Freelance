"use client";

/**
 * "How it runs" in the course form: dated classes, or lessons learners
 * work through at their own pace (Course.pacing, lib/course-curriculum).
 * A self-paced course is sent for review once it has at least one lesson;
 * it needs no dated classes. Literal t() calls for the string extractor.
 */

import type { CoursePacing } from "@prisma/client";
import { useT } from "./locale-context";
import { EDU_BOX, EDU_HINT } from "./edu-parts";

export type EduPacing = CoursePacing;

function choice(on: boolean): string {
  return (
    "flex min-w-0 flex-1 basis-[220px] flex-col items-start gap-0.5 rounded-[12px] border px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 " +
    (on
      ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function EduPacingField({ value, onChange, disabled }: { value: EduPacing; onChange: (v: EduPacing) => void; disabled?: boolean }) {
  const t = useT();
  return (
    <section className={EDU_BOX}>
      <p className="text-[13px] font-semibold">{t("edu.pacing.title", "How it runs")}</p>
      <div role="radiogroup" aria-label={t("edu.pacing.title", "How it runs")} className="flex flex-wrap gap-2">
        <button type="button" role="radio" aria-checked={value === "SCHEDULED"} disabled={disabled} onClick={() => onChange("SCHEDULED")} className={choice(value === "SCHEDULED")}>
          <span className="text-[13.5px] font-semibold">{t("edu.pacing.scheduled", "Dated classes")}</span>
          <span className="text-[12px] leading-snug opacity-80">{t("edu.pacing.scheduledHint", "Students join live classes at set times.")}</span>
        </button>
        <button type="button" role="radio" aria-checked={value === "SELF_PACED"} disabled={disabled} onClick={() => onChange("SELF_PACED")} className={choice(value === "SELF_PACED")}>
          <span className="text-[13.5px] font-semibold">{t("edu.pacing.selfPaced", "At your own pace")}</span>
          <span className="text-[12px] leading-snug opacity-80">{t("edu.pacing.selfPacedHint", "Students work through lessons whenever suits them.")}</span>
        </button>
      </div>
      <span className={EDU_HINT}>
        {value === "SELF_PACED"
          ? t("edu.pacing.selfPacedNote", "Add your lessons under Curriculum on the course's page. It needs at least one lesson before you send it for review.")
          : t("edu.pacing.scheduledNote", "You can still add lessons and group your classes into modules under Curriculum.")}
      </span>
    </section>
  );
}
