-- Cavalry, part 2: Rescue help requests and First Responders incident
-- reports, with volunteers, updates and reports (docs/features/cavalry.md).
-- Four new tables and new values in three lists. Nothing existing changes.

-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_DOCUMENT_VIEWED', 'CONFESSION_REMOVED', 'CONFESSION_RESTORED', 'CONFESSION_COMMENT_REMOVED', 'CONFESSION_COMMENT_RESTORED', 'CONFESSION_AUTHOR_REVEALED', 'CONFESSION_POSTING_BLOCKED', 'CONFESSION_POSTING_UNBLOCKED', 'AID_REQUEST_APPROVED', 'AID_REQUEST_REMOVED', 'AID_REQUEST_RESTORED', 'AID_REQUEST_STATUS_CHANGED', 'AID_UPDATE_REMOVED', 'AID_REPORT_CLOSED') NOT NULL;

-- AlterTable
ALTER TABLE `admin_notifications` MODIFY `type` ENUM('USER_SIGNED_UP', 'USER_EMAIL_VERIFIED', 'USER_BANNED', 'USER_DELETED', 'POST_REPORTED', 'POST_REMOVED', 'CONFESSION_PENDING', 'EVENT_PENDING', 'PLACE_PENDING', 'PLACE_REPORTED', 'PETITION_PENDING', 'CAMPAIGN_PENDING', 'VERIFICATION_PENDING', 'CONFESSION_REPORTED', 'AID_REQUEST_PENDING', 'AID_REQUEST_REPORTED') NOT NULL;

-- AlterTable
ALTER TABLE `user_notifications` MODIFY `type` ENUM('CHAT_REPLY', 'CHAT_MENTION', 'CHAT_REACTION', 'CRISIS_ALERT', 'POST_LIKE', 'POST_COMMENT', 'FOLLOW', 'DIRECT_MESSAGE', 'EVENT_APPROVED', 'EVENT_REJECTED', 'EVENT_CANCELLED', 'EVENT_UPDATED', 'EVENT_REMINDER', 'COMMENT_REPLY', 'PLACE_APPROVED', 'PLACE_REJECTED', 'PETITION_APPROVED', 'PETITION_REJECTED', 'CAMPAIGN_APPROVED', 'CAMPAIGN_REJECTED', 'DONATION_RECEIVED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'TOWN_HERO_APPROVED', 'TOWN_HERO_REJECTED', 'VERIFICATION_UPDATE', 'CONFESSION_UPDATE', 'AID_UPDATE', 'SYSTEM') NOT NULL;

-- CreateTable
CREATE TABLE `aid_requests` (
    `id` VARCHAR(191) NOT NULL,
    `section` ENUM('RESCUE', 'FIRST_RESPONDERS') NOT NULL,
    `kind` VARCHAR(30) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `body` TEXT NOT NULL,
    `urgency` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL DEFAULT 'MEDIUM',
    `status` ENUM('PENDING', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REMOVED') NOT NULL DEFAULT 'OPEN',
    `heldReason` VARCHAR(20) NULL,
    `authorId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(120) NOT NULL,
    `countryId` VARCHAR(191) NULL,
    `stateId` VARCHAR(191) NULL,
    `city` VARCHAR(120) NULL,
    `lat` DOUBLE NULL,
    `lng` DOUBLE NULL,
    `photoUrl` TEXT NULL,
    `photoConsent` BOOLEAN NOT NULL DEFAULT false,
    `volunteersNeeded` INTEGER NOT NULL DEFAULT 0,
    `volunteerCount` INTEGER NOT NULL DEFAULT 0,
    `updateCount` INTEGER NOT NULL DEFAULT 0,
    `liveStreamId` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `removedAt` DATETIME(3) NULL,
    `removedReason` TEXT NULL,
    `removedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `aid_requests_section_status_createdAt_idx`(`section`, `status`, `createdAt`),
    INDEX `aid_requests_countryId_section_status_idx`(`countryId`, `section`, `status`),
    INDEX `aid_requests_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `aid_volunteers` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `userNameSnapshot` VARCHAR(120) NOT NULL,
    `status` ENUM('OFFERED', 'ACCEPTED', 'DECLINED', 'WITHDRAWN') NOT NULL DEFAULT 'OFFERED',
    `message` VARCHAR(500) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `aid_volunteers_userId_status_idx`(`userId`, `status`),
    UNIQUE INDEX `aid_volunteers_requestId_userId_key`(`requestId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `aid_updates` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `authorNameSnapshot` VARCHAR(120) NOT NULL,
    `authorRole` VARCHAR(20) NOT NULL,
    `body` TEXT NOT NULL,
    `statusChange` ENUM('PENDING', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REMOVED') NULL,
    `removedAt` DATETIME(3) NULL,
    `removedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `aid_updates_requestId_createdAt_idx`(`requestId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `aid_reports` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(191) NULL,
    `reason` VARCHAR(20) NOT NULL,
    `notes` TEXT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'OPEN',
    `openKey` VARCHAR(191) NULL,
    `resolvedById` VARCHAR(191) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `resolution` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `aid_reports_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `aid_reports_requestId_idx`(`requestId`),
    UNIQUE INDEX `aid_reports_reporterId_openKey_key`(`reporterId`, `openKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `aid_requests` ADD CONSTRAINT `aid_requests_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aid_volunteers` ADD CONSTRAINT `aid_volunteers_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `aid_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aid_volunteers` ADD CONSTRAINT `aid_volunteers_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aid_updates` ADD CONSTRAINT `aid_updates_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `aid_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aid_updates` ADD CONSTRAINT `aid_updates_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `aid_reports` ADD CONSTRAINT `aid_reports_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `aid_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

