"use client";

/**
 * /education/family: a parent's children.
 *
 * World We Care accounts are for adults, so a child is a profile the
 * parent keeps: a first name and a birth year, nothing else. The
 * parent enrols them in courses and is the only person a teacher
 * deals with.
 *
 * Every call (add, edit, remove) answers with the whole list again,
 * so the page replaces what it has with what came back.
 *
 * Homeschooling (part 10): each child has "Plan and report": a
 * learning plan the parent keeps (goals, subjects, hours a week, notes)
 * and a report of their courses, progress, classes and work.
 */

import { useState } from "react";
import Link from "next/link";
import type { StudentProfileDto } from "@/lib/families";
import { serverText } from "@/lib/i18n-core";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PageHeading } from "./page-heading";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import {
  EDU_CARD,
  EDU_FIELD,
  EDU_LABEL,
  EDU_LINK_BTN,
  EDU_SECONDARY_LINK,
  EDU_SECTION_LABEL,
  EduAvatar,
  EduBack,
} from "./edu-parts";
import { ChildLearning } from "./edu-child-report";

export type EduChild = StudentProfileDto;

/** Mirrors MAX_CHILDREN and the 3–17 age rule in src/lib/families.ts; the server checks again. */
const MAX_CHILDREN = 10;
const NAME_MAX = 60;
const AGE_MIN = 3;
const AGE_MAX = 17;

/** Birth years for ages 3–17 this year, youngest first; `keep` is added if it has aged out. */
function birthYears(year: number, keep?: number): number[] {
  const list: number[] = [];
  // year − 18 too: someone born then is still 17 until their birthday (the server and the app allow it).
  for (let y = year - AGE_MIN; y >= year - AGE_MAX - 1; y--) list.push(y);
  if (keep !== undefined && !list.includes(keep)) list.push(keep);
  return list;
}

