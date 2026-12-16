/**
 * Every word the app shows about verification. The same English as the
 * website (worldwecare.com/src/lib/verification-labels.ts); keep them
 * the same. Translate with `t.msg(x)`.
 *
 * Keys, types and limits: worldwecare.com/src/lib/verification-kinds.ts
 * and the Verification namespace in @/types/api-types.
 */
import { msg, type Msg } from "@/lib/i18n";
import type { Verification as V } from "@/types/api-types";

export const kinds: Record<V.Kind, { title: Msg; short: Msg; blurb: Msg }> = {
  RESPONDER: {
    title: msg("mobile.verify.kind.responder", "First responder"),
    short: msg("mobile.verify.kind.responderShort", "Responder"),
    blurb: msg(
      "mobile.verify.kind.responderBlurb",
      "For trained people: paramedics, firefighters, nurses, veterans, search and rescue. Verified responders can take part in restricted emergency activities.",
    ),
  },
  TEACHER: {
    title: msg("mobile.verify.kind.teacher", "Teacher or mentor"),
    short: msg("mobile.verify.kind.teacherShort", "Teacher"),
    blurb: msg(
      "mobile.verify.kind.teacherBlurb",
      "For people who want to teach on WorldWeCare. You need to be verified before you can publish classes.",
    ),
  },
  ORGANIZATION: {
    title: msg("mobile.verify.kind.organization", "Rescue organisation"),
    short: msg("mobile.verify.kind.organizationShort", "Organisation"),
    blurb: msg(
      "mobile.verify.kind.organizationBlurb",
      "For charities, shelters, food banks and community groups doing rescue and support work. Verified organisations can receive donations for their activities.",
    ),
  },
};

export const statuses: Record<V.Status | "NONE", { label: Msg; hint: Msg }> = {
  NONE: { label: msg("mobile.verify.status.none", "Not started"), hint: msg("mobile.verify.status.noneHint", "You haven't applied yet.") },
  DRAFT: { label: msg("mobile.verify.status.draft", "Draft"), hint: msg("mobile.verify.status.draftHint", "Not sent yet. Finish it and send it when you're ready.") },
  SUBMITTED: {
    label: msg("mobile.verify.status.submitted", "Under review"),
    hint: msg("mobile.verify.status.submittedHint", "The team is reviewing it. We'll let you know when there's a decision."),
  },
  NEEDS_INFO: {
    label: msg("mobile.verify.status.needsInfo", "More needed"),
    hint: msg("mobile.verify.status.needsInfoHint", "The team needs something more from you. See their message below."),
  },
  APPROVED: { label: msg("mobile.verify.status.approved", "Verified"), hint: msg("mobile.verify.status.approvedHint", "You're verified.") },
  REJECTED: {
    label: msg("mobile.verify.status.rejected", "Not approved"),
    hint: msg("mobile.verify.status.rejectedHint", "It wasn't approved. You can change your answers and send it again."),
  },
  SUSPENDED: {
    label: msg("mobile.verify.status.suspended", "Suspended"),
    hint: msg("mobile.verify.status.suspendedHint", "Your verification is on hold. The team will tell you what happens next."),
  },
};

export const documents: Record<V.DocType, { label: Msg; hint: Msg }> = {
  ID: { label: msg("mobile.verify.doc.id", "Photo ID"), hint: msg("mobile.verify.doc.idHint", "Passport, national ID card or driving licence.") },
  QUALIFICATION: {
    label: msg("mobile.verify.doc.qualification", "Qualification or certificate"),
    hint: msg("mobile.verify.doc.qualificationHint", "A licence, diploma or certificate that shows your training."),
  },
  EXPERIENCE: {
    label: msg("mobile.verify.doc.experience", "Proof of experience"),
    hint: msg("mobile.verify.doc.experienceHint", "A CV, a reference letter or proof of service."),
  },
  BACKGROUND_CHECK: {
    label: msg("mobile.verify.doc.backgroundCheck", "Background check"),
    hint: msg("mobile.verify.doc.backgroundCheckHint", "A police or criminal-record check from your country. Needed to work with children."),
  },
  ORGANIZATION_PROOF: {
    label: msg("mobile.verify.doc.organizationProof", "Organisation registration"),
    hint: msg("mobile.verify.doc.organizationProofHint", "A charity or company registration, or a letter on the organisation's paper."),
  },
  AFFILIATION_PROOF: {
    label: msg("mobile.verify.doc.affiliationProof", "Proof of affiliation"),
    hint: msg("mobile.verify.doc.affiliationProofHint", "A staff or volunteer card, or a letter from the organisation you named, showing you belong to it."),
  },
  OTHER: { label: msg("mobile.verify.doc.other", "Something else"), hint: msg("mobile.verify.doc.otherHint", "Anything else that helps the team.") },
};

