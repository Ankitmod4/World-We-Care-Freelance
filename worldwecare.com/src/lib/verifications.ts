/**
 * Verification applications: the member side and the admin side.
 *
 * The life of an application (one per member per kind):
 *
 *   DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED ──suspend──▶ SUSPENDED
 *     ▲                 │  │  └──ask for more──▶ NEEDS_INFO ──submit──▶ SUBMITTED
 *     └──withdraw───────┘  └──reject──▶ REJECTED ──edit──▶ DRAFT
 *
 *   APPROVED and SUSPENDED can also be sent back to NEEDS_INFO
 *   (re-verification), and SUSPENDED can be reinstated to APPROVED.
 *
 * The member can edit answers and documents only in DRAFT, NEEDS_INFO
 * and REJECTED (editing a rejected one starts it again as a draft).
 * While an admin is looking at it (SUBMITTED) it is frozen; they can
 * withdraw it to change something.
 *
 * Admins never see a draft that was never submitted: until it is sent,
 * it is the member's own business.
 *
 * Every step is a VerificationEvent. Admin decisions also go to the
 * audit log and to the member (bell, push and email); internal notes
 * stay with the admins.
 */

import { Prisma } from "@prisma/client";
import type { VerificationDocType, VerificationKind, VerificationStatus } from "@prisma/client";
import { createHash } from "node:crypto";
import { prisma } from "./db";
import { logAdminAction } from "./admin-action-log";
import { createForAdminsAllowed } from "./admin-notifications";
import { createUserNotification } from "./notifications";
import { emailNotice } from "./member-emails";
import { allows, type AdminAccess } from "./admin-permissions";
import {
  deletePrivateFile,
  privateFileLink,
  privateStorageReady,
  PRIVATE_FILE_MAX_MB,
  PRIVATE_FILE_MIME_TYPES,
  sniffPrivateMime,
  writePrivateFile,
} from "./private-files";
import {
  KIND_NOUN,
  KIND_SLUG,
  VERIFICATION_CONFIG,
  VERIFICATION_KINDS,
  cleanDetails,
  missingFields,
  requiredDocumentsFor,
  type VerificationKindKey,
} from "./verification-kinds";

export const MAX_DOCUMENTS = 15;
const EDITABLE: VerificationStatus[] = ["DRAFT", "NEEDS_INFO", "REJECTED"];

// ── Shapes ─────────────────────────────────────────────────────────

export interface VerificationDocumentDto {
  id: string;
  type: VerificationDocType;
  label: string | null;
  originalName: string;
  mime: string;
  bytes: number;
  createdAt: string;
  /** Sent with an update to an approved application, not yet approved. */
  pending: boolean;
}

export interface VerificationEventDto {
  id: string;
  type: string;
  /** Members see "the team"; admins see who. */
  by: "MEMBER" | "TEAM";
  adminName: string | null;
  message: string | null;
  createdAt: string;
}

export interface VerificationApplicationDto {
  id: string | null;
  kind: VerificationKind;
  status: VerificationStatus | null;
  legalName: string;
  dateOfBirth: string | null;
  countryId: string | null;
  countryName: string | null;
  about: string;
  details: Record<string, unknown>;
  submittedAt: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  documents: VerificationDocumentDto[];
  events: VerificationEventDto[];
  requiredDocuments: string[];
  /** What still stops it being sent: field keys ("legalName", "training") and "doc:ID". */
  missing: string[];
  canEdit: boolean;
  canSubmit: boolean;
  canWithdraw: boolean;
  /** Name, date of birth and country can't change once approved (contact support). */
  identityLocked: boolean;
  /**
   * An approved member's update (PDF 6, re-verification): they stay verified
   * while the team reviews it. Members see `about`/`details` above with the
   * update applied; admins see the approved ones above and the update here.
   */
  update: { submittedAt: string | null; about: string | null; details: Record<string, unknown> | null } | null;
}

