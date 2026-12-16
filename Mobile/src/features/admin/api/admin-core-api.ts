/**
 * Admin core API. Contract: worldwecare.com/docs/features/admin-core.md
 * (team, users, moderation, chat, live, notifications, settings, email
 * templates, money, media, translations). Auth/login/logout and uploads
 * live in admin-api.ts / video-upload.ts.
 */
import { api, request } from "@/lib/api";
import type { ActivityMonitor as AM, AdminCore as A, ContentWarnings as CW } from "@/types/api-types";

type Ok = { ok: true };
const id$ = (id: string) => encodeURIComponent(id);

/* ── Who am I + dashboard ── */
export const adminMeApi = {
  /** 401 when signed out or deactivated. */
  me: () => api.get<A.AdminMeResponse>("/api/admin/auth/me"),
};

export const dashboardAdmin = {
  /** Counters, review-queue counts per area and recent activity, in one call. */
  get: () => api.get<A.AdminDashboardResponse>("/api/admin/dashboard"),
};

/* ── Email logs (every send attempt, newest first) ── */
export const emailLogsAdmin = {
  list: (q: A.AdminEmailLogListQuery) => api.get<A.AdminEmailLogListResponse>("/api/admin/email-logs", { ...q }),
  get: (id: string) => api.get<A.AdminEmailLogItemResponse>(`/api/admin/email-logs/${id$(id)}`),
};

/* ── Team (admin accounts) ── */
export const teamAdmin = {
  list: (q: A.AdminTeamListQuery) => api.get<A.AdminTeamListResponse>("/api/admin/admins", { ...q }),
  /** Super Admin only. Send `superAdmin` or `roleIds`. Returns the one-time initial password. */
  create: (b: A.AdminTeamCreateRequest) => api.post<A.AdminTeamCreateResponse>("/api/admin/admins", b),
  get: (id: string) => api.get<A.AdminTeamItemResponse>(`/api/admin/admins/${id$(id)}`),
  /** Self: name/email. Others, or any access change: Super Admin. */
  update: (id: string, b: A.AdminTeamUpdateRequest) => api.put<A.AdminTeamItemResponse>(`/api/admin/admins/${id$(id)}`, b),
  /** OWNER only; DELETE with a JSON body { reason }. */
  remove: (id: string, b: A.AdminTeamDeleteRequest) => api.delete<Ok>(`/api/admin/admins/${id$(id)}`, b),
  resetPassword: (id: string, b: A.AdminTeamResetPasswordRequest) =>
    api.post<A.AdminTeamResetPasswordResponse>(`/api/admin/admins/${id$(id)}/reset-password`, b),
  status: (id: string, b: A.AdminTeamStatusRequest) => api.post<A.AdminTeamItemResponse>(`/api/admin/admins/${id$(id)}/status`, b),
};

/* ── Roles (Super Admin only) ── */
export const rolesAdmin = {
  /** Every role, plus the permission catalogue (`groups`) the editor shows. */
  list: () => api.get<A.AdminRolesListResponse>("/api/admin/roles"),
  get: (id: string) => api.get<A.AdminRoleDetailResponse>(`/api/admin/roles/${id$(id)}`),
  create: (b: A.AdminRoleSaveRequest) => api.post<A.AdminRoleItemResponse>("/api/admin/roles", b),
  update: (id: string, b: Partial<A.AdminRoleSaveRequest>) => api.put<A.AdminRoleItemResponse>(`/api/admin/roles/${id$(id)}`, b),
  /** Refused (400) while anyone holds the role. */
  remove: (id: string) => api.delete<Ok>(`/api/admin/roles/${id$(id)}`),
};

