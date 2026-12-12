-- Role-based admin access (requirement section 7).
-- A role is a named list of permission keys (see src/lib/admin-permissions.ts).
-- An admin can hold several roles. OWNER accounts are the Super Admins and
-- don't need roles.

-- CreateTable
CREATE TABLE `admin_team_roles` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `description` VARCHAR(300) NULL,
    `permissions` JSON NOT NULL,
    `isBuiltIn` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admin_team_roles_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admin_role_assignments` (
    `adminId` VARCHAR(191) NOT NULL,
    `roleId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `admin_role_assignments_roleId_idx`(`roleId`),
    PRIMARY KEY (`adminId`, `roleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `admin_role_assignments` ADD CONSTRAINT `admin_role_assignments_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admin_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `admin_role_assignments` ADD CONSTRAINT `admin_role_assignments_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `admin_team_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- The roles from the requirement, plus two that keep today's Admins and
-- Moderators able to do exactly what they could before.
INSERT INTO `admin_team_roles` (`id`, `name`, `description`, `permissions`, `isBuiltIn`, `createdAt`, `updatedAt`) VALUES
    ('role_community_moderator', 'Community Moderator', 'Community rooms, posts, comments, reports and member complaints.', '["members.view","members.manage","community.posts","community.chat","community.gratitude"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_confession_moderator', 'Confession Moderator', 'Confessions, their comments, reports and categories.', '["members.view","confessions.moderate"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_rescue_admin', 'Rescue Admin', 'Rescue requests, organisations, volunteers and rescue updates.', '["members.view","rescue.manage"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_first_responders_admin', 'First Responders Admin', 'Responder applications, credentials, emergency reports and complaints.', '["members.view","responders.manage"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_education_admin', 'Education Admin', 'Teachers, students, courses and course categories.', '["members.view","education.manage"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_finance_admin', 'Finance Admin', 'Donations, refunds, payouts and financial reports.', '["members.view","finance.donations","finance.payouts"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_live_moderator', 'Live Streaming Moderator', 'Active broadcasts, reported streams, streaming bans and categories.', '["members.view","live.moderate"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_support_admin', 'Customer Support Admin', 'Support tickets, complaints, disputes and account problems.', '["members.view","members.manage","support.manage"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_general_admin', 'General Admin', 'Everything except the team, permanent deletes, the Stripe keys and ffmpeg. Given to every account that was an Admin before roles existed.', '["members.view","members.manage","members.accounts","community.posts","community.chat","community.gratitude","confessions.moderate","content.articles","content.events","content.petitions","content.campaigns","content.places","content.townHeroes","content.library","content.reflections","content.delete","live.moderate","live.settings","rescue.manage","responders.manage","education.manage","finance.donations","finance.payouts","support.manage","system.settings","system.geography","system.translations"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
    ('role_general_moderator', 'General Moderator', 'All moderation and content work, without money, settings, deleting or member emails. Given to every account that was a Moderator before roles existed.', '["members.view","members.manage","community.posts","community.chat","community.gratitude","confessions.moderate","content.articles","content.events","content.petitions","content.campaigns","content.places","content.townHeroes","content.library","content.reflections","live.moderate","rescue.manage","responders.manage","education.manage","support.manage","system.geography","system.translations"]', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3))
;

-- Existing accounts keep their access: Admin -> General Admin,
-- Moderator -> General Moderator. Owners are Super Admins already.
INSERT INTO `admin_role_assignments` (`adminId`, `roleId`, `createdAt`)
    SELECT `id`, 'role_general_admin', CURRENT_TIMESTAMP(3) FROM `admin_users` WHERE `role` = 'ADMIN';
INSERT INTO `admin_role_assignments` (`adminId`, `roleId`, `createdAt`)
    SELECT `id`, 'role_general_moderator', CURRENT_TIMESTAMP(3) FROM `admin_users` WHERE `role` = 'MODERATOR';

-- New audit-log actions for role changes.
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED') NOT NULL;

-- Deleting an admin account used to delete every audit-log entry that
-- admin made (ON DELETE CASCADE). Keep the entries; the admin shows as
-- deleted instead.
ALTER TABLE `admin_action_logs` DROP FOREIGN KEY `admin_action_logs_adminId_fkey`;
ALTER TABLE `admin_action_logs` MODIFY `adminId` VARCHAR(191) NULL;
ALTER TABLE `admin_action_logs` ADD CONSTRAINT `admin_action_logs_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admin_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
