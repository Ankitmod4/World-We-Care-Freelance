/**
 * WorldWeCare API types for the React Native app.
 * Generated from the backend source (src/app/api/**, src/lib/**, prisma/schema.prisma).
 * Dates are ISO-8601 strings in JSON. Money amounts are integer cents.
 * Shared enums/entities are top-level; each module is a namespace (e.g. Feed.FeedPost, AdminCore.AdminUserRow).
 */

/** Standard error body returned by most endpoints. */
export interface ApiError { error: string; needsVerification?: boolean; [k: string]: unknown }

// ════════════════════════════════════════════════════════════
// Enums & shared entities (prisma/schema.prisma)
// ════════════════════════════════════════════════════════════

// Platform types — generated from prisma/schema.prisma (all 39 enums) plus API entity shapes.
// Source: prisma/schema.prisma, src/lib/notifications.ts, src/lib/admin-notifications.ts, src/lib/upload.ts, src/lib/video-status.ts

export type AdminRole = "OWNER" | "ADMIN" | "MODERATOR";
export type VerificationPurpose = "EMAIL_CHANGE" | "EMAIL_CONFIRM" | "PASSWORD_RESET";
export type UserActivityType = "SIGNED_UP" | "SIGNED_IN" | "SIGN_IN_FAILED" | "EMAIL_VERIFIED" | "PASSWORD_CHANGED" | "PROFILE_UPDATED" | "ADMIN_ACTION";
export type AdminAction = "USER_UPDATED" | "USER_ACTIVATED" | "USER_DEACTIVATED" | "USER_BANNED" | "USER_UNBANNED" | "USER_DELETED" | "USER_PASSWORD_RESET_SENT" | "USER_EMAIL_SENT" | "USER_CREATED" | "POST_REMOVED" | "POST_RESTORED" | "POST_FEATURED" | "POST_UNFEATURED" | "COMMENT_REMOVED" | "COMMENT_RESTORED" | "REPORT_RESOLVED" | "REPORT_DISMISSED" | "PAYOUT_APPROVED" | "PAYOUT_PAID" | "PAYOUT_REJECTED" | "PAYOUT_REVERSED" | "PAYOUT_DETAILS_VIEWED" | "PAYMENT_SETTINGS_UPDATED" | "DONATION_REFUNDED" | "LIVE_STREAM_ENDED" | "STREAMING_PERMISSION_CHANGED" | "CHAT_MESSAGE_MODERATED" | "CHAT_MESSAGE_DELETED" | "CONTENT_APPROVED" | "CONTENT_REJECTED" | "SETTINGS_UPDATED" | "ADMIN_ROLE_CREATED" | "ADMIN_ROLE_UPDATED" | "ADMIN_ROLE_DELETED" | "ADMIN_ACCESS_CHANGED" | "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED" | "VERIFICATION_INFO_REQUESTED" | "VERIFICATION_SUSPENDED" | "VERIFICATION_REINSTATED" | "VERIFICATION_DOCUMENT_VIEWED" | "CONFESSION_REMOVED" | "CONFESSION_RESTORED" | "CONFESSION_COMMENT_REMOVED" | "CONFESSION_COMMENT_RESTORED" | "CONFESSION_AUTHOR_REVEALED" | "CONFESSION_POSTING_BLOCKED" | "CONFESSION_POSTING_UNBLOCKED" | "AID_REQUEST_APPROVED" | "AID_REQUEST_REMOVED" | "AID_REQUEST_RESTORED" | "AID_REQUEST_STATUS_CHANGED" | "AID_UPDATE_REMOVED" | "AID_REPORT_CLOSED" | "COURSE_APPROVED" | "COURSE_REJECTED" | "COURSE_REMOVED" | "COURSE_RESTORED" | "COURSE_MATERIAL_REMOVED" | "CONTENT_MARKED_SENSITIVE" | "CONTENT_UNMARKED_SENSITIVE" | "ACTIVITY_REVIEWED" | "SUPPORT_TICKET_UPDATED" | "ANNOUNCEMENT_SENT" | "USER_SUSPENDED" | "USER_UNSUSPENDED" | "VERIFICATION_UPDATE_APPROVED" | "VERIFICATION_UPDATE_REJECTED" | "ADMIN_CHANGE" | "COURSE_REVIEW_HIDDEN" | "COURSE_REVIEW_RESTORED" | "GROUP_APPROVED" | "GROUP_REJECTED" | "GROUP_REMOVED" | "GROUP_RESTORED" | "TEACHER_PROFILE_REVIEWED" | "TEACHER_PROFILE_REVERTED";
export type AdminNotifType = "USER_SIGNED_UP" | "USER_EMAIL_VERIFIED" | "USER_BANNED" | "USER_DELETED" | "POST_REPORTED" | "POST_REMOVED" | "CONFESSION_PENDING" | "EVENT_PENDING" | "PLACE_PENDING" | "PLACE_REPORTED" | "PETITION_PENDING" | "CAMPAIGN_PENDING" | "VERIFICATION_PENDING" | "CONFESSION_REPORTED" | "AID_REQUEST_PENDING" | "AID_REQUEST_REPORTED" | "COURSE_PENDING" | "SUPPORT_TICKET" | "SUSPICIOUS_ACTIVITY" | "GROUP_PENDING" | "AID_REQUEST_NEW";
export type PostStatus = "PUBLISHED" | "PENDING" | "REMOVED" | "DRAFT";
export type Reaction = "LIKE" | "HEART" | "CARE" | "STRENGTH" | "PROUD" | "SAME";
export type ReportTargetType = "POST" | "COMMENT";
export type ReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
export type ReportReason = "SPAM" | "HARASSMENT" | "HATE_SPEECH" | "SELF_HARM" | "ADULT_CONTENT" | "MISINFORMATION" | "OFF_TOPIC" | "OTHER";
export type TextDirection = "LTR" | "RTL";
export type TranslationSource = "GOOGLE" | "HUMAN";
export type StreakKind = "SOBER" | "MEDITATION" | "VOLUNTEERING" | "JOURNALING" | "CUSTOM";
export type EmailStatus = "QUEUED" | "SENT" | "FAILED";
export type PetitionStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";
export type ChatTier = "PUBLIC" | "SUPPORT" | "CRISIS" | "CAVALRY" | "GROUP";
export type ChatRoomStatus = "ACTIVE" | "ARCHIVED";
export type ChatMemberRole = "MEMBER" | "MODERATOR";
export type ChatMemberStatus = "PENDING" | "ACTIVE" | "BANNED";
export type ChatMessageStatus = "PUBLISHED" | "PENDING" | "REMOVED";
export type UserNotifType = "CHAT_REPLY" | "CHAT_MENTION" | "CHAT_REACTION" | "CRISIS_ALERT" | "POST_LIKE" | "POST_COMMENT" | "FOLLOW" | "DIRECT_MESSAGE" | "EVENT_APPROVED" | "EVENT_REJECTED" | "EVENT_CANCELLED" | "EVENT_UPDATED" | "EVENT_REMINDER" | "COMMENT_REPLY" | "PLACE_APPROVED" | "PLACE_REJECTED" | "PETITION_APPROVED" | "PETITION_REJECTED" | "CAMPAIGN_APPROVED" | "CAMPAIGN_REJECTED" | "DONATION_RECEIVED" | "PAYOUT_APPROVED" | "PAYOUT_PAID" | "PAYOUT_REJECTED" | "TOWN_HERO_APPROVED" | "TOWN_HERO_REJECTED" | "VERIFICATION_UPDATE" | "CONFESSION_UPDATE" | "AID_UPDATE" | "COURSE_UPDATE" | "SUPPORT_UPDATE" | "ANNOUNCEMENT" | "CLASS_REMINDER" | "GROUP_UPDATE" | "SYSTEM";
export type ConfessionStatus = "PENDING" | "APPROVED" | "REJECTED";
export type GratitudeStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ArticleStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type ArticleCommentStatus = "PUBLISHED" | "REMOVED";
export type EventStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type VideoStatus = "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";
export type ClipCommentStatus = "PUBLISHED" | "REMOVED";
export type ClipKind = "EMBED" | "UPLOAD";
export type CampaignStatus = "PENDING" | "DRAFT" | "PUBLISHED" | "REJECTED" | "ARCHIVED";
export type PlaceType = "RECOVERY_PROGRAM" | "CLINIC" | "COUNSELLING" | "CHURCH" | "FOOD_BANK" | "ANIMAL_SHELTER" | "SHELTER" | "COMMUNITY_CENTRE" | "DONATING_BUSINESS" | "ELDERLY_CARE" | "OTHER";
export type PlaceStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";
export type PlaceReportKind = "CLOSED_DOWN" | "MOVED" | "WRONG_DETAILS" | "DUPLICATE" | "NOT_APPROPRIATE" | "OTHER";
export type LiveStreamStatus = "IDLE" | "LIVE" | "ENDED";
export type LiveStreamVisibility = "PUBLIC" | "UNLISTED";
export type DonationStatus = "PENDING" | "SUCCEEDED" | "REFUNDED" | "FAILED" | "DISPUTED";
export type PayoutMethodType = "PAYPAL" | "BANK" | "WISE" | "CHECK";
export type PayoutStatus = "REQUESTED" | "APPROVED" | "PAID" | "REJECTED" | "CANCELLED";
export type TownHeroStatus = "PENDING" | "APPROVED" | "REJECTED";

// ── Common JSON shapes ─────────────────────────────────────────────
/** All DateTime columns are serialised as ISO-8601 strings. Money is integer cents. */
export type ISODateString = string;

/** Standard error body: { error } with 400/401/403/404/409/413/415/429/500. */
export interface PlatformApiError {
  error: string;
  /** Set by middleware for signed-in but unverified members (403). */
  needsVerification?: true;
}

// ── In-app notifications (src/lib/notifications.ts) ────────────────
export interface PlatformUserNotification {
  id: string;
  type: UserNotifType;
  title: string;
  body: string | null;
  /** Web route, e.g. "/post/<id>", "/chatrooms/<slug>", "/settings/payouts". */
  actionUrl: string | null;
  isRead: boolean;
  createdAt: ISODateString;
}

/** GET /api/user/notifications?cursor=&limit= (limit clamped 10..50, default 25). */
export interface PlatformUserNotificationPage {
  items: PlatformUserNotification[];
  /** "<ISO createdAt>_<id>" or null. */
  nextCursor: string | null;
  unread: number;
}

// ── Admin notifications (src/lib/admin-notifications.ts) ───────────
export interface PlatformAdminNotification {
  id: string;
  type: AdminNotifType;
  title: string;
  message: string | null;
  actionUrl: string | null;
  readAt: ISODateString | null;
  createdAt: ISODateString;
}

export interface PlatformAdminBellPayload {
  unread: number;
  items: PlatformAdminNotification[];
}

// ── Uploads (src/lib/upload.ts, src/lib/video-status.ts) ───────────
export type PlatformImageMime =
  | "image/png" | "image/jpeg" | "image/webp" | "image/gif"
  | "image/svg+xml" | "image/x-icon" | "image/vnd.microsoft.icon";

/** POST /api/user/upload (multipart: file). Category is always "posts". */
export type PlatformUserUploadResponse =
  | { ok: true; url: string; thumbUrl: string | null; width: number | null; height: number | null }
  | { ok: false; error: string };

/** GET /api/public/i18n/[locale] — UI strings for one enabled locale (unknown → en). Missing keys are absent. `?scope=app` → only `mobile.*` + `error.*` keys (the mobile app). */
export interface PlatformI18nCatalogue {
  locale: string;
  direction: "LTR" | "RTL";
  messages: Record<string, string>;
}

/** POST /api/admin/upload (multipart: file, category). */
export interface PlatformAdminUploadResponse {
  ok: boolean;
  url?: string;
  thumbUrl?: string;
  width?: number | null;
  height?: number | null;
  error?: string;
}

/** POST /api/user/upload/video → 201. */
export interface PlatformVideoUploadCreated { ok: true; id: string }

/** GET /api/user/upload/video → current limits. */
export interface PlatformVideoLimits { maxMB: number; maxSeconds: number; [k: string]: unknown }

/** GET /api/user/upload/video/[id] — poll until READY or FAILED. */
export interface PlatformVideoStatus {
  id: string;
  status: VideoStatus;
  percent: number;
  etaSeconds: number | null;
  stage: string;
  message: string;
  url: string | null;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  error: string | null;
}

/** JSON stored in Post.video / Petition.video / Confession.video / GratitudeEntry.video. */
export interface PlatformAttachedVideo {
  assetId: string;
  url: string;
  posterUrl: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
}

/** JSON stored in *.photos columns. */
export interface PlatformPhoto { url: string; alt?: string }

/** JSON stored in Post.images. */
export interface PlatformPostImage { url: string; alt?: string; width?: number; height?: number }

/** JSON stored in Place.hours. day 0-6. */
export interface PlatformPlaceHours { day: number; opens: string; closes: string; closed?: true }

// ── Settings (PlatformSetting key/value rows) ──────────────────────
export type PlatformSettingKey =
  | "general.siteName" | "general.tagline" | "general.description" | "general.textLogo"
  | "general.svgLogo" | "general.logoUrl" | "general.faviconUrl" | "general.supportEmail"
  | "general.appUrl"
  | "email.provider" | "email.resendApiKey" | "email.fromEmail" | "email.fromName"
  | "email.replyToEmail" | "email.enabled"
  | "storage.provider" | "storage.localPath" | "storage.maxFileMB" | "storage.publicBaseUrl"
  | "storage.maxVideoMB" | "storage.maxVideoSeconds"
  | "cache.enabled" | "cache.defaultTtlSeconds"
  | "stream.enabled" | "stream.publicUrl" | "stream.pathPrefix" | "stream.apiUrl" | "stream.apiUser"
  | "stream.apiPass" | "stream.playbackUrl" | "stream.allowedIps" | "stream.defaultVisibility"
  | "stream.requireEmailVerified" | "stream.autoRecord" | "stream.maxDurationMin"
  | "stream.maxConcurrentPerUser" | "stream.maxHeight" | "stream.recordingRetentionDays"
  | "payments.enabled" | "payments.mode" | "payments.publishableKey" | "payments.secretKey"
  | "payments.webhookSecret" | "payments.currency" | "payments.creditRecipient"
  | "payments.payoutFeeBasisPoints" | "payments.payoutMinCents" | "payments.payoutHoldDays"
  | "payments.payoutMethods" | "payments.minDonationCents" | "payments.maxDonationCents"
  | "translation.googleApiKey" | "translation.showPicker"
  | "media.ffmpegPath" | "media.ffprobePath" | "media.ffmpegInstalledAt"
  | "media.ffmpegArchiveSha256" | "media.ffmpegSource";

// ── Stripe events handled by POST /api/webhooks/stripe ─────────────
export type PlatformStripeEvent =
  | "checkout.session.completed" | "checkout.session.async_payment_succeeded"
  | "checkout.session.async_payment_failed" | "checkout.session.expired"
  | "charge.refunded" | "charge.refund.updated" | "refund.updated" | "refund.failed"
  | "charge.dispute.created" | "charge.dispute.updated" | "charge.dispute.closed"
  | "charge.dispute.funds_withdrawn" | "charge.dispute.funds_reinstated";

// ── Email templates ────────────────────────────────────────────────
export type PlatformEmailTemplateSlug =
  | "welcome" | "email_confirm" | "password_reset" | "password_reset_confirmed"
  | "donation_receipt" | "daily_digest";

// ── i18n ───────────────────────────────────────────────────────────
export interface PlatformLocale {
  code: string;
  name: string;
  nativeName: string;
  direction: TextDirection;
}
/** Locale cookie set by the web picker: "wwc-locale" (default "en"). */
export type PlatformLocaleCookie = "wwc-locale";


// ════════════════════════════════════════════════════════════
// Auth, Account, Profile & Social
// ════════════════════════════════════════════════════════════

/** Auth, Account, Profile & Social. Use as Account.TypeName — shared enums above are visible inside. */
export namespace Account {
  // Auth, Account, Profile & Social — request/response types.
  // Generated from src/app/api/user/{auth,settings,profile,u,members,follow,block,blocks,
  // notifications,sidebar,search,saved,progress,streaks,journal,daily-reflection} and src/lib/*.
  // All dates are ISO-8601 strings unless noted (streak startedOn = "YYYY-MM-DD").

  /* ── reports ────────────────────────────────────────── */
  export type ReportableKind = "MEMBER" | "DIRECT_MESSAGE" | "GRATITUDE_POST" | "EVENT" | "PETITION" | "CAMPAIGN" | "TOWN_HERO" | "LIVE_STREAM" | "LIVE_COMMENT" | "CLASS_MESSAGE" | "GROUP";
  /** POST /api/user/reports → Feed.FeedReportResponse */
  export interface ReportRequest extends Feed.FeedReportRequest {
    kind: ReportableKind;
    id: string;
  }

  /* ── my submissions ─────────────────────────────────── */
  export type SubmissionKind = "event" | "petition" | "campaign" | "place" | "hero";
  /** "delete" while it isn't public; the others take a public one down. */
  export type SubmissionEndAction = "delete" | "cancel" | "close" | "withdraw";
  export interface Submission {
    kind: SubmissionKind;
    id: string;
    title: string;
    state: "review" | "rejected" | "live" | "ended";
    /** Why it was turned down. */
    note: string | null;
    createdAt: string;
    /** Its page, when you can open it. */
    url: string | null;
    canEdit: boolean;
    endAction: SubmissionEndAction | null;
  }
  /** GET /api/user/submissions */
  export interface SubmissionsResponse { submissions: Submission[] }
  /** GET /api/user/submissions/[kind]/[id]. Save by POSTing to the create route with `editId`. */
  export interface SubmissionValuesResponse {
    ok: true;
    id: string;
    /** The create request's fields. */
    values: Record<string, unknown>;
    /** A public event: only the time and place can change. */
    onlyTimeAndPlace: boolean;
  }
  /** DELETE /api/user/submissions/[kind]/[id] */
  export interface SubmissionEndResponse { ok: true; action: SubmissionEndAction }

  /* ── common ─────────────────────────────────────────── */
  export interface AccountErrorResponse { error: string }
  export interface AccountNeedsVerificationError { error: "Confirm your email address first."; needsVerification: true }
  export interface AccountOkResponse { ok: true }

  /* ── auth ───────────────────────────────────────────── */
  export interface AccountCaptchaChallenge { question: string; token: string }

  export interface AccountSignupRequest {
    email: string;
    password: string;
    displayName: string;
    countryId: string;
    /** "YYYY-MM-DD"; under-18s are refused. Only used to check age. */
    dateOfBirth: string;
    acceptedTerms: true;
    captchaToken: string;
    captchaAnswer: string | number;
    /** Honeypot — must be empty or omitted. */
    website?: string;
  }
  export interface AccountSignupResponse { ok: true; emailSent: boolean; emailError?: string }
  export interface AccountSignupCaptchaError { error: string; newChallenge: boolean }

  export interface AccountLoginRequest { email: string; password: string }
  export type AccountLoginResponse = AccountOkResponse;
  /** 403 from login, only after the right password: banned or suspended. `appealToken` opens /appeal (30 minutes). */
  export interface AccountLoginBlockedError {
    error: string;
    code: "ACCOUNT_BANNED" | "ACCOUNT_SUSPENDED";
    reason: string | null;
    suspendedUntil: string | null;
    appealToken: string;
  }

  export type AccountResendVerificationResponse = { ok: true } | { ok: true; alreadyVerified: true };
  /** `email` / `pendingEmail`: the session's account (null signed out) — the verify gate shows where the link went. */
  export interface AccountRefreshVerifiedResponse { verified: boolean; email: string | null; pendingEmail: string | null }
  export interface AccountRefreshVerifiedQuery { next?: string }

  /** POST /api/user/auth/verify-email — the app's /verify deep link. 400 { error } on a bad/used/expired token. */
  export interface AccountVerifyEmailRequest { token: string }
  export interface AccountVerifyEmailResponse { ok: true; signedInAsThisUser: boolean }

  /** POST /api/user/auth/confirm-email-change — the app's /verify-email-change deep link. */
  export interface AccountConfirmEmailChangeRequest { token: string }
  export interface AccountConfirmEmailChangeResponse { ok: true; email: string }

  export interface AccountPendingEmailRequest { email: string; currentPassword: string }
  export interface AccountEmailChangeResponse { ok: true; pendingEmail: string }

  export interface AccountForgotPasswordRequest { email: string }
  export interface AccountForgotPasswordResponse { ok: true; message: string }

  export interface AccountResetPasswordRequest { token: string; password: string; confirm: string }
  export type AccountResetPasswordResponse = AccountOkResponse;

  /* ── settings ───────────────────────────────────────── */
  export interface AccountBlockedUser { userId: string; displayName: string; avatarUrl: string | null; createdAt: string }

  export interface AccountSettings {
    email: string;
    pendingEmail: string | null;
    displayName: string;
    countryId: string | null;
    anonymousByDefault: boolean;
    emailVerifiedAt: string | null;
    createdAt: string;
  }
  export interface AccountSettingsResponse { settings: AccountSettings; blocked: AccountBlockedUser[] }

  export interface AccountChangeEmailRequest { email: string; currentPassword: string }

  export interface AccountChangePasswordRequest { currentPassword: string; password: string; confirm: string }
  export interface AccountChangePasswordResponse { ok: true; otherDevicesSignedOut: true }

  export interface AccountPreferencesRequest { countryId?: string | null; anonymousByDefault?: boolean }

  export type AccountThemeId =
    | "sky" | "grounded" | "dusk" | "meadow" | "ember" | "plum"
    | "rose" | "slate" | "apricot" | "citron" | "lagoon" | "mulberry";
  export type AccountAppearanceMode = "light" | "dark" | "system";
  /** 0 Lightest, 1 Light, 2 Default, 3 Deep, 4 Deepest */
  export type AccountBrandTone = 0 | 1 | 2 | 3 | 4;
  /** Profile background presets (worldwecare.com/src/lib/profile-backgrounds.ts). */
  export type AccountProfileBackgroundId =
    | "solid:violet" | "solid:indigo" | "solid:sky" | "solid:teal" | "solid:green" | "solid:gold"
    | "solid:amber" | "solid:coral" | "solid:rose" | "solid:berry" | "solid:plum" | "solid:slate"
    | "gradient:aurora" | "gradient:orchid" | "gradient:sunset" | "gradient:ocean"
    | "gradient:meadow" | "gradient:dusk" | "gradient:ember" | "gradient:blush"
    | "pattern:dots-aurora" | "pattern:stripes-teal" | "pattern:grid-violet"
    | "pattern:dots-ocean" | "pattern:dots-sunset" | "pattern:dots-night";
  export interface AccountAppearanceRequest {
    colorThemeId?: AccountThemeId | null;
    appearanceMode?: AccountAppearanceMode;
    brandTone?: AccountBrandTone;
    /** null clears it (default artwork). */
    profileBackground?: AccountProfileBackgroundId | null;
  }
  /** GET /api/user/settings/appearance. Mode is resolved (never-chosen → "dark"); tone clamped 0–4. */
  export interface AccountAppearanceResponse {
    appearance: { colorThemeId: AccountThemeId | null; appearanceMode: AccountAppearanceMode; brandTone: AccountBrandTone; profileBackground: AccountProfileBackgroundId | null };
  }

  export interface AccountDigestRequest { digestEnabled?: boolean; digestHour?: number; timezone?: string }
  /** Returned by both GET and PATCH /api/user/settings/digest. */
  export interface AccountDigestResponse { settings: { digestEnabled: boolean; digestHour: number; timezone: string | null } }

  export interface AccountDeactivateRequest { currentPassword: string }
  /** POST /api/user/settings/export — a link to "Download your data", for the app to open in the browser. */
  export interface AccountDataExportLinkResponse { url: string; expiresInMinutes: number }

  /* ── security: sign-in history (src/lib/sign-in-history.ts) ── */
  export interface AccountSignIn {
    id: string;
    at: string;
    /** false: a failed attempt (wrong password, or the account was blocked). */
    ok: boolean;
    /** The stored English line, e.g. "Wrong password." */
    detail: string;
    /** "Chrome on Windows", "Android app"…; null when the attempt stored no user agent. */
    device: string | null;
    /** Partly masked, e.g. "203.0.113.•••"; null when none was stored. */
    ip: string | null;
  }
  /** GET /api/user/settings/security */
  export interface AccountSecurityResponse { signIns: AccountSignIn[] }
  /** POST /api/user/settings/security/sign-out-others → { ok: true }. Re-issues this device's cookie. */
  export interface AccountSignOutOthersResponse { ok: true }

  /* ── privacy (src/lib/privacy.ts) ── */
  /** Who can start a new conversation: anyone, people the member follows, or nobody new. */
  export type AccountMessagePolicy = "EVERYONE" | "FOLLOWING" | "NOBODY";
  export interface AccountPrivacy {
    /** Only mutual followers see posts, groups, badges and details. */
    privateProfile: boolean;
    messagePolicy: AccountMessagePolicy;
  }
  /** GET / PATCH /api/user/settings/privacy */
  export interface AccountPrivacyResponse { privacy: AccountPrivacy }
  export type AccountPrivacyRequest = Partial<AccountPrivacy>;
  export interface AccountDeleteRequest {
    currentPassword: string;
    confirm: "DELETE";
    /** Leave an unwithdrawn balance behind. Needed after a 409 BALANCE_OWED. */
    giveUpBalance?: boolean;
  }
  /** 409 body when the member is still owed money. */
  export interface AccountDeleteOwedError {
    error: string;
    code: "BALANCE_OWED" | "PAYOUT_OPEN";
    balanceCents?: number; // BALANCE_OWED only
    currency?: string; // BALANCE_OWED only
  }
  export interface AccountDeleteResponse {
    ok: true;
    removed: { posts: number; comments: number; gratitude: number; messages: number; chatMessages: number };
  }

  /* ── profile ────────────────────────────────────────── */
  export interface AccountMyProfile {
    id: string;
    displayName: string;
    email: string;
    avatarUrl: string | null;
    coverUrl: string | null;
    /** Preset behind the header when there is no cover ("solid:violet", "gradient:aurora", …); null = default artwork. */
    profileBackground: AccountProfileBackgroundId | null;
    bio: string | null;
    location: string | null;
    emailVerifiedAt: string | null;
    createdAt: string;
  }
  export interface AccountMyProfileResponse { profile: AccountMyProfile | null }
  export interface AccountUpdateProfileRequest {
    displayName?: string;
    bio?: string | null;
    location?: string | null;
    avatarUrl?: string | null;
    coverUrl?: string | null;
  }

  export interface AccountJourneyStats {
    posts: number; replies: number; rooms: number; saved: number;
    followers: number; following: number; memberSince: string;
  }
  export interface AccountJourneyStatsResponse { stats: AccountJourneyStats | null }

  export interface AccountPublicProfile {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    coverUrl: string | null;
    /** Preset behind the header when there is no cover ("solid:violet", "gradient:aurora", …); null = default artwork. */
    profileBackground: AccountProfileBackgroundId | null;
    bio: string | null;
    location: string | null;
    createdAt: string;
    postCount: number;
    roomCount: number;
    followerCount: number;
    followingCount: number;
  }
  /** A badge on someone else's profile (listPublicBadges — always earned). */
  export interface AccountPublicBadge {
    slug: string; name: string; description: string; emoji: string;
    group: "recovery" | "writing" | "community" | "action";
    earnedAt: string;
  }
  export interface AccountPublicProfileResponse {
    profile: AccountPublicProfile;
    isSelf: boolean;
    /** Viewer follows this member. Always false when isSelf. */
    isFollowing: boolean;
    /** This member follows the viewer. Always false when isSelf. */
    followsYou: boolean;
    /** Viewer has blocked this member. Whether they blocked the viewer is never revealed. */
    blockedByMe: boolean;
    /** Public, non-archived streaks only (per-streak isPublic). Same shape as AccountStreak. */
    streaks: AccountStreak[];
    /** All earned badges, newest first. */
    badges: AccountPublicBadge[];
    /** A private profile the viewer may not see: name and photo only (the rest is emptied). Missing on older servers. */
    isPrivate?: boolean;
    /** False when their "Who can message me" refuses a new conversation. Missing on older servers. */
    canMessage?: boolean;
  }

  /** Shared feed shape (src/lib/posts-feed.ts) */
  export type AccountReactionType = string;
  export interface AccountPostVideo {
    assetId: string; url: string; posterUrl: string | null;
    width: number | null; height: number | null; durationSec: number | null;
  }
  export interface AccountFeedPost {
    id: string;
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    images: Array<{ url: string; alt?: string | null }>;
    video: AccountPostVideo | null;
    isAnonymous: boolean;
    isFeatured: boolean;
    likeCount: number;
    commentCount: number;
    saveCount: number;
    liked: boolean;
    myReaction: AccountReactionType | null;
    saved: boolean;
    isOwn: boolean;
    countryName: string | null;
    countryCode: string | null;
    createdAt: string;
  }
  export interface AccountFeedPage { items: AccountFeedPost[]; nextCursor: string | null }
  export interface AccountCursorQuery { cursor?: string; limit?: number }

  /* ── social ─────────────────────────────────────────── */
  export interface AccountFollowListUser {
    id: string; displayName: string; avatarUrl: string | null; bio: string | null;
    isFollowing: boolean; isSelf: boolean;
  }
  export interface AccountFollowListResponse { users: AccountFollowListUser[] }

  export interface AccountFollowRequest { userId: string; follow?: boolean }
  export interface AccountFollowResponse { ok: true; following: boolean }

  export type AccountFollowReason =
    | { kind: "sharedRoom"; room: string; roomId: string }
    | { kind: "sharedRooms"; n: number }
    | { kind: "followedByOne" }
    | { kind: "followedByMany"; n: number }
    | { kind: "postingThisWeek" }
    | { kind: "newHere" };
  export interface AccountFollowSuggestion { id: string; displayName: string; avatarUrl: string | null; reason: AccountFollowReason }
  export interface AccountFollowSuggestionsResponse { people: AccountFollowSuggestion[] }

  export interface AccountMembersQuery { q?: string; country?: string; cursor?: string; limit?: number }
  export interface AccountMemberRow {
    id: string; displayName: string; avatarUrl: string | null; bio: string | null;
    location: string | null; followerCount: number; isFollowing: boolean;
  }
  export interface AccountMembersResponse { items: AccountMemberRow[]; nextCursor: string | null }

  export interface AccountBlockRequest { userId: string; block?: boolean }
  export interface AccountBlockResponse { ok: true; blocked: boolean }
  export interface AccountBlocksResponse { blocked: AccountBlockedUser[] }

  /* ── notifications ──────────────────────────────────── */
  export type AccountNotificationType =
    | "CHAT_REPLY" | "CHAT_MENTION" | "CHAT_REACTION" | "CRISIS_ALERT"
    | "POST_LIKE" | "POST_COMMENT" | "FOLLOW" | "DIRECT_MESSAGE"
    | "EVENT_APPROVED" | "EVENT_REJECTED" | "EVENT_CANCELLED"
    | "EVENT_UPDATED" | "EVENT_REMINDER" | "COMMENT_REPLY"
    | "PLACE_APPROVED" | "PLACE_REJECTED" | "PETITION_APPROVED" | "PETITION_REJECTED"
    | "CAMPAIGN_APPROVED" | "CAMPAIGN_REJECTED" | "DONATION_RECEIVED"
    | "PAYOUT_APPROVED" | "PAYOUT_PAID" | "PAYOUT_REJECTED"
    | "TOWN_HERO_APPROVED" | "TOWN_HERO_REJECTED" | "VERIFICATION_UPDATE" | "CONFESSION_UPDATE" | "AID_UPDATE" | "COURSE_UPDATE" | "SUPPORT_UPDATE" | "ANNOUNCEMENT" | "CLASS_REMINDER" | "GROUP_UPDATE" | "SYSTEM";
  export interface AccountNotification {
    id: string; type: AccountNotificationType; title: string; body: string | null;
    actionUrl: string | null; isRead: boolean; createdAt: string;
  }
  export interface AccountNotificationsResponse { items: AccountNotification[]; nextCursor: string | null; unread: number }
  export interface AccountMarkNotificationsReadRequest { ids?: string[] }
  /* push tokens (src/app/api/user/push-tokens, src/lib/push.ts) */
  export type AccountPushPlatform = "ios" | "android" | "web";
  /** POST /api/user/push-tokens. token must be `ExponentPushToken[…]` or `ExpoPushToken[…]`. */
  export interface AccountRegisterPushTokenRequest { token: string; platform: AccountPushPlatform }
  export interface AccountRegisterPushTokenResponse { ok: true }
  /** DELETE /api/user/push-tokens (JSON body). */
  export interface AccountUnregisterPushTokenRequest { token: string }
  export interface AccountUnregisterPushTokenResponse { ok: true; removed: boolean }
  /** `data` on every push sent by the server; `url` = the notification's actionUrl (web path) or null. */
  export interface AccountPushData { url: string | null }

  /* ── sidebar ────────────────────────────────────────── */
  export type AccountStreakKind = "SOBER" | "MEDITATION" | "VOLUNTEERING" | "JOURNALING" | "CUSTOM";
  export interface AccountSidebarResponse {
    stats: AccountJourneyStats | { posts: 0; followers: 0; following: 0 };
    topStreak: {
      kind: AccountStreakKind; label: string | null; name: string; emoji: string; unit: string; days: number;
    } | null;
    badges: Array<{ slug: string; name: string; emoji: string }>;
    badgeCount: number;
    rooms: Array<{
      id: string; slug: string; name: string; emoji: string | null; color: string | null;
      tier: string; unread: number;
    }>;
  }

  /* ── search ─────────────────────────────────────────── */
  export interface AccountSearchQuery { q: string; countryId?: string }
  export type AccountSearchKind = "member" | "article" | "place" | "event" | "campaign" | "room" | "petition" | "hero" | "live" | "post";
  export interface AccountSearchHit {
    kind: AccountSearchKind;
    id: string;
    href: string;
    title: string;
    subtitle: string | null;
    onlineLabel?: boolean;
    emoji: string;
    avatarUrl?: string | null;
    /** Posts: an anonymous post (subtitle is null — show "Anonymous member"). For a post, `title` is a cut of its text. */
    anonymous?: boolean;
  }
  export interface AccountSearchResponse {
    q: string;
    hits: AccountSearchHit[];
    counts: Record<AccountSearchKind, number>;
    truncated: boolean;
  }

  /* ── saved ──────────────────────────────────────────── */
  export interface AccountSavedArticle {
    savedAt: string;
    id: string; slug: string; title: string; excerpt: string | null;
    coverUrl: string | null; coverAlt: string | null; videoUrl: string | null;
    readMinutes: number | null; publishedAt: string | null;
    viewCount: number; likeCount: number; saveCount: number; commentCount: number;
    authorNameSnapshot: string | null; authorAvatarSnapshot: string | null;
    category: { id: string; name: string; slug: string } | null;
  }
  export interface AccountSavedArticlesResponse { articles: AccountSavedArticle[] }
  export interface AccountSavedClip {
    savedAt: string;
    id: string; themeId: string; title: string; caption: string | null;
    kind: "EMBED" | "UPLOAD";
    embedUrl: string | null; videoUrl: string | null; posterUrl: string | null;
    width: number | null; height: number | null; durationSec: number | null;
    likeCount: number; saveCount: number; commentCount: number;
    publishedAt: string | null; createdAt: string; isPublished: boolean;
    theme: { slug: string; name: string; emoji: string | null; isActive: boolean };
    liked: false; myReaction: null; saved: true;
  }
  export interface AccountSavedClipsResponse { clips: AccountSavedClip[] }