/* ── Members ── */
export const usersAdmin = {
  list: (q: A.AdminUserListQuery) => api.get<A.AdminUserListResponse>("/api/admin/users", { ...q }),
  create: (b: A.AdminUserCreateRequest) => api.post<A.AdminUserItemResponse>("/api/admin/users", b),
  get: (id: string) => api.get<A.AdminUserItemResponse>(`/api/admin/users/${id$(id)}`),
  update: (id: string, b: A.AdminUserUpdateRequest) => api.put<A.AdminUserItemResponse>(`/api/admin/users/${id$(id)}`, b),
  /** Permanent. DELETE with a JSON body { reason }. */
  remove: (id: string, b: A.AdminUserDeleteRequest) => api.delete<Ok>(`/api/admin/users/${id$(id)}`, b),
  activity: (id: string, q: A.AdminUserActivityQuery) => api.get<A.AdminUserActivityResponse>(`/api/admin/users/${id$(id)}/activity`, { ...q }),
  resetPassword: (id: string) => api.post<A.AdminUserEmailResponse>(`/api/admin/users/${id$(id)}/reset-password`),
  sendEmail: (id: string, b: A.AdminUserSendEmailRequest) => api.post<A.AdminUserEmailResponse>(`/api/admin/users/${id$(id)}/send-email`, b),
  status: (id: string, b: A.AdminUserStatusRequest) => api.post<A.AdminUserItemResponse>(`/api/admin/users/${id$(id)}/status`, b),
};

/* ── Unusual activity (members.manage) ── */
export interface ActivityListQuery {
  /** Default OPEN. */
  status?: AM.Status | "ALL";
  page?: number;
  /** That member's flag only (the member screen's card). */
  userId?: string;
}
export const activityAdmin = {
  /** Highest score first; `counts` per status for the tabs. */
  list: (q: ActivityListQuery) => api.get<AM.ListResponse>("/api/admin/activity", { ...q }),
  /** Check every member now instead of waiting for the hourly check. */
  scan: () => api.post<AM.ScanResponse>("/api/admin/activity/scan"),
  /** "review" closes it until the score goes higher (audit log: ACTIVITY_REVIEWED); "reopen" puts it back. */
  review: (id: string, b: AM.ReviewRequest) => api.post<Ok>(`/api/admin/activity/${id$(id)}`, b),
};

/* ── Audit log (system.audit) ── */
export interface AdminAuditListQuery extends A.AdminPageQuery {
  adminId?: string;
  action?: string;
  /** Only actions taken on this member. */
  targetUserId?: string;
  /** Searches the reason and the member's name or email. */
  q?: string;
  from?: string;
  to?: string;
}
export const auditAdmin = {
  /** Newest first; `actions` lists every action value the filter can use. */
  list: (q: AdminAuditListQuery) => api.get<A.AdminAuditListResponse>("/api/admin/audit-log", { ...q }),
};

/* ── Post moderation ── */
export const postsAdmin = {
  list: (q: A.AdminPostListQuery) => api.get<A.AdminPostListResponse>("/api/admin/posts", { ...q }),
  stats: () => api.get<A.AdminPostStats>("/api/admin/posts/stats"),
  get: (id: string) => api.get<A.AdminPostDetailResponse>(`/api/admin/posts/${id$(id)}`),
  /** Permanent purge — OWNER only. */
  purge: (id: string) => api.delete<A.AdminPostPurgeResponse>(`/api/admin/posts/${id$(id)}`),
  action: (id: string, b: A.AdminPostActionRequest) => api.post<Ok>(`/api/admin/posts/${id$(id)}/action`, b),
  commentAction: (id: string, b: A.AdminCommentActionRequest) => api.post<Ok>(`/api/admin/posts/comments/${id$(id)}/action`, b),
  reports: (q: A.AdminReportListQuery) => api.get<A.AdminReportListResponse>("/api/admin/posts/reports", { ...q }),
  resolveReport: (id: string, b: A.AdminReportResolveRequest) => api.post<Ok>(`/api/admin/posts/reports/${id$(id)}`, b),
  reportCount: () => api.get<A.AdminReportCountResponse>("/api/admin/posts/reports/count"),
};

