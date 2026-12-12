-- Verification: one shared application flow for first responders, teachers
-- and rescue organisations, with private documents (requirement sections 3, 4.3, 6).
-- Three new tables and a few new enum values. Nothing existing changes.

-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_DOCUMENT_VIEWED') NOT NULL;

-- AlterTable
ALTER TABLE `admin_notifications` MODIFY `type` ENUM('USER_SIGNED_UP', 'USER_EMAIL_VERIFIED', 'USER_BANNED', 'USER_DELETED', 'POST_REPORTED', 'POST_REMOVED', 'CONFESSION_PENDING', 'EVENT_PENDING', 'PLACE_PENDING', 'PLACE_REPORTED', 'PETITION_PENDING', 'CAMPAIGN_PENDING', 'VERIFICATION_PENDING') NOT NULL;

-- AlterTable
ALTER TABLE `user_notifications` MODIFY `type` ENUM('CHAT_REPLY', 'CHAT_MENTION', 'CHAT_REACTION', 'CRISIS_ALERT', 'POST_LIKE', 'POST_COMMENT', 'FOLLOW', 'DIRECT_MESSAGE', 'EVENT_APPROVED', 'EVENT_REJECTED', 'EVENT_CANCELLED', 'EVENT_UPDATED', 'EVENT_REMINDER', 'COMMENT_REPLY', 'PLACE_APPROVED', 'PLACE_REJECTED', 'PETITION_APPROVED', 'PETITION_REJECTED', 'CAMPAIGN_APPROVED', 'CAMPAIGN_REJECTED', 'DONATION_RECEIVED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'TOWN_HERO_APPROVED', 'TOWN_HERO_REJECTED', 'VERIFICATION_UPDATE', 'SYSTEM') NOT NULL;

-- CreateTable
CREATE TABLE `verification_applications` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `kind` ENUM('RESPONDER', 'TEACHER', 'ORGANIZATION') NOT NULL,
    `status` ENUM('DRAFT', 'SUBMITTED', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'DRAFT',
    `legalName` VARCHAR(120) NOT NULL DEFAULT '',
    `dateOfBirth` DATE NULL,
    `countryId` VARCHAR(191) NULL,
    `about` TEXT NULL,
    `details` JSON NULL,
    `submittedAt` DATETIME(3) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decisionNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `verification_applications_kind_status_submittedAt_idx`(`kind`, `status`, `submittedAt`),
    INDEX `verification_applications_status_submittedAt_idx`(`status`, `submittedAt`),
    UNIQUE INDEX `verification_applications_userId_kind_key`(`userId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_documents` (
    `id` VARCHAR(191) NOT NULL,
    `applicationId` VARCHAR(191) NOT NULL,
    `type` ENUM('ID', 'QUALIFICATION', 'EXPERIENCE', 'BACKGROUND_CHECK', 'ORGANIZATION_PROOF', 'OTHER') NOT NULL,
    `label` VARCHAR(120) NULL,
    `originalName` VARCHAR(200) NOT NULL,
    `mime` VARCHAR(80) NOT NULL,
    `bytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `storageKey` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `verification_documents_storageKey_key`(`storageKey`),
    INDEX `verification_documents_applicationId_idx`(`applicationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification_events` (
    `id` VARCHAR(191) NOT NULL,
    `applicationId` VARCHAR(191) NOT NULL,
    `type` ENUM('SUBMITTED', 'WITHDRAWN', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED', 'REINSTATED', 'NOTE') NOT NULL,
    `adminId` VARCHAR(191) NULL,
    `adminName` VARCHAR(120) NULL,
    `message` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `verification_events_applicationId_createdAt_idx`(`applicationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `verification_applications` ADD CONSTRAINT `verification_applications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `verification_documents` ADD CONSTRAINT `verification_documents_applicationId_fkey` FOREIGN KEY (`applicationId`) REFERENCES `verification_applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `verification_events` ADD CONSTRAINT `verification_events_applicationId_fkey` FOREIGN KEY (`applicationId`) REFERENCES `verification_applications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