  /* ── progress / streaks / badges ────────────────────── */
  export interface AccountStreak {
    id: string;
    kind: AccountStreakKind;
    label: string | null;
    name: string;
    unit: string;
    emoji: string;
    /** YYYY-MM-DD */
    startedOn: string;
    days: number;
    bestDays: number;
    resetCount: number;
    isPublic: boolean;
    archived: boolean;
  }
  export type AccountBadgeGroup = "recovery" | "writing" | "community" | "action";
  export type AccountBadgeSlug =
    | "sober-30" | "sober-90" | "sober-365" | "started-again"
    | "first-entry" | "journal-30" | "opened-up" | "grateful-10"
    | "first-post" | "first-reply" | "crisis-responder" | "hero-spotter"
    | "showed-up" | "petition-starter" | "gave";
  export interface AccountBadgeProgress {
    slug: AccountBadgeSlug; name: string; description: string; emoji: string;
    group: AccountBadgeGroup; earnedAt: string | null;
  }
  export interface AccountProgressResponse { streaks: AccountStreak[]; badges: AccountBadgeProgress[]; journalDays: number }
  export interface AccountStreaksResponse { streaks: AccountStreak[] }
  export interface AccountStartStreakRequest { kind: AccountStreakKind; startedOn: string; label?: string | null; isPublic?: boolean }
  export type AccountUpdateStreakRequest =
    | { reset: true; startedOn: string }
    | { reset?: false; startedOn?: string; label?: string; isPublic?: boolean };
  export interface AccountStreakResponse { streak: AccountStreak }
  export interface AccountDeleteStreakQuery { archive?: "1" }

  /* ── journal & daily reflection ─────────────────────── */
  export interface AccountJournalEntry {
    id: string;
    body: string;
    question: { id: string; body: string } | null;
    sharedPostId: string | null;
    sharedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }
  export interface AccountJournalPage { entries: AccountJournalEntry[]; nextCursor: string | null; total: number }
  export interface AccountJournalWriteRequest { body: string }
  export interface AccountJournalEntryResponse { entry: AccountJournalEntry }
  export interface AccountJournalShareRequest { isAnonymous?: boolean }
  export interface AccountJournalShareResponse { postId: string }

  export interface AccountDailyReflectionResponse {
    quote: { id: string; body: string; attribution: string | null } | null;
    question: {
      id: string;
      body: string;
      reflection: { body: string; updatedAt: string } | null;
    } | null;
  }
  export interface AccountSaveReflectionRequest { questionId: string; body: string }
  export interface AccountSaveReflectionResponse { reflection: { body: string; updatedAt: string } }

}

// ════════════════════════════════════════════════════════════
// Community Feed, Gratitude, Confessions, Uploads & Utilities
// ════════════════════════════════════════════════════════════

/** Community Feed, Gratitude, Confessions, Uploads & Utilities. Use as Feed.TypeName — shared enums above are visible inside. */
export namespace Feed {
  // Feed module types: Community Feed, Gratitude, Confessions (schema only), Uploads & Utilities.
  // Derived from src/lib/posts-feed.ts, comments.ts, gratitude.ts, gratitude-comments.ts,
  // video-status.ts, link-preview.ts, content-translate.ts and the route handlers.

  /* ── shared ─────────────────────────────────────────────── */

  export type FeedReactionType = "LIKE" | "HEART" | "CARE" | "STRENGTH" | "PROUD" | "SAME";

  export type FeedReportReason =
    | "SPAM"
    | "HARASSMENT"
    | "HATE_SPEECH"
    | "SELF_HARM"
    | "ADULT_CONTENT"
    | "MISINFORMATION"
    | "OFF_TOPIC"
    | "OTHER";

  export interface FeedErrorResponse {
    error: string;
  }

  export interface FeedReactionRequest {
    /** Omitted or unknown value = LIKE. Sending the same type you already have removes it. */
    type?: FeedReactionType;
  }

  /** Attached converted video (posts and gratitude). */
  export interface FeedAttachedVideo {
    assetId: string;
    url: string;
    posterUrl: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
  }

  export interface FeedImage {
    url: string;
    alt?: string | null;
  }

  /* ── posts ──────────────────────────────────────────────── */

  export interface FeedListQuery {
    /** Opaque "<ISO>_<id>" from previous nextCursor. */
    cursor?: string;
    /** 5–50, default 20 (clamped). */
    limit?: number;
    countryId?: string;
  }

  export interface FeedPost {
    id: string;
    /** WARNING: real author id even when isAnonymous (see gaps). */
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    /** Banned words masked with *. Plain text with **bold**, *italic*, ~~strike~~ markup. */
    body: string;
    images: Array<{ url: string; alt?: string | null }>;
    video: FeedAttachedVideo | null;
    isAnonymous: boolean;
    isFeatured: boolean;
    likeCount: number;
    commentCount: number;
    saveCount: number;
    liked: boolean;
    myReaction: FeedReactionType | null;
    saved: boolean;
    isOwn: boolean;
    countryName: string | null;
    countryCode: string | null;
    /** ISO 8601 */
    createdAt: string;
    /** ISO 8601 of the author's last edit, or null. Derived from updatedAt > createdAt (no editedAt column yet), so a counter write can also set it. */
    editedAt: string | null;
    isEdited: boolean;
    /** Content warning: may show injury, violence or death (ContentWarnings namespace). */
    sensitive: boolean;
    /** A moderator added the warning; the owner can't remove it. */
    sensitiveLocked: boolean;
    /** How to show it to this viewer (ContentWarnings.Gate). */
    contentGate: ContentWarnings.Gate;
  }

  export interface FeedPage {
    items: FeedPost[];
    nextCursor: string | null;
  }

  export interface FeedCreatePostRequest {
    /** Required string; trimmed; max 5000. May be "" if images or video present. */
    body: string;
    isAnonymous?: boolean;
    /** Max 6 kept; entries without string url dropped. */
    images?: FeedImage[];
    /** Id of a READY VideoAsset owned by caller. */
    videoAssetId?: string;
    countryId?: string;
    /** Content warning. Change later with PUT /api/user/content/sensitive. */
    sensitive?: boolean;
  }

  export interface FeedCreatePostResponse {
    ok: true;
    id: string;
  }

  /** PATCH /api/user/posts/[id] — author only; text only (images/video unchanged). Same rules as create. */
  export interface FeedEditPostRequest {
    /** Trimmed; max 5000. May be "" only if the post has images or a video. */
    body: string;
  }

  export interface FeedEditPostResponse {
    ok: true;
    post: FeedPost;
  }

  export interface FeedOkResponse {
    ok: true;
  }

  export interface FeedPostReactionResponse {
    ok: true;
    liked: boolean;
    likeCount: number;
    myReaction: FeedReactionType | null;
  }

  export interface FeedSaveResponse {
    ok: true;
    saved: boolean;
    saveCount: number;
  }

  export interface FeedReportRequest {
    reason: FeedReportReason;
    /** Truncated to 2000 chars. */
    notes?: string;
  }

  export interface FeedReportResponse {
    ok: true;
    /** true when the caller already has an OPEN report on this target. */
    duplicate: boolean;
  }

  /* ── post comments ─────────────────────────────────────── */

  export interface FeedCommentsQuery {
    cursor?: string;
    /** 5–50, default 20. */
    limit?: number;
  }

  export interface FeedComment {
    id: string;
    /** WARNING: real author id even when isAnonymous. */
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    liked: boolean;
    myReaction: FeedReactionType | null;
    isOwn: boolean;
    createdAt: string;
    /** ISO 8601 of the author's last edit, or null (see FeedPost.editedAt). */
    editedAt: string | null;
    isEdited: boolean;
    /** Set on a reply: the top-level comment it sits under (replies are one level deep). Missing on older servers. */
    parentId?: string | null;
    /** Published replies under a top-level comment (0 on a reply). Missing on older servers. */
    replyCount?: number;
    /** On top-level comments in GET …/comments: the replies the viewer can see, oldest first. Absent on create/edit responses. */
    replies?: FeedComment[];
  }

  export interface FeedCommentPage {
    items: FeedComment[];
    nextCursor: string | null;
  }

  export interface FeedCreateCommentRequest {
    /** 1–2000 chars after trim. */
    body: string;
    isAnonymous?: boolean;
    /** Reply to this comment. A reply to a reply is filed under its top-level comment. 404 if it's gone. */
    parentId?: string | null;
  }

  export interface FeedCreateCommentResponse {
    ok: true;
    comment: FeedComment;
  }

  /** PATCH /api/user/posts/comments/[id] — author only; 1–2000 chars after trim. */
  export interface FeedEditCommentRequest {
    body: string;
  }

  export interface FeedEditCommentResponse {
    ok: true;
    comment: FeedComment;
  }

  /** Comment reaction responses have NO `ok` key. */
  export interface FeedCommentReactionResponse {
    liked: boolean;
    likeCount: number;
    myReaction: FeedReactionType | null;
  }

  /* ── gratitude ──────────────────────────────────────────── */

  export type FeedGratitudeStatus = "PENDING" | "APPROVED" | "REJECTED";

  export interface FeedGratitudeListQuery {
    cursor?: string;
    /** Category slug; unknown slug = no filter. */
    category?: string;
  }

  export interface FeedGratitudeCategoryRef {
    id: string;
    name: string;
    slug: string;
    emoji: string | null;
  }

  export interface FeedGratitudeItem {
    id: string;
    /** null when anonymous. */
    authorId: string | null;
    /** "Anonymous" when anonymous. */
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    heartCount: number;
    commentCount: number;
    hearted: boolean;
    myReaction: FeedReactionType | null;
    isOwn: boolean;
    imageUrl: string | null;
    video: FeedAttachedVideo | null;
    status: FeedGratitudeStatus;
    /** Only populated for own entries. */
    rejectionReason: string | null;
    category: FeedGratitudeCategoryRef | null;
    createdAt: string;
  }

  export interface FeedGratitudePage {
    items: FeedGratitudeItem[];
    /** base64url("<ISO>|<id>") */
    nextCursor: string | null;
  }

  export interface FeedCreateGratitudeRequest {
    /** 1–1000 chars after trim. */
    body: string;
    /** Photo OR video, not both. */
    imageUrl?: string;
    videoAssetId?: string;
    isAnonymous?: boolean;
    /** Required when any active category exists; unknown/inactive ids become null. */
    categoryId?: string;
  }

  export interface FeedCreateGratitudeResponse {
    item: FeedGratitudeItem;
  }

  export interface FeedGratitudeHeartResponse {
    hearted: boolean;
    heartCount: number;
    myReaction: FeedReactionType | null;
  }

  export interface FeedGratitudeComment {
    id: string;
    parentId: string | null;
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    liked: boolean;
    myReaction: FeedReactionType | null;
    isOwn: boolean;
    createdAt: string;
  }

  export interface FeedGratitudeCommentsResponse {
    comments: FeedGratitudeComment[];
  }

  export interface FeedCreateGratitudeCommentRequest {
    /** 1–4000 chars after trim. */
    body: string;
    isAnonymous?: boolean;
    /** Reply target; replies to replies are re-parented to the top-level comment. */
    parentId?: string;
  }

  export interface FeedCreateGratitudeCommentResponse {
    comment: FeedGratitudeComment;
    commentCount: number;
  }

  export interface FeedDeleteGratitudeCommentResponse {
    commentCount: number;
  }

  /** POST /api/user/gratitude/comments/[commentId]/report — same body/response as the feed report. 404 unknown, 400 own comment. */
  export type FeedGratitudeCommentReportRequest = FeedReportRequest;
  export type FeedGratitudeCommentReportResponse = FeedReportResponse;

  /** GET /api/public/categories?kind=gratitude (documented elsewhere; used by composer). */
  export interface FeedGratitudeCategoriesResponse {
    categories: FeedGratitudeCategoryRef[];
  }

  /* ── confessions (schema only; no API exists) ─────────────── */

  export type FeedConfessionStatus = "PENDING" | "APPROVED" | "REJECTED";

  export interface FeedConfessionCategory {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    sortOrder: number;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
  }

  export interface FeedConfession {
    id: string;
    authorId: string;
    authorNameSnapshot: string;
    authorAvatarSnapshot: string | null;
    body: string;
    imageUrl: string | null;
    isAnonymous: boolean;
    video: FeedAttachedVideo | null;
    categoryId: string | null;
    status: FeedConfessionStatus;
    rejectionReason: string | null;
    reviewedAt: string | null;
    reviewedBy: string | null;
    supportCount: number;
    commentCount: number;
    createdAt: string;
  }

  export interface FeedConfessionSupport {
    id: string;
    confessionId: string;
    userId: string;
    type: FeedReactionType;
    createdAt: string;
  }

  export interface FeedConfessionComment {
    id: string;
    confessionId: string;
    authorId: string;
    authorNameSnapshot: string;
    authorAvatarSnapshot: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    parentId: string | null;
    createdAt: string;
  }

  export interface FeedConfessionCommentReaction {
    commentId: string;
    userId: string;
    type: FeedReactionType;
    createdAt: string;
  }

  /* ── uploads ────────────────────────────────────────────── */

  export type FeedImageMime =
    | "image/png"
    | "image/jpeg"
    | "image/webp"
    | "image/gif"
    | "image/svg+xml"
    | "image/x-icon"
    | "image/vnd.microsoft.icon";

  /** multipart/form-data field `file`. */
  export interface FeedImageUploadRequest {
    file: Blob;
  }

  export interface FeedImageUploadSuccess {
    ok: true;
    url: string;
    /** ≤480px thumbnail (null for SVG/ICO). */
    thumbUrl?: string | null;
    width?: number | null;
    height?: number | null;
  }

  export interface FeedImageUploadFailure {
    ok: false;
    error: string;
  }

  export type FeedImageUploadResponse = FeedImageUploadSuccess | FeedImageUploadFailure;

  /** Raw body upload; headers carry metadata. */
  export interface FeedVideoUploadHeaders {
    "Content-Type": string; // video/* | application/octet-stream | application/mp4
    "x-filename": string; // encodeURIComponent(name), max 300 chars after decode
    "Content-Length"?: string;
  }

  export interface FeedVideoUploadResponse {
    ok: true;
    id: string;
  }

  export interface FeedVideoLimitsResponse {
    maxMB: number;
    /** 0 = no limit */
    maxSeconds: number;
  }

  export type FeedVideoStatus = "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";

  export type FeedVideoStage = "" | "inspect" | "convert" | "poster" | "verify" | "finish" | "done";

  export interface FeedVideoStatusResponse {
    id: string;
    status: FeedVideoStatus;
    percent: number;
    etaSeconds: number | null;
    stage: FeedVideoStage | string;
    message: string;
    url: string | null;
    posterUrl: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
    error: string | null;
  }

  export interface FeedVideoDiscardResponse {
    ok: boolean;
  }

  /* ── utilities ──────────────────────────────────────────── */

  export interface FeedLinkPreviewQuery {
    url: string;
  }

  export interface FeedLinkPreview {
    url: string;
    title?: string;
    description?: string;
    image?: string;
    siteName?: string;
  }

  export interface FeedLinkPreviewResponse {
    preview: FeedLinkPreview | null;
  }

  export type FeedContentKind =
    | "articleCategory"
    | "eventCategory"
    | "campaignCategory"
    | "petitionCategory"
    | "gratitudeCategory"
    | "chatCategory"
    | "liveCategory"
    | "townHeroCategory"
    | "libraryTheme"
    | "article"
    | "event"
    | "campaign"
    | "petition"
    | "place"
    | "townHero"
    | "clip"
    | "liveStream"
    | "room"
    /** Education: a course (title, summary, description, outcomes) and a teacher's profile by user id (headline, bio). */
    | "course"
    | "teacher"
    | "dailyQuote"
    | "dailyQuestion"
    | "post"
    | "comment"
    | "gratitude"
    | "gratitudeComment"
    | "clipComment"
    | "articleComment"
    | "chatMessage"
    | "liveComment"
    | "notification"
    | "member";

  export interface FeedContentRef {
    kind: FeedContentKind;
    id: string;
    /** e.g. "body" for post/comment/gratitude/gratitudeComment. */
    field: string;
  }

  export interface FeedTranslateRequest {
    /** Max 60 used per request. */
    refs: FeedContentRef[];
  }

  export interface FeedTranslateResponse {
    locale: string;
    /** key "<kind>:<id>:<field>" → translated text; missing = show original. */
    values: Record<string, string>;
    partial: boolean;
  }

  export interface FeedTranslateRateLimited {
    error: "Too many requests.";
    retryAfter: number;
  }


  /* ── app endpoints added for mobile ─────────────────────── */

  /** GET /api/user/posts/[id] — one PUBLISHED post; 404 "Post not found" otherwise. */
  export interface FeedPostDetailResponse {
    post: FeedPost;
  }

  /** GET /api/user/gratitude/[id] — APPROVED, or the viewer's own at any status. */
  export interface FeedGratitudeDetailResponse {
    entry: FeedGratitudeItem;
  }

  /** GET /api/public/gratitude-categories — active categories with APPROVED entry counts. */
  export interface FeedGratitudeCategoryTile {
    id: string;
    name: string;
    slug: string;
    emoji: string | null;
    description: string | null;
    count: number;
  }
  export interface FeedGratitudeCategoryTilesResponse {
    categories: FeedGratitudeCategoryTile[];
  }

  /** GET /api/public/locales — enabled languages (source "en" first). Send the
   *  chosen code as the `x-wwc-locale` header on POST /api/user/translate-content. */
  export interface FeedLocale {
    code: string;
    name: string;
    nativeName: string;
    direction: "LTR" | "RTL";
  }
  export interface FeedLocalesResponse {
    locales: FeedLocale[];
  }
}

// ════════════════════════════════════════════════════════════
// Chat Rooms, Direct Messages & Live Streaming
// ════════════════════════════════════════════════════════════

/** Chat Rooms, Direct Messages & Live Streaming. Use as MessagingLive.TypeName — shared enums above are visible inside. */
export namespace MessagingLive {
  // Chat Rooms, Direct Messages & Live Streaming — request/response types.
  // Generated from src/lib/chat-user.ts, dm.ts, live-streams.ts, live-comments.ts,
  // live-categories.ts and the route handlers under src/app/api/user/{chatrooms,messages,live}.

  /* ───────────── Shared ───────────── */

  export interface ChatApiError {
    error: string;
    /** Present on 403 from members / messages when the room is not readable. */
    locked?: boolean;
  }

  export interface ChatOk {
    ok: true;
  }

  /* ───────────── Chat rooms: enums ───────────── */

  export type ChatTier = "PUBLIC" | "SUPPORT" | "CRISIS" | "CAVALRY" | "GROUP";
  export type ChatRoomStatus = "ACTIVE" | "ARCHIVED";
  export type ChatMemberStatus = "PENDING" | "ACTIVE" | "BANNED";
  export type ChatMemberRole = "MEMBER" | "MODERATOR";
  export type ChatReactionEmoji = "❤️" | "🙏" | "🫂" | "👍" | "🎉" | "😢";
  export type ChatReportReason =
    | "SPAM"
    | "HARASSMENT"
    | "HATE_SPEECH"
    | "SELF_HARM"
    | "ADULT_CONTENT"
    | "MISINFORMATION"
    | "OFF_TOPIC"
    | "OTHER";

  /* ───────────── Chat rooms: browse ───────────── */

  export interface ChatListRoomsQuery {
    countryId?: string;
  }

  export interface ChatRoomSummary {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    tier: ChatTier;
    emoji: string | null;
    color: string | null;
    categoryId: string | null;
    categoryName: string | null;
    /** 9999 when uncategorised. */
    categorySort: number;
    memberCount: number;
    messageCount: number;
    membership: ChatMemberStatus | null;
    isMember: boolean;
    unread: number;
  }

  export interface ChatListRoomsResponse {
    rooms: ChatRoomSummary[];
  }

  /* ───────────── Chat rooms: detail ───────────── */

  export interface ChatPinnedPreview {
    id: string;
    authorName: string;
    body: string;
  }

  export interface ChatRoomDetail {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    rulesText: string | null;
    tier: ChatTier;
    status: ChatRoomStatus;
    emoji: string | null;
    color: string | null;
    allowAnonymous: boolean;
    slowModeSeconds: number;
    categoryName: string | null;
    memberCount: number;
    messageCount: number;
    membershipStatus: ChatMemberStatus | null;
    firstPostApproved: boolean;
    isMember: boolean;
    isModerator: boolean;
    banned: boolean;
    canRead: boolean;
    canPost: boolean;
    /** CRISIS: joining sends a request a moderator/admin approves. (CAVALRY rooms admit verified members at once.) */
    joinNeedsApproval: boolean;
    /** CAVALRY: the viewer isn't a verified responder or organisation, so joining will be refused. Point them at Settings → Verification. */
    joinNeedsVerification: boolean;
    /** The viewer has a join request waiting (membershipStatus === "PENDING"). */
    requestPending: boolean;
    /** The viewer's next message will be held for a moderator (first post in a non-PUBLIC room). */
    postNeedsApproval: boolean;
    /** Join requests waiting — only filled for room moderators (0 otherwise). */
    pendingRequests: number;
    pinned: ChatPinnedPreview[];
    /** Set for a group's chat (tier GROUP): joining and leaving happen on the group. Missing on older servers. */
    group?: { id: string; slug: string; name: string } | null;
  }

  export interface ChatRoomDetailResponse {
    room: ChatRoomDetail;
  }

  /* ───────────── Chat rooms: join / leave ───────────── */

  export interface ChatJoinResponse {
    ok: true;
    /** true = ACTIVE member now. */
    joined: boolean;
    /** true = a join request is waiting for a moderator/admin (CRISIS / CAVALRY). */
    pending: boolean;
  }

  /** Leave also withdraws a pending request. A ban is kept (leaving never clears it). */
  export interface ChatLeaveResponse {
    ok: true;
    left: true;
  }

  /* ───────────── Chat rooms: join requests (room moderators) ───────────── */

  export interface ChatJoinRequest {
    userId: string;
    userName: string;
    userAvatar: string | null;
    /** ISO 8601 */
    requestedAt: string;
  }

  /** GET /api/user/chatrooms/[slug]/requests */
  export interface ChatJoinRequestsResponse {
    requests: ChatJoinRequest[];
  }

  /** POST /api/user/chatrooms/[slug]/requests/[userId] → ChatOk */
  export interface ChatDecideJoinRequest {
    action: "approve" | "decline";
  }

  /* ───────────── Chat rooms: members ───────────── */

  export interface ChatMember {
    userId: string;
    userName: string;
    userAvatar: string | null;
    role: ChatMemberRole;
  }

  export interface ChatMembersResponse {
    members: ChatMember[];
  }

  /* ───────────── Chat rooms: messages ───────────── */

  export interface ChatReaction {
    emoji: string;
    count: number;
    mine: boolean;
  }

  export interface ChatReplyPreview {
    id: string;
    authorName: string;
    body: string;
  }

  export interface ChatAttachment {
    url: string;
    alt?: string | null;
  }

  export interface ChatMessage {
    id: string;
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    isPinned: boolean;
    isOwn: boolean;
    pending: boolean;
    edited: boolean;
    /** ISO 8601 */
    createdAt: string;
    replyTo: ChatReplyPreview | null;
    reactions: ChatReaction[];
    attachments: ChatAttachment[];
    /** Petitions / campaigns (missions) shared in the message, as cards. Missing on older servers. */
    refs?: ChatRef[];
  }

  /** A petition or campaign shared in chat. Pending or removed ones are dropped by the server. */
  export interface ChatRef {
    kind: "petition" | "campaign";
    id: string;
    slug: string;
    title: string;
    coverUrl: string | null;
    /** Petition still taking signatures / campaign not past its end date. */
    open: boolean;
    signatureCount: number | null;
    goal: number | null;
    supporterCount: number | null;
    /** A campaign started in a group (a mission): the group's name. */
    groupName: string | null;
    /** A petition posted for a group's vote: where the vote stands now. Missing on older servers. */
    vote?: ChatRefVote | null;
    /** A group's mission: when it starts and its responders. */
    mission?: { startsAt: string | null; responderCount: number; respondersNeeded: number | null } | null;
  }

  export interface ChatRefVote {
    groupSlug: string;
    /** OPEN = members are voting; BACKED = two thirds supported it; REMOVED = taken out of the group. */
    status: "OPEN" | "BACKED" | "REMOVED";
    support: number;
    needed: number;
  }

  /** GET /api/user/chatrooms/[slug]/shareables?q= — what can be shared here as a card. */
  export interface ChatShareablesResponse {
    /** Group rooms: the group's missions (campaigns started in it). */
    missions: ChatRef[];
    /** Group rooms: petitions posted into the group. */
    groupPetitions: ChatRef[];
    /** Live petitions: newest, or matching ?q= by title. */
    petitions: ChatRef[];
    /** Running campaigns: newest, or matching ?q= by title. */
    campaigns: ChatRef[];
  }

  export interface ChatListMessagesQuery {
    /** Cursor "<iso>|<id>" — older page. */
    before?: string;
    /** Cursor "<iso>|<id>" (or bare ISO) — newer messages, up to 100, oldest first. */
    after?: string;
    /** 10..50, default 30 (ignored in `after` mode). */
    limit?: number;
  }

  export interface ChatListMessagesResponse {
    items: ChatMessage[];
    hasMoreBefore: boolean;
    beforeCursor: string | null;
    afterCursor: string | null;
  }

  export interface ChatPostMessageRequest {
    /** Required string (may be "" when attachments present). Trimmed, max 2000 chars. */
    body: string;
    isAnonymous?: boolean;
    replyToId?: string;
    /** Max 4 kept; each needs a url (from POST /api/user/upload). */
    attachments?: ChatAttachment[];
    /** User ids to notify (must be ACTIVE members of the room). */
    mentions?: string[];
    /** Up to 3 petitions / campaigns to show as cards. Links to them in `body` become cards too. */
    refs?: Array<{ kind: "petition" | "campaign"; slug: string }>;
  }

  export interface ChatPostMessageResponse {
    ok: true;
    message: ChatMessage;
    pending: boolean;
  }

  export type ChatMessageAction = "edit" | "report" | "pin" | "unpin" | "remove" | "approve";

  export type ChatPatchMessageRequest =
    | { action: "edit"; body: string }
    | { action: "report"; reason: ChatReportReason; notes?: string }
    | { action: "pin" }
    | { action: "unpin" }
    | { action: "remove" }
    | { action: "approve" };

  export interface ChatEditMessageResponse {
    ok: true;
    message: ChatMessage;
  }

  export interface ChatReportMessageResponse {
    ok: true;
    duplicate: boolean;
  }

  export type ChatPatchMessageResponse = ChatEditMessageResponse | ChatReportMessageResponse | ChatOk;

  export interface ChatReactRequest {
    emoji: ChatReactionEmoji;
  }

  export interface ChatReactResponse {
    ok: true;
    emoji: string;
    count: number;
    mine: boolean;
  }

  /* ───────────── Chat rooms: panic ───────────── */

  export interface ChatHotline {
    region: string;
    name: string;
    detail: string;
    emergency: string;
  }

  export interface ChatPanicResponse {
    ok: true;
    moderatorsAlerted: number;
    /** True when this member already alerted this room in the last 10 minutes (or hit the hourly cap): nobody was paged again. */
    alreadyAlerted: boolean;
    hotline: ChatHotline;
  }

  /* ───────────── Chat rooms: SSE ───────────── */

  export interface ChatStreamQuery {
    /** Cursor "<iso>|<id>"; defaults to now. */
    after?: string;
  }

  /**
   * event: messages — new ChatMessage[] (oldest first).
   * event: updated  — ChatMessage[]: current copy of messages that changed (edit, reaction, pin,
   *                   approval, restore). Upsert by id (an approved message may be new to you).
   * event: deleted  — string[] of ids gone for you (own delete, moderator/admin removal, hard delete).
   * Heartbeat ": ping" every ~20s when idle.
   */
  export type ChatStreamEvent =
    | { event: "messages"; data: ChatMessage[] }
    | { event: "updated"; data: ChatMessage[] }
    | { event: "deleted"; data: string[] };

  /** GET /api/user/chatrooms/[slug]/messages/sync — polling twin of updated/deleted (no EventSource). */
  export interface ChatSyncQuery {
    /** Comma-separated message ids, max 100. */
    ids: string;
  }

  export interface ChatSyncResponse {
    /** Current copy of each id still visible to you. */
    updated: ChatMessage[];
    /** Ids no longer visible to you. */
    deleted: string[];
  }

  /* ───────────── Direct messages ───────────── */

  export type DmBox = "primary" | "requests" | "archived";

  export interface DmListConversationsQuery {
    box?: DmBox;
  }

  export interface DmConversationSummary {
    id: string;
    otherId: string;
    otherName: string;
    otherAvatar: string | null;
    lastMessageText: string | null;
    lastMessageAt: string;
    lastSenderId: string | null;
    unread: number;
    isAccepted: boolean;
    /** No push or pop-up for this thread; it still counts as unread. Missing on older servers. */
    muted?: boolean;
    /** In the Archived box. Missing on older servers. */
    archived?: boolean;
  }

  export interface DmListConversationsResponse {
    conversations: DmConversationSummary[];
  }

  /** GET /api/user/messages/search?q= (2+ chars) — my conversations by the other person's name or message text. */
  export interface DmSearchHit {
    conversation: DmConversationSummary;
    /** Newest matching message, or null when the name matched. */
    message: { id: string; body: string; isOwn: boolean; createdAt: string } | null;
  }
  export interface DmSearchResponse {
    results: DmSearchHit[];
  }

  /**
   * POST / DELETE …/conversations/<id>/archive (accepted threads only; a new message brings an archived
   * thread back unless it's muted) · POST / DELETE …/conversations/<id>/mute
   * · DELETE …/conversations/<id> = "Delete conversation" for me (earlier messages hidden for me only;
   * the thread reappears when a new message arrives). All → { ok: true }.
   */
  export interface DmArchiveResponse { ok: true; archived: boolean }
  export interface DmMuteResponse { ok: true; muted: boolean }

  /** GET /api/user/messages/alerts?after=<cursor> — the website's new-message pop-ups. No `after`: { messages: [], cursor }. */
  export interface DmAlert {
    id: string;
    conversationId: string;
    senderId: string;
    senderName: string;
    senderAvatar: string | null;
    snippet: string;
    hasImage: boolean;
    isRequest: boolean;
    createdAt: string;
  }
  export interface DmAlertsResponse { messages: DmAlert[]; cursor: string }

  export interface DmUnreadResponse {
    /** Number of accepted threads with ≥1 unread message. */
    inbox: number;
    /** Number of request threads with ≥1 unread message. */
    requests: number;
  }

  export interface DmMessage {
    id: string;
    senderId: string;
    /** "" when deleted. */
    body: string;
    imageUrl: string | null;
    deleted: boolean;
    isOwn: boolean;
    createdAt: string;
  }

  export interface DmThreadQuery {
    /** Opaque base64url cursor from nextCursor. */
    cursor?: string;
  }

  export interface DmThreadResponse {
    conversationId: string | null;
    other: { id: string; name: string; avatar: string | null } | null;
    isAccepted: boolean;
    isRequest: boolean;
    blocked: boolean;
    otherLastReadAt: string | null;
    /** The other person is typing (signal < 6 s old). For polling clients; the SSE stream sends `typing` events instead. */
    otherTyping: boolean;
    /** The viewer muted this thread. Missing on older servers. */
    muted?: boolean;
    /** The viewer archived this thread. Missing on older servers. */
    archived?: boolean;
    messages: DmMessage[];
    nextCursor: string | null;
  }

  export interface DmSendRequest {
    /** Trimmed, max 4000. Body or imageUrl required. */
    body?: string;
    imageUrl?: string | null;
  }

  export interface DmSendResponse {
    conversationId: string;
    message: DmMessage;
  }

  export interface DmStreamQuery {
    /** Cursor "<createdAt>|<id>" of the newest message you have (a bare ISO still works); defaults to now. */
    after?: string;
  }

  /** 404 { error: "Not found" } (JSON, before streaming) for an unknown conversation or a non-participant. */
  export type DmStreamEvent =
    | { event: "messages"; data: DmMessage[] }
    /** Ids deleted after delivery (since the stream opened) — mark them deleted. */
    | { event: "deleted"; data: string[] }
    | { event: "seen"; data: { otherLastReadAt: string | null } }
    | { event: "typing"; data: { typing: boolean } }
    /** The conversation was declined/deleted; the server closes the stream after this. */
    | { event: "gone"; data: { conversationId: string } };

  /* ───────────── Live streaming ───────────── */

  export type LiveStreamStatus = "IDLE" | "LIVE" | "ENDED";
  export type LiveVisibility = "PUBLIC" | "UNLISTED";
  /** The Cavalry section a live category belongs to (docs/features/cavalry.md). */
  export type CavalrySection = "RESCUE" | "FIRST_RESPONDERS";
  /** Who may broadcast in a live category. */
  export type LiveBroadcastRule =
    | "ANYONE" | "VERIFIED" | "VERIFIED_RESPONDER" | "VERIFIED_RESPONDER_OR_ORGANIZATION" | "VERIFIED_ORGANIZATION"
    /** The Classes category (Education part 4). */
    | "VERIFIED_TEACHER";

  export interface LiveStreamCategoryRef {
    id: string;
    name: string;
    slug: string;
    emoji: string | null;
    color: string | null;
    section: CavalrySection | null;
    /** Show above the player when set. */
    safetyNotice: string | null;
    /** Donations only when the owner is a verified responder or organisation. */
    donationsVerifiedOnly: boolean;
  }

  export interface LiveStreamCard {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    status: LiveStreamStatus;
    visibility: LiveVisibility;
    ownerUserId: string | null;
    ownerName: string;
    ownerAvatar: string | null;
    startedAt: string | null;
    endedAt: string | null;
    viewerCount: number;
    viewerPeak: number;
    isMine: boolean;
    recording: boolean;
    /** The owner asked for a recording (or the site records everything); `recording` is whether one is running now. */
    recordingEnabled: boolean;
    category: LiveStreamCategoryRef | null;
    /** The owner's approved verifications, for the verified badge. */
    ownerVerified: Verification.Kind[];
    /** Content warning: may show injury, violence or death (ContentWarnings namespace). */
    sensitive: boolean;
    /** A moderator added the warning; the owner can't remove it. */
    sensitiveLocked: boolean;
    /** How to show it to this viewer (ContentWarnings.Gate). */
    contentGate: ContentWarnings.Gate;
  }

  export interface LiveCategory {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    section: CavalrySection | null;
    broadcastRule: LiveBroadcastRule;
    /** Show before going live and above the player. */
    safetyNotice: string | null;
    donationsVerifiedOnly: boolean;
    /** Tick "Content warning" by default in the go-live form (First Responders). */
    sensitiveDefault: boolean;
    /** Whether the viewer may broadcast here; null when signed out. Grey out false in the picker. */
    canBroadcast: boolean | null;
    liveCount: number;
    viewerCount: number;
  }

  export interface LiveBrowseQuery {
    countryId?: string;
    categoryId?: string;
    /** Category slug (used when categoryId absent). */
    category?: string;
    /** "sections" (no category): `sections` instead of `streams`, a row per category. */
    view?: "sections";
  }

  /** One category's row on the "Everything" view. */
  export interface LiveSection {
    /** null: streams with no category, or one that is switched off. */
    categoryId: string | null;
    /** How many are live in it for this viewer; can be more than `streams`. */
    total: number;
    /** The busiest few (up to 8), busiest first. */
    streams: LiveStreamCard[];
  }

  export interface LiveBrowseResponse {
    /** Empty when `view=sections`. */
    streams: LiveStreamCard[];
    /** Only with `view=sections`. */
    sections?: LiveSection[];
    categories: LiveCategory[];
    unknownCategory: boolean;
    blockedReason: string | null;
  }

  export interface LiveCategoriesResponse {
    categories: LiveCategory[];
  }

  export interface LiveCreateRequest {
    /** 1..200 chars after trim. */
    title: string;
    /** Required; must be an active LiveCategory id. */
    categoryId: string;
    /** Trimmed, truncated to 400. */
    summary?: string | null;
    /** Anything other than "UNLISTED" → server default (setting stream.defaultVisibility). */
    visibility?: LiveVisibility;
    /** Content warning. Omitted → the category's sensitiveDefault. */
    sensitive?: boolean;
  }

  export interface LiveCreateResponse {
    ok: true;
    stream: LiveStreamCard;
  }

  export interface LiveMineResponse {
    streams: LiveStreamCard[];
    blockedReason: string | null;
    /** Admin's default for a new stream (Settings → Live streaming). Pre-selects the visibility picker. */
    defaultVisibility: LiveVisibility;
  }

  export interface LiveWatchResponse {
    stream: LiveStreamCard;
    /** HLS manifest (…/index.m3u8) only while LIVE and streaming configured. */
    watchUrl: string | null;
  }

  export interface LiveBroadcastTicket {
    streamId: string;
    slug: string;
    /** 64-hex publish grant. Send as "Authorization: Bearer <token>" to publishUrl. */
    token: string;
    expiresAt: string;
    /** WHIP endpoint …/whip */
    publishUrl: string;
    /** HLS manifest …/index.m3u8 */
    watchUrl: string;
    maxHeight: number;
    maxDurationMin: number;
    recording: boolean;
  }

