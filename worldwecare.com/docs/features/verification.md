# Verification: first responders, teachers and rescue organisations

## Module overview

Some parts of WorldWeCare are only for people the team has checked: first responders (requirement 3.2), teachers and mentors (4.3 and 6) and rescue organisations (3.1). This module is the single application flow that all three use.

1. A member fills in a form.
2. They upload private documents (ID, certificates, registration papers).
3. They confirm a declaration and send the application.
4. An admin whose role covers that kind reviews it. The admin can approve, reject, ask for more information, or later suspend and reinstate.

Each member has one application per kind. Every step is kept as history.

What a verified status unlocks is up to the modules that build on it: Rescue, First Responders and Education. They call `isVerified(userId, kind)` or `verifiedKinds(userId)` in `src/lib/verifications.ts`. This module only grants the status.

**Source files**

| File | Purpose |
|---|---|
| `src/lib/verification-kinds.ts` | Each kind's questions, required documents and reviewing permission. **Change what is required here.** |
| `src/lib/verifications.ts` | Member and admin operations, the status rules, notifications |
| `src/lib/private-files.ts` | Encrypted private file store and signed links |
| `src/lib/verification-labels.ts` | Every word the website shows |
| `Mobile/src/features/verification/labels.ts` | The same words for the app |
| `prisma/schema.prisma` | Tables `verification_applications`, `verification_documents`, `verification_events` (migration `20261214000000_verification`) |

**Who can review**

| Kind | Permission | Built-in role |
|---|---|---|
| `RESPONDER` | `responders.manage` | First Responders Admin |
| `TEACHER` | `education.manage` | Education Admin |
| `ORGANIZATION` | `rescue.manage` | Rescue Admin |

A Super Admin can review every kind. Admins only ever see the kinds their roles cover. Opening another kind returns 404.

## Statuses

```
DRAFT ──send──▶ SUBMITTED ──approve──▶ APPROVED ──suspend──▶ SUSPENDED
  ▲               │   │  └──ask for more──▶ NEEDS_INFO ──send──▶ SUBMITTED
  └──withdraw─────┘   └──reject──▶ REJECTED ──member edits──▶ DRAFT
```

- **APPROVED and SUSPENDED** can also be sent back to NEEDS_INFO, for re-verification.
- **SUSPENDED** can be reinstated to APPROVED.
- **Member editing:** answers and documents can only be changed in DRAFT, NEEDS_INFO and REJECTED. Any change to a rejected application turns it back into a draft.
- **During review:** while an application is SUBMITTED it is frozen. The member can withdraw it to make changes.
- **Drafts are private:** admins never see an application that has never been sent.

| Admin decision | Allowed from | Becomes | Message |
|---|---|---|---|
| `APPROVE` | SUBMITTED | APPROVED | optional |
| `REJECT` | SUBMITTED, NEEDS_INFO | REJECTED | **required** (the applicant reads it) |
| `REQUEST_INFO` | SUBMITTED, APPROVED, SUSPENDED | NEEDS_INFO | **required** |
| `SUSPEND` | APPROVED | SUSPENDED | **required** |
| `REINSTATE` | SUSPENDED | APPROVED | optional |

**What each decision triggers:**
- An audit-log entry, written as `VERIFICATION_*`.
- A member notification of type `VERIFICATION_UPDATE`, which also goes out as a push. It links to `/settings/verification/<kind>`.
- An email, using the existing `notification` template, so there is no new template to seed.
- The message is stored as `decisionNote`.

**When a member sends an application,** only the admins who can review that kind get an admin notification (`VERIFICATION_PENDING`).

## What each kind asks

Every application asks for:
- the **legal name** (as on the ID);
- the **country**, from the country list;
- **about**, of at least 20 characters;
- the **date of birth**, for responders and teachers only. They must be 18 or over.

| Kind | Its own questions (`details`) | Required documents |
|---|---|---|
| RESPONDER | training (multi-select, required), yearsExperience (0–70, required), organization, skills, availability (required) | ID, QUALIFICATION |
| TEACHER | subjects, teachingLanguages, qualifications, yearsExperience (all required), worksWithChildren, introVideoUrl | ID, QUALIFICATION, plus BACKGROUND_CHECK when `worksWithChildren` |
| ORGANIZATION | orgName, orgType, contactRole (required), registrationNumber, website | ORGANIZATION_PROOF, ID |

The option lists are in `verification-kinds.ts`. These lists are our proposal. Robert still has to confirm them (questions 3.4, 5.1 and 5.2 in `questionsForRobert.md`).

## Private documents