/* ── Content warnings (posts, broadcasts, help requests) ── */
export const contentWarningsAdmin = {
  /** Adding locks it (the author can't remove it) and tells the author; removing unlocks it. */
  set: (b: CW.AdminRequest) => api.put<CW.Result>("/api/admin/content/sensitive", b),
};

/* ── Reports on everything except feed posts and places ── */
export const commentReportsAdmin = {
  list: (q: A.AdminCommentReportListQuery) => api.get<A.AdminCommentReportListResponse>("/api/admin/comment-reports", { ...q }),
  /** removeComment only with action "resolve"; 409 when the report is already closed. */
  act: (id: string, b: A.AdminCommentReportActionRequest) => api.patch<A.AdminCommentReportActionResponse>(`/api/admin/comment-reports/${id$(id)}`, b),
};

/* ── Banned words ── */
export const bannedWordsAdmin = {
  list: () => api.get<A.AdminBannedWordsResponse>("/api/admin/banned-words"),
  /** `words` accepts several, separated by commas or new lines. */
  add: (b: A.AdminBannedWordsAddRequest) => api.post<A.AdminBannedWordsAddResponse>("/api/admin/banned-words", b),
  remove: (id: string) => api.delete<Ok>(`/api/admin/banned-words/${id$(id)}`),
};

/* ── Chat rooms ── */
export const chatAdmin = {
  categories: () => api.get<A.AdminChatCategoriesResponse>("/api/admin/chat/categories"),
  createCategory: (b: A.AdminChatCategoryCreateRequest) => api.post<A.AdminChatCreatedResponse>("/api/admin/chat/categories", b),
  updateCategory: (id: string, b: A.AdminChatCategoryUpdateRequest) => api.patch<Ok>(`/api/admin/chat/categories/${id$(id)}`, b),
  removeCategory: (id: string) => api.delete<Ok>(`/api/admin/chat/categories/${id$(id)}`),
  rooms: (q: A.AdminChatRoomListQuery) => api.get<A.AdminChatRoomListResponse>("/api/admin/chat/rooms", { ...q }),
  createRoom: (b: A.AdminChatRoomInput) => api.post<A.AdminChatRoomCreatedResponse>("/api/admin/chat/rooms", b),
  room: (id: string) => api.get<A.AdminChatRoomDetailResponse>(`/api/admin/chat/rooms/${id$(id)}`),
  updateRoom: (id: string, b: A.AdminChatRoomInput) => api.patch<Ok>(`/api/admin/chat/rooms/${id$(id)}`, b),
  removeRoom: (id: string) => api.delete<Ok>(`/api/admin/chat/rooms/${id$(id)}`),
  members: (roomId: string, q: A.AdminChatMembersQuery = {}) => api.get<A.AdminChatMembersResponse>(`/api/admin/chat/rooms/${id$(roomId)}/members`, { ...q }),
  updateMember: (roomId: string, memberId: string, b: A.AdminChatMemberUpdateRequest) =>
    api.patch<Ok>(`/api/admin/chat/rooms/${id$(roomId)}/members/${id$(memberId)}`, b),
  removeMember: (roomId: string, memberId: string) => api.delete<Ok>(`/api/admin/chat/rooms/${id$(roomId)}/members/${id$(memberId)}`),
  messages: (roomId: string, q: A.AdminChatMessagesQuery) => api.get<A.AdminChatMessagesResponse>(`/api/admin/chat/rooms/${id$(roomId)}/messages`, { ...q }),
  messageAction: (roomId: string, messageId: string, b: A.AdminChatMessageActionRequest) =>
    api.patch<Ok>(`/api/admin/chat/rooms/${id$(roomId)}/messages/${id$(messageId)}`, b),
  /** Hard delete. */
  removeMessage: (roomId: string, messageId: string) => api.delete<Ok>(`/api/admin/chat/rooms/${id$(roomId)}/messages/${id$(messageId)}`),
};