  export interface LiveConfirmResponse {
    live: boolean;
    problem?: string;
    tracks?: string[];
  }

  export interface LiveRecordingRequest {
    wanted: boolean;
  }

  export interface LiveRecordingResponse {
    recording: boolean;
  }

  export interface LiveEndResponse {
    ok: true;
  }

  export interface LiveViewersResponse {
    viewers: number;
    live: boolean;
  }

  /** One recorded segment, playable as MP4 (signed MediaMTX playback link). */
  export interface LiveRecordingSegment {
    /** RFC 3339 */
    start: string;
    durationSec: number;
    url: string;
    /** The signed link stops working after this (ISO 8601) — refetch to get a new one. */
    expiresAt: string;
  }

  /** GET /api/user/live/[slug]/recordings (members; ENDED streams, or the owner any time). */
  export interface LiveRecordingsResponse {
    available: boolean;
    /** Human-readable reason when nothing can be played. */
    reason: string | null;
    recordings: LiveRecordingSegment[];
  }

  export interface LiveComment {
    id: string;
    authorUserId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    createdAt: string;
    isMine: boolean;
    canRemove: boolean;
  }

  export interface LiveCommentsQuery {
    /** Cursor "<iso>|<id>" — tail mode, up to 200 newer comments. */
    after?: string;
    /** Page mode 10..100, default 50 (newest N, returned oldest first). */
    limit?: number;
    /** ISO from the previous response's `removedSince`: `removed` then lists ids removed after it (polling clients). */
    removedSince?: string;
  }

  export interface LiveCommentsResponse {
    comments: LiveComment[];
    canPost: boolean;
    /** Ids removed after the `removedSince` query value (empty without it). Drop them locally. */
    removed: string[];
    /** Server time of this read — pass it back as `removedSince` on the next poll. */
    removedSince: string;
  }

  export interface LivePostCommentRequest {
    /** Trimmed, 1..500 chars. */
    body: string;
  }

  export interface LivePostCommentResponse {
    comment: LiveComment;
  }

  export interface LiveCommentsStreamQuery {
    after?: string;
  }

  /** event: comments — data: LiveComment[]; heartbeat ": ping" ~20s. */
  export type LiveCommentsStreamEvent =
    | { event: "comments"; data: LiveComment[] }
    /** Ids of comments removed since the stream opened (checked every ~4.5 s). */
    | { event: "removed"; data: string[] };

  /* ───────────── MediaMTX auth hook (server-to-server) ───────────── */

  export type MediamtxAction = "publish" | "read" | "playback" | "api" | "metrics" | "pprof" | string;

  export interface MediamtxAuthRequest {
    user?: string;
    password?: string;
    token?: string;
    ip?: string;
    action?: MediamtxAction;
    path?: string;
    protocol?: string;
    id?: string;
    query?: string;
  }
  /** Response: 200 empty body = allow; 401 empty body = deny. */
  export type MediamtxAuthResponse = null;

}

// ════════════════════════════════════════════════════════════
// Articles, Video Library, Events, Petitions & Campaigns
// ════════════════════════════════════════════════════════════

/** Articles, Video Library, Events, Petitions & Campaigns. Use as Content.TypeName — shared enums above are visible inside. */
export namespace Content {
  // Content module: Articles, Video Library, Events, Petitions & Campaigns.
  // All dates are ISO-8601 strings over JSON.

  /* ── shared ─────────────────────────────────────────────── */

  export type ContentReactionType = "LIKE" | "HEART" | "CARE" | "STRENGTH" | "PROUD" | "SAME";

  export interface ContentErrorResponse {
    error: string;
    needsVerification?: boolean;
  }

  /** Body for every reaction toggle (articles, comments, clips, petitions). Unknown/missing type = LIKE. */
  export interface ContentReactRequest {
    type?: ContentReactionType;
  }

  export interface ContentReactionResult {
    liked: boolean;
    likeCount: number;
    myReaction: ContentReactionType | null;
  }

  export interface ContentPagedMeta {
    total: number;
    page: number;
    perPage: number;
    pageCount: number;
  }

  export interface ContentCountryQuery {
    countryId?: string;
  }

  /* ── articles ───────────────────────────────────────────── */

  export type ArticleStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
  export type ArticleCommentStatus = "PUBLISHED" | "REMOVED";

  export interface ArticlesListQuery {
    /** ArticleCategory slug */
    category?: string;
    q?: string;
    /** default 1 */
    page?: number;
    /** default 12, max 48 */
    perPage?: number;
  }

  export interface ArticleCard {
    id: string;
    slug: string;
    title: string;
    excerpt: string | null;
    coverUrl: string | null;
    coverAlt: string | null;
    videoUrl: string | null;
    readMinutes: number | null;
    publishedAt: string | null;
    viewCount: number;
    likeCount: number;
    saveCount: number;
    commentCount: number;
    authorNameSnapshot: string | null;
    authorAvatarSnapshot: string | null;
    category: { id: string; name: string; slug: string } | null;
    /** GET /api/user/articles only, signed-in viewers only: the viewer bookmarked it. */
    saved?: boolean;
  }

  export interface ArticleReaderCategory {
    id: string;
    name: string;
    slug: string;
    count: number;
  }

  export interface ArticlesListResponse extends ContentPagedMeta {
    articles: ArticleCard[];
    categories: ArticleReaderCategory[];
  }

  export interface ArticleComment {
    id: string;
    parentId: string | null;
    /** "" (with name "Anonymous member", no photo) for someone else's anonymous comment. */
    authorId: string;
    authorNameSnapshot: string;
    authorAvatarSnapshot: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    createdAt: string;
    liked: boolean;
    myReaction: ContentReactionType | null;
    /** The viewer wrote this comment. */
    isOwn: boolean;
  }

  export interface ArticleCommentsResponse {
    comments: ArticleComment[];
  }

  export interface CreateArticleCommentRequest {
    /** non-empty after trim; stored truncated to 4000 chars */
    body: string;
    isAnonymous?: boolean;
    parentId?: string | null;
  }

  /** Raw ArticleComment row as created */
  export interface ArticleCommentRow {
    id: string;
    articleId: string;
    authorId: string;
    authorNameSnapshot: string;
    authorAvatarSnapshot: string | null;
    body: string;
    isAnonymous: boolean;
    status: ArticleCommentStatus;
    removedReason: string | null;
    parentId: string | null;
    likeCount: number;
    createdAt: string;
    [extra: string]: unknown;
  }

  export interface CreateArticleCommentResponse {
    ok: true;
    comment: ArticleCommentRow;
    commentCount: number;
  }

  export interface ArticleLikeResponse extends ContentReactionResult {
    ok: true;
  }

  export interface ArticleSaveResponse {
    ok: true;
    saved: boolean;
    saveCount: number;
  }

  export interface ArticleCommentDeleteResponse {
    ok: true;
    commentCount: number;
  }

  export interface ArticleCommentLikeResponse extends ContentReactionResult {
    ok: true;
  }

  /**
   * POST /api/user/articles/comments/[commentId]/report and
   * POST /api/user/library/comments/[commentId]/report.
   * 400 bad reason / notes > 2000 / your own comment; 404 unknown or removed comment.
   */
  export interface CommentReportRequest {
    reason: ReportReason;
    notes?: string;
  }
  export interface CommentReportResponse {
    ok: true;
    /** true when the caller already has an OPEN report on this comment. */
    duplicate: boolean;
  }

  /* ── library ────────────────────────────────────────────── */

  export type ClipKind = "EMBED" | "UPLOAD";

  export interface LibraryQuery {
    /** omit = themes list */
    scope?: "clips" | "following";
    /** required when scope=clips (theme id, not slug) */
    themeId?: string;
    /** default 1 */
    page?: number;
    /** default 24, max 48 */
    perPage?: number;
  }

  export interface LibraryTheme {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    coverUrl: string | null;
    emoji: string | null;
    followerCount: number;
    clipCount: number;
    sortOrder: number;
    following: boolean;
  }

  export interface LibraryThemesResponse {
    themes: LibraryTheme[];
  }

  export interface LibraryClip {
    id: string;
    themeId: string;
    title: string;
    caption: string | null;
    kind: ClipKind;
    /** raw provider URL (YouTube, Vimeo, Loom, Dailymotion, Spotify, SoundCloud) */
    embedUrl: string | null;
    videoUrl: string | null;
    posterUrl: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
    likeCount: number;
    saveCount: number;
    commentCount: number;
    publishedAt: string | null;
    createdAt: string;
    theme: { slug: string; name: string; emoji: string | null };
    liked: boolean;
    myReaction: ContentReactionType | null;
    saved: boolean;
  }

  export interface LibraryClipsResponse extends ContentPagedMeta {
    clips: LibraryClip[];
  }

  export interface LibraryFollowResponse {
    following: boolean;
    followerCount: number;
  }

  export type ClipLikeResponse = ContentReactionResult;

  export interface ClipSaveResponse {
    saved: boolean;
    saveCount: number;
  }

  export interface ClipComment {
    id: string;
    parentId: string | null;
    /** null when anonymous */
    authorId: string | null;
    /** "Anonymous" when anonymous */
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    liked: boolean;
    myReaction: ContentReactionType | null;
    isOwn: boolean;
    createdAt: string;
  }

  export interface ClipCommentsResponse {
    comments: ClipComment[];
  }

  export interface CreateClipCommentRequest {
    /** 1..4000 chars after trim */
    body: string;
    isAnonymous?: boolean;
    parentId?: string | null;
  }

  export interface CreateClipCommentResponse {
    comment: ClipComment;
    commentCount: number;
  }

  export interface ClipCommentDeleteResponse {
    ok: true;
    commentCount: number;
  }

  export type ClipCommentLikeResponse = ContentReactionResult;

  /* ── events ─────────────────────────────────────────────── */

  export type EventStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

  export interface EventCategory {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    upcomingCount: number;
  }

  export interface EventCategoriesResponse {
    categories: EventCategory[];
  }

  export interface EventsListQuery {
    countryId?: string;
    /** EventCategory slug; unknown/retired = no filter */
    category?: string;
    q?: string;
    /** "1" = past events, newest first */
    past?: "1";
    page?: number;
    /** default 12, max 48 */
    perPage?: number;
  }

  export interface EventCard {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    coverUrl: string | null;
    startsAt: string;
    endsAt: string | null;
    /** IANA zone the organiser used — always format times in this zone */
    timezone: string;
    isOnline: boolean;
    venueName: string | null;
    city: string | null;
    countryId: string | null;
    capacity: number | null;
    rsvpCount: number;
    status: EventStatus;
    hostNameSnapshot: string | null;
    hostAvatarSnapshot: string | null;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
  }

  export interface EventsListResponse extends ContentPagedMeta {
    events: EventCard[];
  }

  export interface CreateEventRequest {
    /** Save an edit to your own submission instead (see Account.Submission). Fields left out keep their value. */
    editId?: string;
    /** required, trimmed, max 200 */
    title: string;
    /** required, markdown */
    description: string;
    /** max 400 */
    summary?: string | null;
    coverUrl?: string | null;
    /** ISO instant (UTC) */
    startsAt: string;
    /** ISO, must be after startsAt */
    endsAt?: string | null;
    /** IANA zone, default "UTC" */
    timezone?: string | null;
    isOnline?: boolean;
    /** required when isOnline */
    joinUrl?: string | null;
    /** venueName or addressLine required when not online */
    venueName?: string | null;
    addressLine?: string | null;
    city?: string | null;
    countryId?: string | null;
    /** positive integer, else unlimited */
    capacity?: number | null;
    /** max 12 kept */
    photos?: { url: string; alt?: string }[] | null;
    /** required, active EventCategory id */
    categoryId: string;
  }

  export interface CreateEventResponse {
    ok: true;
    id: string;
    slug: string;
  }

  /** Body of POST /api/user/events/:id/rsvp. Without `going` the RSVP flips. */
  export interface EventRsvpRequest {
    going?: boolean;
  }

  export interface EventRsvpResponse {
    ok: true;
    going: boolean;
    rsvpCount: number;
  }

  /* ── petitions ──────────────────────────────────────────── */

  export type PetitionStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";

  export interface PetitionCategory {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    openCount: number;
  }

  export interface PetitionCategoriesResponse {
    categories: PetitionCategory[];
  }

  export interface PetitionsListQuery {
    /** NOTE: "country", not "countryId" */
    country?: string;
    /** PetitionCategory slug; unknown = no filter */
    category?: string;
    /** "1" = only still taking signatures */
    open?: "1";
    /** page size, default 30, max 60 */
    take?: number;
    page?: number;
  }

  export interface PetitionImage {
    url: string;
    alt: string | null;
  }

  export interface PetitionVideo {
    assetId: string;
    url: string;
    posterUrl: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
  }

  export interface PetitionCard {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    coverUrl: string | null;
    photos: PetitionImage[];
    video: PetitionVideo | null;
    target: string;
    goal: number | null;
    status: PetitionStatus;
    countryId: string | null;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
    closesAt: string | null;
    signatureCount: number;
    reactionCount: number;
    creatorUserId: string | null;
    creatorName: string;
    creatorAvatar: string | null;
    createdAt: string;
    open: boolean;
    isMine: boolean;
  }

  export interface PetitionsListResponse {
    petitions: PetitionCard[];
  }

  export interface PetitionDetail extends PetitionCard {
    body: string;
    /** only for the creator */
    rejectionReason: string | null;
    hasSigned: boolean;
    myReaction: ContentReactionType | null;
  }

  export interface PetitionSignature {
    userId: string;
    name: string;
    avatar: string | null;
    comment: string | null;
    createdAt: string;
  }

  export interface PetitionDetailResponse {
    petition: PetitionDetail;
    /** up to 50 newest non-anonymous */
    signatures: PetitionSignature[];
    /** Groups whose members voted to back it (two thirds). Missing on older servers. */
    supportedBy?: Groups.SupportedBy;
  }

  export interface CreatePetitionRequest {
    /** Save an edit to your own submission instead (see Account.Submission). Fields left out keep their value. */
    editId?: string;
    /** 6..200 chars after trim */
    title: string;
    /** max 400 */
    summary?: string | null;
    /** min 40 chars after trim */
    body: string;
    /** 2..200 chars */
    target: string;
    /** >0, clamped to 1,000,000 */
    goal?: number | null;
    countryId?: string | null;
    /** required, active PetitionCategory id */
    categoryId: string;
    /** ISO date */
    closesAt?: string | null;
    coverUrl?: string | null;
    /** max 10 kept */
    photos?: { url: string; alt?: string | null }[] | null;
    /** READY VideoAsset owned by the caller */
    videoAssetId?: string | null;
  }

  export interface CreatePetitionResponse {
    slug: string;
  }

  export interface PetitionCloseResponse {
    ok: true;
  }

  export interface SignPetitionRequest {
    /** Signed or not, as the member asked. Without it the signature flips. */
    signed?: boolean;
    /** max 400, used only when signing */
    comment?: string | null;
    anonymous?: boolean;
  }

  export interface SignPetitionResponse {
    ok: true;
    signed: boolean;
    signatureCount: number;
  }

  export interface PetitionReactResponse {
    reacted: boolean;
    reactionCount: number;
    myReaction: ContentReactionType | null;
  }

  /* ── campaigns ──────────────────────────────────────────── */

  export type CampaignStatus = "PENDING" | "DRAFT" | "PUBLISHED" | "REJECTED" | "ARCHIVED";

  export interface CampaignCategory {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    liveCount: number;
  }

  export interface CampaignCategoriesResponse {
    categories: CampaignCategory[];
  }

  export interface CampaignsListQuery {
    countryId?: string;
    /** CampaignCategory slug; unknown = no filter */
    category?: string;
    /** "1" = hide finished */
    live?: "1";
    /** page size; omitted = ALL rows */
    take?: number;
    page?: number;
  }

  export interface CampaignCard {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    coverUrl: string | null;
    emoji: string | null;
    status: CampaignStatus;
    publishedAt: string | null;
    startsAt: string | null;
    endsAt: string | null;
    countryId: string | null;
    supporterCount: number;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
    _count: { articles: number; events: number };
    supporting: boolean;
    finished: boolean;
  }

  export interface CampaignsListResponse {
    campaigns: CampaignCard[];
  }

  /** Why the viewer can't respond to a mission; null = they can. */
  export type MissionBlock = "SIGN_IN" | "OWN" | "NOT_LIVE" | "ENDED" | "FULL" | "NOT_ELIGIBLE";
  export interface MissionInfo {
    startsAt: string | null;
    endsAt: string | null;
    meetingPlace: string | null;
    respondersNeeded: number | null;
    responderCount: number;
    /** Of those, how many responded as verified responders; the rest are group members. */
    verifiedCount: number;
    responding: boolean;
    isOrganiser: boolean;
    block: MissionBlock | null;
    /** The viewer holds a verified-responder badge. */
    verifiedResponder: boolean;
    /** Names for the organiser, group members and responders; empty for everyone else. */
    responders: Array<{ id: string; name: string; avatar: string | null; verified: boolean; respondedAt: string }>;
  }
  /** POST / DELETE /api/user/campaigns/[slug]/respond */
  export interface MissionRespondResponse { ok: true; responding: boolean; responderCount: number }

  export interface CreateCampaignRequest {
    /** Save an edit to your own submission instead (see Account.Submission). Fields left out keep their value. */
    editId?: string;
    /** Start it as a mission of this group (its slug). New submissions only; you must be a member. */
    groupSlug?: string | null;
    /** Missions only (required for them): when it happens (ISO), where to meet, how many responders (1..200, optional). */
    startsAt?: string | null;
    endsAt?: string | null;
    meetingPlace?: string | null;
    respondersNeeded?: number | null;
    /** Read back when editing: set for a group's mission. Never sent. */
    groupId?: string | null;
    /** 6..200 chars after trim */
    title: string;
    /** max 400 */
    summary?: string | null;
    /** 40..40000 chars after trim */
    body: string;
    /** required, active CampaignCategory id */
    categoryId: string;
    countryId?: string | null;
    coverUrl?: string | null;
    /** max 10 kept */
    photos?: { url: string; alt?: string | null }[] | null;
  }

  export interface CreateCampaignResponse {
    slug: string;
  }

  /** Body of POST /api/user/campaigns/:id/support. Without `supporting` it flips. */
  export interface CampaignSupportRequest {
    supporting?: boolean;
  }

  export interface CampaignSupportResponse {
    supporting: boolean;
    supporterCount: number;
  }

  /* ── shared categories ──────────────────────────────────── */

  export interface PublicCategoriesQuery {
    kind: "gratitude";
  }

  export interface PublicCategory {
    id: string;
    name: string;
    slug: string;
    emoji: string | null;
  }

  export interface PublicCategoriesResponse {
    categories: PublicCategory[];
  }

  /* ── detail & "mine" (app endpoints added for mobile) ───── */

  /** GET /api/public/article-categories — every category as a tile, empty ones included. */
  export interface ArticleCategoryTile {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    count: number;
    latestAt: string | null;
  }
  export interface ArticleCategoryTilesResponse {
    categories: ArticleCategoryTile[];
  }

  /** GET /api/user/articles/[slug] — PUBLISHED only; counts a view. */
  export interface ArticleDetail extends ArticleCard {
    body: string;
    photos: { url: string; alt?: string | null }[] | null;
    liked: boolean;
    myReaction: ContentReactionType | null;
    saved: boolean;
  }
  export interface ArticleDetailResponse {
    article: ArticleDetail;
    related: ArticleCard[];
  }

  /** GET /api/user/library/[slug] — one active theme with its long text. */
  export interface LibraryThemeDetail extends LibraryTheme {
    about: string | null;
  }
  export interface LibraryThemeDetailResponse {
    theme: LibraryThemeDetail;
  }

  /** GET /api/user/library/clips/[id]?theme=<slug> — counts a view. */
  export interface ClipBrief {
    id: string;
    title: string;
    posterUrl: string | null;
  }
  export interface ClipPageResponse {
    theme: { id: string; slug: string; name: string; emoji: string | null; tagline: string | null };
    clip: LibraryClip;
    prev: ClipBrief | null;
    next: ClipBrief | null;
    position: number;
    total: number;
    more: LibraryClip[];
  }

  /** GET /api/user/events/[slug] — APPROVED or CANCELLED events. */
  export interface EventDetail extends EventCard {
    description: string;
    photos: { url: string; alt?: string | null }[] | null;
    addressLine: string | null;
    joinUrl: string | null;
    chatRoomId: string | null;
    hostUserId: string | null;
    createdAt: string;
    going: boolean;
    room: { slug: string; name: string } | null;
  }
  export interface EventAttendee {
    userId: string;
    name: string;
    avatar: string | null;
  }
  export interface EventDetailResponse {
    event: EventDetail;
    attendees: EventAttendee[];
  }

  /** GET /api/user/events/mine */
  export interface MyHostedEvent {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    coverUrl: string | null;
    startsAt: string;
    endsAt: string | null;
    timezone: string;
    isOnline: boolean;
    venueName: string | null;
    city: string | null;
    rsvpCount: number;
    capacity: number | null;
    status: EventStatus;
    rejectionReason: string | null;
    createdAt: string;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
  }
  export interface MyEventsResponse {
    hosted: MyHostedEvent[];
    going: EventCard[];
  }

  /** GET /api/user/campaigns/[slug] — PUBLISHED, or the submitter's own PENDING/REJECTED. */
  export interface CampaignDetail extends CampaignCard {
    body: string;
    reviewNote: string | null;
    photos: { url: string; alt?: string | null }[] | null;
    callToAction: string | null;
    ctaUrl: string | null;
    chatRoomId: string | null;
    petitionId: string | null;
    createdAt: string;
    articles: { id: string; slug: string; title: string; excerpt: string | null; coverUrl: string | null }[];
    events: { id: string; slug: string; title: string; startsAt: string; city: string | null; isOnline: boolean }[];
    room: { slug: string; name: string } | null;
    petition: { slug: string; title: string; signatureCount: number } | null;
    /** A mission: the group it was started in. Missing on older servers. */
    group?: { slug: string; name: string; coverUrl: string | null; memberCount: number } | null;
    /** A group's mission: when, where, who's coming. Missions take no donations. */
    mission?: MissionInfo | null;
    /** null until somebody has given. What went back to donors is taken off. */
    raised: { cents: number; currency: string; donations: number } | null;
    [extra: string]: unknown;
  }
  export interface CampaignDetailResponse {
    campaign: CampaignDetail;
  }

  /** GET /api/user/campaigns/mine */
  export interface MySubmittedCampaign {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    coverUrl: string | null;
    status: CampaignStatus;
    reviewNote: string | null;
    createdAt: string;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
  }
  export interface MyCampaignsResponse {
    submitted: MySubmittedCampaign[];
    supported: CampaignCard[];
  }

  /** GET /api/user/petitions/mine — petitions the member started, any status. */
  export type MyPetitionsResponse = PetitionsListResponse;

}

// ════════════════════════════════════════════════════════════
// Places Directory, Town Heroes, Geography, Donations & Payouts
// ════════════════════════════════════════════════════════════

/** Places Directory, Town Heroes, Geography, Donations & Payouts. Use as PlacesMoney.TypeName — shared enums above are visible inside. */
export namespace PlacesMoney {
  // Places Directory, Town Heroes, Geography, Donations & Payouts — API types.
  // All money is integer cents. All dates are ISO-8601 strings.

  /* ── Geography ─────────────────────────────────────────────── */

  export interface GeoCountry {
    id: string;
    name: string;
    code: string; // ISO 3166-1 alpha-2
    slug: string;
    emojiFlag: string | null;
  }
  export interface GeoCountriesResponse { items: GeoCountry[] }

  export interface GeoStatesQuery { countryId?: string }
  export interface GeoState { id: string; name: string; code: string | null; slug: string }
  export interface GeoStatesResponse { items: GeoState[] }

  /* ── Places ────────────────────────────────────────────────── */

  export type PlaceType =
    | "RECOVERY_PROGRAM" | "CLINIC" | "COUNSELLING" | "CHURCH" | "FOOD_BANK"
    | "ANIMAL_SHELTER" | "SHELTER" | "COMMUNITY_CENTRE" | "DONATING_BUSINESS" | "ELDERLY_CARE" | "OTHER";

  export type PlaceStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";

  export type PlaceReportKind =
    | "CLOSED_DOWN" | "MOVED" | "WRONG_DETAILS" | "DUPLICATE" | "NOT_APPROPRIATE" | "OTHER";

  export interface PlaceTypeTile {
    value: PlaceType;
    label: string;
    emoji: string;
    colour: string; // hex
    slug: string; // e.g. "food-banks"
    blurb: string;
    count: number;
  }
  export interface PlaceTypesQuery { countryId?: string }
  export interface PlaceTypesResponse { types: PlaceTypeTile[] }

  export interface PlacesListQuery {
    types?: string; // comma-separated PlaceType values
    donorOnly?: "1";
    countryId?: string;
    stateId?: string;
    saved?: "1";
    q?: string;
    lat?: number;
    lng?: number;
    km?: number; // clamped 1..2000
    mappable?: "1";
    page?: number; // default 1
    perPage?: number; // default 50, max 200
  }

  export interface PlaceCard {
    id: string;
    slug: string;
    name: string;
    type: PlaceType;
    summary: string | null;
    addressLine: string | null;
    city: string | null;
    postcode: string | null;
    latitude: number | null;
    longitude: number | null;
    phone: string | null;
    website: string | null;
    isDonor: boolean;
    coverUrl: string | null;
    saveCount: number;
    needs: string | null;
    countryId: string | null;
    saved: boolean;
    distanceKm: number | null;
  }
  export interface PlacesListResponse {
    places: PlaceCard[];
    total: number;
    page: number;
    perPage: number;
    pageCount: number;
  }

  export interface PlaceOpeningHour {
    day: number; // 0 = Sunday .. 6
    opens?: string; // "HH:MM"
    closes?: string;
    closed?: boolean;
  }

  export interface PlacePhotoInput { url: string; alt?: string | null }

  export interface SubmitPlaceRequest {
    /** Save an edit to your own submission instead (see Account.Submission). Fields left out keep their value. */
    editId?: string;
    name: string;
    type?: PlaceType;
    summary?: string | null;
    about?: string | null;
    addressLine?: string | null;
    city?: string | null;
    postcode?: string | null;
    countryId?: string | null;
    stateId?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    hours?: PlaceOpeningHour[] | null;
    needs?: string | null;
    coverUrl?: string | null;
    photos?: PlacePhotoInput[] | null;
  }
  export interface SubmitPlaceResponse { ok: true; id: string; slug: string; name: string }

  export interface PlaceSaveToggleResponse { saved: boolean; saveCount: number }

  export interface ReportPlaceRequest { kind: PlaceReportKind; notes?: string | null }
  export interface ReportPlaceResponse { ok: true; updated: boolean }

  export interface PlaceFilterSetFilters {
    types?: PlaceType[];
    donorOnly?: true;
    stateId?: string;
    q?: string;
  }
  export interface PlaceFilterSet {
    id: string;
    name: string;
    filters: PlaceFilterSetFilters;
    createdAt: string;
  }
  export interface PlaceFilterSetsResponse { sets: PlaceFilterSet[] }
  export interface SavePlaceFilterSetRequest { name: string; filters?: PlaceFilterSetFilters }
  export interface SavePlaceFilterSetResponse {
    ok: true;
    set: { id: string; name: string; filters: PlaceFilterSetFilters };
  }
  export interface PlacesOkResponse { ok: true }

  /** Shape the web detail page builds (no API yet — see gaps). */
  export interface PlaceDetail extends Omit<PlaceCard, "distanceKm"> {
    photos: Array<{ url: string; alt: string | null }> | null;
    about: string | null;
    email: string | null;
    hours: PlaceOpeningHour[] | null;
    stateId: string | null;
    viewCount: number;
    chatRoomId: string | null;
    geocodedAt: string | null;
    createdAt: string;
    room: { id: string; slug: string; name: string; memberCount: number } | null;
    country: { name: string; emojiFlag: string | null } | null;
  }

  /* ── Town Heroes ───────────────────────────────────────────── */

  export type TownHeroStatus = "PENDING" | "APPROVED" | "REJECTED";

  export interface TownHeroCategoryRef {
    id: string;
    name: string;
    slug: string;
    emoji: string | null;
    color: string | null;
  }

  export interface TownHero {
    id: string;
    slug: string;
    heroName: string;
    town: string | null;
    countryId: string | null;
    photoUrl: string | null;
    photoAlt: string;
    summary: string | null;
    category: TownHeroCategoryRef;
    body?: string; // only on nominate response / detail
    nominatorName: string | null;
    isAnonymous: boolean;
    status: TownHeroStatus;
    rejectionReason: string | null;
    heartCount: number;
    hearted: boolean;
    isOwn: boolean;
    isFeatured: boolean;
    approvedAt: string | null;
    createdAt: string;
  }

  export interface TownHeroesListQuery {
    countryId?: string;
    category?: string; // category slug
    q?: string;
    take?: number; // default 30, max 60
    page?: number; // default 1
  }
  export interface TownHeroesListResponse { heroes: TownHero[] }

  export interface TownHeroHighlightsQuery { countryId?: string; take?: number /* default 6, max 12 */ }
  export interface TownHeroHighlightsResponse { heroes: TownHero[] }

  export interface NominateTownHeroRequest {
    /** Save an edit to your own submission instead (see Account.Submission). Fields left out keep their value. */
    editId?: string;
    heroName: string;
    categoryId: string;
    body: string;
    town?: string | null;
    countryId?: string | null;
    photoUrl?: string | null;
    photoAlt?: string | null;
    summary?: string | null;
    isAnonymous?: boolean;
  }
  export interface NominateTownHeroResponse { hero: TownHero }

  export interface TownHeroHeartResponse { hearted: boolean; heartCount: number }

  export interface TownHeroCategory {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    publicCount: number;
  }
  export interface TownHeroCategoriesQuery { countryId?: string }
  export interface TownHeroCategoriesResponse { categories: TownHeroCategory[] }

  /* ── Donations ─────────────────────────────────────────────── */

  export type DonationStatus = "PENDING" | "SUCCEEDED" | "REFUNDED" | "FAILED" | "DISPUTED";

  export type DonationsConfigResponse =
    | { enabled: boolean; minCents: number; maxCents: number; currency: string }
    | { enabled: false };

  export interface DonationCheckoutRequest {
    amountCents: number;
    recipientUserId?: string;
    campaignId?: string;
    eventId?: string;
    liveStreamId?: string;
    /** A donation to a course's teacher (only if the course accepts donations). Buying a place uses Education.CourseCheckoutRequest. */
    courseId?: string;
    /** A gift towards a verified rescue organisation's open Rescue request; credits the organisation. */
    aidRequestId?: string;
    donorEmail?: string; // used only when signed out
    message?: string; // max 500
    isAnonymous?: boolean;
  }
  export interface DonationCheckoutResponse { ok: true; url: string }
  /** 429 body: also sent as the `Retry-After` header (seconds). */
  export interface DonationCheckoutRateLimitedError { error: string; retryAfter: number }

  export interface DonationRow {
    id: string;
    grossCents: number;
    netCents: number;
    refundedCents: number;
    currency: string;
    status: DonationStatus;
    message: string | null;
    isAnonymous: boolean;
    recipientName: string | null;
    donorName: string | null;
    causeTitle: string | null;
    /** COURSE_FEE = a place bought on a course (Education part 3). */
    purpose: "DONATION" | "COURSE_FEE";
    createdAt: string;
    succeededAt: string | null;
    availableAt: string | null;
  }

  export interface MoneyBalance {
    availableCents: number;
    onHoldCents: number;
    reservedCents: number;
    paidOutCents: number;
    lifetimeCents: number;
    currency: string;
  }

  export interface DonationsHistoryResponse {
    given: DonationRow[];
    received: DonationRow[];
    balance: MoneyBalance;
  }

  export type StripeWebhookEvent =
    | "checkout.session.completed"
    | "checkout.session.async_payment_succeeded"
    | "checkout.session.async_payment_failed"
    | "checkout.session.expired"
    | "charge.refunded"
    | "charge.refund.updated"
    | "refund.updated"
    | "refund.failed"
    | "charge.dispute.created"
    | "charge.dispute.updated"
    | "charge.dispute.funds_withdrawn"
    | "charge.dispute.funds_reinstated"
    | "charge.dispute.closed";

  export interface StripeWebhookResponse { received: true; handled: boolean; note: string }

  /* ── Payouts ───────────────────────────────────────────────── */

  export type PayoutMethodType = "PAYPAL" | "BANK" | "WISE" | "CHECK";
  export type PayoutStatus = "REQUESTED" | "APPROVED" | "PAID" | "REJECTED" | "CANCELLED";

  export interface PayoutMethod {
    id: string;
    type: PayoutMethodType;
    typeLabel: string;
    label: string | null;
    displayHint: string;
    isDefault: boolean;
    readable: boolean;
    createdAt: string;
  }
  export interface PayoutMethodsResponse { methods: PayoutMethod[] }

  export interface PayoutEmailDetails { email: string }
  export interface PayoutBankDetails {
    accountName: string;
    accountNumber?: string;
    routingNumber?: string;
    iban?: string;
    swift?: string;
    bankName?: string;
    country?: string; // 2 letters
  }
  export interface PayoutCheckDetails {
    payeeName: string;
    line1: string;
    line2?: string;
    city: string;
    state?: string;
    postcode: string;
    country?: string;
  }

  export type AddPayoutMethodRequest =
    | { type: "PAYPAL" | "WISE"; details: PayoutEmailDetails; label?: string }
    | { type: "BANK"; details: PayoutBankDetails; label?: string }
    | { type: "CHECK"; details: PayoutCheckDetails; label?: string };
  export interface AddPayoutMethodResponse { ok: true; id: string }

  export interface UpdatePayoutMethodRequest { isDefault: true }
  export interface PayoutsOkResponse { ok: true }

  export interface Payout {
    id: string;
    userId: string;
    userNameSnapshot: string;
    userEmailSnapshot: string | null;
    amountCents: number;
    feeBasisPoints: number;
    feeCents: number;
    netCents: number;
    currency: string;
    methodId: string | null;
    methodSnapshot: { type: PayoutMethodType; label: string | null; displayHint: string };
    status: PayoutStatus;
    requestedAt: string;
    reviewedAt: string | null;
    paidAt: string | null;
    reviewedByAdminId: string | null;
    adminNote: string | null;
    rejectionReason: string | null;
    externalRef: string | null;
    createdAt: string;
    updatedAt: string;
  }

  export interface PayoutLimits {
    enabled: boolean;
    minCents: number;
    feeBasisPoints: number;
    holdDays: number;
    currency: string;
    allowedMethods: PayoutMethodType[];
  }

  export interface PayoutsOverviewResponse {
    balance: MoneyBalance;
    methods: PayoutMethod[];
    payouts: Payout[];
    limits: PayoutLimits;
  }

  export interface RequestPayoutRequest { amountCents: number; methodId: string }
  export interface RequestPayoutResponse { ok: true; id: string }

  export interface PlacesMoneyError { error: string; needsVerification?: boolean }


  /* ── app endpoints added for mobile ─────────────────────── */

  /** GET /api/user/places/[slug] — APPROVED only; counts a view. */
  export interface PlaceDetailResponse {
    place: PlaceDetail;
  }

  /** GET /api/user/town-heroes/[slug] — APPROVED, or the nominator's own PENDING/REJECTED. */
  export interface TownHeroDetailResponse {
    hero: TownHero & { body: string };
  }

  /** GET /api/user/donations/session/[sessionId] — outcome of a Checkout session (PENDING until the webhook lands). */
  export interface DonationSessionResponse {
    donation: {
      id: string;
      status: DonationStatus;
      amountCents: number;
      currency: string;
      recipientName: string | null;
      createdAt: string;
    };
    returnTo: { href: string; kind: "campaign" | "event" | "request" | "home" };
  }
}

// ════════════════════════════════════════════════════════════
// Admin: Auth, Team, Users, Moderation, Chat, Live, Notifications, Settings, Money, Media, Translations
// ════════════════════════════════════════════════════════════