/** The four answers every application has. */
export const core = {
  legalName: { label: msg("mobile.verify.field.legalName", "Full legal name"), hint: msg("mobile.verify.field.legalNameHint", "As it appears on your ID.") },
  dateOfBirth: { label: msg("mobile.verify.field.dateOfBirth", "Date of birth"), hint: msg("mobile.verify.field.dateOfBirthHint", "You need to be 18 or over.") },
  countryId: { label: msg("mobile.verify.field.country", "Country"), hint: msg("mobile.verify.field.countryHint", "Where you live or work.") },
  about: {
    label: msg("mobile.verify.field.about", "About you"),
    hint: msg("mobile.verify.field.aboutHint", "What you do and why you're applying. At least 20 characters."),
  },
  aboutOrganization: {
    label: msg("mobile.verify.field.aboutOrganization", "About the organisation"),
    hint: msg("mobile.verify.field.aboutOrganizationHint", "What the organisation does, where, and for whom. At least 20 characters."),
  },
  legalNameOrganization: {
    label: msg("mobile.verify.field.contactName", "Your full legal name"),
    hint: msg("mobile.verify.field.contactNameHint", "You're the contact person. As it appears on your ID."),
  },
};

/** Each kind's own questions, by key (verification-kinds.ts). */
export const fields: Record<string, { label: Msg; hint?: Msg }> = {
  training: { label: msg("mobile.verify.field.training", "Training"), hint: msg("mobile.verify.field.trainingHint", "Tick everything that applies.") },
  yearsExperience: { label: msg("mobile.verify.field.yearsExperience", "Years of experience") },
  organization: {
    label: msg("mobile.verify.field.organization", "Organisation"),
    hint: msg("mobile.verify.field.organizationProofHint", "The service or group you belong to, if any. You can add proof of it under Documents (Proof of affiliation)."),
  },
  skills: { label: msg("mobile.verify.field.skills", "Skills"), hint: msg("mobile.verify.field.skillsHint", "For example: trauma care, swift-water rescue, animal handling.") },
  availability: { label: msg("mobile.verify.field.availability", "Availability") },
  subjects: { label: msg("mobile.verify.field.subjects", "Subjects you teach"), hint: msg("mobile.verify.field.subjectsHint", "For example: mathematics, traditional medicine, farming.") },
  teachingLanguages: { label: msg("mobile.verify.field.teachingLanguages", "Languages you teach in") },
  qualifications: {
    label: msg("mobile.verify.field.qualifications", "Qualifications"),
    hint: msg("mobile.verify.field.qualificationsHint", "Degrees, certificates and where they're from."),
  },
  worksWithChildren: {
    label: msg("mobile.verify.field.worksWithChildren", "I want to teach children (under 18)"),
    hint: msg("mobile.verify.field.worksWithChildrenHint", "You'll also need to upload a background check."),
  },
  introVideoUrl: {
    label: msg("mobile.verify.field.introVideoUrl", "Introduction video (link)"),
    hint: msg("mobile.verify.field.introVideoUrlHint", "Optional. A short video of you introducing yourself."),
  },
  orgName: { label: msg("mobile.verify.field.orgName", "Organisation name") },
  orgType: { label: msg("mobile.verify.field.orgType", "Type of organisation") },
  registrationNumber: {
    label: msg("mobile.verify.field.registrationNumber", "Registration number"),
    hint: msg("mobile.verify.field.registrationNumberHint", "Charity or company number, if it has one."),
  },
  website: { label: msg("mobile.verify.field.website", "Website") },
  contactRole: { label: msg("mobile.verify.field.contactRole", "Your role there"), hint: msg("mobile.verify.field.contactRoleHint", "For example: director, volunteer coordinator.") },
};

