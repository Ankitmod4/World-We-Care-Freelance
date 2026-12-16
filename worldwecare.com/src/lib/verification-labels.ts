/**
 * Every word the website shows about verification, in one place.
 *
 * LITERAL t() CALLS (see report-reasons.ts for why): the string
 * extractor only finds keys it can read in the source. Keys, types and
 * limits are in verification-kinds.ts; the app has its own copy of
 * these words in Mobile/src/features/verification/labels.ts. Keep the
 * English the same in both.
 *
 * Safe on the server and in client components (pass the right t).
 */

import type { TFunction } from "./i18n-core";

type Kind = "RESPONDER" | "TEACHER" | "ORGANIZATION";
type Status = "DRAFT" | "SUBMITTED" | "NEEDS_INFO" | "APPROVED" | "REJECTED" | "SUSPENDED";
type DocType = "ID" | "QUALIFICATION" | "EXPERIENCE" | "BACKGROUND_CHECK" | "ORGANIZATION_PROOF" | "AFFILIATION_PROOF" | "OTHER";
type EventType =
  | "SUBMITTED" | "WITHDRAWN" | "INFO_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED" | "REINSTATED"
  | "UPDATE_SUBMITTED" | "UPDATE_APPROVED" | "UPDATE_REJECTED" | "NOTE";
type Decision = "APPROVE" | "REJECT" | "REQUEST_INFO" | "SUSPEND" | "REINSTATE" | "APPROVE_UPDATE" | "REJECT_UPDATE";