/** Admin: Auth, Team, Users, Moderation, Chat, Live, Notifications, Settings, Money, Media, Translations. Use as AdminCore.TypeName — shared enums above are visible inside. */
export namespace AdminCore {
  // Admin core module types — derived from src/app/api/admin/** and src/lib/*.
  // All dates are ISO-8601 strings. Money is integer cents.

  /* ── shared ─────────────────────────────────────────────── */
  export type AdminRole = "OWNER" | "ADMIN" | "MODERATOR";
  export interface AdminErrorResponse { error: string }
  export interface AdminOkResponse { ok: true }
  export interface AdminPaged<T> {
    items: T[];
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
  }
  export interface AdminPageQuery { page?: number; perPage?: number /* 5..100, default 25 */ }

  /* ── auth ───────────────────────────────────────────────── */
  export interface AdminLoginRequest { email: string; password: string }
  export interface AdminLoginResponse { ok: true }
  /** 429 body (also sent as the Retry-After header, in seconds). */
  export interface AdminLoginRateLimited { error: string; retryAfter: number }
  export interface AdminLogoutResponse { ok: true }
  /**
   * Role-based access (requirement 7). Permission keys are listed in
   * src/lib/admin-permissions.ts and sent by GET /api/admin/roles
   * (`groups`). A Super Admin (role OWNER) can do everything; anyone
   * else can do what their roles allow, combined.
   */
  export type AdminPermission = string;
  export interface AdminRoleRef { id: string; name: string }
  /** Server-side shape (getCurrentAdmin). */
  export interface AdminSession {
    id: string; email: string; displayName: string; role: AdminRole;
    isSuperAdmin: boolean; permissions: AdminPermission[]; roles: AdminRoleRef[];
  }
  /** GET /api/admin/auth/me — 401 when signed out or deactivated. */
  export interface AdminMeResponse {
    admin: {
      id: string; name: string; email: string;
      /** OWNER = Super Admin. ADMIN / MODERATOR are kept for older app builds; access comes from `permissions`. */
      role: AdminRole;
      isSuperAdmin: boolean;
      /** Everything this admin's roles allow (empty for a Super Admin, who needs none). */
      permissions: AdminPermission[];
      roles: AdminRoleRef[];
    };
  }

  /* ── roles (Super Admin only) ───────────────────────────── */
  export interface AdminPermissionInfo { key: AdminPermission; label: string; description: string; /** The module isn't built yet. */ planned?: boolean }
  export interface AdminPermissionGroup { key: string; label: string; permissions: AdminPermissionInfo[] }
  export interface AdminTeamRole {
    id: string;
    name: string;
    description: string | null;
    permissions: AdminPermission[];
    /** One of the roles from the requirement (or General Admin / Moderator). Editable and deletable like any other. */
    isBuiltIn: boolean;
    /** How many admins hold it. A role can't be deleted while this is above 0. */
    memberCount: number;
    createdAt: string;
    updatedAt: string;
  }
  /** GET /api/admin/roles — every role, plus the permission catalogue the editor shows. */
  export interface AdminRolesListResponse { items: AdminTeamRole[]; groups: AdminPermissionGroup[] }
  /** POST /api/admin/roles · PUT /api/admin/roles/[id] (PUT fields all optional). */
  export interface AdminRoleSaveRequest { name: string /* 2..80 */; description?: string | null /* ≤300 */; permissions: AdminPermission[] }
  export interface AdminRoleItemResponse { item: AdminTeamRole }
  /** GET /api/admin/roles/[id] — also lists who holds it. */
  export interface AdminRoleDetailResponse { item: AdminTeamRole; members: { id: string; displayName: string; email: string; isActive: boolean }[] }

  /* ── audit log (Super Admin only) ───────────────────────── */
  export interface AdminAuditEntry {
    id: string;
    action: string;
    createdAt: string;
    reason: string | null;
    /** null when the admin account has since been deleted. */
    admin: { id: string; displayName: string; email: string } | null;
    targetUser: { id: string; displayName: string; email: string } | null;
    meta: unknown;
  }
  /** GET /api/admin/audit-log?adminId=&action=&targetUserId=&q=&from=&to=&page=&perPage= — system.audit (Super Admins always). q searches the reason and the member's name or email. */
  export interface AdminAuditListResponse extends AdminPaged<AdminAuditEntry> { actions: string[] }

  /* ── dashboard ──────────────────────────────────────────── */
  /** GET /api/admin/dashboard — any admin role. */
  export interface AdminDashboardResponse {
    users: { total: number; last7Days: number; previous7Days: number; unverifiedOver3Days: number; verifiedRate: number };
    admins: { active: number };
    posts: { published: number; today: number; publishedComments: number };
    reports: { open: number; resolvedLast7Days: number };
    geography: { activeCountries: number; activeStates: number };
    /** Items waiting on the team, per area. */
    queues: {
      postReports: number; events: number; places: number; placeReports: number;
      /** Open reports on article / clip / gratitude comments. */
      commentReports: number;
      gratitude: number; heroes: number; campaigns: number; petitions: number;
      /** Verification applications waiting, in the kinds this admin reviews. Missing on older servers. */
      verifications?: number;
      /** Confessions held for review. Absent on older servers. */
      confessions?: number;
      /** Open reports on the Confession Wall. Absent on older servers. */
      confessionReports?: number;
      /** Cavalry posts held for review, in the sections this admin moderates. */
      cavalryPending?: number;
      /** Cavalry posts with an open report (posts, not reports), in this admin's sections. */
      cavalryReported?: number;
      /** Courses waiting for review (0 unless the admin has education.manage). */
      coursesPending?: number;
      /** Verified teachers' profile edits the Education team hasn't looked at yet (0 without education.manage). */
      teacherProfileChanges?: number;
      /** Support tickets waiting for the team (OPEN), in what this admin may see; and those assigned to them. */
      supportOpen?: number;
      supportMine?: number;
    };
    recent: {
      signups: { id: string; displayName: string; email: string; createdAt: string; verified: boolean }[];
      /** author is null for anonymous posts. */
      posts: { id: string; author: string | null; isAnonymous: boolean; snippet: string; createdAt: string }[];
      reports: { id: string; postId: string; reason: string; reporter: string | null; snippet: string; createdAt: string }[];
    };
  }

  /* ── team ───────────────────────────────────────────────── */
  export interface AdminTeamMember {
    id: string;
    email: string;
    displayName: string;
    /** OWNER = Super Admin. Otherwise access comes from `roles`. */
    role: AdminRole;
    isSuperAdmin: boolean;
    roles: AdminRoleRef[];
    isActive: boolean;
    lastLoginAt: string | null;
    createdAt: string;
    updatedAt: string;
  }
  export interface AdminTeamListQuery extends AdminPageQuery {
    q?: string;
    status?: "all" | "active" | "inactive";
    role?: "all" | AdminRole;
    /** Only admins holding this role. */
    roleId?: string;
  }
  export type AdminTeamListResponse = AdminPaged<AdminTeamMember>;
  export interface AdminTeamCreateRequest {
    email: string;
    displayName: string; // 2..60
    password?: string; // >= 8; generated if blank
    /** Full access, including the team and roles. */
    superAdmin?: boolean;
    /** Roles to give a non-Super-Admin. */
    roleIds?: string[];
    /** Older app builds: OWNER → Super Admin, ADMIN → General Admin, MODERATOR → General Moderator. Ignored when superAdmin or roleIds is sent. */
    role?: AdminRole;
  }
  export interface AdminTeamCreateResponse { item: AdminTeamMember; initialPassword: string }
  export interface AdminTeamItemResponse { item: AdminTeamMember }
  /** superAdmin / roleIds / role need a Super Admin; anyone may change their own name and email. */
  export interface AdminTeamUpdateRequest { displayName?: string; email?: string; superAdmin?: boolean; roleIds?: string[]; role?: AdminRole }
  export interface AdminTeamDeleteRequest { reason?: string }
  export interface AdminTeamResetPasswordRequest { password?: string }
  export interface AdminTeamResetPasswordResponse { ok: true; newPassword: string }
  export interface AdminTeamStatusRequest { action: "activate" | "deactivate"; reason?: string }

  /* ── users ──────────────────────────────────────────────── */
  export interface AdminUser {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    anonymousByDefault: boolean;
    isActive: boolean;
    bannedAt: string | null;
    banReason: string | null;
    /** A time-limited suspension in force until then; null when none or once it has passed. */
    suspendedUntil?: string | null;
    suspendedReason?: string | null;
    emailVerifiedAt: string | null;
    lastLoginAt: string | null;
    createdAt: string;
    updatedAt: string;
    activityCount: number;
    /** False when an admin blocked them from going live. */
    canStream: boolean;
  }
  export type AdminUserStatusFilter = "all" | "active" | "inactive" | "banned" | "suspended" | "unverified";
  export type AdminUserSort = "created_desc" | "created_asc" | "last_login" | "name";
  export interface AdminUserListQuery extends AdminPageQuery {
    q?: string;
    status?: AdminUserStatusFilter;
    sort?: AdminUserSort;
  }
  export type AdminUserListResponse = AdminPaged<AdminUser>;
  export interface AdminUserCreateRequest {
    email: string;
    displayName: string; // 2..40
    password: string; // >= 8
    emailVerified?: boolean;
  }
  export interface AdminUserItemResponse { item: AdminUser }
  export interface AdminUserUpdateRequest {
    displayName?: string;
    email?: string;
    avatarUrl?: string | null;
    anonymousByDefault?: boolean;
  }
  export interface AdminUserDeleteRequest { reason?: string }
  export type AdminUserStatusAction = "activate" | "deactivate" | "ban" | "unban" | "suspend" | "unsuspend";
  /**
   * POST /api/admin/users/[id]/status. reason is required for ban and suspend; days (1–365) for suspend.
   * A suspension signs the member out everywhere and refuses sign-in until it passes, then lifts by itself;
   * their content stays up. Sign-in answers 403 { error, suspendedUntil }.
   */
  export interface AdminUserStatusRequest { action: AdminUserStatusAction; reason?: string; days?: number }
  export interface AdminUserActivityQuery extends AdminPageQuery { kind?: "user" | "admin" }
  export type AdminUserActivityType =
    | "SIGNED_UP" | "SIGNED_IN" | "SIGN_IN_FAILED" | "EMAIL_VERIFIED"
    | "PASSWORD_CHANGED" | "PROFILE_UPDATED" | "ADMIN_ACTION";
  export interface AdminUserActivity {
    id: string;
    type: AdminUserActivityType;
    message: string;
    meta: unknown | null;
    createdAt: string;
  }
  export type AdminActionType =
    | "USER_UPDATED" | "USER_ACTIVATED" | "USER_DEACTIVATED" | "USER_BANNED" | "USER_UNBANNED"
    | "USER_DELETED" | "USER_PASSWORD_RESET_SENT" | "USER_EMAIL_SENT" | "USER_CREATED"
    | "POST_REMOVED" | "POST_RESTORED" | "POST_FEATURED" | "POST_UNFEATURED"
    | "COMMENT_REMOVED" | "COMMENT_RESTORED" | "REPORT_RESOLVED" | "REPORT_DISMISSED"
    | "PAYOUT_APPROVED" | "PAYOUT_PAID" | "PAYOUT_REJECTED" | "PAYOUT_REVERSED"
    | "PAYOUT_DETAILS_VIEWED" | "PAYMENT_SETTINGS_UPDATED" | "DONATION_REFUNDED" | "LIVE_STREAM_ENDED" | "STREAMING_PERMISSION_CHANGED" | "CHAT_MESSAGE_MODERATED" | "CHAT_MESSAGE_DELETED" | "CONTENT_APPROVED" | "CONTENT_REJECTED" | "SETTINGS_UPDATED" | "ADMIN_ROLE_CREATED" | "ADMIN_ROLE_UPDATED" | "ADMIN_ROLE_DELETED" | "ADMIN_ACCESS_CHANGED" | "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED" | "VERIFICATION_INFO_REQUESTED" | "VERIFICATION_SUSPENDED" | "VERIFICATION_REINSTATED" | "VERIFICATION_DOCUMENT_VIEWED" | "CONFESSION_REMOVED" | "CONFESSION_RESTORED" | "CONFESSION_COMMENT_REMOVED" | "CONFESSION_COMMENT_RESTORED" | "CONFESSION_AUTHOR_REVEALED" | "CONFESSION_POSTING_BLOCKED" | "CONFESSION_POSTING_UNBLOCKED" | "AID_REQUEST_APPROVED" | "AID_REQUEST_REMOVED" | "AID_REQUEST_RESTORED" | "AID_REQUEST_STATUS_CHANGED" | "AID_UPDATE_REMOVED" | "AID_REPORT_CLOSED" | "COURSE_APPROVED" | "COURSE_REJECTED" | "COURSE_REMOVED" | "COURSE_RESTORED" | "COURSE_MATERIAL_REMOVED" | "CONTENT_MARKED_SENSITIVE" | "CONTENT_UNMARKED_SENSITIVE" | "ACTIVITY_REVIEWED" | "SUPPORT_TICKET_UPDATED" | "ANNOUNCEMENT_SENT" | "USER_SUSPENDED" | "USER_UNSUSPENDED" | "VERIFICATION_UPDATE_APPROVED" | "VERIFICATION_UPDATE_REJECTED" | "ADMIN_CHANGE" | "COURSE_REVIEW_HIDDEN" | "COURSE_REVIEW_RESTORED" | "GROUP_APPROVED" | "GROUP_REJECTED" | "GROUP_REMOVED" | "GROUP_RESTORED" | "TEACHER_PROFILE_REVIEWED" | "TEACHER_PROFILE_REVERTED";
  export interface AdminActionEntry {
    id: string;
    action: AdminActionType;
    reason: string | null;
    meta: unknown | null;
    createdAt: string;
    admin: { id: string; displayName: string; email: string } | null;
  }
  export type AdminUserActivityResponse = AdminPaged<AdminUserActivity> | AdminPaged<AdminActionEntry>;
  export interface AdminUserSendEmailRequest { templateSlug: string; variables?: Record<string, string> }
  export interface AdminUserEmailResponse {
    ok: true;
    /** POST …/reset-password only, when email is switched off (OWNER/ADMIN): a single-use reset link to hand over through support. */
    manualLink?: string;
    expiresInMinutes?: number;
  }
  export interface AdminUserEmailFailure { ok: false; error: string }

  /* ── posts moderation ───────────────────────────────────── */
  export type AdminPostStatus = "PUBLISHED" | "PENDING" | "REMOVED" | "DRAFT";
  export type AdminPostStatusFilter = "all" | "published" | "pending" | "removed" | "reported";
  export interface AdminPostVideo {
    assetId: string;
    url: string;
    posterUrl: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
  }
  export interface AdminPost {
    id: string;
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    authorEmail: string | null;
    body: string;
    images: Array<{ url: string; alt?: string | null }>;
    video: AdminPostVideo | null;
    isAnonymous: boolean;
    status: AdminPostStatus;
    isFeatured: boolean;
    /** Content warning (detail only). */
    sensitive?: boolean;
    sensitiveLocked?: boolean;
    removedReason: string | null;
    likeCount: number;
    commentCount: number;
    saveCount: number;
    reportCount: number;
    countryId: string | null;
    countryName: string | null;
    createdAt: string;
    updatedAt: string;
  }
  export interface AdminPostComment {
    id: string;
    postId: string;
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    status: AdminPostStatus;
    likeCount: number;
    reportCount: number;
    removedReason: string | null;
    createdAt: string;
  }
  export interface AdminPostListQuery extends AdminPageQuery {
    q?: string;
    status?: AdminPostStatusFilter;
    authorId?: string;
    countryId?: string;
    featured?: "1";
  }
  export type AdminPostListResponse = AdminPaged<AdminPost>;
  export interface AdminPostDetailResponse { item: AdminPost; comments: AdminPostComment[] }
  export interface AdminPostPurgeResponse { ok: true; bytesFreed: number }
  export interface AdminPostActionRequest { action: "remove" | "restore" | "feature" | "unfeature"; reason?: string }
  export interface AdminCommentActionRequest { action: "remove" | "restore"; reason?: string }
  export interface AdminPostStats {
    postsTotal: number;
    postsPublished: number;
    postsRemoved: number;
    commentsTotal: number;
    reportsOpen: number;
    reportsResolvedLast7d: number;
  }
  export type AdminReportReason =
    | "SPAM" | "HARASSMENT" | "HATE_SPEECH" | "SELF_HARM"
    | "ADULT_CONTENT" | "MISINFORMATION" | "OFF_TOPIC" | "OTHER";
  export interface AdminReport {
    id: string;
    targetType: "POST" | "COMMENT";
    postId: string;
    commentId: string | null;
    reporterId: string | null;
    reporterName: string | null;
    reason: AdminReportReason;
    notes: string | null;
    status: "OPEN" | "RESOLVED" | "DISMISSED";
    resolvedByName: string | null;
    resolvedAt: string | null;
    resolution: string | null;
    createdAt: string;
    targetPreview: string; // max 240 chars + "…"
    targetAuthorName: string;
  }
  export interface AdminReportListQuery extends AdminPageQuery {
    status?: "all" | "open" | "resolved" | "dismissed"; // default open
    reason?: AdminReportReason;
  }
  export type AdminReportListResponse = AdminPaged<AdminReport>;
  export interface AdminReportResolveRequest { outcome: "remove" | "keep" | "dismiss"; note?: string }
  export interface AdminReportCountResponse { openCount: number }

  /* ── reports on everything except feed posts and places ── */
  export type AdminCommentReportKind =
    | "ARTICLE_COMMENT" | "CLIP_COMMENT" | "GRATITUDE_COMMENT" | "CHAT_MESSAGE"
    | Account.ReportableKind;
  export type AdminCommentReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
  /** Where the reported comment lives — the fields for its kind are set, the rest null. */
  export interface AdminCommentReportTarget {
    kind: AdminCommentReportKind;
    articleId: string | null;
    articleSlug: string | null;
    clipId: string | null;
    themeSlug: string | null;
    entryId: string | null;
    /** Article / clip title, or the start of the gratitude entry. */
    title: string | null;
  }
  export interface AdminCommentReport {
    id: string;
    kind: AdminCommentReportKind;
    commentId: string;
    reporterId: string | null;
    reporterName: string | null;
    reason: AdminReportReason;
    notes: string | null;
    status: AdminCommentReportStatus;
    resolvedByName: string | null;
    resolvedAt: string | null;
    resolution: string | null;
    createdAt: string;
    /** null when it no longer exists. Real author even when anonymous (isAnonymous flags it). For Account.ReportableKind, body is the copy saved with the report. */
    comment: {
      body: string;
      authorId: string | null;
      authorName: string;
      isAnonymous: boolean;
      status: "PUBLISHED" | "REMOVED";
      createdAt: string;
      /** Chat messages: photos sent with it (a photo-only message has no text). */
      photos?: string[];
    } | null;
    target: AdminCommentReportTarget | null;
    /** Its page on the site. */
    url: string | null;
    /** The admin page that manages it. */
    adminUrl: string | null;
    /** removeComment works. For a MEMBER it clears their bio, location and photos. */
    canRemove: boolean;
  }
  /** GET /api/admin/comment-reports */
  export interface AdminCommentReportListQuery extends AdminPageQuery {
    status?: AdminCommentReportStatus; // default OPEN
    kind?: AdminCommentReportKind;
  }
  export interface AdminCommentReportListResponse extends AdminPaged<AdminCommentReport> {
    /** Per status, respecting `kind`. */
    counts: Record<AdminCommentReportStatus, number>;
  }
  /** PATCH /api/admin/comment-reports/[id] — removeComment only with "resolve". 409 when already closed. */
  export interface AdminCommentReportActionRequest {
    action: "resolve" | "dismiss";
    resolution?: string;
    removeComment?: boolean;
  }
  export interface AdminCommentReportActionResponse {
    ok: true;
    status: AdminCommentReportStatus;
    commentRemoved: boolean;
    /** Reports closed by this call (removing a comment closes every open report on it). */
    closed: number;
  }

  /* ── banned words ───────────────────────────────────────── */
  export interface AdminBannedWord { id: string; word: string; createdAt: string }
  export interface AdminBannedWordsResponse { words: AdminBannedWord[] }
  export interface AdminBannedWordsAddRequest { words?: string; word?: string }
  export interface AdminBannedWordsAddResponse { ok: true; added: number }

  /* ── chat ───────────────────────────────────────────────── */
  export type AdminChatTier = "PUBLIC" | "SUPPORT" | "CRISIS" | "CAVALRY";
  export type AdminChatRoomStatus = "ACTIVE" | "ARCHIVED";
  export interface AdminChatCategory { id: string; name: string; slug: string; sortOrder: number; roomCount: number }
  export interface AdminChatCategoriesResponse { categories: AdminChatCategory[] }
  export interface AdminChatCategoryCreateRequest { name: string; sortOrder?: number }
  export interface AdminChatCategoryUpdateRequest { name?: string; sortOrder?: number }
  export interface AdminChatCreatedResponse { ok: true; id: string }
  export interface AdminChatRoomListItem {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    tier: AdminChatTier;
    status: AdminChatRoomStatus;
    categoryId: string | null;
    categoryName: string | null;
    emoji: string | null;
    color: string | null;
    allowAnonymous: boolean;
    isFeatured: boolean;
    sortOrder: number;
    memberCount: number;
    messageCount: number;
    createdAt: string;
  }
  export interface AdminChatRoomListQuery {
    q?: string;
    status?: "all" | "active" | "archived";
    tier?: "all" | AdminChatTier;
    categoryId?: string;
  }
  export interface AdminChatRoomListResponse { rooms: AdminChatRoomListItem[] }
  export interface AdminChatRoomDetail extends AdminChatRoomListItem {
    countryId: string | null;
    slowModeSeconds: number;
    rulesText: string | null;
    pendingMessages: number;
    pendingMembers: number;
  }
  export interface AdminChatRoomDetailResponse { room: AdminChatRoomDetail }
  export interface AdminChatRoomInput {
    name?: string; // required on create
    slug?: string;
    description?: string | null;
    tier?: AdminChatTier;
    status?: AdminChatRoomStatus;
    categoryId?: string | null;
    countryId?: string | null;
    emoji?: string | null;
    color?: string | null;
    allowAnonymous?: boolean;
    isFeatured?: boolean;
    sortOrder?: number;
    slowModeSeconds?: number;
    rulesText?: string | null;
  }
  export interface AdminChatRoomCreatedResponse { ok: true; id: string; slug: string }
  export type AdminChatMemberRole = "MEMBER" | "MODERATOR";
  export type AdminChatMemberStatus = "PENDING" | "ACTIVE" | "BANNED";
  export interface AdminChatMember {
    id: string;
    userId: string;
    userName: string;
    userAvatar: string | null;
    role: AdminChatMemberRole;
    status: AdminChatMemberStatus;
    firstPostApproved: boolean;
    joinedAt: string;
  }
  export interface AdminChatMembersQuery { status?: "all" | "pending" | "active" | "banned" }
  export interface AdminChatMembersResponse { members: AdminChatMember[] }
  export interface AdminChatMemberUpdateRequest {
    role?: AdminChatMemberRole;
    status?: AdminChatMemberStatus;
    approveFirstPost?: boolean;
    reason?: string;
  }
  export interface AdminChatMessage {
    id: string;
    authorId: string | null;
    authorName: string;
    isAnonymous: boolean;
    body: string;
    /** Photos sent with it. */
    photos: Array<{ url: string; alt?: string | null }>;
    /** Petitions or campaigns shared in it; slug and title are null once it's gone. */
    shared: Array<{ kind: "petition" | "campaign"; id: string; slug: string | null; title: string | null }>;
    status: "PUBLISHED" | "PENDING" | "REMOVED";
    isPinned: boolean;
    reportCount: number;
    removedReason: string | null;
    createdAt: string;
  }
  export interface AdminChatMessagesQuery { status?: "all" | "published" | "pending" | "removed" | "reported" }
  export interface AdminChatMessagesResponse { messages: AdminChatMessage[] }
  export interface AdminChatMessageActionRequest {
    action: "approve" | "remove" | "restore" | "pin" | "unpin";
    reason?: string;
  }

  /* ── live ───────────────────────────────────────────────── */
  export interface AdminStreamCategory {
    id: string; name: string; slug: string; emoji: string | null; color: string | null;
    section: MessagingLive.CavalrySection | null; safetyNotice: string | null; donationsVerifiedOnly: boolean;
  }
  export interface AdminStream {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    status: "IDLE" | "LIVE" | "ENDED";
    visibility: "PUBLIC" | "UNLISTED";
    ownerUserId: string | null;
    ownerName: string;
    ownerAvatar: string | null;
    startedAt: string | null;
    endedAt: string | null;
    viewerCount: number;
    viewerPeak: number;
    isMine: boolean; // always false for admin
    recording: boolean;
    category: AdminStreamCategory | null;
    ownerVerified: Verification.Kind[];
    sensitive: boolean;
    sensitiveLocked: boolean;
    countryId: string | null;
    createdAt: string;
    endedBy: "OWNER" | "ADMIN" | "LIMIT" | "STALE" | null;
    endReason: string | null;
    viewCount: number;
    path: string;
    ownerCanStream: boolean;
    /** Ended, with a recording members can still watch (DELETE /api/admin/live/[id]/recording removes it). */
    hasRecording?: boolean;
  }
  export interface AdminLiveListQuery { status?: "IDLE" | "LIVE" | "ENDED"; q?: string; /** With a status: page of 50 (1+). */ page?: number }
  export interface AdminLiveListResponse { streams: AdminStream[] }
  /** `reason` is sent to the broadcaster. `deleteRecording` (default true) also removes its recording. */
  export interface AdminLiveEndRequest { reason?: string; deleteRecording?: boolean }
  /** `cutOff: false`: marked ended and its key revoked, but the media server didn't confirm the broadcaster was cut off. */
  export interface AdminLiveEndResponse { ok: true; recordingRemoved: boolean; cutOff: boolean }
  export interface AdminLiveOwnerRequest { allowed: boolean }
  export interface AdminLiveOwnerResponse { ok: true; ended: number }

  /* ── notifications ──────────────────────────────────────── */
  export type AdminNotifType =
    | "USER_SIGNED_UP" | "USER_EMAIL_VERIFIED" | "USER_BANNED" | "USER_DELETED"
    | "POST_REPORTED" | "POST_REMOVED" | "CONFESSION_PENDING" | "EVENT_PENDING"
    | "PLACE_PENDING" | "PLACE_REPORTED" | "PETITION_PENDING" | "CAMPAIGN_PENDING" | "VERIFICATION_PENDING" | "CONFESSION_REPORTED" | "AID_REQUEST_PENDING" | "AID_REQUEST_REPORTED" | "COURSE_PENDING" | "SUPPORT_TICKET" | "SUSPICIOUS_ACTIVITY" | "GROUP_PENDING" | "AID_REQUEST_NEW";
  export interface AdminNotification {
    id: string;
    type: AdminNotifType;
    title: string;
    message: string | null;
    actionUrl: string | null;
    readAt: string | null;
    createdAt: string;
  }
  export interface AdminBellPayload { unread: number; items: AdminNotification[] }
  export interface AdminNotificationsReadRequest { ids?: string[]; all?: true }
  export interface AdminNotificationsReadResponse { updated: number }
  /** SSE: `event: bell` with data = AdminBellPayload; `: keep-alive` comments. */
  export type AdminNotificationStreamEvent = { event: "bell"; data: AdminBellPayload };

  /* ── settings ───────────────────────────────────────────── */
  export interface AdminGeneralSettings {
    "general.siteName"?: string;
    "general.tagline"?: string;
    "general.description"?: string;
    "general.textLogo"?: string;
    "general.svgLogo"?: string;
    "general.logoUrl"?: string;
    "general.faviconUrl"?: string;
    "general.supportEmail"?: string;
  }
  export interface AdminGeneralSettingsResponse { values: AdminGeneralSettings }
  export interface AdminSettingsSaveResponse { ok: true; updated: number }
  export interface AdminEmailSettings {
    "email.provider"?: string; // "resend"
    "email.resendApiKey"?: string; // masked on read
    "email.fromEmail"?: string;
    "email.fromName"?: string;
    "email.replyToEmail"?: string;
    "email.enabled"?: boolean;
  }
  export interface AdminEmailSettingsResponse { values: AdminEmailSettings; hasKey: boolean }
  export interface AdminStorageSettings {
    "storage.provider"?: string;
    "storage.localPath"?: string;
    "storage.publicBaseUrl"?: string;
    "storage.maxFileMB"?: number; // 1..1024
    "storage.maxVideoMB"?: number; // 1..bodyLimitMB
    "storage.maxVideoSeconds"?: number; // 0..86400 (0 = unlimited)
  }
  export interface AdminStorageSettingsResponse { values: AdminStorageSettings; bodyLimitMB: number }
  export interface AdminCacheSettings { "cache.enabled"?: boolean; "cache.defaultTtlSeconds"?: number }
  export interface AdminCacheStatus { enabled: boolean; ttlSeconds: number; warm: boolean; entries: number; ageSeconds: number | null }
  export interface AdminCacheSettingsResponse {
    values: AdminCacheSettings;
    stats: Array<{ name: string; description: string } & AdminCacheStatus>;
  }
  export interface AdminCacheSaveResponse { ok: true; updated: number; applied?: AdminCacheStatus }
  export interface AdminCachePurgeResponse { ok: true; purged: ["settings"] }
  export interface AdminStreamSettings {
    "stream.publicUrl"?: string;
    "stream.pathPrefix"?: string;
    "stream.apiUrl"?: string;
    "stream.apiUser"?: string;
    "stream.apiPass"?: string; // masked on read
    "stream.playbackUrl"?: string;
    "stream.allowedIps"?: string;
    "stream.defaultVisibility"?: "PUBLIC" | "UNLISTED";
    "stream.enabled"?: boolean;
    "stream.requireEmailVerified"?: boolean;
    "stream.autoRecord"?: boolean;
    "stream.maxDurationMin"?: number; // 5..1440
    "stream.maxConcurrentPerUser"?: number; // 1..10
    "stream.maxHeight"?: number; // 240..2160
    "stream.recordingRetentionDays"?: number; // 0..3650
  }
  export interface AdminStreamSettingsResponse { values: AdminStreamSettings; hasPass: boolean }
  export interface AdminStreamHealth {
    ok: boolean;
    configured: boolean;
    enabled: boolean;
    steps: Array<{ step: "host" | "api" | "prefix"; label: string; ok: boolean; detail: string | null }>;
    pathCount: number | null;
    sessionCount: number | null;
    checkedAt: string;
  }

  /* ── email logs ─────────────────────────────────────────── */
  export type AdminEmailStatus = "QUEUED" | "SENT" | "FAILED";
  export interface AdminEmailLogListQuery extends AdminPageQuery {
    status?: AdminEmailStatus | "all";
    templateSlug?: string;
    /** Substring of the recipient address. */
    q?: string;
  }
  export interface AdminEmailLogRow {
    id: string;
    templateSlug: string | null;
    toEmail: string;
    subject: string;
    status: AdminEmailStatus;
    hasError: boolean;
    sentAt: string | null;
    createdAt: string;
  }
  export interface AdminEmailLogListResponse extends AdminPaged<AdminEmailLogRow> {
    /** Every template slug that appears in the log, for filter chips. */
    templateSlugs: string[];
  }
  export interface AdminEmailLog {
    id: string;
    templateSlug: string | null;
    toEmail: string;
    fromEmail: string;
    subject: string;
    status: AdminEmailStatus;
    providerId: string | null;
    errorMessage: string | null;
    sentAt: string | null;
    createdAt: string;
  }
  export interface AdminEmailLogItemResponse { item: AdminEmailLog }

  /* ── email templates ────────────────────────────────────── */
  export interface AdminEmailTemplateSummary {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    subject: string;
    enabled: boolean;
    updatedAt: string;
  }
  export interface AdminEmailTemplate extends AdminEmailTemplateSummary {
    previewText: string | null;
    htmlBody: string;
    textBody: string | null;
    variables: string[] | null;
    createdAt: string;
  }
  export interface AdminEmailTemplateListResponse { items: AdminEmailTemplateSummary[] }
  export interface AdminEmailTemplateItemResponse { item: AdminEmailTemplate }
  export interface AdminEmailTemplateCreateRequest {
    slug: string; // ^[a-z0-9_]+$
    name: string;
    subject: string;
    htmlBody: string;
    textBody?: string;
    previewText?: string;
    description?: string;
    variables?: string[];
  }
  export interface AdminEmailTemplateUpdateRequest {
    name?: string;
    subject?: string;
    htmlBody?: string;
    textBody?: string | null;
    previewText?: string | null;
    description?: string | null;
    variables?: string[];
    enabled?: boolean;
  }
  export interface AdminEmailTemplateTestRequest { to: string; variables?: Record<string, string> }
  export interface AdminEmailTemplateTestResponse { ok: true; status: "sent"; providerId?: string }
  export interface AdminEmailTemplateTestFailure { ok: false; status: "skipped" | "failed"; error?: string }

  /* ── money ──────────────────────────────────────────────── */
  export type AdminPayoutMethodType = "PAYPAL" | "BANK" | "WISE" | "CHECK";
  export interface AdminPaymentSettings {
    enabled: boolean;
    mode: "test" | "live";
    publishableKey: string;
    currency: string;
    creditRecipient: "net" | "gross";
    payoutFeeBasisPoints: number; // 0..10000
    /** Commission on course sales and on donations, basis points (0 until set). */
    courseFeeBasisPoints: number;
    donationFeeBasisPoints: number;
    payoutMinCents: number;
    payoutHoldDays: number;
    payoutMethods: string[];
    minDonationCents: number;
    maxDonationCents: number;
    secretKeyMasked: string | null;
    webhookSecretMasked: string | null;
    hasSecretKey: boolean;
    hasWebhookSecret: boolean;
  }
  export interface AdminPaymentSettingsResponse { settings: AdminPaymentSettings; encryptionReady: boolean }
  export interface AdminPaymentSettingsUpdateRequest {
    enabled?: boolean;
    mode?: "test" | "live";
    publishableKey?: string;
    creditRecipient?: "net" | "gross";
    payoutFeeBasisPoints?: number;
    courseFeeBasisPoints?: number;
    donationFeeBasisPoints?: number;
    payoutMinCents?: number;
    payoutHoldDays?: number;
    payoutMethods?: string[];
    minDonationCents?: number;
    maxDonationCents?: number;
    secretKey?: string; // blank = unchanged
    webhookSecret?: string; // blank = unchanged
  }
  export interface AdminPaymentTestRequest { secretKey?: string }
  export interface AdminPaymentTestResponse {
    ok: boolean;
    message: string;
    accountName?: string;
    accountId?: string;
    country?: string;
    defaultCurrency?: string;
    chargesEnabled?: boolean;
    payoutsEnabled?: boolean;
    livemode?: boolean;
    modeMismatch?: boolean;
  }
  export type AdminPayoutStatus = "REQUESTED" | "APPROVED" | "PAID" | "REJECTED" | "CANCELLED";
  export interface AdminPayout {
    id: string;
    userId: string;
    userNameSnapshot: string;
    userEmailSnapshot: string | null;
    amountCents: number;
    feeBasisPoints: number;
    feeCents: number;
    netCents: number;
    currency: string;
    methodId: string | null;
    methodSnapshot: { type: AdminPayoutMethodType; label: string | null; displayHint: string };
    status: AdminPayoutStatus;
    requestedAt: string;
    reviewedAt: string | null;
    paidAt: string | null;
    reviewedByAdminId: string | null;
    adminNote: string | null;
    rejectionReason: string | null;
    externalRef: string | null;
    createdAt: string;
    updatedAt: string;
  }
  export interface AdminPayoutTotalsEntry { count: number; amountCents: number; feeCents: number; netCents: number }
  export interface AdminPayoutListQuery { status?: "ALL" | AdminPayoutStatus; q?: string; take?: number }
  export interface AdminPayoutListResponse { payouts: AdminPayout[]; totals: Record<string, AdminPayoutTotalsEntry> }
  export interface AdminPayoutBalance {
    availableCents: number;
    onHoldCents: number;
    reservedCents: number;
    paidOutCents: number;
    lifetimeCents: number;
    currency: string;
  }
  export type AdminPayoutDetails =
    | { email: string }
    | { accountName: string; accountNumber: string; routingNumber: string; iban: string; swift: string; bankName: string; country: string }
    | { payeeName: string; line1: string; line2: string; city: string; state: string; postcode: string; country: string };
  export interface AdminPayoutDetailResponse {
    payout: AdminPayout;
    details: { type: AdminPayoutMethodType; details: AdminPayoutDetails } | null;
    /** Don't send this one: the money behind it is gone. `details` is null too. */
    blocked: { reason: "TEST_MONEY" | "BALANCE_SHORT"; message: string } | null;
    balance: AdminPayoutBalance;
  }
  export interface AdminPayoutActionRequest {
    action: "approve" | "paid" | "reject" | "reverse";
    adminNote?: string;
    externalRef?: string; // paid only, max 160
    rejectionReason?: string; // required for reject + reverse
    alreadySent?: boolean; // paid only: record it although the balance no longer covers it
  }
  export type AdminDonationStatus = "PENDING" | "SUCCEEDED" | "REFUNDED" | "DISPUTED" | "FAILED";
  export interface AdminDonation {
    id: string;
    status: AdminDonationStatus;
    grossCents: number;
    netCents: number;
    stripeFeeCents: number;
    refundedCents: number;
    feeUnknown: boolean;
    currency: string;
    message: string | null;
    isAnonymous: boolean;
    donorName: string | null;
    donorEmail: string | null;
    donorUserId: string | null;
    recipientName: string | null;
    recipientUserId: string | null;
    causeTitle: string | null;
    eventId: string | null;
    campaignId: string | null;
    stripeSessionId: string | null;
    stripePaymentIntentId: string | null;
    createdAt: string;
    succeededAt: string | null;
    availableAt: string | null;
    disputedAt: string | null;
    /** DONATION, or COURSE_FEE for a course place. */
    purpose: "DONATION" | "COURSE_FEE";
    courseId: string | null;
    /** Why it was refunded (shown to the payer). */
    refundReason: string | null;
    /** A paid course fee with no active place: POST /api/admin/donations/[id]/enrol, or refund it. */
    needsEnrolment: boolean;
  }
  /** POST /api/admin/donations/[id]/refund. amountCents omitted: all that's left. */
  export interface AdminRefundRequest { reason: string; amountCents?: number }
  export interface AdminDonationTotals {
    byStatus: Record<string, { count: number; grossCents: number; netCents: number }>;
    collectedCents: number;
    stripeFeesCents: number;
    feeUnknownCount: number;
    strandedCount: number;
  }
  export interface AdminDonationListQuery { status?: "ALL" | AdminDonationStatus; q?: string; take?: number }
  export interface AdminDonationListResponse { donations: AdminDonation[]; totals: AdminDonationTotals }