/** Option values for select and multiselect questions. */
export const options: Record<string, Msg> = {
  // training
  PARAMEDIC: msg("mobile.verify.opt.paramedic", "Paramedic"),
  EMT: msg("mobile.verify.opt.emt", "Emergency medical technician"),
  FIREFIGHTER: msg("mobile.verify.opt.firefighter", "Firefighter"),
  NURSE: msg("mobile.verify.opt.nurse", "Nurse"),
  DOCTOR: msg("mobile.verify.opt.doctor", "Doctor"),
  MILITARY: msg("mobile.verify.opt.military", "Serving military"),
  VETERAN: msg("mobile.verify.opt.veteran", "Veteran"),
  POLICE: msg("mobile.verify.opt.police", "Police (serving or former)"),
  SEARCH_AND_RESCUE: msg("mobile.verify.opt.searchAndRescue", "Search and rescue"),
  FIRST_AID: msg("mobile.verify.opt.firstAid", "First aid certificate"),
  ANIMAL_RESCUE: msg("mobile.verify.opt.animalRescue", "Animal rescue"),
  DISASTER_RELIEF: msg("mobile.verify.opt.disasterRelief", "Disaster relief"),
  OTHER: msg("mobile.verify.opt.other", "Other"),
  // availability
  ON_CALL: msg("mobile.verify.opt.onCall", "On call, most days"),
  WEEKENDS: msg("mobile.verify.opt.weekends", "Evenings and weekends"),
  OCCASIONAL: msg("mobile.verify.opt.occasional", "Now and then"),
  // organisation type
  CHARITY: msg("mobile.verify.opt.charity", "Charity"),
  ANIMAL_SHELTER: msg("mobile.verify.opt.animalShelter", "Animal shelter"),
  FOOD_BANK: msg("mobile.verify.opt.foodBank", "Food bank"),
  HOMELESS_SUPPORT: msg("mobile.verify.opt.homelessSupport", "Homeless support"),
  COMMUNITY_GROUP: msg("mobile.verify.opt.communityGroup", "Community group"),
  RELIGIOUS: msg("mobile.verify.opt.religious", "Religious organisation"),
};

export const events: Record<V.EventType, Msg> = {
  SUBMITTED: msg("mobile.verify.event.submitted", "Sent for review"),
  WITHDRAWN: msg("mobile.verify.event.withdrawn", "Withdrawn"),
  INFO_REQUESTED: msg("mobile.verify.event.infoRequested", "More information requested"),
  APPROVED: msg("mobile.verify.event.approved", "Approved"),
  REJECTED: msg("mobile.verify.event.rejected", "Not approved"),
  SUSPENDED: msg("mobile.verify.event.suspended", "Suspended"),
  REINSTATED: msg("mobile.verify.event.reinstated", "Reinstated"),
  UPDATE_SUBMITTED: msg("mobile.verify.event.updateSubmitted", "Update sent for review"),
  UPDATE_APPROVED: msg("mobile.verify.event.updateApproved", "Update approved"),
  UPDATE_REJECTED: msg("mobile.verify.event.updateRejected", "Update not approved"),
  NOTE: msg("mobile.verify.event.note", "Internal note"),
};

/** Admin buttons. */
export const decisions: Record<V.Decision, { label: Msg; prompt: Msg }> = {
  APPROVE: { label: msg("mobile.verify.decide.approve", "Approve"), prompt: msg("mobile.verify.decide.approvePrompt", "Optional message to the applicant") },
  REJECT: { label: msg("mobile.verify.decide.reject", "Reject"), prompt: msg("mobile.verify.decide.rejectPrompt", "Why? The applicant will read this.") },
  REQUEST_INFO: {
    label: msg("mobile.verify.decide.requestInfo", "Ask for more"),
    prompt: msg("mobile.verify.decide.requestInfoPrompt", "What else do you need? The applicant will read this."),
  },
  SUSPEND: { label: msg("mobile.verify.decide.suspend", "Suspend"), prompt: msg("mobile.verify.decide.suspendPrompt", "Why? The applicant will read this.") },
  REINSTATE: { label: msg("mobile.verify.decide.reinstate", "Reinstate"), prompt: msg("mobile.verify.decide.reinstatePrompt", "Optional message to the applicant") },
  APPROVE_UPDATE: {
    label: msg("mobile.verify.decide.approveUpdate", "Approve the update"),
    prompt: msg("mobile.verify.decide.approveUpdatePrompt", "Optional message to the applicant"),
  },
  REJECT_UPDATE: {
    label: msg("mobile.verify.decide.rejectUpdate", "Turn down the update"),
    prompt: msg("mobile.verify.decide.rejectUpdatePrompt", "Why? The applicant will read this. They stay verified."),
  },
};