const fullInclude = {
  documents: { orderBy: { createdAt: "asc" } },
  events: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.VerificationApplicationInclude;

type FullRow = Prisma.VerificationApplicationGetPayload<{ include: typeof fullInclude }>;

function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

function dateOnly(d: Date | null): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

function detailsOf(row: { details: Prisma.JsonValue | null }): Record<string, unknown> {
  const d = row.details;
  return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {};
}

function ageOn(dob: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** Everything that still stops this application being sent. */
function whatsMissing(row: {
  kind: VerificationKind;
  legalName: string;
  dateOfBirth: Date | null;
  countryId: string | null;
  about: string | null;
  details: Prisma.JsonValue | null;
  documents: { type: VerificationDocType }[];
}): string[] {
  const cfg = VERIFICATION_CONFIG[row.kind];
  const missing: string[] = [];
  if (row.legalName.trim().length < 2) missing.push("legalName");
  if (cfg.minAge !== null && !row.dateOfBirth) missing.push("dateOfBirth");
  if (!row.countryId) missing.push("countryId");
  if ((row.about ?? "").trim().length < 20) missing.push("about");
  const details = detailsOf(row);
  missing.push(...missingFields(row.kind, details));
  const have = new Set(row.documents.map((d) => d.type));
  for (const t of requiredDocumentsFor(row.kind, details)) if (!have.has(t)) missing.push(`doc:${t}`);
  return missing;
}

function docDto(d: FullRow["documents"][number]): VerificationDocumentDto {
  return {
    id: d.id,
    type: d.type,
    label: d.label,
    originalName: d.originalName,
    mime: d.mime,
    bytes: d.bytes,
    createdAt: d.createdAt.toISOString(),
    pending: d.pendingUpdate,
  };
}

/** An approved member's proposed changes, or null. */
function pendingOf(row: { pendingUpdate: Prisma.JsonValue | null }): { about?: string | null; details?: Record<string, unknown> } | null {
  const p = row.pendingUpdate;
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const o = p as Record<string, unknown>;
  return {
    ...(o.about !== undefined ? { about: typeof o.about === "string" ? o.about : null } : {}),
    ...(o.details && typeof o.details === "object" && !Array.isArray(o.details) ? { details: o.details as Record<string, unknown> } : {}),
  };
}

async function countryNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const want = [...new Set(ids.filter((x): x is string => !!x))];
  if (!want.length) return new Map();
  const rows = await prisma.country.findMany({ where: { id: { in: want } }, select: { id: true, name: true } });
  return new Map(rows.map((r) => [r.id, r.name]));
}

function toDto(row: FullRow, countryName: string | null, forAdmin: boolean): VerificationApplicationDto {
  const status = row.status;
  const approved = status === "APPROVED";
  const pending = approved ? pendingOf(row) : null;
  const hasUpdate = !!pending || row.documents.some((d) => d.pendingUpdate);
  // The application as it would be with the update applied: what the member
  // edits, and what must be complete before the update can be sent.
  const mergedAbout = pending && pending.about !== undefined ? pending.about : row.about;
  const mergedDetails = (pending?.details ?? detailsOf(row)) as Prisma.JsonValue;
  const missing = whatsMissing({ ...row, about: mergedAbout, details: mergedDetails });
  const showMerged = !forAdmin && hasUpdate;
  return {
    id: row.id,
    kind: row.kind,
    status,
    legalName: row.legalName,
    dateOfBirth: dateOnly(row.dateOfBirth),
    countryId: row.countryId,
    countryName,
    about: (showMerged ? mergedAbout : row.about) ?? "",
    details: showMerged ? detailsOf({ details: mergedDetails }) : detailsOf(row),
    submittedAt: iso(row.submittedAt),
    decidedAt: iso(row.decidedAt),
    decisionNote: row.decisionNote,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
    documents: row.documents.map(docDto),
    events: row.events
      .filter((e) => forAdmin || e.type !== "NOTE")
      .map((e) => ({
        id: e.id,
        type: e.type,
        by: e.adminId || e.adminName ? "TEAM" : "MEMBER",
        adminName: forAdmin ? e.adminName : null,
        message: e.message,
        createdAt: e.createdAt.toISOString(),
      })),
    requiredDocuments: requiredDocumentsFor(row.kind, detailsOf({ details: mergedDetails })),
    missing,
    canEdit: EDITABLE.includes(status) || (approved && !row.updateSubmittedAt),
    canSubmit:
      ((status === "DRAFT" || status === "NEEDS_INFO") && missing.length === 0) ||
      (approved && hasUpdate && !row.updateSubmittedAt && missing.length === 0),
    canWithdraw: status === "SUBMITTED" || (approved && !!row.updateSubmittedAt),
    identityLocked: approved || status === "SUSPENDED",
    update:
      approved && hasUpdate
        ? {
            submittedAt: iso(row.updateSubmittedAt),
            about: pending && pending.about !== undefined ? pending.about ?? null : null,
            details: pending?.details ?? null,
          }
        : null,
  };
}

function emptyDto(kind: VerificationKindKey): VerificationApplicationDto {
  return {
    id: null,
    kind,
    status: null,
    legalName: "",
    dateOfBirth: null,
    countryId: null,
    countryName: null,
    about: "",
    details: {},
    submittedAt: null,
    decidedAt: null,
    decisionNote: null,
    createdAt: null,
    updatedAt: null,
    documents: [],
    events: [],
    requiredDocuments: requiredDocumentsFor(kind, null),
    missing: [],
    canEdit: true,
    canSubmit: false,
    canWithdraw: false,
    identityLocked: false,
    update: null,
  };
}

export function verificationLimits() {
  return {
    maxMB: PRIVATE_FILE_MAX_MB,
    mimeTypes: [...PRIVATE_FILE_MIME_TYPES],
    maxDocuments: MAX_DOCUMENTS,
    storageReady: privateStorageReady(),
  };
}

// ── Member side ────────────────────────────────────────────────────

export interface VerificationSummary {
  kind: VerificationKind;
  status: VerificationStatus | null;
  updatedAt: string | null;
  decisionNote: string | null;
}

/** One line per kind, whether or not they have applied. */
export async function listMyVerifications(userId: string): Promise<VerificationSummary[]> {
  const rows = await prisma.verificationApplication.findMany({
    where: { userId },
    select: { kind: true, status: true, updatedAt: true, decisionNote: true },
  });
  const byKind = new Map(rows.map((r) => [r.kind, r]));
  return VERIFICATION_KINDS.map((kind) => {
    const r = byKind.get(kind);
    return {
      kind,
      status: r?.status ?? null,
      updatedAt: iso(r?.updatedAt),
      // Only worth showing while it means something to them.
      decisionNote: r && ["NEEDS_INFO", "REJECTED", "SUSPENDED"].includes(r.status) ? r.decisionNote : null,
    };
  });
}

/** The kinds this member is verified for right now. */
export async function verifiedKinds(userId: string): Promise<VerificationKind[]> {
  const rows = await prisma.verificationApplication.findMany({
    where: { userId, status: "APPROVED" },
    select: { kind: true },
  });
  return rows.map((r) => r.kind);
}

export async function isVerified(userId: string, kind: VerificationKind): Promise<boolean> {
  const row = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind } },
    select: { status: true },
  });
  return row?.status === "APPROVED";
}

export async function getMyVerification(userId: string, kind: VerificationKindKey): Promise<VerificationApplicationDto> {
  const row = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind } },
    include: fullInclude,
  });
  if (!row) return emptyDto(kind);
  const names = await countryNames([row.countryId]);
  return toDto(row, row.countryId ? names.get(row.countryId) ?? null : null, false);
}