  /* ── media ──────────────────────────────────────────────── */
  export interface AdminFfmpegCheck { id: string; label: string; state: "pass" | "fail" | "warn"; detail: string }
  export interface AdminFfmpegStatus {
    ready: boolean;
    ffmpegPath: string | null;
    ffprobePath: string | null;
    origin: "env" | "managed" | "path" | null;
    version: string | null;
    checks: AdminFfmpegCheck[];
    platform: { os: string; arch: string; node: string };
    installable: boolean;
    manualCommand: string;
    managedRoot: string;
    installedAt: string | null;
    archiveSha256: string | null;
    source: string | null;
    installing: boolean;
  }
  export interface AdminFfmpegInstallRequest { url?: string; expectedSha256?: string }
  export interface AdminFfmpegInstallResponse {
    ok: boolean;
    message: string;
    sha256?: string;
    ffmpegPath?: string;
    ffprobePath?: string;
    version?: string | null;
  }
  export interface AdminUploadResponse { ok: true; url: string }
  export interface AdminUploadFailure { ok: false; error: string }
  export interface AdminVideoUploadResponse { ok: true; id: string }
  export interface AdminVideoLimitsResponse { maxMB: number; maxSeconds: number }
  export interface AdminVideoStatus {
    id: string;
    status: "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";
    percent: number;
    etaSeconds: number | null;
    stage: string;
    message: string;
    url: string | null;
    posterUrl: string | null;
    width: number | null;
    height: number | null;
    durationSec: number | null;
    error: string | null;
  }
  export interface AdminVideoDiscardResponse { ok: boolean }

  /* ── translations ───────────────────────────────────────── */
  export interface AdminLocale {
    code: string;
    name: string;
    nativeName: string;
    direction: "LTR" | "RTL";
    isEnabled: boolean;
    sortOrder: number;
    translated: number;
    reviewed: number;
    stale: number;
  }
  export interface AdminTranslationKeyStatus {
    configured: boolean;
    source: "database" | "environment" | "none";
    hint: string | null;
    showPicker: boolean;
  }
  export interface AdminLocalesResponse extends AdminTranslationKeyStatus { locales: AdminLocale[]; totalStrings: number }
  export type AdminLocalesPostRequest =
    | { action: "sync" }
    | { action: "key"; apiKey: string }
    | { action: "picker"; on: boolean }
    | { code: string; isEnabled?: boolean; sortOrder?: number };
  export interface AdminLocalesSyncResponse { ok: true; added: number; total: number }
  export type AdminLocalesKeyResponse = { ok: true } & AdminTranslationKeyStatus;
  export interface AdminTranslationString {
    id: string;
    key: string;
    english: string;
    context: string | null;
    value: string | null;
    source: "GOOGLE" | "HUMAN" | null;
    reviewed: boolean;
    stale: boolean;
  }
  export interface AdminStringsQuery {
    locale: string;
    filter?: "all" | "missing" | "machine" | "reviewed" | "stale";
    q?: string;
    /** "app" = mobile app strings (keys `mobile.*`), "web" = the rest. Default "all". */
    scope?: "all" | "web" | "app";
    take?: number; // 1..200, default 50
    skip?: number;
  }
  /** POST /api/admin/translations/mobile-strings (OWNER/ADMIN). Keys must be `mobile.<area>.<name>`; context is stored as `mobile:…`. */
  export interface AdminMobileString { key: string; english: string; context?: string | null }
  export interface AdminMobileStringsRequest { strings: AdminMobileString[]; dryRun?: boolean; prune?: boolean }
  export interface AdminMobileStringsResponse {
    ok: true;
    dryRun: boolean;
    received: number;
    added: string[];
    /** English changed: existing translations are now stale. */
    changed: string[];
    unchanged: number;
    /** `mobile.` keys no longer sent (deleted only with prune). */
    removed: string[];
    wrote: number;
    pruned: number;
  }
  export interface AdminStringsResponse { rows: AdminTranslationString[]; total: number }
  export interface AdminStringSaveRequest { stringId: string; locale: string; value?: string; action?: "review" }
  export interface AdminTranslateRequest { locale: string; includeStale?: boolean; limit?: number }
  export interface AdminTranslateResponse { ok: true; translated: number; skipped: number }
  export interface AdminExtractRequest { apply?: boolean; prune?: boolean }
  export interface AdminExtractResponse {
    ok: true;
    sourceAvailable: boolean;
    scannedFiles: number;
    serverFiles: number;
    calls: number;
    strings: number;
    characters: number;
    added: string[];
    changed: string[];
    removed: string[];
    collisions: Array<{ key: string; variants: Array<{ file: string; line: number; english: string }> }>;
    problems: Array<{ file: string; line: number; reason: string; excerpt: string }>;
    wrote: number;
    pruned: number;
    refused: string | null;
  }
  export interface AdminContentHealthQuery { probe?: string }
  export interface AdminContentHealth {
    tableReady: boolean;
    rows: number;
    byLocale: Array<{ locale: string; rows: number }>;
    byKind: Array<{ kind: string; rows: number }>;
    configured: boolean;
    probe: { ok: boolean; message: string } | null;
    error: string | null;
  }

}

// ════════════════════════════════════════════════════════════
// Admin: Content & Catalog Management
// ════════════════════════════════════════════════════════════

/** Admin: Content & Catalog Management. Use as AdminContent.TypeName — shared enums above are visible inside. */
export namespace AdminContent {
  // Admin: Content & Catalog Management — request/response types.
  // All dates are ISO 8601 strings. All endpoints require the admin cookie.

  export interface AdminContentError { error: string }
  export interface AdminContentOk { ok: true }

  /* ── Articles ─────────────────────────────────────────── */
  export type AdminArticleStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
  export interface AdminArticleCategoryRef { id: string; name: string; slug: string }
  export interface AdminArticleListQuery { q?: string; status?: AdminArticleStatus | "ALL"; categoryId?: string; page?: number; perPage?: number }
  export interface AdminArticleListItem {
    id: string; slug: string; title: string; excerpt: string | null; coverUrl: string | null;
    status: AdminArticleStatus; isFeatured: boolean; publishedAt: string | null; readMinutes: number;
    viewCount: number; likeCount: number; commentCount: number; authorName: string;
    category: AdminArticleCategoryRef | null; createdAt: string; updatedAt: string;
  }
  export interface AdminArticleListResponse { articles: AdminArticleListItem[]; total: number; page: number; perPage: number; pageCount: number }
  export interface AdminCreateArticleRequest {
    title: string; body: string; excerpt?: string | null; coverUrl?: string | null; coverAlt?: string | null;
    videoUrl?: string | null; categoryId?: string | null; status?: AdminArticleStatus; isFeatured?: boolean;
    /** Gallery (max 10). On PATCH an array replaces the set; null clears it; omit to leave it. */
    photos?: Array<{ url: string; alt?: string | null }> | null;
  }
  export type AdminUpdateArticleRequest = Partial<AdminCreateArticleRequest>;
  export interface AdminCreateArticleResponse { ok: true; id: string; slug: string }
  export interface AdminGalleryImage { url: string; alt: string | null }
  export interface AdminArticle {
    id: string; slug: string; title: string; excerpt: string | null; body: string;
    coverUrl: string | null; coverAlt: string | null; photos: AdminGalleryImage[] | null; videoUrl: string | null;
    categoryId: string | null; status: AdminArticleStatus; isFeatured: boolean; featuredAt: string | null;
    publishedAt: string | null; readMinutes: number; authorAdminId: string | null; authorNameSnapshot: string;
    authorAvatarSnapshot: string | null; viewCount: number; likeCount: number; saveCount: number; commentCount: number;
    createdAt: string; updatedAt: string; category: AdminArticleCategoryRef | null;
  }
  export interface AdminArticleResponse { article: AdminArticle }

  export interface AdminArticleCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null;
    color: string | null; sortOrder: number; articleCount: number;
  }
  export interface AdminArticleCategoriesResponse { categories: AdminArticleCategory[] }
  export interface AdminArticleCategoryRequest { name: string; description?: string | null; emoji?: string | null; color?: string | null; sortOrder?: number }
  export type AdminUpdateArticleCategoryRequest = Partial<AdminArticleCategoryRequest>;
  export interface AdminCreatedIdResponse { ok: true; id: string }

  /* ── Campaigns ────────────────────────────────────────── */
  export type AdminCampaignStatus = "PENDING" | "DRAFT" | "PUBLISHED" | "REJECTED" | "ARCHIVED";
  /** `status=UNCATEGORISED` (or `uncategorised=1`) lists only campaigns with no category. Unknown statuses fall back to ALL. */
  export interface AdminCampaignListQuery { status?: AdminCampaignStatus | "ALL" | "UNCATEGORISED"; uncategorised?: "1" | "true" }
  export interface AdminCampaignListItem {
    id: string; slug: string; title: string; summary: string | null; coverUrl: string | null; emoji: string | null;
    status: AdminCampaignStatus; startsAt: string | null; endsAt: string | null; supporterCount: number;
    updatedAt: string; createdAt: string; reviewNote: string | null; submittedByUserId: string | null;
    submitterNameSnapshot: string | null;
    category: { id: string; name: string; slug: string; emoji: string | null } | null;
    _count: { articles: number; events: number };
  }
  export interface AdminCampaignListResponse { campaigns: AdminCampaignListItem[] }
  export interface AdminCampaignWriteRequest {
    title: string; categoryId?: string | null; summary?: string | null; body?: string | null; coverUrl?: string | null;
    photos?: Array<{ url: string; alt?: string | null }> | null; emoji?: string | null; callToAction?: string | null;
    ctaUrl?: string | null; status?: AdminCampaignStatus; startsAt?: string | null; endsAt?: string | null;
    countryId?: string | null; chatRoomId?: string | null; petitionId?: string | null;
  }
  export type AdminCampaignUpdateRequest = Partial<AdminCampaignWriteRequest>;
  export interface AdminCampaignSaveResponse { ok: true; id: string; slug: string }
  export interface AdminCampaignDetail {
    id: string; slug: string; title: string; summary: string | null; body: string | null; coverUrl: string | null;
    photos: AdminGalleryImage[] | null; emoji: string | null; callToAction: string | null; ctaUrl: string | null;
    status: AdminCampaignStatus; publishedAt: string | null; startsAt: string | null; endsAt: string | null;
    countryId: string | null; categoryId: string | null; submittedByUserId: string | null;
    submitterNameSnapshot: string | null; submitterAvatarSnapshot: string | null; reviewNote: string | null;
    reviewedAt: string | null; reviewedByAdminId: string | null; chatRoomId: string | null; petitionId: string | null;
    supporterCount: number; createdByAdminId: string | null; createdAt: string; updatedAt: string;
    articles: Array<{ sortOrder: number; article: { id: string; title: string; slug: string; status: AdminArticleStatus; coverUrl: string | null } }>;
    events: Array<{ sortOrder: number; event: { id: string; title: string; slug: string; status: AdminEventStatus; startsAt: string; coverUrl: string | null } }>;
    room: { id: string; name: string; slug: string } | null;
  }
  export interface AdminCampaignDetailResponse { campaign: AdminCampaignDetail }
  export interface AdminCampaignReviewRequest { action: "approve" | "reject"; reason?: string; categoryId?: string | null }
  export interface AdminCampaignReviewResponse { ok: true; status: "PUBLISHED" | "REJECTED" }
  export type AdminCampaignAttachmentRequest =
    | { action: "attach" | "detach"; kind: "articles" | "events"; targetId: string }
    | { action: "reorder"; kind: "articles" | "events"; ids: string[] };
  export interface AdminAttachablesQuery { q?: string }
  export interface AdminAttachablesResponse {
    articles: Array<{ id: string; title: string; slug: string; status: AdminArticleStatus; coverUrl: string | null }>;
    events: Array<{ id: string; title: string; slug: string; status: AdminEventStatus; startsAt: string; coverUrl: string | null }>;
    rooms: Array<{ id: string; name: string; slug: string }>;
  }

  /* ── Events ───────────────────────────────────────────── */
  export type AdminEventStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  export interface AdminEventListQuery { status?: AdminEventStatus | "ALL"; q?: string; page?: number; perPage?: number }
  export interface AdminEventCategoryRef { id: string; name: string; slug: string; emoji: string | null; color: string | null }
  export interface AdminEventListItem {
    id: string; slug: string; title: string; summary: string | null; coverUrl: string | null; startsAt: string;
    endsAt: string | null; timezone: string; isOnline: boolean; venueName: string | null; city: string | null;
    countryId: string | null; capacity: number | null; rsvpCount: number; status: AdminEventStatus;
    hostNameSnapshot: string; hostAvatarSnapshot: string | null; category: AdminEventCategoryRef | null;
    rejectionReason: string | null; chatRoomId: string | null; createdAt: string;
  }
  export interface AdminEventListResponse { events: AdminEventListItem[]; total: number; pendingCount: number; page: number; perPage: number; pageCount: number }
  export interface AdminEventWriteRequest {
    title: string; description: string; summary?: string | null; coverUrl?: string | null; startsAt: string;
    endsAt?: string | null; timezone?: string | null; isOnline?: boolean; joinUrl?: string | null; venueName?: string | null;
    addressLine?: string | null; city?: string | null; countryId?: string | null; capacity?: number | null;
    photos?: Array<{ url: string; alt?: string }> | null; categoryId?: string | null;
  }
  export type AdminEventUpdateRequest = Partial<AdminEventWriteRequest>;
  export interface AdminEventCreateResponse { ok: true; id: string; slug: string }
  export interface AdminEvent {
    id: string; slug: string; title: string; summary: string | null; description: string; coverUrl: string | null;
    photos: Array<{ url: string; alt?: string }> | null; startsAt: string; endsAt: string | null; timezone: string;
    isOnline: boolean; joinUrl: string | null; venueName: string | null; addressLine: string | null; city: string | null;
    countryId: string | null; categoryId: string | null; capacity: number | null; status: AdminEventStatus;
    rejectionReason: string | null; reviewedAt: string | null; reviewedBy: string | null; hostUserId: string | null;
    hostNameSnapshot: string; hostAvatarSnapshot: string | null; createdByAdminId: string | null;
    chatRoomId: string | null; rsvpCount: number; createdAt: string; updatedAt: string;
  }
  export interface AdminEventResponse { event: AdminEvent }
  export interface AdminEventReviewRequest { action: "approve" | "reject" | "cancel"; reason?: string }
  export type AdminEventReviewResponse =
    | { ok: true; status: "APPROVED" | "REJECTED" }
    | { ok: true; cancelled: number };

  export interface AdminEventCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null; color: string | null;
    sortOrder: number; isActive: boolean; eventCount: number; upcomingCount: number;
  }
  export interface AdminEventCategoriesResponse { categories: AdminEventCategory[] }
  export interface AdminTaxonomyCategoryRequest {
    name: string; description?: string | null; emoji?: string | null; color?: string | null; sortOrder?: number; isActive?: boolean;
  }
  export type AdminTaxonomyCategoryUpdateRequest = Partial<AdminTaxonomyCategoryRequest>;

  /* ── Petitions ────────────────────────────────────────── */
  export type AdminPetitionStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";
  export interface AdminPetitionListQuery { status?: AdminPetitionStatus | "ALL"; q?: string }
  export interface AdminPetitionListItem {
    id: string; slug: string; title: string; target: string; status: AdminPetitionStatus; signatureCount: number;
    goal: number | null; creatorUserId: string | null; creatorNameSnapshot: string; createdAt: string; reviewedAt: string | null;
  }
  export interface AdminPetitionListResponse { petitions: AdminPetitionListItem[] }
  export interface AdminPetition {
    id: string; slug: string; title: string; summary: string | null; body: string; coverUrl: string | null;
    photos: AdminGalleryImage[] | null; video: { assetId: string; url: string; posterUrl: string | null; width: number | null; height: number | null; durationSec: number | null } | null;
    target: string; goal: number | null; countryId: string | null; categoryId: string | null; status: AdminPetitionStatus;
    rejectionReason: string | null; reviewedAt: string | null; reviewedBy: string | null; closesAt: string | null;
    creatorUserId: string | null; creatorNameSnapshot: string; creatorAvatarSnapshot: string | null;
    createdByAdminId: string | null; signatureCount: number; reactionCount: number; createdAt: string; updatedAt: string;
  }
  export interface AdminPetitionResponse { petition: AdminPetition }
  export interface AdminPetitionReviewRequest { action: "approve" | "reject" | "close"; reason?: string }
  export interface AdminPetitionReviewResponse { ok: true; status: "APPROVED" | "REJECTED" | "CLOSED" }

  /* ── Places ───────────────────────────────────────────── */
  export type AdminPlaceStatus = "PENDING" | "APPROVED" | "REJECTED" | "CLOSED";
  export type AdminPlaceType =
    | "RECOVERY_PROGRAM" | "CLINIC" | "COUNSELLING" | "CHURCH" | "FOOD_BANK" | "ANIMAL_SHELTER"
    | "SHELTER" | "COMMUNITY_CENTRE" | "DONATING_BUSINESS" | "ELDERLY_CARE" | "OTHER";
  export interface AdminPlaceHour { day: number; opens?: string; closes?: string; closed?: boolean }
  export interface AdminPlaceListQuery { status?: AdminPlaceStatus | "ALL"; type?: AdminPlaceType | "ALL"; q?: string; page?: number; perPage?: number }
  export interface AdminPlaceListItem {
    id: string; slug: string; name: string; type: AdminPlaceType; status: AdminPlaceStatus; city: string | null;
    addressLine: string | null; latitude: number | null; longitude: number | null; geocodeError: string | null;
    isDonor: boolean; coverUrl: string | null; saveCount: number; submitterSnapshot: string | null; updatedAt: string;
  }
  export interface AdminPlaceListResponse { items: AdminPlaceListItem[]; total: number; page: number; perPage: number; pageCount: number; pending: number }
  export interface AdminPlaceWriteRequest {
    name: string; type?: AdminPlaceType; summary?: string | null; about?: string | null; addressLine?: string | null;
    city?: string | null; postcode?: string | null; countryId?: string | null; stateId?: string | null;
    latitude?: number | null; longitude?: number | null; phone?: string | null; email?: string | null; website?: string | null;
    hours?: AdminPlaceHour[] | null; needs?: string | null; coverUrl?: string | null;
    photos?: Array<{ url: string; alt?: string | null }> | null; isDonor?: boolean; status?: AdminPlaceStatus;
  }
  export type AdminPlaceUpdateRequest = Partial<AdminPlaceWriteRequest>;
  export interface AdminPlaceSaveResponse { ok: true; id: string; slug: string; status: AdminPlaceStatus }
  export interface AdminPlace {
    id: string; slug: string; name: string; type: AdminPlaceType; summary: string | null; about: string | null;
    addressLine: string | null; city: string | null; postcode: string | null; countryId: string | null; stateId: string | null;
    latitude: number | null; longitude: number | null; geocodedAt: string | null; geocodeError: string | null;
    phone: string | null; email: string | null; website: string | null; hours: AdminPlaceHour[] | null; needs: string | null;
    coverUrl: string | null; photos: AdminGalleryImage[] | null; isDonor: boolean; status: AdminPlaceStatus;
    reviewNote: string | null; reviewedAt: string | null; reviewedByAdminId: string | null; submittedByUserId: string | null;
    submitterSnapshot: string | null; chatRoomId: string | null; saveCount: number; viewCount: number; createdAt: string; updatedAt: string;
  }
  export interface AdminPlaceResponse { place: AdminPlace }
  export interface AdminPlaceGeocodeResponse {
    ok: boolean; latitude: number | null; longitude: number | null; geocodedAt: string | null; geocodeError: string | null;
  }
  export interface AdminPlaceReviewRequest { action: "approve" | "reject"; note?: string }
  export interface AdminPlaceReviewResponse { status: "APPROVED" | "REJECTED" }
  export type AdminPlaceReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
  export type AdminPlaceReportKind = "CLOSED_DOWN" | "MOVED" | "WRONG_DETAILS" | "DUPLICATE" | "NOT_APPROPRIATE" | "OTHER";
  export interface AdminPlaceReportsQuery { status?: AdminPlaceReportStatus | "ALL" }
  export interface AdminPlaceReport {
    id: string; kind: AdminPlaceReportKind; notes: string | null; status: AdminPlaceReportStatus; reporterSnapshot: string | null;
    createdAt: string; resolvedAt: string | null; resolution: string | null;
    place: { id: string; slug: string; name: string; city: string | null; status: AdminPlaceStatus };
  }
  export interface AdminPlaceReportsResponse { reports: AdminPlaceReport[]; open: number }
  export interface AdminPlaceReportActionRequest { action: "resolve" | "dismiss"; resolution?: string }
  export interface AdminPlaceReportActionResponse { status: "RESOLVED" | "DISMISSED" }

  /* ── Geography ────────────────────────────────────────── */
  export interface AdminGeographyStats {
    regions: { total: number; active: number }; subRegions: { total: number; active: number };
    countries: { total: number; active: number }; states: { total: number; active: number };
  }
  export type AdminGeographyOptionsLevel = "regions" | "sub-regions" | "countries";
  export interface AdminGeographyOptionsQuery { level: AdminGeographyOptionsLevel; regionId?: string }
  export type AdminGeographyOptionsResponse =
    | { items: Array<{ id: string; name: string; slug: string }> }
    | { items: Array<{ id: string; name: string; regionId: string; regionName: string }> }
    | { items: Array<{ id: string; name: string; code: string }> };
  export type AdminGeoActiveFilter = "all" | "active" | "inactive";
  export interface AdminRegion {
    id: string; slug: string; name: string; code: string; sortOrder: number; isActive: boolean;
    subRegionCount: number; countryCount: number; createdAt: string; updatedAt: string;
  }
  export interface AdminRegionsResponse { items: AdminRegion[] }
  export interface AdminRegionRequest { name: string; code: string; slug?: string; sortOrder?: number; isActive?: boolean }
  export type AdminRegionUpdateRequest = Partial<AdminRegionRequest>;
  export interface AdminSubRegion {
    id: string; slug: string; name: string; code: string; regionId: string; regionName: string; regionSlug: string;
    sortOrder: number; isActive: boolean; countryCount: number; createdAt: string; updatedAt: string;
  }
  export interface AdminSubRegionsQuery { q?: string; regionId?: string }
  export interface AdminSubRegionsResponse { items: AdminSubRegion[] }
  export interface AdminSubRegionRequest { regionId: string; name: string; code: string; slug?: string; sortOrder?: number; isActive?: boolean }
  export type AdminSubRegionUpdateRequest = Partial<AdminSubRegionRequest>;
  export interface AdminCountry {
    id: string; slug: string; name: string; code: string; code3: string | null; numericCode: string | null;
    flagUrl: string | null; emojiFlag: string | null; phoneCode: string | null; currency: string | null; language: string | null;
    subRegionId: string; subRegionName: string; subRegionSlug: string; regionId: string; regionName: string; regionSlug: string;
    sortOrder: number; isActive: boolean; stateCount: number; createdAt: string; updatedAt: string;
  }
  export interface AdminCountriesQuery { q?: string; regionId?: string; subRegionId?: string; status?: AdminGeoActiveFilter; page?: number; perPage?: number }
  export interface AdminCountriesResponse { items: AdminCountry[]; total: number; page: number; perPage: number; totalPages: number }
  export interface AdminCountryResponse { item: AdminCountry }
  export interface AdminCountryRequest {
    subRegionId: string; name: string; code: string; slug?: string; code3?: string; numericCode?: string; flagUrl?: string;
    emojiFlag?: string; phoneCode?: string; currency?: string; language?: string; sortOrder?: number; isActive?: boolean;
  }
  export type AdminCountryUpdateRequest = Partial<AdminCountryRequest>;
  export interface AdminState {
    id: string; slug: string; name: string; code: string; capital: string | null; countryId: string; countryName: string;
    countryCode: string; countrySlug: string; sortOrder: number; isActive: boolean; createdAt: string; updatedAt: string;
  }
  export interface AdminStatesQuery { q?: string; countryId?: string; status?: AdminGeoActiveFilter }
  export interface AdminStatesResponse { items: AdminState[]; countryId: string | null }
  export interface AdminStateRequest { countryId?: string; name: string; code: string; slug?: string; capital?: string; sortOrder?: number; isActive?: boolean }
  export type AdminStateUpdateRequest = Partial<AdminStateRequest>;

  /* ── Gratitude ────────────────────────────────────────── */
  export type AdminGratitudeStatus = "PENDING" | "APPROVED" | "REJECTED";
  export interface AdminGratitudeQuery { status?: AdminGratitudeStatus | "ALL"; cursor?: string }
  export interface AdminGratitudeItem {
    id: string; authorId: string; authorName: string; authorAvatar: string | null; isAnonymous: boolean; body: string;
    imageUrl: string | null;
    video: { assetId: string; url: string; posterUrl: string | null; width: number | null; height: number | null; durationSec: number | null } | null;
    status: AdminGratitudeStatus; rejectionReason: string | null; heartCount: number; createdAt: string; reviewedAt: string | null;
  }
  export interface AdminGratitudeListResponse { items: AdminGratitudeItem[]; nextCursor: string | null; pendingCount: number }
  export interface AdminGratitudeModerateRequest { action: "approve" | "reject"; reason?: string }
  export interface AdminGratitudeModerateResponse { item: AdminGratitudeItem }
  export interface AdminGratitudeCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null; sortOrder: number; isActive: boolean; count: number;
  }
  export interface AdminGratitudeCategoriesResponse { categories: AdminGratitudeCategory[] }
  export interface AdminGratitudeCategoryRequest { name: string; description?: string | null; emoji?: string | null; sortOrder?: number }
  export interface AdminGratitudeCategoryUpdateRequest { name?: string; description?: string | null; emoji?: string | null; sortOrder?: number; isActive?: boolean }
  export interface AdminGratitudeCategoryCreateResponse { ok: true; id: string; slug: string }
  export interface AdminGratitudeCategoryDeleteResponse { ok: true; orphaned: number }

  /* ── Town Heroes ──────────────────────────────────────── */
  export type AdminTownHeroStatus = "PENDING" | "APPROVED" | "REJECTED";
  /** `page` 1-based (default 1); `perPage` 1–100 (default 50). */
  export interface AdminTownHeroQuery { status?: AdminTownHeroStatus | "ALL"; q?: string; page?: number; perPage?: number }
  export interface AdminTownHero {
    id: string; slug: string; heroName: string; town: string | null; countryId: string | null; photoUrl: string | null;
    photoAlt: string; summary: string | null;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null };
    body: string; nominatorName: string | null; nominatorRealName: string | null; nominatedByUserId: string | null;
    isAnonymous: boolean; status: AdminTownHeroStatus; rejectionReason: string | null; heartCount: number;
    isFeatured: boolean; approvedAt: string | null; reviewedAt: string | null; createdAt: string;
  }
  export interface AdminTownHeroListResponse { heroes: AdminTownHero[]; pendingCount: number; total: number; page: number; perPage: number; pageCount: number }
  /** GET /api/admin/town-heroes/[id] */
  export interface AdminTownHeroResponse { hero: AdminTownHero }
  export interface AdminTownHeroReviewRequest { action: "approve" | "reject"; reason?: string }
  export interface AdminTownHeroReviewResponse { status: "APPROVED" | "REJECTED" }
  export interface AdminTownHeroUpdateRequest {
    heroName?: string; town?: string; countryId?: string; photoUrl?: string; photoAlt?: string; summary?: string; body?: string; isFeatured?: boolean;
    /** Re-file under another TownHeroCategory (must exist → else 400). Blank is ignored — a hero can't be un-filed. */
    categoryId?: string;
  }
  export interface AdminTownHeroCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null; color: string | null;
    sortOrder: number; isActive: boolean; heroCount: number; publicCount: number;
  }
  export interface AdminTownHeroCategoriesResponse { categories: AdminTownHeroCategory[] }
  export interface AdminTownHeroCategoryRequest { name: string; description?: string; emoji?: string; color?: string; sortOrder?: number }
  export interface AdminTownHeroCategoryUpdateRequest { name?: string; description?: string; emoji?: string; color?: string; sortOrder?: number; isActive?: boolean }
  export interface AdminTownHeroCategoryCreateResponse { id: string }

  /* ── Library ──────────────────────────────────────────── */
  export interface AdminLibraryThemeListItem {
    id: string; slug: string; name: string; tagline: string | null; coverUrl: string | null; emoji: string | null;
    isActive: boolean; sortOrder: number; followerCount: number; clipCount: number; updatedAt: string;
  }
  export interface AdminLibraryThemesResponse { themes: AdminLibraryThemeListItem[] }
  export interface AdminLibraryTheme {
    id: string; slug: string; name: string; tagline: string | null; about: string | null; coverUrl: string | null;
    emoji: string | null; isActive: boolean; sortOrder: number; followerCount: number; clipCount: number; createdAt: string; updatedAt: string;
  }
  export type AdminClipKind = "EMBED" | "UPLOAD";
  export interface AdminClip {
    id: string; title: string; caption: string | null; kind: AdminClipKind; embedUrl: string | null; videoUrl: string | null;
    posterUrl: string | null; width: number | null; height: number | null; durationSec: number | null; isPublished: boolean;
    sortOrder: number; likeCount: number; saveCount: number; viewCount: number; commentCount: number; createdAt: string;
  }
  export interface AdminLibraryThemeResponse { theme: AdminLibraryTheme; clips: AdminClip[] }
  export interface AdminLibraryThemeRequest {
    name: string; tagline?: string | null; about?: string | null; coverUrl?: string | null; emoji?: string | null; isActive?: boolean; sortOrder?: number | null;
  }
  export type AdminLibraryThemeUpdateRequest = Partial<AdminLibraryThemeRequest>;
  export interface AdminLibraryThemeSaveResponse { ok: true; id: string; slug: string }
  export interface AdminClipRequest {
    themeId: string; title: string; caption?: string | null; kind: AdminClipKind; embedUrl?: string | null;
    videoAssetId?: string | null; isPublished?: boolean; sortOrder?: number | null;
  }
  export type AdminClipUpdateRequest = Partial<Omit<AdminClipRequest, "themeId">>;
  export interface AdminClipCreateResponse { ok: true; id: string }
  export interface AdminClipUpdateResponse { ok: true; id: string; themeId: string }
  export interface AdminLibraryReorderRequest { themeId?: string; ids: string[] }
  export type AdminClipCommentStatus = "PUBLISHED" | "REMOVED";
  export interface AdminClipComment {
    id: string; parentId: string | null; authorId: string | null; authorName: string; body: string; isAnonymous: boolean;
    status: AdminClipCommentStatus; removedReason: string | null; likeCount: number; createdAt: string;
  }
  export interface AdminClipCommentsResponse { comments: AdminClipComment[] }
  export interface AdminClipCommentActionRequest { action: "remove" | "restore"; reason?: string }
  export interface AdminClipCommentActionResponse { ok: true; status: AdminClipCommentStatus; commentCount: number }

  /* ── Live categories ──────────────────────────────────── */
  export interface AdminLiveCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null; color: string | null;
    sortOrder: number; isActive: boolean; streamCount: number; liveCount: number;
    /** Cavalry section, or null for an ordinary category. */
    section: MessagingLive.CavalrySection | null;
    broadcastRule: MessagingLive.LiveBroadcastRule;
    /** Up to 1000 characters. */
    safetyNotice: string | null;
    donationsVerifiedOnly: boolean;
    /** New broadcasts start with the content warning ticked. */
    sensitiveDefault: boolean;
  }
  export interface AdminLiveCategoriesResponse { categories: AdminLiveCategory[] }
  /** POST /api/admin/live-categories (name required) and PATCH /api/admin/live-categories/:id. Omitted = unchanged; null clears. */
  export interface AdminLiveCategoryInput {
    name?: string; description?: string | null; emoji?: string | null; color?: string | null;
    sortOrder?: number; isActive?: boolean;
    section?: MessagingLive.CavalrySection | null;
    broadcastRule?: MessagingLive.LiveBroadcastRule;
    safetyNotice?: string | null;
    donationsVerifiedOnly?: boolean;
    sensitiveDefault?: boolean;
  }

  /* ── Daily reflections ────────────────────────────────── */
  export interface AdminDailyQuote { id: string; body: string; attribution: string | null; displayDate: string; isActive: boolean; createdAt: string; updatedAt: string }
  export interface AdminDailyQuestion { id: string; body: string; displayDate: string; isActive: boolean; createdAt: string; updatedAt: string; _count: { reflections: number } }
  export interface AdminDailyReflectionsResponse { quotes: AdminDailyQuote[]; questions: AdminDailyQuestion[] }
  export interface AdminDailyReflectionCreateRequest { kind: "quote" | "question"; body: string; displayDate: string; attribution?: string; isActive?: boolean }
  export interface AdminDailyReflectionUpdateRequest extends AdminDailyReflectionCreateRequest { id: string }
  export interface AdminDailyReflectionDeleteRequest { kind: "quote" | "question"; id: string }
  export interface AdminDailyReflectionItemResponse { item: AdminDailyQuote | Omit<AdminDailyQuestion, "_count"> }

  /* ── Campaign & petition categories (admin) ───────────── */
  // GET/POST /api/admin/campaign-categories, PATCH/DELETE /api/admin/campaign-categories/[id]
  // GET/POST /api/admin/petition-categories, PATCH/DELETE /api/admin/petition-categories/[id]
  export interface AdminCauseCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null; color: string | null;
    sortOrder: number; isActive: boolean; itemCount: number;
  }
  export interface AdminCauseCategoriesResponse { categories: AdminCauseCategory[] }
  export type AdminCauseCategoryRequest = AdminTaxonomyCategoryRequest;
  export type AdminCauseCategoryUpdateRequest = AdminTaxonomyCategoryUpdateRequest;

  /* ── Article comment moderation ───────────────────────── */
  // GET /api/admin/articles/[id]/comments, POST /api/admin/article-comments/[id]
  export type AdminArticleCommentStatus = "PUBLISHED" | "REMOVED";
  export interface AdminArticleComment {
    id: string; parentId: string | null; authorId: string; authorName: string; authorAvatar: string | null;
    body: string; isAnonymous: boolean; status: AdminArticleCommentStatus; removedReason: string | null;
    likeCount: number; createdAt: string;
  }
  export interface AdminArticleCommentsResponse { comments: AdminArticleComment[] }
  export interface AdminArticleCommentActionRequest { action: "remove" | "restore"; reason?: string }
  export interface AdminArticleCommentActionResponse { ok: true; status: AdminArticleCommentStatus; commentCount: number }

  /* ── Groups (admin) ───────────────────────────────────── */
  // community.groups. Server: src/lib/groups-admin.ts.
  // GET /api/admin/groups?status=&q=, GET /api/admin/groups/[id],
  // POST /api/admin/groups/[id]/review, GET /api/admin/groups/count
  // GET/POST /api/admin/group-categories, PATCH/DELETE /api/admin/group-categories/[id]
  export type AdminGroupStatus = "PENDING" | "APPROVED" | "REJECTED" | "REMOVED";
  /** Unknown values fall back to PENDING. */
  export type AdminGroupFilter = AdminGroupStatus | "ALL";
  /** approve: PENDING / REJECTED → APPROVED; reject: PENDING → REJECTED; remove: APPROVED → REMOVED; restore: REMOVED → APPROVED. */
  export type AdminGroupDecision = "approve" | "reject" | "remove" | "restore";
  export interface AdminGroupListQuery { status?: AdminGroupFilter; q?: string }
  export interface AdminGroupRow {
    id: string; slug: string; name: string; tagline: string | null; coverUrl: string | null;
    status: AdminGroupStatus; memberCount: number;
    creatorUserId: string | null; creatorNameSnapshot: string;
    /** The reason given on reject or remove (the creator reads it). */
    rejectionReason: string | null;
    reviewedAt: string | null; createdAt: string;
    category: { id: string; name: string; emoji: string | null; color: string | null } | null;
  }
  /** At most 200 rows: PENDING oldest first, the rest newest first. `counts` covers every status, ignoring `q`. */
  export interface AdminGroupListResponse { groups: AdminGroupRow[]; counts: Partial<Record<AdminGroupStatus, number>> }
  export interface AdminGroupDetail {
    /** The same row the queue shows, so a group opened on its own has its name, status and creator. */
    row: AdminGroupRow;
    about: string; coverUrl: string | null;
    country: { name: string; emojiFlag: string | null } | null;
    petitions: number;
    /** Petitions the group's vote backed. */
    backedPetitions: number;
    missions: number;
    /** Members removed by the group's owner or moderators. */
    removedMembers: number;
    otherGroupsByCreator: number;
    /** The admin who last decided on it. */
    reviewedBy: string | null;
    /** The owner and moderators. */
    team: Array<{ role: "OWNER" | "MODERATOR"; id: string; name: string }>;
  }
  export interface AdminGroupDetailResponse { group: AdminGroupDetail }
  /** reject and remove need a reason of 10+ characters. `categoryId` (approve only) refiles it in an active category. 409: someone else decided first. */
  export interface AdminGroupReviewRequest { action: AdminGroupDecision; reason?: string; categoryId?: string | null }
  export interface AdminGroupReviewResponse { ok: true; status: AdminGroupStatus }
  export interface AdminGroupCountResponse { openCount: number }
  export interface AdminGroupCategory {
    id: string; name: string; slug: string; description: string | null; emoji: string | null; color: string | null;
    sortOrder: number; isActive: boolean;
    /** Live (APPROVED) groups in it. */
    liveGroups: number;
    /** Every group filed under it, any status. Delete is refused while this is above 0. */
    totalGroups: number;
  }
  export interface AdminGroupCategoriesResponse { categories: AdminGroupCategory[] }
  /** POST (name required) and PATCH. Omitted = unchanged; null clears. Name ≤80, description ≤300, colour a hex code. */
  export interface AdminGroupCategoryInput { name?: string; description?: string | null; emoji?: string | null; color?: string | null; sortOrder?: number; isActive?: boolean }

}

