-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_UPDATE_APPROVED', 'VERIFICATION_UPDATE_REJECTED', 'VERIFICATION_DOCUMENT_VIEWED', 'ADMIN_CHANGE', 'CONFESSION_REMOVED', 'CONFESSION_RESTORED', 'CONFESSION_COMMENT_REMOVED', 'CONFESSION_COMMENT_RESTORED', 'CONFESSION_AUTHOR_REVEALED', 'CONFESSION_POSTING_BLOCKED', 'CONFESSION_POSTING_UNBLOCKED', 'AID_REQUEST_APPROVED', 'AID_REQUEST_REMOVED', 'AID_REQUEST_RESTORED', 'AID_REQUEST_STATUS_CHANGED', 'AID_UPDATE_REMOVED', 'AID_REPORT_CLOSED', 'COURSE_APPROVED', 'COURSE_REJECTED', 'COURSE_REMOVED', 'COURSE_RESTORED', 'COURSE_MATERIAL_REMOVED', 'COURSE_REVIEW_HIDDEN', 'COURSE_REVIEW_RESTORED', 'CONTENT_MARKED_SENSITIVE', 'CONTENT_UNMARKED_SENSITIVE', 'ACTIVITY_REVIEWED', 'SUPPORT_TICKET_UPDATED', 'ANNOUNCEMENT_SENT', 'USER_SUSPENDED', 'USER_UNSUSPENDED', 'GROUP_APPROVED', 'GROUP_REJECTED', 'GROUP_REMOVED', 'GROUP_RESTORED') NOT NULL;

-- AlterTable
ALTER TABLE `support_tickets` ADD COLUMN `escalatedAt` DATETIME(3) NULL,
    ADD COLUMN `escalatedTo` VARCHAR(40) NULL;

-- CreateIndex
CREATE INDEX `support_tickets_escalatedTo_status_idx` ON `support_tickets`(`escalatedTo`, `status`);


-- "Suspend members" (members.suspend) for the roles the requirement
-- asks to suspend accounts: First Responders, Education and Confession
-- moderators, plus the two general roles. Super Admins have everything.
UPDATE `admin_team_roles`
SET `permissions` = JSON_ARRAY_APPEND(`permissions`, '$', 'members.suspend')
WHERE `id` IN ('role_first_responders_admin', 'role_education_admin', 'role_confession_moderator', 'role_general_admin', 'role_general_moderator')
  AND NOT JSON_CONTAINS(`permissions`, '"members.suspend"');

-- Descriptions, only where nobody has edited them since.
UPDATE `admin_team_roles` SET `description` = 'Confessions, their comments, reports and categories, and suspending repeat offenders.'
WHERE `id` = 'role_confession_moderator' AND `description` = 'Confessions, their comments, reports and categories.';
UPDATE `admin_team_roles` SET `description` = 'Rescue requests, organisations, volunteers, rescue updates, Rescue live categories and volunteer groups.'
WHERE `id` = 'role_rescue_admin' AND `description` = 'Rescue requests, organisations, volunteers and rescue updates.';
UPDATE `admin_team_roles` SET `description` = 'Responder applications, credentials, emergency reports, responder live categories, complaints and suspending accounts.'
WHERE `id` = 'role_first_responders_admin' AND `description` = 'Responder applications, credentials, emergency reports and complaints.';
UPDATE `admin_team_roles` SET `description` = 'Teachers, students, courses, course categories and course complaints, and suspending accounts.'
WHERE `id` = 'role_education_admin' AND `description` = 'Teachers, students, courses and course categories.';