export function EduFamilyClient({ initial, year }: { initial: EduChild[]; year: number }) {
  const t = useT();
  const [toast, notify] = useToast();
  const [children, setChildren] = useState<EduChild[]>(initial);
  const [name, setName] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<EduChild | null>(null);
  /** Whose plan and report is open. */
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const full = children.length >= MAX_CHILDREN;

  /** Sends one call; returns true when it worked (and the list is updated). */
  const call = async (url: string, method: "POST" | "PATCH" | "DELETE", body?: object): Promise<boolean> => {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const d = (await res.json().catch(() => ({}))) as { children?: EduChild[]; error?: string };
      if (!res.ok || !d.children) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return false;
      }
      setChildren(d.children);
      return true;
    } catch {
      notify(t("edu.network", "Network error. Try again."));
      return false;
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding) return;
    const n = name.trim();
    if (!n) {
      notify(t("edu.family.nameNeeded", "Give your child's first name or a nickname."));
      return;
    }
    if (!birthYear) {
      notify(t("edu.family.yearNeeded", "Choose the year they were born."));
      return;
    }
    setAdding(true);
    const ok = await call("/api/user/education/students", "POST", { name: n, birthYear: Number(birthYear) });
    setAdding(false);
    if (ok) {
      setName("");
      setBirthYear("");
      notify(t("edu.family.addedToast", "{name} has been added.", { name: n }));
    }
  };

  const remove = async () => {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    const ok = await call(`/api/user/education/students/${removing.id}`, "DELETE");
    setRemoveBusy(false);
    if (ok) {
      notify(t("edu.family.removedToast", "{name}'s profile has been removed.", { name: removing.name }));
      setRemoving(null);
    }
  };

  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>
      <PageHeading
        title={t("edu.family.title", "My children")}
        intro={t("edu.family.intro", "Add your children here, then enrol them in courses made for their age.")}
        actions={
          <Link href="/education/learning" className={EDU_SECONDARY_LINK}>
            {t("edu.home.myLearning", "My learning")}
          </Link>
        }
      />

      {/* How it works */}
      <section className="mb-6 rounded-2xl bg-[color:var(--color-brand-tint)] p-5 text-[color:var(--color-brand-ink)]">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
          {t("edu.family.howTitle", "How children learn here")}
        </h2>
        <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed">
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>
              {t(
                "edu.family.how1",
                "World We Care accounts are for adults, so children learn through their parent's account. You enrol them and you can take them out at any time.",
              )}
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>
              {t(
                "edu.family.how2",
                "Teachers only ever contact you, the parent. Nobody can message your child.",
              )}
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden>•</span>
            <span>
              {t(
                "edu.family.how3",
                "We only keep their first name (or a nickname) and the year they were born, so we can offer the right courses for their age.",
              )}
            </span>
          </li>
        </ul>
      </section>

      {/* The children */}
      <section className="mb-6">
        <h2 className="mb-3 text-[17px] font-semibold tracking-[-0.01em]">
          {t("edu.family.listTitle", "Your children")}{" "}
          <span className="text-[13px] font-normal tabular-nums text-[color:var(--color-text-muted)]">
            ({children.length}/{MAX_CHILDREN})
          </span>
        </h2>
        {children.length === 0 ? (
          <div className={`${EDU_CARD} p-6 text-center`}>
            <p className="text-[14px] font-semibold">{t("edu.family.empty", "No children added yet")}</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-[color:var(--color-text-muted)]">
              {t("edu.family.emptyBlurb", "Add a child below to enrol them in courses for teenagers or children.")}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {children.map((c) =>
              editing === c.id ? (
                <ChildEditor
                  key={c.id}
                  child={c}
                  year={year}
                  onCancel={() => setEditing(null)}
                  onSave={async (body) => {
                    const ok = await call(`/api/user/education/students/${c.id}`, "PATCH", body);
                    if (ok) {
                      setEditing(null);
                      notify(t("edu.family.savedToast", "Saved."));
                    }
                  }}
                />
              ) : (
                <li key={c.id} className={`${EDU_CARD} flex flex-wrap items-center gap-3 p-4`}>
                  <EduAvatar name={c.name} url={null} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold">{c.name}</p>
                    <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                      <span className="tabular-nums">
                        {t("edu.family.ageLine", "Age {min}–{max} · born {year}", {
                          min: c.ageMin,
                          max: c.ageMax,
                          year: c.birthYear,
                        })}
                      </span>
                      <span aria-hidden> · </span>
                      {c.activeEnrollments === 0 ? (
                        <span>{t("edu.family.noCourses", "Not in any course")}</span>
                      ) : (
                        <Link
                          href={`/education/learning?learner=${encodeURIComponent(c.id)}`}
                          className="font-medium text-[color:var(--color-brand)] hover:underline"
                        >
                          {c.activeEnrollments === 1
                            ? t("edu.family.oneCourse", "In 1 course")
                            : t("edu.family.nCourses", "In {n} courses", { n: c.activeEnrollments })}
                        </Link>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <button
                      type="button"
                      aria-expanded={reportFor === c.id}
                      onClick={() => setReportFor((v) => (v === c.id ? null : c.id))}
                      className={`${EDU_LINK_BTN} ${reportFor === c.id ? "border-[color:var(--color-brand)] text-[color:var(--color-brand)]" : ""}`}
                    >
                      {t("edu.plan.open", "Plan and report")}
                    </button>
                    <button type="button" onClick={() => setEditing(c.id)} className={EDU_LINK_BTN}>
                      {t("edu.family.edit", "Edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoving(c)}
                      className={`${EDU_LINK_BTN} hover:border-[color:var(--color-danger)] hover:text-[color:var(--color-danger)]`}
                    >
                      {t("edu.family.remove", "Remove")}
                    </button>
                  </div>
                  {reportFor === c.id && (
                    <div className="basis-full">
                      <ChildLearning childId={c.id} childName={c.name} notify={notify} />
                    </div>
                  )}
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      {/* Add a child */}
      <section className={`${EDU_CARD} p-5`}>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.family.addTitle", "Add a child")}</h2>
        {full ? (
          <p className="mt-2 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.family.full", "You can add up to {n} children. Remove one to add another.", { n: MAX_CHILDREN })}
          </p>
        ) : (
          <form onSubmit={(e) => void add(e)} className="mt-3 grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <div>
              <label htmlFor="child-name" className={EDU_LABEL}>
                {t("edu.family.nameLabel", "First name or nickname")}
              </label>
              <Input
                id="child-name"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="off"
                onChange={(e) => setName(e.target.value)}
                placeholder={t("edu.family.namePlaceholder", "e.g. Mia")}
              />
            </div>
            <div>
              <label htmlFor="child-year" className={EDU_LABEL}>
                {t("edu.family.yearLabel", "Year of birth")}
              </label>
              <YearSelect id="child-year" year={year} value={birthYear} onChange={setBirthYear} />
            </div>
            <Button type="submit" loading={adding} className="sm:mb-0.5">
              {t("edu.family.add", "Add child")}
            </Button>
          </form>
        )}
        <p className="mt-3 text-[12px] text-[color:var(--color-text-subtle)]">
          {t(
            "edu.family.ageNote",
            "For children aged {min} to {max}. Anyone 18 or over can join World We Care with their own account.",
            { min: AGE_MIN, max: AGE_MAX },
          )}
        </p>
      </section>

      {removing && (
        <ConfirmDialog
          title={t("edu.family.removeTitle", "Remove {name}?", { name: removing.name })}
          message={
            removing.activeEnrollments === 0
              ? t("edu.family.removeBody", "Their profile is deleted. You can add them again later.")
              : removing.activeEnrollments === 1
                ? t(
                    "edu.family.removeBodyOne",
                    "Their profile is deleted and they leave the 1 course they're enrolled in. This can't be undone.",
                  )
                : t(
                    "edu.family.removeBodyN",
                    "Their profile is deleted and they leave the {n} courses they're enrolled in. This can't be undone.",
                    { n: removing.activeEnrollments },
                  )
          }
          confirmLabel={t("edu.family.remove", "Remove")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={removeBusy}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}

      {toast}
    </>
  );
}

function YearSelect({
  id,
  year,
  value,
  onChange,
  keep,
}: {
  id: string;
  year: number;
  value: string;
  onChange: (v: string) => void;
  keep?: number;
}) {
  const t = useT();
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={EDU_FIELD}>
      <option value="">{t("edu.family.yearChoose", "Choose a year")}</option>
      {birthYears(year, keep).map((y) => (
        <option key={y} value={y}>
          {t("edu.family.yearOption", "{year} (age {min}–{max})", { year: y, min: year - y - 1, max: year - y })}
        </option>
      ))}
    </select>
  );
}

function ChildEditor({
  child,
  year,
  onSave,
  onCancel,
}: {
  child: EduChild;
  year: number;
  onSave: (body: { name?: string; birthYear?: number }) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(child.name);
  const [birthYear, setBirthYear] = useState(String(child.birthYear));
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const body: { name?: string; birthYear?: number } = {};
    if (name.trim() !== child.name) body.name = name.trim();
    if (Number(birthYear) !== child.birthYear) body.birthYear = Number(birthYear);
    if (Object.keys(body).length === 0) {
      onCancel();
      return;
    }
    setBusy(true);
    await onSave(body);
    setBusy(false);
  };

  return (
    <li className={`${EDU_CARD} p-4`}>
      <p className={EDU_SECTION_LABEL}>{t("edu.family.editTitle", "Edit {name}", { name: child.name })}</p>
      <form onSubmit={(e) => void save(e)} className="mt-2 grid gap-3 sm:grid-cols-[1fr_220px] sm:items-end">
        <div>
          <label htmlFor={`name-${child.id}`} className={EDU_LABEL}>
            {t("edu.family.nameLabel", "First name or nickname")}
          </label>
          <Input
            id={`name-${child.id}`}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`year-${child.id}`} className={EDU_LABEL}>
            {t("edu.family.yearLabel", "Year of birth")}
          </label>
          <YearSelect id={`year-${child.id}`} year={year} value={birthYear} onChange={setBirthYear} keep={child.birthYear} />
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
            {t("edu.cancel", "Cancel")}
          </Button>
          <Button type="submit" size="sm" loading={busy} disabled={!name.trim() || !birthYear}>
            {t("edu.family.save", "Save")}
          </Button>
        </div>
      </form>
    </li>
  );
}