/* ════════════════════════════════════════════════════════════════════
 * Verification — first responders, teachers, rescue organisations.
 * Docs: docs/features/verification.md. Server: src/lib/verifications.ts,
 * src/lib/verification-kinds.ts (fields and required documents).
 * ════════════════════════════════════════════════════════════════════ */
export namespace Verification {
  export type Kind = "RESPONDER" | "TEACHER" | "ORGANIZATION";
  /** URL segment for a kind: /api/user/verifications/responder */
  export type KindSlug = "responder" | "teacher" | "organization";
  export type Status = "DRAFT" | "SUBMITTED" | "NEEDS_INFO" | "APPROVED" | "REJECTED" | "SUSPENDED";
  export type DocType = "ID" | "QUALIFICATION" | "EXPERIENCE" | "BACKGROUND_CHECK" | "ORGANIZATION_PROOF" | "AFFILIATION_PROOF" | "OTHER";
  export type EventType =
    | "SUBMITTED" | "WITHDRAWN" | "INFO_REQUESTED" | "APPROVED" | "REJECTED" | "SUSPENDED" | "REINSTATED"
    | "UPDATE_SUBMITTED" | "UPDATE_APPROVED" | "UPDATE_REJECTED" | "NOTE";
  /** APPROVE_UPDATE / REJECT_UPDATE: an approved member's update (they stay verified). */
  export type Decision = "APPROVE" | "REJECT" | "REQUEST_INFO" | "SUSPEND" | "REINSTATE" | "APPROVE_UPDATE" | "REJECT_UPDATE";

  /** Option values for the kinds' own questions (labels are translated in each app). */
  export type ResponderTraining =
    | "PARAMEDIC" | "EMT" | "FIREFIGHTER" | "NURSE" | "DOCTOR" | "MILITARY" | "VETERAN" | "POLICE"
    | "SEARCH_AND_RESCUE" | "FIRST_AID" | "ANIMAL_RESCUE" | "DISASTER_RELIEF" | "OTHER";
  export type ResponderAvailability = "ON_CALL" | "WEEKENDS" | "OCCASIONAL";
  export type OrganizationType =
    | "CHARITY" | "ANIMAL_RESCUE" | "ANIMAL_SHELTER" | "FOOD_BANK" | "HOMELESS_SUPPORT" | "COMMUNITY_GROUP" | "RELIGIOUS" | "OTHER";

  /** `details` by kind. Every field is optional in a draft; `missing` lists the required ones still empty. */
  export interface ResponderDetails {
    training?: ResponderTraining[];       // required
    yearsExperience?: number;             // required, 0..70
    organization?: string;                // ≤160
    skills?: string;                      // ≤1500
    availability?: ResponderAvailability; // required
  }
  export interface TeacherDetails {
    subjects?: string;                    // required, ≤300
    teachingLanguages?: string;           // required, ≤200
    qualifications?: string;              // required, ≤2000
    yearsExperience?: number;             // required, 0..70
    /** true → a BACKGROUND_CHECK document is also required. */
    worksWithChildren?: boolean;
    introVideoUrl?: string;               // https://…, ≤500
  }
  export interface OrganizationDetails {
    orgName?: string;                     // required, ≤160
    orgType?: OrganizationType;           // required
    registrationNumber?: string;          // ≤80
    website?: string;                     // https://…, ≤300
    contactRole?: string;                 // required, ≤120: the applicant's role there
  }
  export type Details = ResponderDetails & TeacherDetails & OrganizationDetails;

  export interface Limits {
    maxMB: number;                        // 10
    mimeTypes: string[];                  // application/pdf, image/jpeg, image/png, image/webp
    maxDocuments: number;                 // 15
    /** false → the server has no key to encrypt documents; uploads will fail. */
    storageReady: boolean;
  }

  export interface Document {
    id: string; type: DocType; label: string | null; originalName: string; mime: string; bytes: number; createdAt: string;
    /** Added to an approved application with an update not yet approved. */
    pending: boolean;
  }
  export interface Event {
    id: string; type: EventType;
    /** MEMBER = the applicant; TEAM = an admin. Members never see admin names or NOTE events. */
    by: "MEMBER" | "TEAM";
    adminName: string | null;
    message: string | null;
    createdAt: string;
  }
  export interface Application {
    /** null (and status null) before they have saved anything. */
    id: string | null;
    kind: Kind;
    status: Status | null;
    legalName: string;
    /** YYYY-MM-DD. Required for RESPONDER and TEACHER (must be 18+); not asked of ORGANIZATION. */
    dateOfBirth: string | null;
    countryId: string | null;
    countryName: string | null;
    /** At least 20 characters to submit; ≤3000. */
    about: string;
    details: Details;
    submittedAt: string | null;
    decidedAt: string | null;
    /** The team's last message: why it was rejected / suspended, or what more is needed. */
    decisionNote: string | null;
    createdAt: string | null;
    updatedAt: string | null;
    documents: Document[];
    events: Event[];
    /** Document types needed to submit (TEACHER adds BACKGROUND_CHECK when worksWithChildren). */
    requiredDocuments: DocType[];
    /** What still blocks submitting: "legalName", "dateOfBirth", "countryId", "about", a details key, or "doc:<DocType>". */
    missing: string[];
    canEdit: boolean;
    canSubmit: boolean;
    canWithdraw: boolean;
    /** Name, date of birth and country can't change once approved. */
    identityLocked: boolean;
    /**
     * An approved member's update (re-verification): they stay verified while it is reviewed.
     * Members get `about`/`details` above with the update applied; admins get the approved
     * ones above and the proposed ones here. submittedAt null: not sent yet.
     */
    update: { submittedAt: string | null; about: string | null; details: Details | null } | null;
  }

  /* ── Member ──────────────────────────────────────────────── */
  /** GET /api/user/verifications */
  export interface Summary { kind: Kind; status: Status | null; updatedAt: string | null; decisionNote: string | null }
  export interface ListResponse { items: Summary[]; limits: Limits }
  /** GET /api/user/verifications/[kind] (also returned by PUT, submit, withdraw, documents). */
  export interface ItemResponse { item: Application; limits?: Limits }
  /** PUT /api/user/verifications/[kind]: any subset. */
  export interface SaveRequest {
    legalName?: string; dateOfBirth?: string | null; countryId?: string | null; about?: string | null;
    /** Replaces all the kind's answers: send the whole object. */
    details?: Details;
  }
  /** POST /api/user/verifications/[kind]/submit */
  export interface SubmitRequest { declaration: true }
  /**
   * POST /api/user/verifications/[kind]/documents: multipart with file, type (DocType), label?. 201 + ItemResponse.
   * DELETE /api/user/verifications/documents/[id]: ItemResponse.
   * POST /api/user/verifications/documents/[id]/link and POST /api/admin/verifications/documents/[id]/link:
   * open `url` (relative to the site) in a browser within 5 minutes. No cookie needed.
   */
  export interface DocumentLinkResponse { url: string; expiresAt: string }

  /* ── Admin ───────────────────────────────────────────────── */
  /** GET /api/admin/verifications?kind=&status=SUBMITTED|NEEDS_INFO|APPROVED|REJECTED|SUSPENDED|ALL&q=&page=&perPage= */
  export interface AdminListItem {
    id: string; kind: Kind; status: Status; legalName: string;
    /** The organisation's name for ORGANIZATION, else the legal name. */
    title: string;
    submittedAt: string | null; decidedAt: string | null; documentCount: number;
    user: { id: string; displayName: string; email: string; avatarUrl: string | null };
    /** An approved member's update waiting for review (listed under SUBMITTED). */
    isUpdate: boolean;
  }
  export interface AdminListResponse {
    items: AdminListItem[]; total: number; page: number; perPage: number; totalPages: number;
    /** Per status, in the kinds the admin may review (ignores q). */
    counts: Record<"SUBMITTED" | "NEEDS_INFO" | "APPROVED" | "REJECTED" | "SUSPENDED", number>;
    /** The kinds this admin's roles cover. */
    kinds: Kind[];
  }
  /** GET /api/admin/verifications/[id]; also returned by …/decision and …/notes. */
  export interface AdminDetailResponse {
    /** Events include NOTE (internal) and admin names. */
    item: Application;
    user: { id: string; displayName: string; email: string; avatarUrl: string | null; joinedAt: string; isActive: boolean; isBanned: boolean };
    otherApplications: { id: string; kind: Kind; status: Status }[];
    /** The decisions possible from the current status. */
    allowedActions: Decision[];
  }
  /** POST /api/admin/verifications/[id]/decision: message required for REJECT, REQUEST_INFO, SUSPEND (≥5 chars); the applicant reads it. */
  export interface AdminDecisionRequest { decision: Decision; message?: string }
  /** POST /api/admin/verifications/[id]/notes: internal, never shown to the applicant. */
  export interface AdminNoteRequest { note: string }
}

/**
 * Confession Wall — /api/user/confessions/*, /api/public/confession-categories,
 * /api/admin/confessions/*, /api/admin/confession-categories/*.
 * Rules: src/lib/confessions.ts (member), confessions-admin.ts (moderators),
 * confession-reports.ts (reports). Docs: docs/features/confessions.md.
 */
export namespace Confessions {
  export type Status = "PENDING" | "APPROVED" | "REJECTED" | "REMOVED";
  /** Why a confession is waiting: a banned word, or approval is switched on. */
  export type HeldReason = "WORDS" | "REVIEW";
  export type Sort = "new" | "top" | "discussed";
  export type ReportTarget = "CONFESSION" | "COMMENT";

  export interface Category {
    id: string;
    name: string;
    slug: string;
    emoji: string | null;
  }

  /** GET /api/public/confession-categories → { categories } */
  export interface CategoryTile extends Category {
    description: string | null;
    /** Live confessions in it. */
    count: number;
  }

  export interface Item {
    id: string;
    /** null when anonymous. */
    authorId: string | null;
    /** "Anonymous" when anonymous. */
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    /** People who reacted. */
    supportCount: number;
    commentCount: number;
    myReaction: Reaction | null;
    isOwn: boolean;
    imageUrl: string | null;
    video: PlatformAttachedVideo | null;
    status: Status;
    /** Your own, while PENDING. */
    heldReason: HeldReason | null;
    /** Your own, when REJECTED or REMOVED. */
    rejectionReason: string | null;
    category: Category | null;
    createdAt: string;
    editedAt: string | null;
    /** Your own, while PENDING or APPROVED. */
    canEdit: boolean;
  }

  /** GET /api/user/confessions?cursor=&category=<slug>&q=&sort=&mine=1 */
  export interface ListResponse {
    items: Item[];
    nextCursor: string | null;
    wall: {
      /** false when a moderator has blocked you from posting and commenting. */
      canPost: boolean;
      /** Every new confession waits for a moderator. */
      requireApproval: boolean;
    };
  }

  /** POST /api/user/confessions → 201 { item } */
  export interface CreateRequest {
    body: string;
    /** Default true. */
    isAnonymous?: boolean;
    /** Required when the wall has categories. */
    categoryId?: string | null;
    imageUrl?: string | null;
    /** A VideoAsset id from the upload flow. Photo or video, not both. */
    videoAssetId?: string | null;
  }

  /** PATCH /api/user/confessions/[id] → { item } */
  export interface UpdateRequest {
    body?: string;
    categoryId?: string | null;
  }

  /** GET /api/user/confessions/[id] / POST / PATCH → { item } */
  export interface ItemResponse {
    item: Item;
  }

  /** POST /api/user/confessions/[id]/react — { type? } */
  export interface ReactResponse {
    supportCount: number;
    myReaction: Reaction | null;
  }

  export interface Comment {
    id: string;
    parentId: string | null;
    authorId: string | null;
    authorName: string;
    authorAvatar: string | null;
    body: string;
    isAnonymous: boolean;
    likeCount: number;
    liked: boolean;
    myReaction: Reaction | null;
    isOwn: boolean;
    createdAt: string;
  }

  /** GET /api/user/confessions/[id]/comments */
  export interface CommentsResponse {
    comments: Comment[];
  }

  /** POST /api/user/confessions/[id]/comments → 201 */
  export interface AddCommentRequest {
    body: string;
    isAnonymous?: boolean;
    parentId?: string | null;
  }
  export interface AddCommentResponse {
    comment: Comment;
    commentCount: number;
  }

  /** POST /api/user/confessions/comments/[commentId]/react */
  export interface CommentReactResponse {
    liked: boolean;
    likeCount: number;
    myReaction: Reaction | null;
  }

  /** POST /api/user/confessions/[id]/report, /comments/[commentId]/report */
  export interface ReportRequest {
    reason: ReportReason;
    notes?: string;
  }
  export interface ReportResponse {
    ok: true;
    duplicate: boolean;
  }

  /* ── admin ── */

  export type AdminStatus = Status | "REPORTED" | "ALL";
  export type Decision = "approve" | "reject" | "remove" | "restore";

  export interface AdminItem {
    id: string;
    body: string;
    isAnonymous: boolean;
    /** null when anonymous — see reveal. */
    author: { id: string; name: string; avatar: string | null } | null;
    imageUrl: string | null;
    video: PlatformAttachedVideo | null;
    status: Status;
    heldReason: HeldReason | null;
    rejectionReason: string | null;
    supportCount: number;
    commentCount: number;
    /** Open reports on it or on its comments. */
    openReports: number;
    category: Category | null;
    createdAt: string;
    editedAt: string | null;
    reviewedAt: string | null;
  }

  /** GET /api/admin/confessions?status=&q=&category=&page=&perPage= */
  export interface AdminListResponse {
    items: AdminItem[];
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
    counts: Record<AdminStatus, number>;
  }

  export interface AdminComment {
    id: string;
    parentId: string | null;
    body: string;
    isAnonymous: boolean;
    author: { id: string; name: string } | null;
    likeCount: number;
    createdAt: string;
    removedAt: string | null;
    removedReason: string | null;
    openReports: number;
    /** Anonymous and reported: its author can be revealed. */
    canReveal: boolean;
  }

  export type ReportTargetState = "LIVE" | "WAITING" | "TAKEN_DOWN" | "DELETED";

  export interface Report {
    id: string;
    targetType: ReportTarget;
    targetId: string;
    confessionId: string;
    reason: ReportReason;
    notes: string | null;
    status: ReportStatus;
    reporterId: string | null;
    reporterName: string | null;
    /** The words when it was reported. */
    snapshot: string;
    isAnonymous: boolean;
    targetState: ReportTargetState;
    createdAt: string;
    resolvedAt: string | null;
    resolvedByName: string | null;
    resolution: string | null;
    /** The author's record on the wall (counts only, never who they are); null if unknown. */
    authorHistory: { removedConfessions: number; removedComments: number; upheldReports: number; blocked: boolean; suspended: boolean } | null;
  }

  /** POST /api/admin/confessions/suspend — needs "Suspend members" too. → { suspended, until } */
  export interface SuspendRequest {
    targetType: ReportTarget;
    targetId: string;
    /** 1–365 */
    days: number;
    reason: string;
  }

  export interface HistoryRow {
    id: string;
    action: AdminAction;
    adminName: string | null;
    reason: string | null;
    commentId: string | null;
    createdAt: string;
  }

  /** GET /api/admin/confessions/[id]; also returned by decision and comment actions. */
  export interface AdminDetailResponse {
    item: AdminItem;
    comments: AdminComment[];
    reports: Report[];
    history: HistoryRow[];
    authorBlocked: boolean;
    canReveal: boolean;
    allowedActions: Decision[];
  }

  /** POST /api/admin/confessions/[id]/decision — `remove` needs a reason. */
  export interface DecisionRequest {
    decision: Decision;
    reason?: string;
  }

  /** POST /api/admin/confessions/comments/[commentId] — `remove` needs a reason. */
  export interface CommentActionRequest {
    action: "remove" | "restore";
    reason?: string;
  }

  /** POST /api/admin/confessions/reveal — reported anonymous posts only; logged. */
  export interface RevealRequest {
    targetType: ReportTarget;
    targetId: string;
    /** At least 10 characters. */
    reason: string;
  }
  export interface RevealResponse {
    author: { id: string; displayName: string; email: string; isActive: boolean; banned: boolean; joinedAt: string };
  }

  /** POST /api/admin/confessions/block → { blocked } */
  export interface BlockRequest {
    targetType: ReportTarget;
    targetId: string;
    blocked: boolean;
    /** Needed to block. */
    reason?: string;
  }

  /** GET /api/admin/confessions/reports?status=&page=&perPage= */
  export interface ReportListResponse {
    items: Report[];
    total: number;
    page: number;
    perPage: number;
    totalPages: number;
    counts: Record<ReportStatus, number>;
  }

  /** POST /api/admin/confessions/reports/[id] */
  export interface CloseReportRequest {
    action: "resolve" | "dismiss";
    resolution?: string;
    /** Resolve only: also take the reported thing down. */
    takeDown?: boolean;
  }
  export interface CloseReportResponse {
    status: ReportStatus;
    takenDown: boolean;
    confessionId: string;
  }

  /** GET / PUT /api/admin/confessions/settings */
  export interface Settings {
    requireApproval: boolean;
  }

  /** GET /api/admin/confession-categories → { categories } */
  export interface AdminCategory extends Category {
    description: string | null;
    sortOrder: number;
    isActive: boolean;
    count: number;
  }
}

/* ═════════════════════════════════════════════════════════════════
 * Cavalry: Rescue and First Responders (docs/features/cavalry.md)
 * ═════════════════════════════════════════════════════════════════ */
export namespace Cavalry {
  export interface EmergencyNumbers {
    /** ISO2, or null when we don't know the viewer's country. */
    country: string | null;
    /** The number to show biggest. */
    general: string;
    police?: string;
    ambulance?: string;
    fire?: string;
    /** True when the country isn't in our table and 112 is a guess. */
    fallback: boolean;
    /** Second number to try when `fallback` ("911"). */
    alternate: string | null;
  }

  export interface Section {
    section: MessagingLive.CavalrySection;
    categories: MessagingLive.LiveCategory[];
    /** Public broadcasts on air in this section, busiest first (up to 12). */
    live: MessagingLive.LiveStreamCard[];
    /** Help requests (Rescue) or incidents (First Responders) still open, and the five most urgent. */
    requests: { open: number; recent: AidRequestCard[] };
  }

  export interface Organization {
    userId: string;
    name: string;
    orgType: Verification.OrganizationType | string | null;
    /** http(s) only. */
    website: string | null;
    avatarUrl: string | null;
    country: { name: string; code: string; emojiFlag: string | null } | null;
    verifiedAt: string | null;
  }

  export interface Room {
    slug: string;
    name: string;
    description: string | null;
    emoji: string | null;
    color: string | null;
    memberCount: number;
  }

  /** GET /api/user/cavalry[?country=XX]. Public; signed-in members get their own verification state. */
  export interface HubResponse {
    sections: Section[];
    emergency: EmergencyNumbers;
    organizations: Organization[];
    responderCount: number;
    /** CAVALRY-tier chat rooms. Joining needs a verified responder or organisation. */
    rooms: Room[];
    me: {
      signedIn: boolean;
      verified: Verification.Kind[];
      cavalryVerified: boolean;
    };
  }
  /** A verified first responder on the First Responders page. ID documents, legal names and skills are never included. */
  export interface Responder {
    userId: string;
    name: string;
    avatarUrl: string | null;
    /** Verification training values: PARAMEDIC, FIREFIGHTER, … */
    training: string[];
    yearsExperience: number | null;
    organization: string | null;
    /** What they said when applying: ON_CALL, WEEKENDS, OCCASIONAL. */
    availability: string | null;
    /** The "Available now" switch, while it lasts (12 hours from switching on). */
    availableUntil: string | null;
    country: { name: string; code: string; emojiFlag: string | null } | null;
  }

  /** The viewer's own responder profile: also their skills. */
  export interface ResponderSelf extends Responder {
    skills: string | null;
  }

  /** One live category on a section page and what's on in it now. */
  export interface LiveRow {
    category: MessagingLive.LiveCategory;
    /** The request kind whose tile this category belongs to; null for the section's main category. */
    kind: string | null;
    /** Live in it for this viewer; can be more than `streams`. */
    total: number;
    /** Up to 10, busiest first. "See all" opens the category on Live. */
    streams: MessagingLive.LiveStreamCard[];
  }

  /** GET /api/user/cavalry/section/rescue | /responders[?country=XX] */
  export interface SectionPageResponse {
    section: MessagingLive.CavalrySection;
    /** Categories (with canBroadcast), live streams, open count and the most urgent few. */
    view: Section;
    /** A row per live category with someone on air (the PDF's categories, and the section's main one), busiest first. */
    liveRows: LiveRow[];
    /** Per tile kind (e.g. ANIMAL, NATURAL_DISASTER): its live category's slug and how many are live in it. */
    liveByKind: Record<string, { slug: string; liveCount: number }>;
    emergency: EmergencyNumbers;
    /** Open requests or incidents per kind. */
    openByKind: Record<string, number>;
    /** Open ones in the viewer's country, most urgent first (empty without a country). */
    local: { country: { name: string; code: string } | null; items: AidRequestCard[] };
    /** Rescue: open requests still short of volunteers. */
    volunteering: AidRequestCard[];
    /** Completed (resolved) activities, kept apart from those closed without being resolved; the latest four. */
    completed: { stats: AidCompletedStats; recent: AidRequestCard[] };
    /** Rescue: verified organisations. */
    organizations: Organization[];
    /** First Responders: verified responders, available ones first. */
    responders: Responder[];
    responderCount: number;
    availableNow: number;
    me: {
      signedIn: boolean;
      verified: Verification.Kind[];
      cavalryVerified: boolean;
      canBroadcast: boolean;
      activity: { posted: number; helping: number; helped: number; updates: number } | null;
      responder: ResponderSelf | null;
    };
  }

  /** POST /api/user/cavalry/availability { available } (verified responders) */
  export interface AvailabilityResponse {
    availableUntil: string | null;
    hours: number;
  }


  /* ── Help requests (Rescue) and incident reports (First Responders) ── */

  export type RescueKind = "FOOD" | "SHELTER" | "CLOTHING" | "MEDICAL" | "ANIMAL" | "TRANSPORT" | "SUPPLIES" | "COMMUNITY" | "ELDERLY" | "OTHER";
  export type IncidentKind =
    | "NATURAL_DISASTER" | "ACCIDENT" | "FIRE" | "MEDICAL_EMERGENCY" | "ANIMAL_EMERGENCY" | "MISSING_PERSON" | "RESCUE_OPERATION" | "COMMUNITY_SAFETY" | "CRIME" | "CORRUPTION" | "PUBLIC_UPDATE" | "OTHER";
  export type AidUrgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  export type AidStatus = "PENDING" | "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED" | "REMOVED";
  export type AidVolunteerStatus = "OFFERED" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";
  export type AidReportReason = "MISLEADING" | "UNSAFE" | "PRIVACY" | "SPAM" | "OTHER";
  /** Why someone could post an update. */
  export type AidUpdateRole = "AUTHOR" | "VOLUNTEER" | "RESPONDER" | "ORGANIZATION" | "ADMIN";

  /** Limits (src/lib/aid-kinds.ts): title 5–160, description 20–5000, update 2–2000, volunteer message ≤500, volunteersNeeded 0–500, city ≤120, report notes ≤1000. */
  export interface AidCountry { id: string; name: string; code: string; emojiFlag: string | null }

  export interface AidRequestCard {
    id: string;
    section: MessagingLive.CavalrySection;
    kind: RescueKind | IncidentKind;
    title: string;
    /** First 280 characters, masked. */
    excerpt: string;
    urgency: AidUrgency;
    status: AidStatus;
    /** Only for the author: "WORDS" when held for a banned word. */
    heldReason: string | null;
    /** Null when the author's account is gone or suspended; use authorName. */
    author: { id: string; name: string; avatarUrl: string | null; verified: Verification.Kind[] } | null;
    authorName: string;
    country: AidCountry | null;
    city: string | null;
    /** Only set when the author confirmed consent. A local /uploads/ path. */
    photoUrl: string | null;
    /** 0 = not asking for volunteers (Rescue). For incidents, responders wanted. */
    volunteersNeeded: number;
    /** Accepted offers. */
    volunteerCount: number;
    updateCount: number;
    createdAt: string;
    updatedAt: string;
    isOwn: boolean;
    /** Content warning: may show injury, violence or death (ContentWarnings namespace). */
    sensitive: boolean;
    /** A moderator added the warning; the owner can't remove it. */
    sensitiveLocked: boolean;
    /** How to show it to this viewer (ContentWarnings.Gate). */
    contentGate: ContentWarnings.Gate;
    /** Only in a "near me" list (lat/lng sent): km from the viewer. The request's own spot is rounded to about 1 km. */
    distanceKm?: number;
  }

  /** Completed activities in a section (resolved = completed; closed without being resolved counted apart). Months are UTC. */
  export interface AidCompletedStats {
    completed: number;
    completedThisMonth: number;
    /** Different members whose offer was accepted on a request that was then resolved. */
    helpers: number;
    helpersThisMonth: number;
    closed: number;
  }

  export interface AidUpdate {
    id: string;
    authorId: string | null;
    authorName: string;
    authorRole: AidUpdateRole;
    /** Empty when the update only changed the status. */
    body: string;
    statusChange: AidStatus | null;
    createdAt: string;
    canDelete: boolean;
  }

  export interface AidVolunteer {
    id: string;
    userId: string;
    name: string;
    avatarUrl: string | null;
    verified: Verification.Kind[];
    status: AidVolunteerStatus;
    /** Only the author sees it. */
    message: string | null;
    createdAt: string;
  }

  export interface AidRequestDetail extends AidRequestCard {
    /** Unmasked for the author, masked for everyone else. */
    body: string;
    /** Rounded to about 1 km. */
    lat: number | null;
    lng: number | null;
    photoConsent: boolean;
    liveStream: { slug: string; title: string; status: MessagingLive.LiveStreamStatus } | null;
    /** An open Rescue request by a verified rescue organisation: others may donate towards it (PlacesMoney.DonationCheckoutRequest.aidRequestId) while payments are on. */
    acceptsDonations: boolean;
    resolvedAt: string | null;
    closedAt: string | null;
    /** For the request's country. Show it first, above everything else. */
    emergency: EmergencyNumbers;
    updates: AidUpdate[];
    /** The author sees every offer (not withdrawn) with messages; others see accepted ones only. */
    volunteers: AidVolunteer[];
    me: {
      volunteer: { id: string; status: AidVolunteerStatus } | null;
      /** Null when the viewer can offer to help; otherwise the sentence to show. */
      volunteerBlockedReason: string | null;
      canUpdate: boolean;
      canChangeStatus: boolean;
      canEdit: boolean;
      canReport: boolean;
      reported: boolean;
      /** The organisation that posted it: may read GET /[id]/donations. */
      canSeeGifts: boolean;
    };
  }

  /**
   * GET /api/user/cavalry/requests?section=&status=active|done|completed|closed|all&kind=&countryId=&urgency=&q=
   *     &sort=new|urgent&mine=1&volunteering=1&cursor=   (public)
   *     &lat=&lng=&km=   "near me": nearest first within km (default 100, max 2000); only requests with a location;
   *                      the position is used for this query only and never saved. Cards then carry distanceKm.
   * done = resolved or closed; completed = resolved only; closed = closed without being resolved.
   */
  export interface AidListResponse { items: AidRequestCard[]; nextCursor: string | null }

  /** GET /api/user/cavalry/requests/[id]/donations: gifts towards a request, for the organisation that posted it (404 for anyone else). */
  export interface AidGift {
    id: string;
    /** Given, less anything refunded. */
    amountCents: number;
    currency: string;
    status: "SUCCEEDED" | "REFUNDED" | "DISPUTED";
    /** Null when they gave anonymously. */
    donorName: string | null;
    message: string | null;
    createdAt: string;
  }
  export interface AidGiftSummary {
    requestId: string;
    totalCents: number;
    currency: string;
    count: number;
    /** The newest 50. */
    items: AidGift[];
  }

  /**
   * GET /api/user/cavalry/profile/[userId]: the "Verified first responder" and "Verified rescue organisation"
   * sections of a profile. Both null for anyone else, a blocked viewer or a private profile the viewer can't see.
   * Never documents, legal name, date of birth, address or the free-text skills answer.
   */
  export interface ProfileResponder {
    /** Verification.ResponderTraining keys. */
    training: string[];
    yearsExperience: number | null;
    /** The organisation they named. */
    organization: string | null;
    /** ON_CALL | WEEKENDS | OCCASIONAL */
    availability: string | null;
    availableNow: boolean;
    country: { name: string; code: string; emojiFlag: string | null } | null;
    verifiedAt: string | null;
    /** Requests and incidents they helped with that were resolved. */
    helpedCount: number;
  }
  export interface ProfileOrganization {
    name: string;
    /** Verification organisation type key. */
    orgType: string | null;
    website: string | null;
    country: { name: string; code: string; emojiFlag: string | null } | null;
    verifiedAt: string | null;
    completedCount: number;
    openCount: number;
  }
  export interface ProfileResponse {
    responder: ProfileResponder | null;
    organization: ProfileOrganization | null;
  }

  /** POST /api/user/cavalry/requests (PATCH /[id] takes the same fields, all optional, without section). */
  export interface AidRequestInput {
    section: MessagingLive.CavalrySection;
    kind: RescueKind | IncidentKind;
    title: string;
    body: string;
    urgency?: AidUrgency;
    /** Defaults to the member's profile country. */
    countryId?: string | null;
    city?: string | null;
    /** Both or neither; rounded to 2 decimals on the server. */
    lat?: number | null;
    lng?: number | null;
    /** From the image upload endpoint; needs photoConsent: true. null removes it. */
    photoUrl?: string | null;
    photoConsent?: boolean;
    volunteersNeeded?: number;
    /** One of the author's own broadcasts; null unlinks. */
    liveStreamSlug?: string | null;
    /** Content warning. Can't be set false when a moderator locked it (403). */
    sensitive?: boolean;
  }
  /** GET/POST/PATCH responses, and every action below. */
  export interface AidItemResponse { item: AidRequestDetail }
  /** POST /[id]/status (author). */
  export interface AidStatusRequest { status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"; note?: string }
  /** POST /[id]/volunteer — offer (Rescue: any member when volunteersNeeded > 0; incidents: verified responders). DELETE withdraws. */
  export interface AidVolunteerRequest { message?: string }
  /** POST /[id]/volunteers/[volunteerId] (author). */
  export interface AidVolunteerDecision { action: "accept" | "decline" }
  /** POST /[id]/updates — author, accepted volunteers, verified responders/organisations. DELETE /[id]/updates/[updateId] removes your own. */
  export interface AidUpdateRequest { body: string }
  /** POST /[id]/report. */
  export interface AidReportRequest { reason: AidReportReason; notes?: string }
  export interface AidReportResponse { ok: true; alreadyReported: boolean }

  /* ── Admin (rescue.manage for RESCUE, responders.manage for FIRST_RESPONDERS) ── */

  export type AidAdminFilter = "PENDING" | "REPORTED" | "ACTIVE" | "COMPLETED" | "DONE" | "REMOVED" | "ALL";
  export type AidDecision = "approve" | "remove" | "restore" | "resolve" | "close" | "reopen";