- **Accepted files:** PDF, JPEG, PNG or WebP, up to 10 MB each, and at most 15 per application.
- **File type check:** the type is read from the file's own bytes, not from the name or the browser's claim. An HTML page renamed to `.pdf` is refused.
- **Where they're stored:** files are encrypted (AES-256-GCM) and kept in `PRIVATE_STORAGE_DIR`, which defaults to `<app>/storage/private`. That folder is outside `public/`, so nginx never serves it.
- **Key:** taken from `DOCUMENTS_SECRET`, or derived from `USER_SESSION_SECRET` if that isn't set. Each file records which key sealed it.
  - **Changing either secret after files exist makes those files unreadable.**
  - Set `DOCUMENTS_SECRET` once, before real documents arrive, and keep it.
- **How a document is opened:**
  1. The member or an admin asks for a **five-minute signed link**.
  2. The link is opened with `GET /api/files/private/[id]?exp=&v=&sig=`. It needs no cookie, so a phone can hand it to the system browser.
  3. The response is never cached, never indexed and never framed. It is served with `nosniff` and a strict CSP.
- **Audit:** each link an admin asks for is written to the audit log as `VERIFICATION_DOCUMENT_VIEWED`.
- **Account deletion:** deleting the account deletes the files; the rows go with the user. The data export lists the documents by name but doesn't include the files.

## Member API

Every endpoint below needs a signed-in member. `[kind]` is `responder`, `teacher` or `organization`. Types: `Verification` namespace in `docs/api-types.ts`.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/user/verifications` | Status for each kind, plus file limits (`ListResponse`) |
| GET | `/api/user/verifications/[kind]` | The application, or an empty one with `status: null`: answers, documents, history, `requiredDocuments`, `missing`, `canEdit`, `canSubmit`, `canWithdraw` |
| PUT | `/api/user/verifications/[kind]` | Save answers. Partial saves are allowed. `details` replaces the whole object. 400 with `error` on a bad value (under 18, unknown option, bad link…) |
| POST | `/api/user/verifications/[kind]/documents` | Multipart: `file`, `type`, optional `label`. 201 with the application. Limit 30 an hour |
| DELETE | `/api/user/verifications/documents/[id]` | Remove a document. Only while the application can be edited |
| POST | `/api/user/verifications/documents/[id]/link` | `{ url, expiresAt }`: open within 5 minutes |
| POST | `/api/user/verifications/[kind]/submit` | `{ declaration: true }`. 400 while anything in `missing` is still empty |
| POST | `/api/user/verifications/[kind]/withdraw` | SUBMITTED back to DRAFT |

`missing` lists keys: `legalName`, `dateOfBirth`, `countryId`, `about`, any required key in `details`, and `doc:<TYPE>`. Both apps turn them into words with `missingLabel()`.

Members don't see internal notes or the names of the admins who made decisions. Decisions show as "WorldWeCare team".

## Admin API

Every endpoint below is open to admins with `responders.manage`, `education.manage` or `rescue.manage`. The route then also checks the application's own kind.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/admin/verifications?kind=&status=&q=&page=&perPage=` | The queue. `status` defaults to `SUBMITTED` (oldest first); `ALL` shows every sent application. The response also gives `counts` per status and `kinds` (the kinds you may review) |
| GET | `/api/admin/verifications/[id]` | Answers, documents, full history including notes, the applicant, their other applications, and `allowedActions` |
| POST | `/api/admin/verifications/[id]/decision` | `{ decision, message? }`. Returns the detail. 400 when someone else acted first |
| POST | `/api/admin/verifications/[id]/notes` | `{ note }`: internal, never shown to the applicant |
| POST | `/api/admin/verifications/documents/[id]/link` | `{ url, expiresAt }`. Recorded in the audit log |

The dashboard (`GET /api/admin/dashboard`) adds `queues.verifications`: the applications waiting, counted only in the kinds the admin reviews.

## Screens

| Where | Website | App |
|---|---|---|
| Member | `/settings/verification`, `/settings/verification/[kind]` | Settings → Verification |
| Admin | `/admin/verifications`, `/admin/verifications/[id]`; sidebar → Verifications; dashboard queue | Admin home → Verifications |

## Tests

`verif_tests.py` ran against a local server. All 58 checks passed. They covered:
- answer validation and age checks;
- file-type sniffing;
- encryption on disk;
- signed links, including tampered and expired ones;
- the full status cycle;
- that admins only see the kinds their roles cover;
- notifications and the audit log;
- that drafts stay private;
- file clean-up when an account is deleted.

## Not done yet

- **Where the verified status is used:** Cavalry ([cavalry.md](cavalry.md)) checks it for who may go live in a category, who may receive donations on Rescue and First Responders streams, who may join Cavalry chat rooms, and the verified badges on streams and the organisation directory. Education ([education.md](education.md)) checks teacher verification for who may create courses, and the "works with children" answer for courses aimed at teenagers and children.
- **No automatic clean-up of old rejected applications.** Their documents stay until the member removes them or deletes their account. A retention rule is needed (requirement section 9, "data retention").
- **No public "verified" badge on profiles yet.**
- **No expiry date** on a verification. Re-verification is started by an admin (`REQUEST_INFO` on an approved application).