/* ── Live broadcasts ── */
export const liveAdmin = {
  list: (q: A.AdminLiveListQuery) => api.get<A.AdminLiveListResponse>("/api/admin/live", { ...q }),
  end: (id: string, b: A.AdminLiveEndRequest) => api.post<A.AdminLiveEndResponse>(`/api/admin/live/${id$(id)}/end`, b),
  /** Ended broadcasts only: nobody can watch the recording afterwards. */
  removeRecording: (id: string, reason?: string) => api.delete<Ok & { removed: boolean }>(`/api/admin/live/${id$(id)}/recording`, { reason }),
  /** Always send `allowed` — omitting it blocks the member. */
  setOwner: (userId: string, b: A.AdminLiveOwnerRequest) => api.post<A.AdminLiveOwnerResponse>(`/api/admin/live/owner/${id$(userId)}`, b),
};

/* ── Admin bell ── */
export const adminNotificationsApi = {
  list: () => api.get<A.AdminBellPayload>("/api/admin/notifications"),
  read: (b: A.AdminNotificationsReadRequest) => api.post<A.AdminNotificationsReadResponse>("/api/admin/notifications/read", b),
  /** SSE stream path (`event: bell`). The app polls `list` instead (see notifications screen). */
  streamPath: "/api/admin/notifications/stream",
};

/* ── Settings (flat key → value bodies; masked secrets are never sent back) ── */
export type SettingsGroup = "general" | "email" | "storage" | "cache" | "stream";
export const settingsAdmin = {
  general: () => api.get<A.AdminGeneralSettingsResponse>("/api/admin/settings/general"),
  saveGeneral: (b: A.AdminGeneralSettings) => api.put<A.AdminSettingsSaveResponse>("/api/admin/settings/general", b),
  email: () => api.get<A.AdminEmailSettingsResponse>("/api/admin/settings/email"),
  saveEmail: (b: A.AdminEmailSettings) => api.put<A.AdminSettingsSaveResponse>("/api/admin/settings/email", b),
  storage: () => api.get<A.AdminStorageSettingsResponse>("/api/admin/settings/storage"),
  saveStorage: (b: A.AdminStorageSettings) => api.put<A.AdminSettingsSaveResponse>("/api/admin/settings/storage", b),
  cache: () => api.get<A.AdminCacheSettingsResponse>("/api/admin/settings/cache"),
  saveCache: (b: A.AdminCacheSettings) => api.put<A.AdminCacheSaveResponse>("/api/admin/settings/cache", b),
  purgeCache: () => api.delete<A.AdminCachePurgeResponse>("/api/admin/settings/cache"),
  stream: () => api.get<A.AdminStreamSettingsResponse>("/api/admin/settings/stream"),
  /** OWNER / ADMIN only. */
  saveStream: (b: A.AdminStreamSettings) => api.put<A.AdminSettingsSaveResponse>("/api/admin/settings/stream", b),
  /** Connection check against the streaming server. */
  streamHealth: () => api.post<A.AdminStreamHealth>("/api/admin/settings/stream"),
  /** Generic save for the settings screen: only the changed keys are sent. */
  saveGroup: (group: SettingsGroup, body: Record<string, string | number | boolean>) =>
    api.put<A.AdminSettingsSaveResponse>(`/api/admin/settings/${group}`, body),
  /** Upload limits currently in force for admin video uploads. */
  videoLimits: () => api.get<A.AdminVideoLimitsResponse>("/api/admin/upload/video"),
};

/* ── Email templates ── */
export const emailTemplatesAdmin = {
  list: () => api.get<A.AdminEmailTemplateListResponse>("/api/admin/email-templates"),
  create: (b: A.AdminEmailTemplateCreateRequest) => api.post<A.AdminEmailTemplateItemResponse>("/api/admin/email-templates", b),
  get: (id: string) => api.get<A.AdminEmailTemplateItemResponse>(`/api/admin/email-templates/${id$(id)}`),
  update: (id: string, b: A.AdminEmailTemplateUpdateRequest) => api.put<A.AdminEmailTemplateItemResponse>(`/api/admin/email-templates/${id$(id)}`, b),
  remove: (id: string) => api.delete<Ok>(`/api/admin/email-templates/${id$(id)}`),
  test: (id: string, b: A.AdminEmailTemplateTestRequest) =>
    request<A.AdminEmailTemplateTestResponse | A.AdminEmailTemplateTestFailure>(`/api/admin/email-templates/${id$(id)}/test`, { method: "POST", body: b }),
};