  export interface AidAdminListItem {
    id: string;
    section: MessagingLive.CavalrySection;
    kind: string;
    title: string;
    excerpt: string;
    urgency: AidUrgency;
    status: AidStatus;
    heldReason: string | null;
    author: { id: string | null; name: string };
    country: { name: string; code: string; emojiFlag: string | null } | null;
    city: string | null;
    volunteerCount: number;
    updateCount: number;
    openReports: number;
    createdAt: string;
  }
  /** GET /api/admin/cavalry/requests?filter=&section=&q=&page=&perPage= */
  export interface AidAdminListResponse {
    /** The sections this admin moderates. */
    sections: MessagingLive.CavalrySection[];
    filter: AidAdminFilter;
    counts: Record<AidAdminFilter, number>;
    /** Completed activities in the sections shown (not narrowed by q). */
    completed: AidCompletedStats;
    total: number;
    page: number;
    perPage: number;
    items: AidAdminListItem[];
  }
  /** GET /api/admin/cavalry/requests/[id]; also returned by every admin action. */
  export interface AidAdminDetail {
    item: {
      id: string; section: MessagingLive.CavalrySection; kind: string; title: string; body: string;
      urgency: AidUrgency; status: AidStatus; heldReason: string | null;
      /** Content warning; sensitiveLocked = set by a moderator. */
      sensitive: boolean; sensitiveLocked: boolean;
      author: { id: string | null; name: string };
      country: { name: string; code: string; emojiFlag: string | null } | null;
      city: string | null; lat: number | null; lng: number | null;
      photoUrl: string | null; photoConsent: boolean;
      volunteersNeeded: number; volunteerCount: number; updateCount: number;
      liveStream: { slug: string; title: string; status: MessagingLive.LiveStreamStatus } | null;
      removedAt: string | null; removedReason: string | null;
      resolvedAt: string | null; closedAt: string | null;
      createdAt: string; updatedAt: string;
    };
    updates: { id: string; authorId: string | null; authorName: string; authorRole: AidUpdateRole; body: string; statusChange: AidStatus | null; removed: boolean; createdAt: string }[];
    volunteers: { id: string; userId: string; name: string; status: AidVolunteerStatus; message: string | null; createdAt: string }[];
    reports: { id: string; reason: AidReportReason; notes: string | null; status: ReportStatus; reporterName: string; resolution: string | null; resolvedAt: string | null; createdAt: string }[];
    history: { id: string; action: AdminAction; reason: string | null; adminName: string; createdAt: string }[];
    /** What the admin can do next. */
    actions: AidDecision[];
  }
  /** POST /api/admin/cavalry/requests/[id]/decision. remove needs a reason (5+ characters). */
  export interface AidDecisionRequest { decision: AidDecision; reason?: string }
  /** POST /api/admin/cavalry/updates/[updateId]. */
  export interface AidUpdateModeration { action: "remove" | "restore"; reason?: string }
  /** GET /api/admin/cavalry/reports?status=OPEN|RESOLVED|DISMISSED|ALL&page=&perPage= */
  export interface AidAdminReportsResponse {
    status: ReportStatus | "ALL";
    total: number;
    page: number;
    perPage: number;
    items: {
      id: string; reason: AidReportReason; notes: string | null; status: ReportStatus; reporterName: string;
      resolution: string | null; createdAt: string;
      request: { id: string; title: string; section: MessagingLive.CavalrySection; status: AidStatus; authorNameSnapshot: string };
    }[];
  }
  /** POST /api/admin/cavalry/reports/[id]. takeDown needs a reason (5+ characters). */
  export interface AidReportAction { action: "resolve" | "dismiss" | "takeDown"; reason?: string }
}

/* ═════════════════════════════════════════════════════════════════
 * Education (docs/features/education.md)
 * ═════════════════════════════════════════════════════════════════ */
export namespace Education {
  export type CourseStatus = "DRAFT" | "PENDING" | "PUBLISHED" | "REJECTED" | "ARCHIVED" | "REMOVED";
  export type CourseLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "ALL_LEVELS";
  /** TEENS = 13–17, CHILDREN = under 13. TEENS, CHILDREN and ALL_AGES need a teacher verified to work with children. */
  export type CourseAudience = "ADULTS" | "TEENS" | "CHILDREN" | "ALL_AGES";
  /** COMPLETED is worked out from the time: a SCHEDULED class whose end has passed. */
  export type SessionStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";
  export type EnrollmentStatus = "ACTIVE" | "CANCELLED" | "REMOVED";

  /** Limits (src/lib/courses.ts COURSE_LIMITS): title 5–160, summary 10–300, description 50–10000, language 2–40,
   *  maxStudents 1–1000 or null, class title 2–160, class description ≤2000, class length 15–480 minutes, ≤200 classes. */

  export interface Category { id: string; name: string; slug: string; description: string | null; emoji: string | null; color: string | null; courseCount: number }

  export interface CourseCard {
    id: string;
    /** Use in links: /education/courses/<slug>. The API accepts the slug or the id. */
    slug: string;
    title: string;
    summary: string;
    category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
    language: string;
    level: CourseLevel;
    audience: CourseAudience;
    /** A local /uploads/ path. */
    coverUrl: string | null;
    teacher: { id: string; name: string; avatarUrl: string | null };
    status: CourseStatus;
    nextSessionAt: string | null;
    /** Classes not cancelled. */
    sessionCount: number;
    enrollmentCount: number;
    maxStudents: number | null;
    isFull: boolean;
    /** 0 = free. In `currency`, in cents. */
    priceCents: number;
    /** The platform's currency, lower case ("usd"). */
    currency: string;
    /** Students may give the teacher a donation (PlacesMoney.DonationCheckoutRequest with courseId). */
    acceptsDonations: boolean;
    publishedAt: string | null;
    isTeacher: boolean;
    enrolled: boolean;
    /** Learners' stars. */
    rating: Rating;
    /** One place only: a private one-to-one course. */
    isOneToOne: boolean;
    /** Dated classes, or lessons at the learner's own pace (the curriculum). */
    pacing: CoursePacing;
  }

  export interface Session {
    id: string;
    title: string;
    description: string | null;
    /** UTC; show in the viewer's time zone. */
    startsAt: string;
    endsAt: string;
    durationMin: number;
    status: SessionStatus;
    cancelledReason: string | null;
    /** The teacher records this class. Joining asks the learner (or parent) to agree. */
    recorded: boolean;
    /** Only for the teacher and enrolled learners (null for everyone else). */
    classroom: Classroom | null;
  }

  /**
   * Where a class happens. The two-way classroom (LiveKit) needs a server and is pending (question 5.5); until then
   * the teacher links one of their broadcasts (the Classes live category) and/or an https meeting link.
   */
  export interface Classroom {
    liveStream: { slug: string; title: string; status: MessagingLive.LiveStreamStatus } | null;
    meetingUrl: string | null;
    /** From 15 minutes before the start to 15 minutes after the end. Show "Join class" only then. */
    joinOpen: boolean;
  }
  /**
   * POST /api/user/education/courses/[id]/sessions/[sessionId]/join — { learner?: "self" | childId, recordingConsent? }.
   * A recorded class without recordingConsent: true → 409 { error, code: "RECORDING_CONSENT" }: ask, then send it again.
   * Records attendance once and returns where to go: "/live/<slug>" (open in the app's live screen) or the meeting URL
   * (open in the browser). 403 when not enrolled or outside the join window.
   */
  export interface JoinRequest { learner?: string; recordingConsent?: boolean }
  export interface JoinResponse { url: string; kind: "live" | "meeting" }
  /** GET /api/user/education/courses/[id]/sessions/[sessionId]/attendance (the teacher). */
  export interface AttendanceResponse {
    session: { id: string; title: string; startsAt: string };
    enrolled: number;
    attended: { enrollmentId: string; name: string; childAge: number | null; parent: { id: string; name: string } | null; joinedAt: string }[];
  }

  export interface CourseDetail extends CourseCard {
    description: string;
    /** "By the end you'll be able to…": one outcome per line. */
    outcomes: string | null;
    /** From the classes not cancelled. */
    duration: { classes: number; totalMinutes: number; firstAt: string | null; lastAt: string | null };
    /** The teacher's time zone (IANA), e.g. to say "7pm in Lisbon". */
    timezone: string;
    /** Teacher only: why it was sent back or taken down. */
    reviewNote: string | null;
    /** One-to-one: enrolled learners book times from the teacher's availability (CourseBookingsResponse). */
    bookable: boolean;
    /** Length of a booked class, in minutes; null when not bookable. */
    bookingMinutes: number | null;
    /** Group classes, plus the viewer's own booked one-to-one classes (the teacher sees all). */
    sessions: Session[];
    me: {
      isTeacher: boolean;
      /** The member themself is enrolled. */
      enrolled: boolean;
      /** Null when the member can enrol themself; otherwise the sentence to show. */
      enrollBlockedReason: string | null;
      /** The member ("self") and each of their children, with whether they're in and why not. Empty when signed out. */
      learners: Learner[];
      canEdit: boolean;
      canSubmit: boolean;
      /** How much learning material there is. Null unless the member is the teacher or enrolled (link: …/materials). */
      materialCount: number | null;
    };
    /** Paid places and donations can be paid right now (payments switched on). */
    paymentsEnabled: boolean;
  }

  /**
   * POST /api/user/education/courses/[id]/checkout — a place on a PAID course (priceCents > 0), on the website
   * only (question 1.7: the app opens the course page in the browser). Returns a Stripe Checkout URL; once paid,
   * the learner is enrolled and both the buyer and the teacher are notified. POST /enroll refuses paid courses.
   */
  export interface CourseCheckoutRequest { learner?: string; parentConsent?: boolean }
  export interface CourseCheckoutResponse { ok: true; url: string }

  /** Someone the member can enrol: themself or a child (part 2). */
  export interface Learner {
    /** "self", or the child's profile id. Send as `learner` to enrol. */
    key: string;
    name: string;
    isChild: boolean;
    enrolled: boolean;
    /** Null when this learner can be enrolled (or already is). */
    blockedReason: string | null;
  }

  /** A child a parent manages. Accounts are 18+, so learners under 18 are profiles (docs/features/education.md). */
  export interface ChildProfile {
    id: string;
    name: string;
    birthYear: number;
    /** Their age this year is between these (from the birth year). */
    ageMin: number;
    ageMax: number;
    activeEnrollments: number;
  }
  /** GET /api/user/education/students; POST { name, birthYear } (ages 3–17, up to 10); PATCH/DELETE /students/[id]. All return this. */
  export interface ChildrenResponse { children: ChildProfile[] }
  export interface ChildInput { name: string; birthYear: number }
  /**
   * POST /api/user/education/courses/[id]/enroll. A child needs parentConsent: true.
   * DELETE /api/user/education/courses/[id]/enroll?learner=self|<child id> leaves.
   * Audiences: ADULTS = the member; TEENS = children 13–17; CHILDREN = under 13; ALL_AGES = anyone.
   */
  export interface EnrollRequest { learner?: string; parentConsent?: boolean }

  export interface Teacher {
    userId: string;
    name: string;
    avatarUrl: string | null;
    headline: string;
    bio: string | null;
    subjects: string | null;
    languages: string | null;
    timezone: string | null;
    website: string | null;
    /** Degrees, certificates, licences: one per line. */
    qualifications: string | null;
    experienceYears: number | null;
    country: { name: string; code: string; emojiFlag: string | null } | null;
    worksWithChildren: boolean;
    publishedCourses: number;
    studentCount: number;
    /** Across all their courses. */
    rating: Rating;
  }

  /** GET /api/user/education (public). */
  export interface HomeResponse {
    categories: Category[];
    newest: CourseCard[];
    startingSoon: CourseCard[];
    teacherCount: number;
    me: { signedIn: boolean; isTeacher: boolean; worksWithChildren: boolean; enrolledCount: number };
  }
  /** GET /api/user/education/courses?category=<slug>&language=&level=&audience=&teacherId=&format=one-to-one|group&free=1&q=&sort=new|soon|popular|rating&cursor= (public). */
  export interface CourseListResponse { items: CourseCard[]; nextCursor: string | null; unknownCategory?: boolean }
  /** GET /api/public/course-categories */
  export interface CategoriesResponse { categories: Category[] }
  /** POST /api/user/education/courses (verified teachers) and PATCH /[id] (all optional). */
  export interface CourseInput {
    title: string;
    summary: string;
    description: string;
    /** Free text, e.g. "English". */
    language: string;
    categoryId?: string | null;
    level?: CourseLevel;
    audience?: CourseAudience;
    /** From the image upload endpoint; null removes it. */
    coverUrl?: string | null;
    /** null or 0 = no limit. */
    maxStudents?: number | null;
    /** IANA; defaults to the teacher profile's, then UTC. */
    timezone?: string;
    /** 0 = free; otherwise cents within the platform's donation limits. */
    priceCents?: number;
    /** Default true. */
    acceptsDonations?: boolean;
    /** Learning outcomes, one per line (≤20 lines, ≤3000 characters); null clears. */
    outcomes?: string | null;
    /** One-to-one: enrolled learners book times from your availability. Needs no dated classes to be sent for review. */
    bookable?: boolean;
    /** Length of a booked class: 30, 45, 60, 90 or 120 minutes (60 when turned on without one). */
    bookingMinutes?: number | null;
    /** Default SCHEDULED. A SELF_PACED course is sent for review with at least one lesson. */
    pacing?: CoursePacing;
  }
  /** GET/POST/PATCH /api/user/education/courses/[id] and every course action. */
  export interface CourseResponse { item: CourseDetail }
  /** POST /[id]/submit (DRAFT or REJECTED → PENDING). POST /[id]/archive { archived }. DELETE /[id] (never published, no students). */
  export interface ArchiveRequest { archived: boolean }
  /** POST /[id]/sessions; PATCH /[id]/sessions/[sessionId] (all optional). */
  export interface SessionInput {
    title: string;
    description?: string | null;
    startsAt: string;
    durationMin: number;
    /** One of the teacher's own broadcasts (slug) — set one up in the Classes live category; null unlinks. */
    liveStreamSlug?: string | null;
    /** https only (Zoom, Meet, Jitsi…); null clears. */
    meetingUrl?: string | null;
    /** The class will be recorded; learners agree when they join. Can only change before the class starts. */
    recorded?: boolean;
  }
  /** POST /[id]/sessions/[sessionId] — enrolled students are told. */
  export interface SessionCancelRequest { action: "cancel"; reason?: string }
  /** POST /[id]/enroll (enrol) and DELETE /[id]/enroll (leave) return CourseResponse. */
  export interface RosterStudent {
    id: string;
    /** The account to contact: the student, or a child's parent. */
    studentId: string;
    /** The student's name, or the child's first name. */
    name: string;
    avatarUrl: string | null;
    /** Set for a child: the parent, the only person the teacher deals with. */
    parent: { id: string; name: string } | null;
    /** A child's age this year, or null for an adult. */
    childAge: number | null;
    status: "ACTIVE" | "REMOVED";
    enrolledAt: string;
    removedReason: string | null;
  }
  /** GET /[id]/roster (teacher); POST /[id]/roster/[enrollmentId] { reason? } removes a student. */
  export interface RosterResponse { students: RosterStudent[] }
  /** GET /api/user/education/teaching */
  export interface TeachingResponse { courses: CourseCard[]; isTeacher: boolean; worksWithChildren: boolean }
  /** GET /api/user/education/learning */
  export interface LearningResponse {
    /** One per course; `learners` says who in the family is in it ("self" has name null). */
    courses: (CourseCard & { learners: { key: string; name: string | null; progress: Progress | null }[]; materialCount: number })[];
    upcoming: (Session & { course: { id: string; slug: string; title: string } })[];
    /** The newest learning material across their courses (up to 10). */
    recentMaterials: (Material & { course: { id: string; slug: string; title: string } })[];
  }

  /* ── Curriculum: modules, lessons, self-paced courses (src/lib/course-curriculum.ts) ── */
  /** SCHEDULED: dated classes. SELF_PACED: lessons learners work through at their own pace (sent for review with ≥1 lesson, no classes needed). */
  export type CoursePacing = "SCHEDULED" | "SELF_PACED";
  /** Limits: ≤50 modules, ≤300 lessons, titles 2–160, module summary ≤2000, lesson text ≤20000, lesson minutes 1–600. */
  export interface CurriculumLimits { modulesMax: number; lessonsMax: number; titleMin: number; titleMax: number; summaryMax: number; bodyMax: number; minutesMax: number }
  export interface CurriculumLesson {
    id: string;
    moduleId: string | null;
    title: string;
    durationMin: number | null;
    /** What comes with it: a lesson video, a file or a link. */
    material: { id: string; kind: MaterialKind; title: string } | null;
    /** Learners: the chosen learner has done it. Null for the teacher and visitors. */
    done: boolean | null;
  }
  export interface CurriculumClass {
    id: string;
    moduleId: string | null;
    title: string;
    startsAt: string;
    durationMin: number;
    status: SessionStatus;
    /** Learners: the chosen learner joined it. Null for the teacher and visitors. */
    attended: boolean | null;
  }
  export interface CurriculumModule { id: string; title: string; summary: string | null; lessons: CurriculumLesson[]; classes: CurriculumClass[] }
  export interface CurriculumProgress { done: number; total: number; /** 0–100 */ percent: number }
  /**
   * GET /api/user/education/courses/[id]/curriculum?learner=self|<child id> — public outline for anyone who can see
   * the course page (signed out too); enrolled learners also get done ticks and progress for the learner asked for
   * (else themself, else their first enrolled child).
   */
  export interface CurriculumResponse {
    course: { id: string; slug: string; title: string; status: CourseStatus; pacing: CoursePacing };
    role: "teacher" | "learner" | "visitor";
    canManage: boolean;
    /** The teacher and enrolled learners can open lessons. */
    canOpen: boolean;
    /** The viewer's enrolled learners; send `key` as `learner`. */
    learners: { key: string; name: string; isChild: boolean }[];
    learnerKey: string | null;
    modules: CurriculumModule[];
    /** Lessons and classes in no module ("Other lessons"). */
    loose: { lessons: CurriculumLesson[]; classes: CurriculumClass[] };
    progress: CurriculumProgress | null;
    limits: CurriculumLimits;
  }
  /**
   * The teacher's curriculum writes all return { curriculum }:
   *   POST   …/curriculum/modules ModuleInput (201) · PATCH/DELETE …/curriculum/modules/[moduleId] (a deleted module's lessons and classes move to "Other lessons")
   *   POST   …/curriculum/lessons LessonInput (201) · PATCH/DELETE …/curriculum/lessons/[lessonId]
   *   PUT    …/curriculum CurriculumOrderInput (new order)
   *   PATCH  …/curriculum/classes/[sessionId] { moduleId: string | null } (put a class into a module)
   */
  export interface CurriculumMutationResponse { curriculum: CurriculumResponse }
  export interface ModuleInput { title: string; summary?: string | null }
  export interface LessonInput {
    title: string;
    /** Plain text; line breaks kept. */
    body?: string | null;
    moduleId?: string | null;
    /** One of the course's materials (e.g. a lesson video). */
    materialId?: string | null;
    durationMin?: number | null;
  }
  /** Every module in the new order, or every lesson of one module (moduleId null = no module) in the new order. */
  export type CurriculumOrderInput = { modules: string[] } | { moduleId: string | null; lessons: string[] };
  /** GET /api/user/education/courses/[id]/curriculum/lessons/[lessonId]?learner= — the teacher and enrolled learners (403 otherwise). */
  export interface LessonDetail {
    course: { id: string; slug: string; title: string; status: CourseStatus; pacing: CoursePacing };
    lesson: {
      id: string;
      title: string;
      body: string | null;
      durationMin: number | null;
      module: { id: string; title: string } | null;
      /** A lesson video plays in place (Material.video); files open through …/materials/[id]/link. */
      material: Material | null;
    };
    canManage: boolean;
    learners: { key: string; name: string; isChild: boolean }[];
    learnerKey: string | null;
    /** Null for the teacher. */
    done: boolean | null;
    prev: { id: string; title: string } | null;
    next: { id: string; title: string } | null;
    progress: CurriculumProgress | null;
  }
  /** POST …/curriculum/lessons/[lessonId]/done — enrolled learners (a parent for their child); done: false untick. */
  export interface LessonDoneRequest { learner?: string; done?: boolean }
  export interface LessonDoneResponse { done: boolean; learnerKey: string; progress: CurriculumProgress }

  /* ── Lesson videos (src/lib/lesson-video.ts) ── */
  /**
   * POST /api/user/education/courses/[id]/materials/video?title=&note=&sessionId= — the teacher. The RAW video as the body
   * (Content-Type video/*, `x-filename` URI-encoded), up to 500 MB → { item: Material } (201, kind VIDEO). It converts in the
   * background: poll GET …/materials until item.video.status is READY or FAILED. GET …/materials/video → LessonVideoLimits.
   * Plays only for the teacher, enrolled learners (or their parent) and the Education team: the website uses
   * video.streamUrl with its cookie; the app asks POST …/materials/[materialId]/link for a signed address (a few hours).
   */
  export interface LessonVideoLimits { maxMB: number }
  export interface LessonVideo {
    status: "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";
    percent: number;
    message: string;
    /** FAILED: why (remove it and upload again). */
    error: string | null;
    durationSec: number | null;
    width: number | null;
    height: number | null;
    /** READY: plays with the member's cookie (website). */
    streamUrl: string | null;
    posterUrl: string | null;
  }

  /* ── Learning material (module 7) ── */
  /** VIDEO: an uploaded lesson video (LessonVideo), converted on the server, kept private. */
  export type MaterialKind = "FILE" | "LINK" | "VIDEO";
  /**
   * A file (PDF, photo, Word, PowerPoint, Excel; up to 20 MB, stored encrypted) or an https link.
   * Seen by the teacher, enrolled learners (or their parent) and the Education team.
   */
  export interface Material {
    id: string;
    kind: MaterialKind;
    title: string;
    note: string | null;
    /** LINK: the address. FILE: null; get a five-minute link with POST …/materials/[materialId]/link. */
    url: string | null;
    fileName: string | null;
    mime: string | null;
    bytes: number | null;
    /** FILE: PDFs and photos open in the browser; Office files download. */
    opensInline: boolean;
    /** The class it belongs to, if any. */
    session: { id: string; title: string; startsAt: string } | null;
    /** The recording of its class (shown on the class page). */
    isRecording: boolean;
    /** VIDEO: its conversion and, once ready, where it plays. Null for files and links. */
    video: LessonVideo | null;
    createdAt: string;
    updatedAt: string;
  }
  export interface MaterialLimits { perCourse: number; fileMaxMb: number; /** A lesson video before conversion. */ videoMaxMb: number; titleMax: number; noteMax: number }
  /** GET /api/user/education/courses/[id]/materials — 403 unless the teacher or enrolled. */
  export interface MaterialsResponse {
    course: { id: string; slug: string; title: string; status: CourseStatus };
    /** The teacher can add, edit and remove. */
    canManage: boolean;
    limits: MaterialLimits;
    items: Material[];
  }
  /**
   * POST /api/user/education/courses/[id]/materials (teacher) → { item: Material } (201).
   * A file: multipart/form-data { file, title?, note?, sessionId?, isRecording?: "1" } (title defaults to the file name).
   * A link: JSON MaterialLinkInput. isRecording needs the sessionId of a class marked recorded that has started.
   */
  export interface MaterialLinkInput { title: string; url: string; note?: string | null; sessionId?: string | null; isRecording?: boolean }
  /** PATCH /api/user/education/courses/[id]/materials/[materialId] → { item }. `url` for links only. DELETE → { ok: true }. */
  export interface MaterialUpdateInput { title?: string; note?: string | null; sessionId?: string | null; url?: string; isRecording?: boolean }
  /** POST …/materials/[materialId]/link (member or admin route) → a five-minute address to open the file. */
  /** For a VIDEO: a signed address (hours, re-checked on each request) for a native player, and its poster. */
  export interface MaterialFileLink { url: string; expiresAt: string; posterUrl?: string }
  /** GET /api/user/education/teachers?q=&subject=&country=<ISO>&language=&children=1&cursor= (public). */
  export interface TeachersResponse {
    items: Teacher[];
    nextCursor: string | null;
    /** First page only: countries with teachers, for the filter. */
    countries?: { code: string; name: string; emojiFlag: string | null; teachers: number }[];
  }
  /** GET /api/user/education/teachers/[userId] (public). */
  export interface TeacherResponse { teacher: Teacher; courses: CourseCard[] }
  /** GET /api/user/education/teacher-profile; PUT takes TeacherProfileInput and returns the same. */
  export interface MyTeacherProfile {
    verified: boolean;
    worksWithChildren: boolean;
    profile: {
      headline: string; bio: string | null; subjects: string | null; languages: string | null; timezone: string | null; website: string | null;
      qualifications: string | null; experienceYears: number | null;
    };
  }
  /** qualifications ≤2000; experienceYears 0–70 or null. */
  export interface TeacherProfileInput {
    headline?: string; bio?: string | null; subjects?: string | null; languages?: string | null; timezone?: string | null; website?: string | null;
    qualifications?: string | null; experienceYears?: number | null;
  }

  /* ── Reviews and ratings (part 7) ── */
  /** average: 1 decimal, null with no reviews. Shown on cards, the course page and teacher profiles. */
  export interface Rating { average: number | null; count: number }
  export interface Review {
    id: string;
    /** 1–5. */
    rating: number;
    body: string | null;
    author: { id: string; name: string; avatarUrl: string | null };
    createdAt: string;
    updatedAt: string;
    /** The teacher's public reply. */
    reply: string | null;
    repliedAt: string | null;
    mine: boolean;
  }
  /**
   * GET /api/user/education/courses/[id]/reviews?cursor= (public).
   * POST { rating, body? } writes or edits the viewer's review; DELETE removes it. Both return this.
   * POST …/reviews/[reviewId]/reply { reply } (the teacher; empty removes it) returns this.
   * Who can review: anyone who had a place (not only removed) once a class has taken place; not the teacher.
   */
  export interface ReviewsResponse {
    /** breakdown[0] = one-star reviews … breakdown[4] = five-star. */
    summary: Rating & { breakdown: number[] };
    items: Review[];
    nextCursor: string | null;
    mine: Review | null;
    /** Null when the viewer can write or change a review; otherwise the sentence to show. */
    reviewBlockedReason: string | null;
    isTeacher: boolean;
  }
  export interface ReviewInput { rating: number; body?: string | null }
  /** Limits: review ≤2000 characters, reply ≤1500. */

  /* ── Assignments and quizzes (part 8) ── */
  export type AssignmentKind = "ASSIGNMENT" | "QUIZ";
  export interface Submission {
    id: string;
    /** "self" or the child's id. */
    learnerKey: string;
    learnerName: string;
    text: string | null;
    /** QUIZ: the chosen option for each question. */
    answers: number[] | null;
    /** Open with POST …/submissions/[id]/link. */
    file: { name: string; mime: string; bytes: number; opensInline: boolean } | null;
    /** A quiz is REVIEWED (marked) at once. Written work is REVIEWED once the teacher marks it, and then can't change. */
    status: "SUBMITTED" | "REVIEWED";
    score: number | null;
    feedback: string | null;
    submittedAt: string;
    reviewedAt: string | null;
    /** Handed in after the due date. */
    late: boolean;
  }
  export interface Assignment {
    id: string;
    kind: AssignmentKind;
    title: string;
    /** May be "" for a quiz. */
    instructions: string;
    dueAt: string | null;
    /** ASSIGNMENT: points available (null = feedback only). QUIZ: the number of questions. */
    maxPoints: number | null;
    /** ASSIGNMENT: a file can be attached. */
    allowFile: boolean;
    session: { id: string; title: string; startsAt: string } | null;
    /** QUIZ: `answer` (the right option's index) only for the teacher, and for a learner once they've answered. */
    questions: { question: string; options: string[]; answer?: number }[] | null;
    createdAt: string;
    /** Teacher only. */
    counts: { learners: number; submitted: number; reviewed: number } | null;
    /** Learner view: one row per learner on the account (the member and/or children), with their work or null. */
    mine: { learnerKey: string; learnerName: string; submission: Submission | null }[] | null;
  }
  export interface AssignmentLimits {
    perCourse: number; titleMax: number; instructionsMin: number; instructionsMax: number; answerMax: number; feedbackMax: number;
    pointsMax: number; questionsMax: number; optionsMin: number; optionsMax: number; questionMax: number; optionMax: number; fileMaxMb: number;
  }
  /** GET /api/user/education/courses/[id]/assignments — the teacher and enrolled learners. */
  export interface AssignmentsResponse { role: "teacher" | "learner"; course: { id: string; slug: string; title: string }; limits: AssignmentLimits; items: Assignment[] }
  /** POST …/assignments (teacher) → 201 { item }; PATCH …/assignments/[id] → { item } (a quiz's questions lock once answered); DELETE → { ok }. */
  export interface AssignmentInput {
    kind?: AssignmentKind;
    title: string;
    instructions?: string;
    dueAt?: string | null;
    sessionId?: string | null;
    /** ASSIGNMENT only; null = feedback only. */
    maxPoints?: number | null;
    /** ASSIGNMENT only. Default true. */
    allowFile?: boolean;
    /** QUIZ only: 2–6 options each; `answer` is the right option's index. */
    questions?: { question: string; options: string[]; answer: number }[];
  }
  /**
   * POST …/assignments/[id]/submit → { item: Assignment }. JSON SubmitInput, or multipart/form-data
   * { learner?, text?, file?, removeFile?: "1" } for a file (PDF, photo, Word, PowerPoint, Excel; up to 20 MB).
   * A quiz is answered once; written work can be handed in again until the teacher marks it.
   */
  export interface SubmitInput { learner?: string; text?: string; answers?: number[]; removeFile?: boolean }
  /** GET …/assignments/[id]/submissions and POST …/submissions/[submissionId]/review { score?, feedback? } (teacher). */
  export interface SubmissionsResponse {
    assignment: Assignment;
    learners: { enrollmentId: string; name: string; childAge: number | null; parent: { id: string; name: string } | null; submission: Submission | null }[];
  }
  export interface ReviewSubmissionInput { score?: number | null; feedback?: string | null }
  /** POST …/submissions/[submissionId]/link → MaterialFileLink (the teacher, or the account that handed it in). */

  /* ── The class page: chat, questions, recordings (part 9) ── */
  /**
   * GET /api/user/education/courses/[id]/sessions/[sessionId]/classroom — the teacher and enrolled learners.
   * Joining a class marked `recorded` needs JoinRequest.recordingConsent: true, otherwise 409 { code: "RECORDING_CONSENT" }.
   */
  export interface ClassroomResponse {
    role: "teacher" | "learner";
    course: { id: string; slug: string; title: string };
    teacher: { id: string; name: string; avatarUrl: string | null } | null;
    session: {
      id: string; title: string; description: string | null; startsAt: string; endsAt: string; durationMin: number;
      status: SessionStatus;
      recorded: boolean;
      chatClosed: boolean;
      /** The join window is open: 15 minutes before to 15 minutes after. Learners can chat only then. */
      isOn: boolean;
      opensAt: string;
      closesAt: string;
      liveStream: { slug: string; title: string; status: MessagingLive.LiveStreamStatus } | null;
      meetingUrl: string | null;
    };
    /** The viewer's learners and whether each has joined. Empty for the teacher. */
    learners: { key: string; name: string; isChild: boolean; joined: boolean }[];
    /** LINK: open `url`. FILE: POST …/materials/[id]/link. */
    recordings: { id: string; kind: MaterialKind; title: string; url: string | null }[];
    /**
     * The class's broadcast, once it has ended, if it was recorded: each recorded segment with a signed MP4 link
     * (good for 6 hours; ask again after). `available: false` comes with the reason to show. Null when there's none.
     */
    broadcastRecording: { available: boolean; reason: string | null; segments: { start: string; durationSec: number; url: string; expiresAt: string }[] } | null;
    /** Teacher only. */
    attendance: { enrolled: number; joined: { enrollmentId: string; name: string; joinedAt: string; recordingConsent: boolean }[] } | null;
    canPost: boolean;
    /** Who is in class now, raised hands, and the teacher's mute / removal. Missing on older servers. */
    presence?: ClassPresenceResponse;
  }
  export type ClassMessageKind = "CHAT" | "QUESTION";
  export interface ClassMessage {
    id: string;
    kind: ClassMessageKind;
    body: string;
    /** A child is shown as "Mia (Sam's child)": the parent posts for them. */
    authorName: string;
    isTeacher: boolean;
    mine: boolean;
    /** QUESTION: the teacher marked it answered. */
    answered: boolean;
    /** Teacher view only (learners don't get hidden messages). */
    hidden: boolean;
    createdAt: string;
  }
  /**
   * GET …/sessions/[sessionId]/messages?after=<ISO> — the latest 200, oldest first. Poll every few seconds while open.
   * POST { body (≤1000), kind?: "QUESTION" (learners), learner? } and the teacher's
   * POST …/moderate { action: "close" | "open" | "hide" | "show" | "answered" | "unanswered", messageId? } return this.
   */
  export interface ClassMessagesResponse { chatClosed: boolean; items: ClassMessage[] }
  export interface ClassMessageInput { body: string; kind?: ClassMessageKind; learner?: string }
  export interface ModerateClassInput { action: "close" | "open" | "hide" | "show" | "answered" | "unanswered"; messageId?: string }

  /* ── The live classroom: presence, hands, the teacher's controls ── */
  /** One learner who joined a class, as the teacher (and the Education team) sees them. */
  export interface ClassParticipant {
    enrollmentId: string;
    /** The learner's own name: the member's, or the child's. */
    name: string;
    isChild: boolean;
    /** A child: the parent who enrolled them. */
    parentName: string | null;
    joinedAt: string;
    lastSeenAt: string | null;
    /** Seen in the last minute. */
    inClass: boolean;
    /** Raised while in class; null otherwise. */
    handRaisedAt: string | null;
    muted: boolean;
    removed: boolean;
    removedAt: string | null;
    removedReason: string | null;
    recordingConsent: boolean;
  }
  /** One of the viewer's own learners in the class. */
  export interface ClassMine {
    key: string;
    name: string;
    isChild: boolean;
    /** Pressed Join for this class. */
    joined: boolean;
    inClass: boolean;
    handRaised: boolean;
    /** The teacher muted them in this class's chat. */
    muted: boolean;
    /** The teacher removed them from this class: they can't rejoin or post. */
    removed: boolean;
    removedReason: string | null;
  }
  /**
   * POST …/sessions/[sessionId]/presence — the class screen's heartbeat, every `heartbeatSec` (20) while it's open.
   * Also returned by …/hand and …/participants, and as ClassroomResponse.presence.
   */
  export interface ClassPresenceResponse {
    role: "teacher" | "learner";
    isOn: boolean;
    /** Learners in class now (seen in the last minute). */
    inClass: number;
    handsRaised: number;
    heartbeatSec: number;
    /** Learners: each of the viewer's learners. Empty for the teacher. */
    mine: ClassMine[];
    /** Learners: every one of the viewer's learners was removed from this class; leave the class screen. */
    removed: boolean;
    /** Teacher: everyone who joined, raised hands first, then in class, then those who left, then removed. */
    participants: ClassParticipant[] | null;
  }
  /** POST …/sessions/[sessionId]/hand. Raising needs a joined learner and the class on: 409 NOT_JOINED, 403 REMOVED_FROM_CLASS. */
  export interface ClassHandInput { raised: boolean; learner?: string }
  export type ClassParticipantAction = "lower" | "mute" | "unmute" | "remove" | "readmit";
  /** POST …/sessions/[sessionId]/participants (the teacher). `reason` (≤300, optional) goes with "remove"; the account is told. */
  export interface ClassParticipantInput { action: ClassParticipantAction; enrollmentId: string; reason?: string }
  /**
   * GET /api/admin/education/courses/[id]/sessions/[sessionId]/classroom (education.manage);
   * POST …/messages/[messageId] { action: "hide" | "show" } returns it too.
   */
  export interface AdminClassroomResponse {
    session: { id: string; title: string; startsAt: string; durationMin: number; status: SessionStatus; chatClosed: boolean; isOn: boolean };
    enrolled: number;
    inClass: number;
    attendance: ClassParticipant[];
    /** Oldest first, hidden messages included and marked. */
    messages: (ClassMessage & { hiddenAt: string | null })[];
  }