export function verificationLabels(t: TFunction) {
  const kinds: Record<Kind, { title: string; short: string; blurb: string }> = {
    RESPONDER: {
      title: t("verify.kind.responder", "First responder"),
      short: t("verify.kind.responderShort", "Responder"),
      blurb: t(
        "verify.kind.responderBlurb",
        "For trained people: paramedics, firefighters, nurses, veterans, search and rescue. Verified responders can take part in restricted emergency activities.",
      ),
    },
    TEACHER: {
      title: t("verify.kind.teacher", "Teacher or mentor"),
      short: t("verify.kind.teacherShort", "Teacher"),
      blurb: t(
        "verify.kind.teacherBlurb",
        "For people who want to teach on WorldWeCare. You need to be verified before you can publish classes.",
      ),
    },
    ORGANIZATION: {
      title: t("verify.kind.organization", "Rescue organisation"),
      short: t("verify.kind.organizationShort", "Organisation"),
      blurb: t(
        "verify.kind.organizationBlurb",
        "For charities, shelters, food banks and community groups doing rescue and support work. Verified organisations can receive donations for their activities.",
      ),
    },
  };

  const statuses: Record<Status | "NONE", { label: string; hint: string }> = {
    NONE: { label: t("verify.status.none", "Not started"), hint: t("verify.status.noneHint", "You haven't applied yet.") },
    DRAFT: { label: t("verify.status.draft", "Draft"), hint: t("verify.status.draftHint", "Not sent yet. Finish it and send it when you're ready.") },
    SUBMITTED: {
      label: t("verify.status.submitted", "Under review"),
      hint: t("verify.status.submittedHint", "The team is reviewing it. We'll let you know when there's a decision."),
    },
    NEEDS_INFO: {
      label: t("verify.status.needsInfo", "More needed"),
      hint: t("verify.status.needsInfoHint", "The team needs something more from you. See their message below."),
    },
    APPROVED: { label: t("verify.status.approved", "Verified"), hint: t("verify.status.approvedHint", "You're verified.") },
    REJECTED: {
      label: t("verify.status.rejected", "Not approved"),
      hint: t("verify.status.rejectedHint", "It wasn't approved. You can change your answers and send it again."),
    },
    SUSPENDED: {
      label: t("verify.status.suspended", "Suspended"),
      hint: t("verify.status.suspendedHint", "Your verification is on hold. The team will tell you what happens next."),
    },
  };

  const documents: Record<DocType, { label: string; hint: string }> = {
    ID: { label: t("verify.doc.id", "Photo ID"), hint: t("verify.doc.idHint", "Passport, national ID card or driving licence.") },
    QUALIFICATION: {
      label: t("verify.doc.qualification", "Qualification or certificate"),
      hint: t("verify.doc.qualificationHint", "A licence, diploma or certificate that shows your training."),
    },
    EXPERIENCE: {
      label: t("verify.doc.experience", "Proof of experience"),
      hint: t("verify.doc.experienceHint", "A CV, a reference letter or proof of service."),
    },
    BACKGROUND_CHECK: {
      label: t("verify.doc.backgroundCheck", "Background check"),
      hint: t("verify.doc.backgroundCheckHint", "A police or criminal-record check from your country. Needed to work with children."),
    },
    ORGANIZATION_PROOF: {
      label: t("verify.doc.organizationProof", "Organisation registration"),
      hint: t("verify.doc.organizationProofHint", "A charity or company registration, or a letter on the organisation's paper."),
    },
    AFFILIATION_PROOF: {
      label: t("verify.doc.affiliationProof", "Proof of affiliation"),
      hint: t("verify.doc.affiliationProofHint", "A staff or volunteer card, or a letter from the organisation you named, showing you belong to it."),
    },
    OTHER: { label: t("verify.doc.other", "Something else"), hint: t("verify.doc.otherHint", "Anything else that helps the team.") },
  };

  /** The four answers every application has. */
  const core = {
    legalName: { label: t("verify.field.legalName", "Full legal name"), hint: t("verify.field.legalNameHint", "As it appears on your ID.") },
    dateOfBirth: { label: t("verify.field.dateOfBirth", "Date of birth"), hint: t("verify.field.dateOfBirthHint", "You need to be 18 or over.") },
    countryId: { label: t("verify.field.country", "Country"), hint: t("verify.field.countryHint", "Where you live or work.") },
    about: {
      label: t("verify.field.about", "About you"),
      hint: t("verify.field.aboutHint", "What you do and why you're applying. At least 20 characters."),
    },
    aboutOrganization: {
      label: t("verify.field.aboutOrganization", "About the organisation"),
      hint: t("verify.field.aboutOrganizationHint", "What the organisation does, where, and for whom. At least 20 characters."),
    },
    legalNameOrganization: {
      label: t("verify.field.contactName", "Your full legal name"),
      hint: t("verify.field.contactNameHint", "You're the contact person. As it appears on your ID."),
    },
  };

  /** Each kind's own questions, by key (verification-kinds.ts). */
  const fields: Record<string, { label: string; hint?: string }> = {
    training: { label: t("verify.field.training", "Training"), hint: t("verify.field.trainingHint", "Tick everything that applies.") },
    yearsExperience: { label: t("verify.field.yearsExperience", "Years of experience") },
    organization: {
      label: t("verify.field.organization", "Organisation"),
      hint: t("verify.field.organizationProofHint", "The service or group you belong to, if any. You can add proof of it under Documents (Proof of affiliation)."),
    },
    skills: { label: t("verify.field.skills", "Skills"), hint: t("verify.field.skillsHint", "For example: trauma care, swift-water rescue, animal handling.") },
    availability: { label: t("verify.field.availability", "Availability") },
    subjects: { label: t("verify.field.subjects", "Subjects you teach"), hint: t("verify.field.subjectsHint", "For example: mathematics, traditional medicine, farming.") },
    teachingLanguages: { label: t("verify.field.teachingLanguages", "Languages you teach in") },
    qualifications: {
      label: t("verify.field.qualifications", "Qualifications"),
      hint: t("verify.field.qualificationsHint", "Degrees, certificates and where they're from."),
    },
    worksWithChildren: {
      label: t("verify.field.worksWithChildren", "I want to teach children (under 18)"),
      hint: t("verify.field.worksWithChildrenHint", "You'll also need to upload a background check."),
    },
    introVideoUrl: {
      label: t("verify.field.introVideoUrl", "Introduction video (link)"),
      hint: t("verify.field.introVideoUrlHint", "Optional. A short video of you introducing yourself."),
    },
    orgName: { label: t("verify.field.orgName", "Organisation name") },
    orgType: { label: t("verify.field.orgType", "Type of organisation") },
    registrationNumber: {
      label: t("verify.field.registrationNumber", "Registration number"),
      hint: t("verify.field.registrationNumberHint", "Charity or company number, if it has one."),
    },
    website: { label: t("verify.field.website", "Website") },
    contactRole: { label: t("verify.field.contactRole", "Your role there"), hint: t("verify.field.contactRoleHint", "For example: director, volunteer coordinator.") },
  };

  /** Option values for select and multiselect questions. */
  const options: Record<string, string> = {
    // training
    PARAMEDIC: t("verify.opt.paramedic", "Paramedic"),
    EMT: t("verify.opt.emt", "Emergency medical technician"),
    FIREFIGHTER: t("verify.opt.firefighter", "Firefighter"),
    NURSE: t("verify.opt.nurse", "Nurse"),
    DOCTOR: t("verify.opt.doctor", "Doctor"),
    MILITARY: t("verify.opt.military", "Serving military"),
    VETERAN: t("verify.opt.veteran", "Veteran"),
    POLICE: t("verify.opt.police", "Police (serving or former)"),
    SEARCH_AND_RESCUE: t("verify.opt.searchAndRescue", "Search and rescue"),
    FIRST_AID: t("verify.opt.firstAid", "First aid certificate"),
    ANIMAL_RESCUE: t("verify.opt.animalRescue", "Animal rescue"),
    DISASTER_RELIEF: t("verify.opt.disasterRelief", "Disaster relief"),
    OTHER: t("verify.opt.other", "Other"),
    // availability
    ON_CALL: t("verify.opt.onCall", "On call, most days"),
    WEEKENDS: t("verify.opt.weekends", "Evenings and weekends"),
    OCCASIONAL: t("verify.opt.occasional", "Now and then"),
    // organisation type
    CHARITY: t("verify.opt.charity", "Charity"),
    ANIMAL_SHELTER: t("verify.opt.animalShelter", "Animal shelter"),
    FOOD_BANK: t("verify.opt.foodBank", "Food bank"),
    HOMELESS_SUPPORT: t("verify.opt.homelessSupport", "Homeless support"),
    COMMUNITY_GROUP: t("verify.opt.communityGroup", "Community group"),
    RELIGIOUS: t("verify.opt.religious", "Religious organisation"),
  };

  const events: Record<EventType, string> = {
    SUBMITTED: t("verify.event.submitted", "Sent for review"),
    WITHDRAWN: t("verify.event.withdrawn", "Withdrawn"),
    INFO_REQUESTED: t("verify.event.infoRequested", "More information requested"),
    APPROVED: t("verify.event.approved", "Approved"),
    REJECTED: t("verify.event.rejected", "Not approved"),
    SUSPENDED: t("verify.event.suspended", "Suspended"),
    REINSTATED: t("verify.event.reinstated", "Reinstated"),
    UPDATE_SUBMITTED: t("verify.event.updateSubmitted", "Update sent for review"),
    UPDATE_APPROVED: t("verify.event.updateApproved", "Update approved"),
    UPDATE_REJECTED: t("verify.event.updateRejected", "Update not approved"),
    NOTE: t("verify.event.note", "Internal note"),
  };

  /** Admin buttons. */
  const decisions: Record<Decision, { label: string; prompt: string }> = {
    APPROVE: { label: t("verify.decide.approve", "Approve"), prompt: t("verify.decide.approvePrompt", "Optional message to the applicant") },
    REJECT: { label: t("verify.decide.reject", "Reject"), prompt: t("verify.decide.rejectPrompt", "Why? The applicant will read this.") },
    REQUEST_INFO: {
      label: t("verify.decide.requestInfo", "Ask for more"),
      prompt: t("verify.decide.requestInfoPrompt", "What else do you need? The applicant will read this."),
    },
    SUSPEND: { label: t("verify.decide.suspend", "Suspend"), prompt: t("verify.decide.suspendPrompt", "Why? The applicant will read this.") },
    REINSTATE: { label: t("verify.decide.reinstate", "Reinstate"), prompt: t("verify.decide.reinstatePrompt", "Optional message to the applicant") },
    APPROVE_UPDATE: {
      label: t("verify.decide.approveUpdate", "Approve the update"),
      prompt: t("verify.decide.approveUpdatePrompt", "Optional message to the applicant"),
    },
    REJECT_UPDATE: {
      label: t("verify.decide.rejectUpdate", "Turn down the update"),
      prompt: t("verify.decide.rejectUpdatePrompt", "Why? The applicant will read this. They stay verified."),
    },
  };

  const common = {
    title: t("verify.pageTitle", "Verification"),
    intro: t(
      "verify.intro",
      "Some parts of WorldWeCare need a check first. Apply here, upload your documents, and the team will review them. Your documents are private: only the reviewers can see them.",
    ),
    privacy: t(
      "verify.privacy",
      "Your documents are encrypted and only the team members who review this kind of application can open them. Every time they do, it's recorded.",
    ),
    declaration: t(
      "verify.declaration",
      "I confirm that everything I've sent is true and mine, and that the WorldWeCare team may review my documents.",
    ),
    start: t("verify.start", "Apply"),
    continue: t("verify.continue", "Continue"),
    view: t("verify.view", "View"),
    save: t("verify.save", "Save draft"),
    saved: t("verify.saved", "Saved"),
    submit: t("verify.submit", "Send for review"),
    submitted: t("verify.submittedToast", "Sent. We'll let you know when there's a decision."),
    withdraw: t("verify.withdraw", "Withdraw"),
    withdrawConfirm: t("verify.withdrawConfirm", "Take it back from review? It becomes a draft again."),
    documents: t("verify.documents", "Documents"),
    documentsHint: (mb: number) => t("verify.documentsHint", "PDF or photo (JPEG, PNG, WebP), up to {mb} MB each.", { mb }),
    upload: t("verify.upload", "Upload"),
    documentType: t("verify.documentType", "What is it?"),
    documentLabel: t("verify.documentLabel", "Description (optional)"),
    remove: t("verify.remove", "Remove"),
    removeConfirm: t("verify.removeConfirm", "Remove this document?"),
    open: t("verify.open", "Open"),
    required: t("verify.required", "Required"),
    stillNeeded: t("verify.stillNeeded", "Still needed before you can send it:"),
    history: t("verify.history", "History"),
    team: t("verify.team", "WorldWeCare team"),
    you: t("verify.you", "You"),
    messageFromTeam: t("verify.messageFromTeam", "Message from the team"),
    lockedSubmitted: t("verify.lockedSubmitted", "It can't be changed while it's being reviewed. Withdraw it if you need to change something."),
    yes: t("verify.yes", "Yes"),
    no: t("verify.no", "No"),
    pickOne: t("verify.pickOne", "Choose…"),
    storageOff: t("verify.storageOff", "Document uploads aren't available right now. Please try again later."),
  };

  /** "doc:ID" → "Photo ID", "training" → "Training". */
  function missingLabel(key: string, kind: Kind): string {
    if (key.startsWith("doc:")) return documents[key.slice(4) as DocType]?.label ?? key;
    if (key === "legalName") return kind === "ORGANIZATION" ? core.legalNameOrganization.label : core.legalName.label;
    if (key === "about") return kind === "ORGANIZATION" ? core.aboutOrganization.label : core.about.label;
    if (key === "dateOfBirth" || key === "countryId") return core[key].label;
    return fields[key]?.label ?? key;
  }

  return { kinds, statuses, documents, core, fields, options, events, decisions, common, missingLabel };
}

export type VerificationLabels = ReturnType<typeof verificationLabels>;