/* ── Money (OWNER/ADMIN; payment settings save/test: OWNER) ── */
export const moneyAdmin = {
  paymentSettings: () => api.get<A.AdminPaymentSettingsResponse>("/api/admin/payments/settings"),
  savePaymentSettings: (b: A.AdminPaymentSettingsUpdateRequest) => api.put<A.AdminPaymentSettingsResponse>("/api/admin/payments/settings", b),
  testStripe: (b: A.AdminPaymentTestRequest) => api.post<A.AdminPaymentTestResponse>("/api/admin/payments/test", b),
  payouts: (q: A.AdminPayoutListQuery) => api.get<A.AdminPayoutListResponse>("/api/admin/payouts", { ...q }),
  /** Viewing decrypts the bank details and is written to the audit log. */
  payout: (id: string) => api.get<A.AdminPayoutDetailResponse>(`/api/admin/payouts/${id$(id)}`),
  payoutAction: (id: string, b: A.AdminPayoutActionRequest) => api.put<Ok>(`/api/admin/payouts/${id$(id)}`, b),
  donations: (q: A.AdminDonationListQuery) => api.get<A.AdminDonationListResponse>("/api/admin/donations", { ...q }),
  refund: ({ id, ...b }: { id: string } & A.AdminRefundRequest) => api.post<Ok>(`/api/admin/donations/${id$(id)}/refund`, b),
  /** A paid course fee whose place isn't active: enrol them by hand. */
  enrol: (id: string) => api.post<{ enrolled: boolean }>(`/api/admin/donations/${id$(id)}/enrol`),
};

/* ── Media (ffmpeg) ── */
export const mediaAdmin = {
  ffmpeg: () => api.get<A.AdminFfmpegStatus>("/api/admin/ffmpeg"),
  /** OWNER only; can take minutes. */
  installFfmpeg: (b: A.AdminFfmpegInstallRequest) =>
    request<A.AdminFfmpegInstallResponse>("/api/admin/ffmpeg/install", { method: "POST", body: b, timeoutMs: 320_000 }),
  /** OWNER only: forget the managed install. */
  removeFfmpeg: () => api.delete<Ok>("/api/admin/ffmpeg"),
};

/* ── Translations ── */
export const translationsAdmin = {
  locales: () => api.get<A.AdminLocalesResponse>("/api/admin/translations/locales"),
  postLocales: (b: A.AdminLocalesPostRequest) => api.post<A.AdminLocalesSyncResponse | A.AdminLocalesKeyResponse | Ok>("/api/admin/translations/locales", b),
  strings: (q: A.AdminStringsQuery) => api.get<A.AdminStringsResponse>("/api/admin/translations/strings", { ...q }),
  saveString: (b: A.AdminStringSaveRequest) => api.post<Ok>("/api/admin/translations/strings", b),
  /** Machine translation via Google; long-running. */
  translate: (b: A.AdminTranslateRequest) =>
    request<A.AdminTranslateResponse>("/api/admin/translations/translate", { method: "POST", body: b, timeoutMs: 320_000 }),
  /** Dry run unless apply:true; prune:true needs OWNER/ADMIN. */
  extract: (b: A.AdminExtractRequest) => request<A.AdminExtractResponse>("/api/admin/translations/extract", { method: "POST", body: b, timeoutMs: 320_000 }),
  contentHealth: (probe?: string) => api.get<A.AdminContentHealth>("/api/admin/translations/content", { probe }),
};