  /* ── Progress, history, children's plans (part 10) ── */
  /** COMPLETED: every class held and at least half attended; ENDED: every class held, fewer attended. */
  export type CompletionStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "ENDED";
  /** Worked out, never stored. A class counts as held once its end has passed. */
  export interface Progress {
    classesTotal: number;
    classesHeld: number;
    attended: number;
    /** attended / held, 0–100; null before any class was held. */
    attendanceRate: number | null;
    assignmentsTotal: number;
    assignmentsDone: number;
    /** Average mark of marked work with points, 0–100, or null. */
    averageScore: number | null;
    status: CompletionStatus;
    /** How far through the course: held / classes (lessons done / lessons for a self-paced course), 0–100. */
    percent: number;
    /** The course's lessons and how many this learner marked done. A self-paced course is COMPLETED when all are done. */
    lessonsTotal: number;
    lessonsDone: number;
  }
  /** GET /api/user/education/learning/history — every place ever held, and every course payment. */
  export interface HistoryResponse {
    currency: string;
    enrollments: {
      id: string;
      course: { id: string; slug: string; title: string; status: CourseStatus };
      /** name null = the member themself. */
      learner: { key: string; name: string | null };
      status: EnrollmentStatus;
      enrolledAt: string;
      endedAt: string | null;
      removedReason: string | null;
      paid: boolean;
      progress: Progress | null;
    }[];
    payments: {
      id: string;
      purpose: "COURSE_FEE" | "DONATION";
      amountCents: number;
      refundedCents: number;
      currency: string;
      status: "SUCCEEDED" | "REFUNDED" | "DISPUTED";
      at: string;
      refundedAt: string | null;
      course: { id: string; slug: string | null; title: string } | null;
    }[];
  }
  /** A child's homeschooling plan, kept by the parent. PUT /api/user/education/students/[id]/plan (LearningPlanInput) → ChildReport. */
  export interface LearningPlan { goals: string | null; subjects: string | null; hoursPerWeek: number | null; notes: string | null; updatedAt: string | null; /** The child's teachers may read it. Missing on older servers. */ shared?: boolean }
  /** goals ≤3000, subjects ≤300, hoursPerWeek 1–60 or null, notes ≤3000. */
  export interface LearningPlanInput { goals?: string | null; subjects?: string | null; hoursPerWeek?: number | null; notes?: string | null; /** "Let this child's teachers see the plan"; sent alone, only the switch changes. */ shared?: boolean }
  /** An adult's own learning plan. GET /api/user/education/learning/plan → MyPlanResponse; PUT (MyPlanInput) → MyPlanResponse. `shared` alone flips "Let my teachers see it". */
  export interface MyPlan { goals: string | null; subjects: string | null; hoursPerWeek: number | null; notes: string | null; shared: boolean; updatedAt: string | null }
  export interface MyPlanInput { goals?: string | null; subjects?: string | null; hoursPerWeek?: number | null; notes?: string | null; shared?: boolean }
  export interface MyPlanResponse { plan: MyPlan }
  /** A learner's plan as their teacher sees it (only when shared). */
  export interface SharedPlan { goals: string | null; subjects: string | null; hoursPerWeek: number | null; notes: string | null; updatedAt: string | null }
  /** GET /api/user/education/courses/[id]/student-progress → StudentProgressResponse (the teacher). One row per learner with an active place. */
  export interface StudentProgressRow {
    enrollmentId: string;
    /** The account to contact: the student, or a child's parent. */
    studentId: string;
    name: string;
    avatarUrl: string | null;
    parent: { id: string; name: string } | null;
    childAge: number | null;
    enrolledAt: string;
    /** Only classes this learner could attend (a one-to-one booked for someone else doesn't count). `rate` is 0–100 or null before any was held. */
    attendance: { held: number; attended: number; rate: number | null; lastAttendedAt: string | null };
    /** `averageGrade` 0–100 over marked work with points, or null. */
    work: { set: number; submitted: number; graded: number; averageGrade: number | null };
    lessons: { total: number; done: number };
    /** Their learning plan, when they (or a child's parent) let teachers see it. */
    plan: SharedPlan | null;
  }
  export interface StudentProgressResponse { course: { id: string; slug: string; title: string }; students: StudentProgressRow[] }
  /** A parent's consents for one child place. GET /api/user/education/consents → ConsentsResponse. */
  export interface ChildConsent {
    enrollmentId: string;
    child: { id: string; name: string };
    course: { id: string; slug: string; title: string };
    /** When the parent agreed to the child joining (null on very old places). */
    consentAt: string | null;
    enrolledAt: string;
    /** Classes the parent agreed to be recorded; `ended` = the class is over. */
    recordings: Array<{ sessionId: string; title: string; startsAt: string; agreedAt: string; ended: boolean }>;
    /** Recorded classes still to come; the parent is asked on Join. */
    upcomingRecorded: number;
  }
  export interface ConsentsResponse { consents: ChildConsent[]; cleared?: number }
  /**
   * POST /api/user/education/consents/[enrollmentId] → ConsentsResponse.
   * "withdraw": the child leaves the course (the teacher is told). "stopRecordings": clears recording consent on classes not yet ended (`cleared` = how many).
   */
  export interface ConsentActionRequest { action: "withdraw" | "stopRecordings" }
  /**
   * Calendar (.ics) links for the app: POST /api/user/education/calendar (every upcoming class of the member and their children)
   * or POST …/courses/[id]/sessions/[sid]/calendar (one class) → CalendarLinkResponse. Open `url` in the browser within the time.
   * On the website the same paths with GET return the file directly.
   */
  export interface CalendarLinkResponse { url: string; expiresInMinutes: number }
  /** GET /api/user/education/students/[id]/report — the parent. */
  export interface ChildReport {
    child: { id: string; name: string; birthYear: number; ageMin: number; ageMax: number };
    plan: LearningPlan;
    /** Hours of class in the next 7 days, to compare with plan.hoursPerWeek. */
    hoursThisWeek: number;
    courses: { enrollmentId: string; course: { id: string; slug: string; title: string; status: CourseStatus; teacher: string }; status: EnrollmentStatus; enrolledAt: string; progress: Progress | null }[];
    upcoming: { id: string; title: string; startsAt: string; durationMin: number; recorded: boolean; course: { id: string; slug: string; title: string } }[];
    /** The latest classes that have started (up to 40), newest first. */
    attendance: { id: string; title: string; startsAt: string; ended: boolean; attended: boolean; course: { id: string; slug: string; title: string } }[];
    assignments: {
      id: string; kind: AssignmentKind; title: string; dueAt: string | null; maxPoints: number | null;
      course: { id: string; slug: string; title: string };
      state: "TO_DO" | "SUBMITTED" | "REVIEWED" | "MISSED";
      score: number | null;
      submittedAt: string | null;
    }[];
  }

  /** GET /api/user/education/courses/[id]/performance — the teacher. Money is after refunds, before the payout fee. */
  export interface PerformanceResponse {
    currency: string;
    students: { active: number; everEnrolled: number; left: number; removed: number; children: number; paid: number };
    classes: {
      total: number;
      held: number;
      /** Average share of active students who joined each held class, 0–100. */
      averageAttendance: number | null;
      list: { id: string; title: string; startsAt: string; held: boolean; attended: number; messages: number }[];
    };
    assignments: { id: string; kind: AssignmentKind; title: string; submitted: number; reviewed: number; averageScore: number | null }[];
    rating: Rating;
    earnings: { fees: { cents: number; count: number }; donations: { cents: number; count: number }; refunded: { cents: number; count: number } };
  }

  /* ── Admin: reviews (education.manage) ── */
  /** GET /api/admin/education/courses/[id]/reviews → { items }; POST …/reviews/[reviewId] { action: "hide" | "restore", reason (3+) } → { items }. */
  export interface AdminReview extends Review { hiddenAt: string | null; hiddenReason: string | null; editedSinceHidden: boolean }
  export interface AdminReviewsResponse { items: AdminReview[] }

  /* ── Admin (education.manage) ── */
  export type CourseAdminFilter = "PENDING" | "PUBLISHED" | "REJECTED" | "ARCHIVED" | "REMOVED" | "DRAFT" | "ALL";
  export type CourseDecision = "approve" | "reject" | "remove" | "restore";
  /** GET /api/admin/education/courses?filter=&q=&page=&perPage= */
  export interface AdminCourseListResponse {
    filter: CourseAdminFilter;
    counts: Record<CourseAdminFilter, number>;
    total: number;
    page: number;
    perPage: number;
    items: {
      id: string; slug: string; title: string; summary: string; status: CourseStatus; audience: CourseAudience; level: CourseLevel; language: string;
      category: { name: string; emoji: string | null } | null;
      teacher: { id: string; name: string };
      sessionCount: number; enrollmentCount: number;
      submittedAt: string | null; publishedAt: string | null; updatedAt: string;
    }[];
  }
  /** GET /api/admin/education/courses/[id]; also returned by the decision. */
  export interface AdminCourseDetail {
    item: {
      id: string; slug: string; title: string; summary: string; description: string; language: string;
      level: CourseLevel; audience: CourseAudience; coverUrl: string | null; maxStudents: number | null; timezone: string;
      status: CourseStatus; reviewNote: string | null;
      category: { id: string; name: string; emoji: string | null } | null;
      teacher: { id: string; name: string };
      sessionCount: number; enrollmentCount: number;
      submittedAt: string | null; publishedAt: string | null; reviewedAt: string | null; createdAt: string; updatedAt: string;
    };
    /** The teacher's verification, to check before publishing (link: /admin/verifications/<id>). */
    teacherVerification: { id: string; status: Verification.Status; worksWithChildren: boolean; subjects: string | null; decidedAt: string | null } | null;
    sessions: { id: string; title: string; startsAt: string; durationMin: number; status: "SCHEDULED" | "CANCELLED" | "COMPLETED"; cancelledReason: string | null }[];
    /** Counts by enrolment status. */
    enrollments: Partial<Record<EnrollmentStatus, number>>;
    /** Active enrolments that are children enrolled by a parent. */
    childEnrollments: number;
    /** Learning material. Files: POST /api/admin/education/courses/[id]/materials/[materialId]/link. Remove: DELETE the material with { reason }. */
    materials: Material[];
    history: { id: string; action: AdminAction; reason: string | null; adminName: string; createdAt: string }[];
    actions: CourseDecision[];
  }
  /** POST /api/admin/education/courses/[id]/decision — reject and remove need a reason (5+ characters). */
  export interface CourseDecisionRequest { decision: CourseDecision; reason?: string }
  /** GET/POST /api/admin/course-categories, PATCH/DELETE /api/admin/course-categories/[id]. */
  export interface AdminCategory extends Category { sortOrder: number; isActive: boolean; totalCourses: number }
  export interface AdminCategoriesResponse { categories: AdminCategory[] }
  export interface AdminCategoryInput { name?: string; description?: string | null; emoji?: string | null; color?: string | null; sortOrder?: number; isActive?: boolean }

  /* ── Review moderation across courses (education.manage) ── */
  export type RecentReviewFilter = "ALL" | "HIDDEN";
  /** One review in GET /api/admin/education/reviews, with its course. Hide/restore: POST /api/admin/education/courses/[course.id]/reviews/[id]. */
  export interface AdminRecentReview extends Omit<AdminReview, "mine"> { course: { id: string; slug: string; title: string } }
  /** GET /api/admin/education/reviews?filter=ALL|HIDDEN&q=&page=&perPage= — newest first, hidden ones included. */
  export interface AdminRecentReviewsResponse {
    filter: RecentReviewFilter;
    counts: Record<RecentReviewFilter, number>;
    total: number;
    page: number;
    perPage: number;
    items: AdminRecentReview[];
  }
  /** POST /api/admin/education/courses/[id]/reviews/[reviewId] → AdminReviewsResponse (that course's reviews). `hide` needs a reason (3+ characters); the writer is told. */
  export interface ReviewModerationRequest { action: "hide" | "restore"; reason?: string }

  /* ── Teacher profile review (education.manage) ── */
  /** A verified teacher's edits go live at once; the Education team looks at them afterwards. */
  export type TeacherProfileField = "headline" | "bio" | "subjects" | "languages" | "timezone" | "website" | "qualifications" | "experienceYears";
  export interface TeacherProfileSnapshot {
    headline: string; bio: string | null; subjects: string | null; languages: string | null; timezone: string | null;
    website: string | null; qualifications: string | null; experienceYears: number | null;
  }
  export interface TeacherProfileChange { field: TeacherProfileField; before: string | number | null; after: string | number | null }
  export interface TeacherProfileChangeItem {
    teacher: { id: string; name: string; email: string; avatarUrl: string | null };
    /** The latest edit. Send it back with a decision so a newer edit isn't judged unseen. */
    changedAt: string | null;
    reviewedAt: string | null;
    /** Each changed field, as the team last saw it and as it is live now. Empty when nothing is waiting. */
    changes: TeacherProfileChange[];
  }
  /** GET /api/admin/education/teacher-profiles?page=&perPage= — oldest change first. */
  export interface TeacherProfileChangesResponse { total: number; page: number; perPage: number; items: TeacherProfileChangeItem[] }
  /** GET /api/admin/education/teacher-profiles/count — for badges. */
  export interface TeacherProfileChangeCount { openCount: number }
  /** GET /api/admin/education/teacher-profiles/[userId]; also the answer to POST. */
  export interface TeacherProfileReview extends TeacherProfileChangeItem {
    reviewPending: boolean;
    /** The profile as it is live now. */
    profile: TeacherProfileSnapshot;
    verification: { id: string; status: Verification.Status; decidedAt: string | null } | null;
    /** Course counts by status. */
    courses: Partial<Record<CourseStatus, number>>;
    history: { id: string; action: "TEACHER_PROFILE_REVIEWED" | "TEACHER_PROFILE_REVERTED"; reason: string | null; adminName: string; createdAt: string }[];
  }
  /**
   * POST /api/admin/education/teacher-profiles/[userId] → TeacherProfileReview.
   * "approve" = Looks fine; "revert" = Put it back (reason 5+ characters, the teacher reads it).
   * 409 when it was already decided or the teacher changed it since `changedAt`.
   */
  export interface TeacherProfileDecisionRequest { decision: "approve" | "revert"; reason?: string; changedAt?: string | null }
}

/* ═════════════════════════════════════════════════════════════════
 * Education: flexible schedules — teacher availability and one-to-one booking
 * (worldwecare.com/src/lib/course-booking.ts). Merges into the Education namespace.
 * ═════════════════════════════════════════════════════════════════ */
export namespace Education {
  export type BookingStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED";

  /** A weekly time the teacher can take one-to-one classes, on their own clock (wall-clock, so DST-safe). */
  export interface AvailabilityRange {
    /** 0 = Sunday … 6 = Saturday. */
    weekday: number;
    /** Minutes after midnight, in 5-minute steps. */
    startMinute: number;
    /** Up to 1440 (midnight at the end of the day); at least `limits.rangeMinMinutes` after the start. Ranges on a day can't overlap. */
    endMinute: number;
  }
  /** GET /api/user/education/availability (verified teachers). */
  export interface AvailabilityResponse {
    /** The zone the saved ranges are in; null when none are saved. */
    timezone: string | null;
    /** The teacher profile's zone, used for the next save; null when not set (send the device's zone as `timezone`). */
    profileTimezone: string | null;
    ranges: AvailabilityRange[];
    limits: { rangesMax: number; rangeMinMinutes: number; lengths: number[] };
  }
  /** PUT /api/user/education/availability → AvailabilityResponse. Replaces the whole week. */
  export interface AvailabilityInput {
    ranges: AvailabilityRange[];
    /** The device's IANA zone; used only when the teacher profile has none. */
    timezone?: string;
  }

  /** A one-to-one request. */
  export interface Booking {
    id: string;
    status: BookingStatus;
    /** Still PENDING but its time has passed: the teacher never answered. */
    expired: boolean;
    /** UTC; show in the viewer's zone. */
    startsAt: string;
    endsAt: string;
    durationMin: number;
    /** The learner's note to the teacher. */
    note: string | null;
    /** The teacher's reply when declining, or why it was cancelled. */
    reply: string | null;
    course: { id: string; slug: string; title: string };
    /** Who the class is for: the member, or a child (with their parent's name). */
    learner: { name: string; isChild: boolean; parentName: string | null };
    /** The account to message about it: the learner, or a child's parent. */
    contactId: string;
    /** The private class (in the course's sessions for that learner and the teacher), once accepted. */
    sessionId: string | null;
    createdAt: string;
    decidedAt: string | null;
    /** The viewer is the teacher and can accept or decline (PENDING, still to come). */
    canDecide: boolean;
    /** PENDING or ACCEPTED and still to come: either side can cancel. */
    canCancel: boolean;
  }

  /**
   * GET /api/user/education/courses/[id]/bookings — learners enrolled in the course (a parent for a child), and its teacher.
   * POST { learner?, startsAt, note? } (BookingRequestInput) → the same. 409 when the time was just taken; 429 when the
   * learner already has `limits.pendingPerEnrollment` requests waiting.
   */
  export interface CourseBookingsResponse {
    course: { id: string; slug: string; title: string };
    role: "teacher" | "learner";
    /** CourseDetail.bookable. */
    bookable: boolean;
    /** New requests can be made now. */
    open: boolean;
    /** Why not, when the course is bookable but `open` is false. */
    closedReason: string | null;
    durationMin: number;
    /** The zone the teacher's availability is in (null when none is set). */
    teacherTimezone: string | null;
    /** Free times for the next four weeks (at least `limits.leadHours` ahead), UTC, soonest first. Empty for the teacher. */
    slots: Array<{ startsAt: string; endsAt: string }>;
    /** The viewer's enrolled learners ("self" and/or children), each with how many requests are waiting. */
    learners: Array<{ key: string; name: string; isChild: boolean; pending: number }>;
    limits: { pendingPerEnrollment: number; noteMax: number; leadHours: number; horizonDays: number };
    /** The viewer's requests on this course (the teacher: everyone's), latest time first. */
    requests: Booking[];
  }
  export interface BookingRequestInput {
    /** "self" or a child's profile id; may be left out when only one learner is enrolled. */
    learner?: string;
    /** One of `slots[].startsAt`, exactly. */
    startsAt: string;
    /** Up to 500 characters. */
    note?: string;
  }
  /** GET /api/user/education/bookings — the teacher's requests across their courses. */
  export interface BookingInboxResponse {
    /** Waiting for an answer, soonest first. */
    pending: Booking[];
    /** Accepted and still to come, soonest first. */
    upcoming: Booking[];
    /** Declined, cancelled, expired or held, latest first (the last 60 days, up to 50). */
    past: Booking[];
  }
  /**
   * POST /api/user/education/bookings/[bookingId] → BookingResponse.
   * accept (teacher): creates the private class, optionally with an https meeting link; the learner's account is told.
   * decline (teacher), with an optional reply. cancel (either side): an accepted one's class is cancelled; the other side is told.
   */
  export type BookingAction =
    | { action: "accept"; meetingUrl?: string | null }
    | { action: "decline"; reply?: string }
    | { action: "cancel"; reason?: string };
  export interface BookingResponse { item: Booking }
}

/* ═════════════════════════════════════════════════════════════════
 * Support: tickets, complaints, payment disputes, appeals (docs/features/support.md)
 * ═════════════════════════════════════════════════════════════════ */
export namespace Support {
  export type Kind = "SUPPORT" | "COMPLAINT" | "DISPUTE" | "APPEAL";
  export type Status = "OPEN" | "WAITING_MEMBER" | "RESOLVED" | "CLOSED";
  export type Priority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
  /** For SUPPORT, COMPLAINT and DISPUTE. */
  /** TEACHER: a complaint from the Report button on a teacher's page. */
  export type Category = "ACCOUNT" | "PAYMENT" | "REFUND" | "PAYOUT" | "COURSE" | "SAFETY" | "CONTENT" | "TECHNICAL" | "OTHER" | "TEACHER";
  export type AppealTarget = "POST" | "CONFESSION" | "CONFESSION_BLOCK" | "AID_REQUEST" | "COURSE" | "VERIFICATION" | "STREAMING";

  /** Limits: subject 5–160, message 10–5000 (replies 1–5000), at most 10 open requests per member. */

  export interface TicketSummary {
    id: string;
    /** Quote this to the team, e.g. "T-7K2M9Q". The API accepts it in place of the id. */
    ref: string;
    kind: Kind;
    category: Category | null;
    subject: string;
    status: Status;
    /** An appeal's decision, "DONATION" for a dispute about one payment, or the course / teacher a complaint is about. */
    targetType: AppealTarget | "DONATION" | "TEACHER" | null;
    targetId: string | null;
    lastMessageAt: string;
    createdAt: string;
    /** A team reply the member hasn't opened. */
    unread: boolean;
  }
  export interface Message {
    id: string;
    authorType: "MEMBER" | "ADMIN" | "SYSTEM";
    /** The team appears as "<first name> from World We Care". */
    authorName: string;
    body: string;
    /** Staff-only note (admin API only; never sent to the member). */
    internal: boolean;
    createdAt: string;
  }
  /** A moderation decision the member can appeal. */
  export interface AppealableDecision {
    targetType: AppealTarget;
    targetId: string;
    label: string;
    reason: string | null;
    decidedAt: string | null;
    /** An appeal about it is already open: reply to that one. */
    appealOpen: boolean;
  }

  /** GET /api/user/support/tickets */
  export interface MyTicketsResponse { tickets: TicketSummary[] }
  /** POST /api/user/support/tickets → 201 TicketResponse. APPEAL needs targetType+targetId from /appealable; DISPUTE may name a donation id as targetId. */
  export interface TicketInput {
    kind: Kind;
    category?: Category;
    subject: string;
    body: string;
    /** A complaint from a course or teacher page: COURSE (course id) or TEACHER (the teacher's user id), with category the same. */
    targetType?: AppealTarget | "TEACHER";
    targetId?: string;
  }
  /** GET /api/user/support/tickets/[id]; POST /[id]/messages { body } (reopens a resolved one); POST /[id]/close. */
  export interface TicketResponse { ticket: TicketSummary; messages: Message[]; canReply: boolean }
  export interface ReplyRequest { body: string }
  /** GET /api/user/support/appealable */
  export interface AppealableResponse { decisions: AppealableDecision[] }

  /* ── Admin: support.manage sees everything; finance.donations sees DISPUTE tickets only ── */
  export type Filter = "ACTIVE" | "OPEN" | "WAITING_MEMBER" | "RESOLVED" | "CLOSED" | "ALL";
  export interface Agent { id: string; name: string }
  /** GET /api/admin/support/tickets?filter=&kind=&assigned=me|none&q=&page=&perPage= */
  export interface AdminListResponse {
    filter: Filter;
    counts: Record<Filter, number>;
    total: number;
    page: number;
    perPage: number;
    /** Admins tickets can be assigned to (support.manage). */
    agents: Agent[];
    items: {
      id: string; ref: string; kind: Kind; category: Category | null; subject: string; status: Status; priority: Priority;
      targetType: string | null;
      /** Team it was escalated to (a permission key, e.g. "finance.donations"); null = support. */
      escalatedTo: string | null;
      member: { id: string; name: string; email: string };
      assignedTo: Agent | null;
      lastMessageAt: string; createdAt: string;
    }[];
  }
  /** GET /api/admin/support/tickets/[id]; also returned by PATCH and by POST /messages. */
  export interface AdminTicketResponse {
    ticket: {
      id: string; ref: string; kind: Kind; category: Category | null; subject: string; status: Status; priority: Priority;
      targetType: string | null; targetId: string | null;
      /** Admin page for what it is about (the removed post, the course, the payment…). */
      targetLink: string | null;
      escalatedTo: string | null;
      escalatedAt: string | null;
      assignedTo: Agent | null;
      lastMessageAt: string; resolvedAt: string | null; closedAt: string | null; createdAt: string;
    };
    member: { id: string; name: string; email: string; memberSince: string; status: "ACTIVE" | "DEACTIVATED" | "BANNED"; otherTickets: number };
    messages: Message[];
    agents: Agent[];
    history: { id: string; reason: string | null; changes: unknown; adminName: string; createdAt: string }[];
  }
  /** POST /api/admin/support/tickets/[id]/messages. Replies notify the member and set WAITING_MEMBER unless `status` is given. */
  export interface AdminReplyRequest { body: string; internal?: boolean; status?: "OPEN" | "RESOLVED" | "CLOSED" }
  /** PATCH /api/admin/support/tickets/[id]. */
  /** PATCH answers with AdminTicketResponse plus `leftQueue: true` when the change took the ticket out of this admin's queue (a team handing it back). */
  /** `escalateTo`: hand to another team (support.manage only), or null to hand back. `note` goes on the ticket as a staff note. */
  export interface AdminUpdateRequest { status?: Status; priority?: Priority; assignedToId?: string | null; escalateTo?: string | null; note?: string }
}

/* ═════════════════════════════════════════════════════════════════
 * Notifications: preferences and announcements (docs/features/notifications.md)
 * ═════════════════════════════════════════════════════════════════ */
export namespace NotificationSettings {
  /**
   * Notification types by group. CRISIS_ALERT and SYSTEM belong to no group and can't be muted.
   * social: POST_LIKE, POST_COMMENT, COMMENT_REPLY, FOLLOW · messages: CHAT_*, DIRECT_MESSAGE ·
   * events: EVENT_* · submissions: PLACE_*, PETITION_*, CAMPAIGN_*, TOWN_HERO_*, GROUP_UPDATE ·
   * confessions: CONFESSION_UPDATE (reactions, comments, decisions) ·
   * money: DONATION_RECEIVED, PAYOUT_* · cavalry: AID_UPDATE · education: COURSE_UPDATE, CLASS_REMINDER ·
   * account: VERIFICATION_UPDATE, SUPPORT_UPDATE · announcements: ANNOUNCEMENT.
   */
  export type Group = "social" | "messages" | "events" | "submissions" | "confessions" | "money" | "cavalry" | "education" | "account" | "announcements";
  /**
   * The in-app list keeps every notification; these decide push and email only. Email exists only for
   * `emailGroups` (all but messages and submissions). Email for social and confessions is off until the
   * member turns it on, and sends at most one email an hour per conversation; the others default on.
   */
  export interface Prefs { push: Record<Group, boolean>; email: Record<Group, boolean> }
  /** GET /api/user/settings/notifications; PUT takes PrefsUpdate (merged) and returns the same. */
  export interface PrefsResponse { prefs: Prefs; groups: Group[]; emailGroups: Group[] }
  export interface PrefsUpdate { push?: Partial<Record<Group, boolean>>; email?: Partial<Record<Group, boolean>> }

  /* ── Admin: announcements (members.announce) ── */
  export type Audience = "ALL" | "TEACHERS" | "RESPONDERS" | "ORGANIZATIONS" | "PARENTS" | "STUDENTS";
  export interface Announcement {
    id: string; title: string; body: string; actionUrl: string | null; audience: Audience;
    sentByName: string; recipientCount: number; createdAt: string;
  }
  /** GET /api/admin/announcements?page= — history plus how many members each audience reaches now. */
  export interface AnnouncementsResponse { items: Announcement[]; total: number; page: number; perPage: number; audiences: Record<Audience, number> }
  /** POST /api/admin/announcements → 201 { id, recipients }. title 3–120, body 3–1000, actionUrl "/path" or https. */
  export interface AnnouncementInput { title: string; body: string; audience: Audience; actionUrl?: string | null }
  export interface AnnouncementSent { id: string; recipients: number }
}

/* ═════════════════════════════════════════════════════════════════
 * Content warnings and the age limit (docs/features/content-warnings.md)
 * ═════════════════════════════════════════════════════════════════ */
export namespace ContentWarnings {
  /**
   * How to show sensitive content to this viewer:
   * - NONE: as normal (not sensitive, it's the viewer's own, or they chose SHOW). Show a small "Sensitive" label when `sensitive`.
   * - WARN: blur photos/video/player behind "Sensitive content: may show injury, violence or death. Tap to view."
   * - SIGN_IN: signed out. Members are 18 or over, so signing in is the age check. Photos and video aren't sent
   *   (images [], video null, photoUrl null, live watchUrl null); show "Sign in to see this. Members are 18 or over."
   */
  export type Gate = "NONE" | "WARN" | "SIGN_IN";
  /** The member's choice: WARN (default), SHOW straight away, HIDE from feeds and lists (opened directly it is WARN). */
  export type Pref = "WARN" | "SHOW" | "HIDE";
  /** GET /api/user/settings/sensitive-content; PUT takes { pref } and returns the same. */
  export interface SettingResponse { pref: Pref }
  export type Kind = "post" | "stream" | "aid";
  /** PUT /api/user/content/sensitive — the author, on their own post, broadcast or help request. 403 to remove a locked one. */
  export interface OwnRequest { kind: Kind; id: string; sensitive: boolean }
  /**
   * PUT /api/admin/content/sensitive — posts: community.posts; broadcasts: live.moderate; help requests: the section's
   * permission. Adding locks it and tells the author; removing unlocks it.
   */
  export interface AdminRequest { kind: Kind; id: string; sensitive: boolean; reason?: string }
  export interface Result { sensitive: boolean; sensitiveLocked: boolean }
}

/* ═════════════════════════════════════════════════════════════════
 * Unusual activity (docs/features/activity-monitor.md) — admin only, members.manage
 * ═════════════════════════════════════════════════════════════════ */
export namespace ActivityMonitor {
  /**
   * REPORTED: content reported by 3+ different members in 7 days · BLOCKED: blocked by 3+ members in 7 days ·
   * STRANGERS: started 10+ new conversations in 24 hours · NEW_AND_BUSY: account under 3 days old with 20+ posts and comments ·
   * BANNED_WORDS: 3+ confessions or help requests held for banned words in 7 days · REFUNDS: 2+ of their donations refunded
   * or disputed in 30 days · QUICK_PAYOUT: asked for a payout within 14 days of joining.
   */
  export type SignalKind = "REPORTED" | "BLOCKED" | "STRANGERS" | "NEW_AND_BUSY" | "BANNED_WORDS" | "REFUNDS" | "QUICK_PAYOUT";
  export interface Signal { kind: SignalKind; count: number; weight: number }
  export type Status = "OPEN" | "REVIEWED";
  export interface Flag {
    id: string;
    user: { id: string; displayName: string; email: string; avatarUrl: string | null; createdAt: string; lastLoginAt: string | null; isActive: boolean; suspendedUntil: string | null };
    /** Sum of weights; higher = look first. */
    score: number;
    signals: Signal[];
    status: Status;
    firstSeenAt: string;
    lastSeenAt: string;
    reviewedAt: string | null;
    reviewedBy: string | null;
    reviewNote: string | null;
  }
  /** GET /api/admin/activity?status=OPEN|REVIEWED|ALL&page=&userId= (userId: that member's flag only). */
  export interface ListResponse {
    status: Status | "ALL";
    counts: Record<Status, number>;
    total: number; page: number; perPage: number;
    /** When this server process last checked (hourly). Null right after a restart. */
    lastScanAt: string | null;
    rules: Record<SignalKind, { windowDays?: number; accountDays?: number; min: number; weight: number }>;
    items: Flag[];
  }
  /** POST /api/admin/activity/scan → check now. */
  export interface ScanResponse { flagged: number; newlyOpen: number; cleared: number }
  /** POST /api/admin/activity/[id]. "review" closes it until the score goes higher (audit log: ACTIVITY_REVIEWED). */
  export interface ReviewRequest { action: "review" | "reopen"; note?: string }
}

// ════════════════════════════════════════════════════════════
// Groups (worldwecare.com/src/lib/groups.ts, /api/user/groups/**)
// ════════════════════════════════════════════════════════════

export namespace Groups {
  export type GroupStatus = "PENDING" | "APPROVED" | "REJECTED" | "REMOVED";
  export type GroupRole = "OWNER" | "MODERATOR" | "MEMBER";
  export interface CategoryRef { id: string; name: string; slug: string; emoji: string | null; color: string | null }

  export interface GroupCard {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    coverUrl: string | null;
    status: GroupStatus;
    memberCount: number;
    /** Missions running right now. */
    liveMissions: number;
    category: CategoryRef | null;
    createdAt: string;
    /** The viewer's place in it; null when not a member. */
    myRole: GroupRole | null;
  }

  /** A mission is a campaign started in the group. */
  export interface Mission {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    coverUrl: string | null;
    supporterCount: number;
    startedBy: string | null;
    publishedAt: string | null;
    startsAt?: string | null;
    endsAt: string | null;
    meetingPlace?: string | null;
    respondersNeeded?: number | null;
    responderCount?: number;
    category: CategoryRef | null;
  }

  export interface GroupPetition {
    id: string;
    slug: string;
    title: string;
    target: string;
    coverUrl: string | null;
    goal: number | null;
    signatureCount: number;
    open: boolean;
    note: string | null;
    sharedBy: string;
    sharedAt: string;
    /** When the group's vote backed it; null while it's up for a vote. */
    endorsedAt: string | null;
    canRemove: boolean;
  }

  /** A petition posted into the group and up for the members' vote. Backed at `needed` supports (two thirds of members). */
  export interface VotePetition extends GroupPetition {
    support: number;
    against: number;
    needed: number;
    /** The viewer's vote: true = support, false = not, null = hasn't voted. */
    myVote: boolean | null;
  }

  export interface MemberPreview { id: string; name: string; avatar: string | null; role: GroupRole }

  export interface GroupDetail extends GroupCard {
    about: string;
    /** Only for the creator, when turned down. */
    rejectionReason: string | null;
    creator: { id: string | null; name: string; avatar: string | null };
    currentMissions: Mission[];
    pastMissions: Mission[];
    pastMissionCount: number;
    /** Petitions the group backs (two thirds of members voted to support). */
    petitions: GroupPetition[];
    petitionCount: number;
    /** Backed petitions still collecting: open, before their deadline, short of their goal. */
    openPetitionCount: number;
    /** Members only: petitions still up for a vote. Missing on older servers. */
    votes?: VotePetition[];
    memberPreview: MemberPreview[];
    /** When the viewer may next post a petition here; null = now. */
    nextPetitionAt: string | null;
    cooldownDays: number;
    /** Members only: the group's chat. Null for everyone else. */
    chat: { slug: string; unread: number; last: { authorName: string; body: string; createdAt: string; vote?: boolean; mission?: boolean } | null } | null;
    /** The viewer's missions in this group waiting for review, or turned down. Missing on older servers. */
    myMissionsInReview?: Array<{ id: string; slug: string; title: string; coverUrl: string | null; status: "PENDING" | "REJECTED"; reviewNote: string | null; createdAt: string }>;
  }

  export interface Category extends CategoryRef { description: string | null; groupCount: number }

  /** GET /api/user/groups?category=&q=&page=&take= */
  export interface ListQuery { category?: string; q?: string; page?: number; take?: number }
  export interface ListResponse { groups: GroupCard[] }
  /** GET /api/user/groups/mine */
  export interface MineResponse { groups: GroupCard[] }
  /** GET /api/user/groups/categories */
  export interface CategoriesResponse { categories: Category[] }
  /** GET /api/user/groups/[slug] */
  export interface DetailResponse { group: GroupDetail }
  /** POST /api/user/groups → 201 { slug }. Lands PENDING. */
  export interface CreateRequest { name: string; tagline?: string | null; about: string; categoryId: string; countryId?: string | null; coverUrl?: string | null }
  export interface CreateResponse { slug: string }
  /** POST (join) / DELETE (leave) /api/user/groups/[slug]/join */
  export interface JoinResponse { member: boolean; memberCount: number }
  export interface Member { id: string; name: string; avatar: string | null; role: GroupRole; joinedAt: string; canRemove?: boolean }
  export interface RemovedMember { id: string; name: string; removedAt: string }
  /** GET /api/user/groups/[slug]/members. `removed` and `canManage` for the owner and moderators. */
  export interface MembersResponse { members: Member[]; removed?: RemovedMember[]; canManage?: boolean }
  /** DELETE /api/user/groups/[slug]/members/[userId]: removes them and every petition they posted in the group. */
  export interface RemoveMemberResponse { ok: true; petitionsRemoved: number }
  /** POST /api/user/groups/[slug]/petitions/[petitionId]/vote */
  export interface VoteRequest { support: boolean }
  export interface VoteResponse { ok: true; support: number; against: number; needed: number; endorsed: boolean }
  export interface PetitionChoice { id: string; slug: string; title: string; target: string; coverUrl: string | null; goal: number | null; signatureCount: number; mine: boolean }
  /** GET /api/user/groups/[slug]/petition-choices?q=&petition= */
  export interface PetitionChoicesResponse {
    selected: PetitionChoice | null;
    mine: PetitionChoice[];
    others: PetitionChoice[];
    nextPetitionAt: string | null;
    cooldownDays: number;
  }
  /** POST /api/user/groups/[slug]/petitions. 429 with code COOLDOWN + nextAt when the weekly limit is used. */
  export interface SharePetitionRequest { petitionSlug: string; note?: string | null }
  /** GET /api/user/groups/postable?petition=<slug> */
  export interface PostableGroup { slug: string; name: string; coverUrl: string | null; memberCount: number; alreadyPosted: boolean; nextPetitionAt: string | null }
  export interface PostableResponse { groups: PostableGroup[] }
  /** On GET /api/user/petitions/[slug]: the groups it was posted into, biggest first. */
  export interface SupportedBy {
    total: number;
    groups: Array<{ slug: string; name: string; coverUrl: string | null; memberCount: number; category: CategoryRef | null; sharedAt: string; backedAt?: string }>;
  }
}