/**
 * A rejected application becomes a draft again the moment they change
 * anything. With `allowUpdate`, an approved one can be changed too: the
 * changes become an update for review (until it is sent).
 */
async function editableRow(userId: string, kind: VerificationKindKey, allowUpdate = false) {
  const row = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind } },
    select: { id: true, status: true, updateSubmittedAt: true, pendingUpdate: true, about: true, details: true },
  });
  if (row && allowUpdate && row.status === "APPROVED") {
    if (row.updateSubmittedAt) throw new Error("Your update is being reviewed. Withdraw it first if you need to change something.");
    return row;
  }
  if (row && !EDITABLE.includes(row.status)) {
    throw new Error(
      row.status === "SUBMITTED"
        ? "It's being reviewed. Withdraw it first if you need to change something."
        : row.status === "APPROVED"
          ? "You're already verified."
          : "This application is suspended. The team will tell you what to do next.",
    );
  }
  return row;
}

export interface SaveVerificationInput {
  legalName?: unknown;
  dateOfBirth?: unknown;
  countryId?: unknown;
  about?: unknown;
  details?: unknown;
}

/** Create or update the member's draft. Half-finished answers are fine. */
export async function saveMyVerification(
  userId: string,
  kind: VerificationKindKey,
  input: SaveVerificationInput,
): Promise<VerificationApplicationDto> {
  const existing = await editableRow(userId, kind, true);
  const cfg = VERIFICATION_CONFIG[kind];
  const data: Prisma.VerificationApplicationUncheckedUpdateInput = {};

  // Approved: what they change is an update for review. Name, date of birth
  // and country stay as verified (the form shows them locked).
  if (existing?.status === "APPROVED") {
    const next: Record<string, unknown> = { ...(pendingOf(existing) ?? {}) };
    if (input.about !== undefined) {
      if (input.about !== null && typeof input.about !== "string") throw new Error("Tell us a little about yourself.");
      const v = (input.about ?? "").trim();
      if (v.length > 3000) throw new Error("Keep it under 3000 characters.");
      next.about = v || null;
    }
    if (input.details !== undefined) {
      const cleaned = cleanDetails(kind, input.details);
      if (!cleaned.ok) throw new Error(cleaned.error);
      next.details = cleaned.details;
    }
    // Nothing different from what was approved: no update to review.
    const same =
      (next.about === undefined || (next.about ?? null) === (existing.about ?? null)) &&
      (next.details === undefined || JSON.stringify(next.details) === JSON.stringify(detailsOf(existing)));
    await prisma.verificationApplication.updateMany({
      where: { id: existing.id, status: "APPROVED", updateSubmittedAt: null },
      data: { pendingUpdate: same ? Prisma.DbNull : (next as Prisma.InputJsonValue) },
    });
    return getMyVerification(userId, kind);
  }

  if (input.legalName !== undefined) {
    if (typeof input.legalName !== "string") throw new Error("Enter your name as it appears on your ID.");
    const v = input.legalName.trim();
    if (v.length > 120) throw new Error("The name can be at most 120 characters.");
    data.legalName = v;
  }
  if (input.dateOfBirth !== undefined) {
    if (input.dateOfBirth === null || input.dateOfBirth === "") data.dateOfBirth = null;
    else {
      if (typeof input.dateOfBirth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.dateOfBirth)) {
        throw new Error("Enter the date of birth as YYYY-MM-DD.");
      }
      const d = new Date(`${input.dateOfBirth}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== input.dateOfBirth) {
        throw new Error("That date of birth isn't a real date.");
      }
      const age = ageOn(d);
      if (age > 120 || d > new Date()) throw new Error("That date of birth doesn't look right.");
      if (cfg.minAge !== null && age < cfg.minAge) {
        throw new Error(`You need to be at least ${cfg.minAge} to apply.`);
      }
      data.dateOfBirth = d;
    }
  }
  if (input.countryId !== undefined) {
    if (input.countryId === null || input.countryId === "") data.countryId = null;
    else {
      if (typeof input.countryId !== "string") throw new Error("Pick a country.");
      const c = await prisma.country.findUnique({ where: { id: input.countryId }, select: { id: true } });
      if (!c) throw new Error("Pick a country from the list.");
      data.countryId = c.id;
    }
  }
  if (input.about !== undefined) {
    if (input.about !== null && typeof input.about !== "string") throw new Error("Tell us a little about yourself.");
    const v = (input.about ?? "").trim();
    if (v.length > 3000) throw new Error("Keep it under 3000 characters.");
    data.about = v || null;
  }
  if (input.details !== undefined) {
    const cleaned = cleanDetails(kind, input.details);
    if (!cleaned.ok) throw new Error(cleaned.error);
    data.details = cleaned.details as Prisma.InputJsonValue;
  }

  if (!existing) {
    await prisma.verificationApplication.create({
      data: {
        userId,
        kind,
        legalName: (data.legalName as string | undefined) ?? "",
        dateOfBirth: (data.dateOfBirth as Date | null | undefined) ?? null,
        countryId: (data.countryId as string | null | undefined) ?? null,
        about: (data.about as string | null | undefined) ?? null,
        details: (data.details as Prisma.InputJsonValue | undefined) ?? undefined,
      },
    });
  } else {
    if (existing.status === "REJECTED") data.status = "DRAFT";
    // Guarded on status: an admin decision a moment ago wins.
    await prisma.verificationApplication.updateMany({
      where: { id: existing.id, status: { in: EDITABLE } },
      data: data as Prisma.VerificationApplicationUpdateManyMutationInput,
    });
  }
  return getMyVerification(userId, kind);
}

export async function submitMyVerification(userId: string, kind: VerificationKindKey, declaration: unknown) {
  if (declaration !== true) {
    throw new Error("Please confirm that what you've sent is true and that the team may review your documents.");
  }
  const row = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind } },
    include: { documents: { select: { type: true } }, user: { select: { displayName: true } } },
  });
  if (!row) throw new Error("Fill in the form first.");
  if (row.status === "APPROVED") return submitMyUpdate(userId, kind);
  if (row.status === "REJECTED") throw new Error("Change something before sending it again.");
  if (row.status !== "DRAFT" && row.status !== "NEEDS_INFO") throw new Error("It has already been sent.");
  const missing = whatsMissing(row);
  if (missing.length) throw new Error("Some answers or documents are still missing.");
  if (row.dateOfBirth && VERIFICATION_CONFIG[kind].minAge !== null && ageOn(row.dateOfBirth) < VERIFICATION_CONFIG[kind].minAge!) {
    throw new Error(`You need to be at least ${VERIFICATION_CONFIG[kind].minAge} to apply.`);
  }

  const done = await prisma.verificationApplication.updateMany({
    where: { id: row.id, status: { in: ["DRAFT", "NEEDS_INFO"] } },
    data: { status: "SUBMITTED", submittedAt: new Date() },
  });
  if (!done.count) throw new Error("It has already been sent.");
  await prisma.verificationEvent.create({ data: { applicationId: row.id, type: "SUBMITTED" } });

  void createForAdminsAllowed(VERIFICATION_CONFIG[kind].permission, {
    type: "VERIFICATION_PENDING",
    title: `${row.user.displayName} applied to be a verified ${KIND_NOUN[kind]}`,
    message: row.status === "NEEDS_INFO" ? "They sent the extra information you asked for." : undefined,
    actionUrl: `/admin/verifications/${row.id}`,
  });
  return getMyVerification(userId, kind);
}

/** An approved member sends their update for review; they stay verified meanwhile. */
async function submitMyUpdate(userId: string, kind: VerificationKindKey) {
  const row = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind } },
    include: { ...fullInclude, user: { select: { displayName: true } } },
  });
  if (!row || row.status !== "APPROVED") throw new Error("Fill in the form first.");
  if (row.updateSubmittedAt) throw new Error("It has already been sent.");
  const dto = toDto(row, null, false);
  if (!dto.update) throw new Error("Change something or add a document first.");
  if (dto.missing.length) throw new Error("Some answers or documents are still missing.");
  const done = await prisma.verificationApplication.updateMany({
    where: { id: row.id, status: "APPROVED", updateSubmittedAt: null },
    data: { updateSubmittedAt: new Date() },
  });
  if (!done.count) throw new Error("It has already been sent.");
  await prisma.verificationEvent.create({ data: { applicationId: row.id, type: "UPDATE_SUBMITTED" } });
  void createForAdminsAllowed(VERIFICATION_CONFIG[kind].permission, {
    type: "VERIFICATION_PENDING",
    title: `${row.user.displayName} sent an update to their ${KIND_NOUN[kind]} verification`,
    message: "They stay verified while you review it.",
    actionUrl: `/admin/verifications/${row.id}`,
  });
  return getMyVerification(userId, kind);
}

export async function withdrawMyVerification(userId: string, kind: VerificationKindKey) {
  const row = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind } },
    select: { id: true, status: true, updateSubmittedAt: true },
  });
  if (!row) throw new Error("There's nothing to withdraw.");
  // An update waiting for review goes back to being a draft of the update.
  if (row.status === "APPROVED" && row.updateSubmittedAt) {
    await prisma.verificationApplication.updateMany({ where: { id: row.id, status: "APPROVED" }, data: { updateSubmittedAt: null } });
    await prisma.verificationEvent.create({ data: { applicationId: row.id, type: "WITHDRAWN" } });
    return getMyVerification(userId, kind);
  }
  const done = await prisma.verificationApplication.updateMany({
    where: { id: row.id, status: "SUBMITTED" },
    data: { status: "DRAFT" },
  });
  if (!done.count) throw new Error("Only an application waiting for review can be withdrawn.");
  await prisma.verificationEvent.create({ data: { applicationId: row.id, type: "WITHDRAWN" } });
  return getMyVerification(userId, kind);
}

export async function addMyDocument(
  userId: string,
  kind: VerificationKindKey,
  input: { buffer: Buffer; originalName: string; type: unknown; label: unknown },
): Promise<VerificationApplicationDto> {
  const cfg = VERIFICATION_CONFIG[kind];
  if (typeof input.type !== "string" || !(cfg.documentTypes as readonly string[]).includes(input.type)) {
    throw new Error("Choose what kind of document this is.");
  }
  if (!privateStorageReady()) throw new Error("Documents can't be stored yet. Please try again later.");
  if (input.buffer.length === 0) throw new Error("That file is empty.");
  if (input.buffer.length > PRIVATE_FILE_MAX_MB * 1024 * 1024) {
    throw new Error(`Files can be at most ${PRIVATE_FILE_MAX_MB} MB.`);
  }
  const mime = sniffPrivateMime(input.buffer);
  if (!mime) throw new Error("Send a PDF or a photo (JPEG, PNG or WebP).");
  const label = typeof input.label === "string" ? input.label.trim().slice(0, 120) || null : null;

  let row: { id: string; status: VerificationStatus } | null = await editableRow(userId, kind, true);
  if (!row) {
    row = await prisma.verificationApplication.create({ data: { userId, kind }, select: { id: true, status: true } });
  }
  const count = await prisma.verificationDocument.count({ where: { applicationId: row.id } });
  if (count >= MAX_DOCUMENTS) throw new Error(`You can attach up to ${MAX_DOCUMENTS} documents. Remove one first.`);

  const storageKey = await writePrivateFile("verification", input.buffer);
  try {
    await prisma.verificationDocument.create({
      data: {
        applicationId: row.id,
        type: input.type as VerificationDocType,
        label,
        originalName: (input.originalName || "document").replace(/[\r\n"\\/]/g, "_").slice(0, 200),
        mime,
        bytes: input.buffer.length,
        sha256: createHash("sha256").update(input.buffer).digest("hex"),
        storageKey,
        // Added after approval: part of an update, until it is approved.
        pendingUpdate: row.status === "APPROVED",
      },
    });
    if (row.status === "REJECTED") {
      await prisma.verificationApplication.updateMany({ where: { id: row.id, status: "REJECTED" }, data: { status: "DRAFT" } });
    }
  } catch (err) {
    await deletePrivateFile(storageKey);
    throw err;
  }
  return getMyVerification(userId, kind);
}

export async function deleteMyDocument(userId: string, documentId: string): Promise<VerificationApplicationDto> {
  const doc = await prisma.verificationDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      storageKey: true,
      pendingUpdate: true,
      application: { select: { userId: true, kind: true, status: true, updateSubmittedAt: true } },
    },
  });
  if (!doc || doc.application.userId !== userId) throw new Error("Document not found.");
  const ownUpdateDraft = doc.application.status === "APPROVED" && doc.pendingUpdate && !doc.application.updateSubmittedAt;
  if (!EDITABLE.includes(doc.application.status) && !ownUpdateDraft) {
    throw new Error("Documents can't be removed while the application is being reviewed or after a decision.");
  }
  await prisma.verificationDocument.delete({ where: { id: doc.id } });
  await deletePrivateFile(doc.storageKey);
  return getMyVerification(userId, doc.application.kind);
}

/** A short-lived link to one of their own documents. */
export async function myDocumentLink(userId: string, documentId: string) {
  const doc = await prisma.verificationDocument.findUnique({
    where: { id: documentId },
    select: { id: true, application: { select: { userId: true } } },
  });
  if (!doc || doc.application.userId !== userId) return null;
  return privateFileLink(doc.id, `u:${userId}`);
}

/** Every file of theirs, for deleteAccount (the rows go with the User cascade). */
export async function deleteAllVerificationFiles(userId: string): Promise<void> {
  const docs = await prisma.verificationDocument.findMany({
    where: { application: { userId } },
    select: { storageKey: true },
  });
  await Promise.all(docs.map((d) => deletePrivateFile(d.storageKey)));
}

/** For the data export: answers and the list of files, not the files themselves. */
export async function verificationsForExport(userId: string) {
  const rows = await prisma.verificationApplication.findMany({ where: { userId }, include: fullInclude });
  const names = await countryNames(rows.map((r) => r.countryId));
  return rows.map((r) => {
    const d = toDto(r, r.countryId ? names.get(r.countryId) ?? null : null, false);
    return {
      kind: d.kind,
      status: d.status,
      legalName: d.legalName,
      dateOfBirth: d.dateOfBirth,
      country: d.countryName,
      about: d.about,
      details: d.details,
      submittedAt: d.submittedAt,
      decidedAt: d.decidedAt,
      decisionNote: d.decisionNote,
      documents: d.documents.map((x) => ({ type: x.type, label: x.label, fileName: x.originalName, uploadedAt: x.createdAt })),
      history: d.events.map((e) => ({ type: e.type, by: e.by, message: e.message, at: e.createdAt })),
    };
  });
}

// ── Admin side ─────────────────────────────────────────────────────

/** The kinds this admin may review. */
export function reviewableKinds(admin: AdminAccess): VerificationKindKey[] {
  return VERIFICATION_KINDS.filter((k) => allows(admin, VERIFICATION_CONFIG[k].permission));
}

export interface AdminVerificationListItem {
  id: string;
  kind: VerificationKind;
  status: VerificationStatus;
  legalName: string;
  /** For organisations, the organisation's name. */
  title: string;
  submittedAt: string | null;
  decidedAt: string | null;
  documentCount: number;
  user: { id: string; displayName: string; email: string; avatarUrl: string | null };
  /** An approved member's update waiting for review (they stay verified). */
  isUpdate: boolean;
}

/** "Waiting for review": new applications, and approved members' updates. */
const WAITING: Prisma.VerificationApplicationWhereInput = {
  OR: [{ status: "SUBMITTED" }, { status: "APPROVED", updateSubmittedAt: { not: null } }],
};

const ADMIN_STATUSES: VerificationStatus[] = ["SUBMITTED", "NEEDS_INFO", "APPROVED", "REJECTED", "SUSPENDED"];

/** Only applications sent at least once; a draft never sent is the member's own business. */
function adminWhere(kinds: VerificationKindKey[]): Prisma.VerificationApplicationWhereInput {
  return { kind: { in: kinds }, submittedAt: { not: null } };
}

export async function listVerificationsAdmin(
  admin: AdminAccess,
  q: { kind?: string | null; status?: string | null; search?: string | null; page: number; perPage: number },
) {
  const allowed = reviewableKinds(admin);
  const kinds = q.kind && (allowed as string[]).includes(q.kind) ? [q.kind as VerificationKindKey] : allowed;
  const status = (q.status ?? "SUBMITTED").toUpperCase();
  const where: Prisma.VerificationApplicationWhereInput = { ...adminWhere(kinds) };
  if (status === "ALL") {
    where.status = { in: ADMIN_STATUSES };
  } else if (status === "SUBMITTED" || !(ADMIN_STATUSES as string[]).includes(status)) {
    // A withdrawn application is a draft again: it shows nowhere until sent.
    Object.assign(where, WAITING);
  } else {
    where.status = status as VerificationStatus;
  }
  const term = q.search?.trim();
  if (term) {
    where.OR = [
      { legalName: { contains: term } },
      { user: { displayName: { contains: term } } },
      { user: { email: { contains: term } } },
    ];
  }

  const [total, rows, grouped] = await Promise.all([
    prisma.verificationApplication.count({ where }),
    prisma.verificationApplication.findMany({
      where,
      // Oldest first while waiting (first come, first served); newest first otherwise.
      orderBy: status === "SUBMITTED" ? { submittedAt: "asc" } : { updatedAt: "desc" },
      skip: (q.page - 1) * q.perPage,
      take: q.perPage,
      include: {
        user: { select: { id: true, displayName: true, email: true, avatarUrl: true } },
        _count: { select: { documents: true } },
      },
    }),
    prisma.verificationApplication.groupBy({
      by: ["status"],
      where: { ...adminWhere(kinds), status: { in: ADMIN_STATUSES } },
      _count: { _all: true },
    }),
  ]);

  const counts = Object.fromEntries(ADMIN_STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const g of grouped) counts[g.status] = g._count._all;
  counts.SUBMITTED += await prisma.verificationApplication.count({
    where: { ...adminWhere(kinds), status: "APPROVED", updateSubmittedAt: { not: null } },
  });

  const items: AdminVerificationListItem[] = rows.map((r) => {
    const d = detailsOf(r);
    return {
      id: r.id,
      kind: r.kind,
      status: r.status,
      legalName: r.legalName,
      title: r.kind === "ORGANIZATION" && typeof d.orgName === "string" ? d.orgName : r.legalName || r.user.displayName,
      submittedAt: iso(r.submittedAt),
      decidedAt: iso(r.decidedAt),
      documentCount: r._count.documents,
      user: r.user,
      isUpdate: r.status === "APPROVED" && !!r.updateSubmittedAt,
    };
  });
  return {
    items,
    total,
    page: q.page,
    perPage: q.perPage,
    totalPages: Math.max(1, Math.ceil(total / q.perPage)),
    counts,
    kinds: allowed,
  };
}

/** Waiting for a decision, in the kinds this admin reviews. For the dashboard. */
export async function pendingVerificationCount(admin: AdminAccess): Promise<number> {
  const kinds = reviewableKinds(admin);
  if (!kinds.length) return 0;
  return prisma.verificationApplication.count({ where: { kind: { in: kinds }, ...WAITING } });
}

async function loadForAdmin(admin: AdminAccess, id: string) {
  const row = await prisma.verificationApplication.findUnique({
    where: { id },
    include: {
      ...fullInclude,
      user: {
        select: { id: true, displayName: true, email: true, avatarUrl: true, createdAt: true, isActive: true, bannedAt: true },
      },
    },
  });
  if (!row || !row.submittedAt || !allows(admin, VERIFICATION_CONFIG[row.kind].permission)) return null;
  return row;
}

export async function getVerificationAdmin(admin: AdminAccess, id: string) {
  const row = await loadForAdmin(admin, id);
  if (!row) return null;
  const names = await countryNames([row.countryId]);
  const others = await prisma.verificationApplication.findMany({
    where: { userId: row.userId, id: { not: row.id }, submittedAt: { not: null } },
    select: { id: true, kind: true, status: true },
  });
  return {
    item: toDto(row, row.countryId ? names.get(row.countryId) ?? null : null, true),
    user: {
      id: row.user.id,
      displayName: row.user.displayName,
      email: row.user.email,
      avatarUrl: row.user.avatarUrl,
      joinedAt: row.user.createdAt.toISOString(),
      isActive: row.user.isActive,
      isBanned: !!row.user.bannedAt,
    },
    /** Their other applications, only those this admin may open. */
    otherApplications: others.filter((o) => allows(admin, VERIFICATION_CONFIG[o.kind].permission)),
    allowedActions: allowedActions(row.status, !!row.updateSubmittedAt),
  };
}

export const DECISIONS = ["APPROVE", "REJECT", "REQUEST_INFO", "SUSPEND", "REINSTATE", "APPROVE_UPDATE", "REJECT_UPDATE"] as const;
/** Decisions on an approved member's update; the approval itself stays. */
const UPDATE_DECISIONS: readonly VerificationDecision[] = ["APPROVE_UPDATE", "REJECT_UPDATE"];
export type VerificationDecision = (typeof DECISIONS)[number];

const DECISION_RULES: Record<
  VerificationDecision,
  { from: VerificationStatus[]; to: VerificationStatus; event: "APPROVED" | "REJECTED" | "INFO_REQUESTED" | "SUSPENDED" | "REINSTATED"; needsMessage: boolean }
> = {
  APPROVE: { from: ["SUBMITTED"], to: "APPROVED", event: "APPROVED", needsMessage: false },
  REJECT: { from: ["SUBMITTED", "NEEDS_INFO"], to: "REJECTED", event: "REJECTED", needsMessage: true },
  REQUEST_INFO: { from: ["SUBMITTED", "APPROVED", "SUSPENDED"], to: "NEEDS_INFO", event: "INFO_REQUESTED", needsMessage: true },
  SUSPEND: { from: ["APPROVED"], to: "SUSPENDED", event: "SUSPENDED", needsMessage: true },
  REINSTATE: { from: ["SUSPENDED"], to: "APPROVED", event: "REINSTATED", needsMessage: false },
  // Handled by decideUpdate (the status doesn't change); listed for the type.
  APPROVE_UPDATE: { from: ["APPROVED"], to: "APPROVED", event: "APPROVED", needsMessage: false },
  REJECT_UPDATE: { from: ["APPROVED"], to: "APPROVED", event: "REJECTED", needsMessage: true },
};

export function allowedActions(status: VerificationStatus, updateWaiting = false): VerificationDecision[] {
  return DECISIONS.filter((d) => (UPDATE_DECISIONS.includes(d) ? status === "APPROVED" && updateWaiting : DECISION_RULES[d].from.includes(status)));
}

const AUDIT_ACTION = {
  APPROVE: "VERIFICATION_APPROVED",
  REJECT: "VERIFICATION_REJECTED",
  REQUEST_INFO: "VERIFICATION_INFO_REQUESTED",
  SUSPEND: "VERIFICATION_SUSPENDED",
  REINSTATE: "VERIFICATION_REINSTATED",
  APPROVE_UPDATE: "VERIFICATION_UPDATE_APPROVED",
  REJECT_UPDATE: "VERIFICATION_UPDATE_REJECTED",
} as const;

function memberNotice(kind: VerificationKindKey, decision: VerificationDecision, message: string | null) {
  const noun = KIND_NOUN[kind];
  const titles: Record<VerificationDecision, string> = {
    APPROVE: `You're now a verified ${noun}`,
    REJECT: `Your ${noun} application wasn't approved`,
    REQUEST_INFO: `We need a little more for your ${noun} application`,
    SUSPEND: `Your ${noun} verification is suspended`,
    REINSTATE: `Your ${noun} verification is active again`,
    APPROVE_UPDATE: `Your update to your ${noun} verification was approved`,
    REJECT_UPDATE: `Your update to your ${noun} verification wasn't approved`,
  };
  return { title: titles[decision], body: message };
}

export async function decideVerification(
  admin: AdminAccess & { id: string; displayName: string },
  id: string,
  decision: unknown,
  rawMessage: unknown,
) {
  if (typeof decision !== "string" || !(DECISIONS as readonly string[]).includes(decision)) {
    throw new Error("Unknown decision.");
  }
  const d = decision as VerificationDecision;
  if (UPDATE_DECISIONS.includes(d)) return decideUpdate(admin, id, d === "APPROVE_UPDATE", rawMessage);
  const rule = DECISION_RULES[d];
  const message = typeof rawMessage === "string" ? rawMessage.trim().slice(0, 3000) || null : null;
  if (rule.needsMessage && (!message || message.length < 5)) {
    throw new Error(
      d === "REQUEST_INFO" ? "Tell them what else you need." : "Give a reason. The applicant will see it.",
    );
  }

  const row = await loadForAdmin(admin, id);
  if (!row) throw new Error("Application not found.");
  if (!rule.from.includes(row.status)) throw new Error("Someone else may have acted on it already. Reload to see where it stands.");

  const now = new Date();
  const done = await prisma.verificationApplication.updateMany({
    where: { id: row.id, status: { in: rule.from } },
    data: { status: rule.to, decidedAt: now, decidedById: admin.id, decisionNote: message },
  });
  if (!done.count) throw new Error("Someone else may have acted on it already. Reload to see where it stands.");
  await prisma.verificationEvent.create({
    data: { applicationId: row.id, type: rule.event, adminId: admin.id, adminName: admin.displayName, message },
  });

  const kind = row.kind as VerificationKindKey;
  // Losing an approval takes away what it allowed, at once: broadcasts in
  // categories that needed it, and Cavalry rooms (PDF 3.2, "only verified
  // and authorised responders").
  if (row.status === "APPROVED" && rule.to !== "APPROVED") await afterApprovalLost(row.userId, row.kind);
  await logAdminAction({
    adminId: admin.id,
    action: AUDIT_ACTION[d],
    targetUserId: row.userId,
    reason: message,
    meta: { applicationId: row.id, kind, from: row.status, to: rule.to },
  });
  const notice = memberNotice(kind, d, message);
  const actionUrl = `/settings/verification/${KIND_SLUG[kind]}`;
  await createUserNotification({ userId: row.userId, type: "VERIFICATION_UPDATE", title: notice.title, body: notice.body, actionUrl });
  emailNotice([row.userId], { ...notice, type: "VERIFICATION_UPDATE", actionUrl, actionLabel: "See your application" });

  return getVerificationAdmin(admin, row.id);
}

/**
 * Approve or turn down an approved member's update. Approving copies it over
 * the application (so new rights, such as teaching children, apply at once)
 * and keeps the new documents; turning it down discards both. They stay
 * verified either way.
 */
async function decideUpdate(admin: AdminAccess & { id: string; displayName: string }, id: string, approve: boolean, rawMessage: unknown) {
  const message = typeof rawMessage === "string" ? rawMessage.trim().slice(0, 3000) || null : null;
  if (!approve && (!message || message.length < 5)) throw new Error("Give a reason. The applicant will see it.");
  const row = await loadForAdmin(admin, id);
  if (!row) throw new Error("Application not found.");
  if (row.status !== "APPROVED" || !row.updateSubmittedAt) throw new Error("Someone else may have acted on it already. Reload to see where it stands.");
  const pending = pendingOf(row);
  const newDocs = row.documents.filter((d) => d.pendingUpdate);
  if (approve) {
    await prisma.$transaction([
      prisma.verificationApplication.update({
        where: { id: row.id },
        data: {
          ...(pending && pending.about !== undefined ? { about: pending.about } : {}),
          ...(pending?.details ? { details: pending.details as Prisma.InputJsonValue } : {}),
          pendingUpdate: Prisma.DbNull,
          updateSubmittedAt: null,
          decidedAt: new Date(),
          decidedById: admin.id,
        },
      }),
      prisma.verificationDocument.updateMany({ where: { applicationId: row.id, pendingUpdate: true }, data: { pendingUpdate: false } }),
    ]);
    // A teacher no longer cleared to work with children: their courses for
    // young people pause for the Education team to look at.
    if (row.kind === "TEACHER" && pending?.details && pending.details.worksWithChildren !== true && detailsOf(row).worksWithChildren === true) {
      const young = await prisma.course.updateMany({
        where: { teacherId: row.userId, status: { in: ["PUBLISHED", "ARCHIVED"] }, audience: { in: ["TEENS", "CHILDREN", "ALL_AGES"] } },
        data: { status: "PENDING", reviewNote: "The teacher is no longer cleared to work with children." },
      });
      if (young.count) {
        void createForAdminsAllowed("education.manage", {
          type: "COURSE_PENDING",
          title: `${young.count} course(s) for young people paused`,
          message: "Their teacher is no longer cleared to work with children.",
          actionUrl: "/admin/education",
        });
      }
    }
  } else {
    await prisma.verificationApplication.update({
      where: { id: row.id },
      data: { pendingUpdate: Prisma.DbNull, updateSubmittedAt: null, decisionNote: message },
    });
    await prisma.verificationDocument.deleteMany({ where: { applicationId: row.id, pendingUpdate: true } });
    for (const doc of newDocs) await deletePrivateFile(doc.storageKey).catch(() => undefined);
  }
  await prisma.verificationEvent.create({
    data: { applicationId: row.id, type: approve ? "UPDATE_APPROVED" : "UPDATE_REJECTED", adminId: admin.id, adminName: admin.displayName, message },
  });
  const kind = row.kind as VerificationKindKey;
  const d: VerificationDecision = approve ? "APPROVE_UPDATE" : "REJECT_UPDATE";
  await logAdminAction({
    adminId: admin.id,
    action: AUDIT_ACTION[d],
    targetUserId: row.userId,
    reason: message,
    meta: { applicationId: row.id, kind, documentsAdded: newDocs.length },
  });
  const notice = memberNotice(kind, d, message);
  const actionUrl = `/settings/verification/${KIND_SLUG[kind]}`;
  await createUserNotification({ userId: row.userId, type: "VERIFICATION_UPDATE", title: notice.title, body: notice.body, actionUrl });
  emailNotice([row.userId], { ...notice, type: "VERIFICATION_UPDATE", actionUrl, actionLabel: "See your application" });
  return getVerificationAdmin(admin, row.id);
}

/** What an approval allowed, taken back once it is suspended or sent back for more information. */
async function afterApprovalLost(userId: string, lostKind?: VerificationKind): Promise<void> {
  const kinds = await verifiedKinds(userId);
  // A teacher's classes pause: tell their students (and parents) so nobody waits for a class that won't happen.
  if (lostKind === "TEACHER") {
    const courses = await prisma.course.findMany({
      where: { teacherId: userId, status: { in: ["PUBLISHED", "ARCHIVED"] } },
      select: { slug: true, title: true, enrollments: { where: { status: "ACTIVE" }, select: { studentId: true } } },
    });
    for (const c of courses) {
      const ids = [...new Set(c.enrollments.map((e) => e.studentId))];
      if (!ids.length) continue;
      const { createManyUserNotifications } = await import("./notifications");
      await createManyUserNotifications(ids, {
        type: "COURSE_UPDATE",
        title: `"${c.title.slice(0, 60)}" is paused`,
        body: "The teacher can't teach for now. We'll let you know when classes can go ahead again; contact support about anything you paid.",
        actionUrl: `/education/courses/${c.slug}`,
      }).catch(() => undefined);
    }
  }
  const { endStreamsAfterAccessLost } = await import("./live-streams");
  await endStreamsAfterAccessLost(userId, "The broadcaster's verification is no longer active.", kinds).catch(() => 0);
  const { isCavalryVerified } = await import("./broadcast-rules");
  if (isCavalryVerified(kinds)) return;
  // Cavalry rooms admit verified members only; moderators appointed by the
  // team stay, so a room is never left without one by accident.
  const rows = await prisma.chatMembership.findMany({
    where: { userId, status: "ACTIVE", role: { not: "MODERATOR" }, room: { tier: "CAVALRY" } },
    select: { id: true, roomId: true },
  });
  for (const m of rows) {
    await prisma.$transaction([
      prisma.chatMembership.delete({ where: { id: m.id } }),
      prisma.chatRoom.update({ where: { id: m.roomId }, data: { memberCount: { decrement: 1 } } }),
    ]).catch(() => undefined);
  }
}

export async function addVerificationNote(admin: AdminAccess & { id: string; displayName: string }, id: string, raw: unknown) {
  const note = typeof raw === "string" ? raw.trim().slice(0, 3000) : "";
  if (note.length < 2) throw new Error("Write the note first.");
  const row = await loadForAdmin(admin, id);
  if (!row) throw new Error("Application not found.");
  await prisma.verificationEvent.create({
    data: { applicationId: row.id, type: "NOTE", adminId: admin.id, adminName: admin.displayName, message: note },
  });
  return getVerificationAdmin(admin, row.id);
}

/** A short-lived link for an admin who may review this kind. Every one is in the audit log. */
export async function adminDocumentLink(admin: AdminAccess & { id: string }, documentId: string) {
  const doc = await prisma.verificationDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      type: true,
      originalName: true,
      application: { select: { id: true, userId: true, kind: true, submittedAt: true } },
    },
  });
  if (!doc || !doc.application.submittedAt || !allows(admin, VERIFICATION_CONFIG[doc.application.kind].permission)) {
    return null;
  }
  await logAdminAction({
    adminId: admin.id,
    action: "VERIFICATION_DOCUMENT_VIEWED",
    targetUserId: doc.application.userId,
    meta: {
      applicationId: doc.application.id,
      documentId: doc.id,
      kind: doc.application.kind,
      type: doc.type,
      fileName: doc.originalName,
    },
  });
  return privateFileLink(doc.id, `a:${admin.id}`);
}
