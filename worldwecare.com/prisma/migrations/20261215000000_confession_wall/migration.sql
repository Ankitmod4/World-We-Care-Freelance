-- Confession Wall rebuild (requirement: Confession Wall; questions 2.1–2.4).
-- New: REMOVED status, held reason and edit time on confessions, soft
-- removal on confession comments, a per-member posting block, the
-- wall's own report table, and new enum values. Nothing existing is
-- dropped; existing confessions keep their status.

-- AlterTable
ALTER TABLE `users` ADD COLUMN `confessionsBlockedAt` DATETIME(3) NULL,
    ADD COLUMN `confessionsBlockedReason` TEXT NULL;

-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_DOCUMENT_VIEWED', 'CONFESSION_REMOVED', 'CONFESSION_RESTORED', 'CONFESSION_COMMENT_REMOVED', 'CONFESSION_COMMENT_RESTORED', 'CONFESSION_AUTHOR_REVEALED', 'CONFESSION_POSTING_BLOCKED', 'CONFESSION_POSTING_UNBLOCKED') NOT NULL;

-- AlterTable
ALTER TABLE `admin_notifications` MODIFY `type` ENUM('USER_SIGNED_UP', 'USER_EMAIL_VERIFIED', 'USER_BANNED', 'USER_DELETED', 'POST_REPORTED', 'POST_REMOVED', 'CONFESSION_PENDING', 'EVENT_PENDING', 'PLACE_PENDING', 'PLACE_REPORTED', 'PETITION_PENDING', 'CAMPAIGN_PENDING', 'VERIFICATION_PENDING', 'CONFESSION_REPORTED') NOT NULL;

-- AlterTable
ALTER TABLE `user_notifications` MODIFY `type` ENUM('CHAT_REPLY', 'CHAT_MENTION', 'CHAT_REACTION', 'CRISIS_ALERT', 'POST_LIKE', 'POST_COMMENT', 'FOLLOW', 'DIRECT_MESSAGE', 'EVENT_APPROVED', 'EVENT_REJECTED', 'EVENT_CANCELLED', 'EVENT_UPDATED', 'EVENT_REMINDER', 'COMMENT_REPLY', 'PLACE_APPROVED', 'PLACE_REJECTED', 'PETITION_APPROVED', 'PETITION_REJECTED', 'CAMPAIGN_APPROVED', 'CAMPAIGN_REJECTED', 'DONATION_RECEIVED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'TOWN_HERO_APPROVED', 'TOWN_HERO_REJECTED', 'VERIFICATION_UPDATE', 'CONFESSION_UPDATE', 'SYSTEM') NOT NULL;

-- AlterTable
ALTER TABLE `confessions` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `heldReason` VARCHAR(20) NULL,
    MODIFY `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'REMOVED') NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE `confession_comments` ADD COLUMN `removedAt` DATETIME(3) NULL,
    ADD COLUMN `removedBy` VARCHAR(191) NULL,
    ADD COLUMN `removedReason` TEXT NULL;

-- CreateTable
CREATE TABLE `confession_reports` (
    `id` VARCHAR(191) NOT NULL,
    `targetType` ENUM('CONFESSION', 'COMMENT') NOT NULL,
    `targetId` VARCHAR(191) NOT NULL,
    `confessionId` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NULL,
    `reason` ENUM('SPAM', 'HARASSMENT', 'HATE_SPEECH', 'SELF_HARM', 'ADULT_CONTENT', 'MISINFORMATION', 'OFF_TOPIC', 'OTHER') NOT NULL,
    `notes` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `openKey` VARCHAR(191) NULL,
    `snapshot` TEXT NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `isAnonymous` BOOLEAN NOT NULL DEFAULT true,
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolution` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `confession_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `confession_reports_confessionId_idx`(`confessionId`),
    INDEX `confession_reports_targetType_targetId_status_idx`(`targetType`, `targetId`, `status`),
    UNIQUE INDEX `confession_reports_reporterId_openKey_key`(`reporterId`, `openKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;


-- Launch categories (question 2.4, our suggestion), only on a wall that
-- has none yet. Admins rename, hide or add more in Admin -> Confessions.
INSERT INTO `confession_categories` (`id`, `name`, `slug`, `emoji`, `sortOrder`, `isActive`, `createdAt`, `updatedAt`)
SELECT c.id, c.name, c.slug, c.emoji, c.sortOrder, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM (
  SELECT 'confcat_personal' AS id, 'Personal' AS name, 'personal' AS slug, '💭' AS emoji, 10 AS sortOrder
  UNION ALL SELECT 'confcat_family', 'Family', 'family', '🏠', 20
  UNION ALL SELECT 'confcat_work', 'Work', 'work', '💼', 30
  UNION ALL SELECT 'confcat_school', 'School', 'school', '🎒', 40
  UNION ALL SELECT 'confcat_health', 'Health', 'health', '🩺', 50
  UNION ALL SELECT 'confcat_injustice', 'Injustice', 'injustice', '⚖️', 60
  UNION ALL SELECT 'confcat_gratitude', 'Gratitude', 'gratitude', '🙏', 70
  UNION ALL SELECT 'confcat_other', 'Other', 'other', '✳️', 80
) AS c
WHERE NOT EXISTS (SELECT 1 FROM `confession_categories`);