export const common = {
  title: msg("mobile.verify.title", "Verification"),
  intro: msg(
    "mobile.verify.intro",
    "Some parts of WorldWeCare need a check first. Apply here, upload your documents, and the team will review them. Your documents are private: only the reviewers can see them.",
  ),
  privacy: msg(
    "mobile.verify.privacy",
    "Your documents are encrypted and only the team members who review this kind of application can open them. Every time they do, it's recorded.",
  ),
  declaration: msg(
    "mobile.verify.declaration",
    "I confirm that everything I've sent is true and mine, and that the WorldWeCare team may review my documents.",
  ),
  start: msg("mobile.verify.start", "Apply"),
  continue: msg("mobile.verify.continue", "Continue"),
  view: msg("mobile.verify.view", "View"),
  save: msg("mobile.verify.save", "Save draft"),
  saved: msg("mobile.verify.saved", "Saved"),
  submit: msg("mobile.verify.submit", "Send for review"),
  submitted: msg("mobile.verify.submittedToast", "Sent. We'll let you know when there's a decision."),
  withdraw: msg("mobile.verify.withdraw", "Withdraw"),
  withdrawConfirm: msg("mobile.verify.withdrawConfirm", "Take it back from review? It becomes a draft again."),
  documents: msg("mobile.verify.documents", "Documents"),
  /** Fill with { mb }. */
  documentsHint: msg("mobile.verify.documentsHint", "PDF or photo (JPEG, PNG, WebP), up to {mb} MB each."),
  upload: msg("mobile.verify.upload", "Upload"),
  documentType: msg("mobile.verify.documentType", "What is it?"),
  documentLabel: msg("mobile.verify.documentLabel", "Description (optional)"),
  remove: msg("mobile.verify.remove", "Remove"),
  removeConfirm: msg("mobile.verify.removeConfirm", "Remove this document?"),
  open: msg("mobile.verify.open", "Open"),
  required: msg("mobile.verify.required", "Required"),
  stillNeeded: msg("mobile.verify.stillNeeded", "Still needed before you can send it:"),
  history: msg("mobile.verify.history", "History"),
  team: msg("mobile.verify.team", "WorldWeCare team"),
  you: msg("mobile.verify.you", "You"),
  messageFromTeam: msg("mobile.verify.messageFromTeam", "Message from the team"),
  lockedSubmitted: msg("mobile.verify.lockedSubmitted", "It can't be changed while it's being reviewed. Withdraw it if you need to change something."),
  yes: msg("mobile.verify.yes", "Yes"),
  no: msg("mobile.verify.no", "No"),
  pickOne: msg("mobile.verify.pickOne", "Choose…"),
  storageOff: msg("mobile.verify.storageOff", "Document uploads aren't available right now. Please try again later."),
};

/** A key with no label of its own (a newer server field): shown as it is, untranslated. */
const raw = (key: string): Msg => ({ key, english: key });

/** "doc:ID" → Photo ID, "training" → Training. Translate the result with `t.msg()`. */
export function missingLabel(key: string, kind: V.Kind): Msg {
  if (key.startsWith("doc:")) return documents[key.slice(4) as V.DocType]?.label ?? raw(key);
  if (key === "legalName") return kind === "ORGANIZATION" ? core.legalNameOrganization.label : core.legalName.label;
  if (key === "about") return kind === "ORGANIZATION" ? core.aboutOrganization.label : core.about.label;
  if (key === "dateOfBirth" || key === "countryId") return core[key].label;
  return fields[key]?.label ?? raw(key);
}

/** URL segment for a kind, as the API wants it. */
export const KIND_SLUG: Record<V.Kind, V.KindSlug> = { RESPONDER: "responder", TEACHER: "teacher", ORGANIZATION: "organization" };
