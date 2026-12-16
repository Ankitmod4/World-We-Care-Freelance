-- Education: live classroom controls, curriculum modules and self-paced lessons, lesson videos,
-- one-to-one booking, shared learning plans and teacher profile review. All additive.
-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_UPDATE_APPROVED', 'VERIFICATION_UPDATE_REJECTED', 'VERIFICATION_DOCUMENT_VIEWED', 'ADMIN_CHANGE', 'CONFESSION_REMOVED', 'CONFESSION_RESTORED', 'CONFESSION_COMMENT_REMOVED', 'CONFESSION_COMMENT_RESTORED', 'CONFESSION_AUTHOR_REVEALED', 'CONFESSION_POSTING_BLOCKED', 'CONFESSION_POSTING_UNBLOCKED', 'AID_REQUEST_APPROVED', 'AID_REQUEST_REMOVED', 'AID_REQUEST_RESTORED', 'AID_REQUEST_STATUS_CHANGED', 'AID_UPDATE_REMOVED', 'AID_REPORT_CLOSED', 'COURSE_APPROVED', 'COURSE_REJECTED', 'COURSE_REMOVED', 'COURSE_RESTORED', 'COURSE_MATERIAL_REMOVED', 'COURSE_REVIEW_HIDDEN', 'COURSE_REVIEW_RESTORED', 'CONTENT_MARKED_SENSITIVE', 'CONTENT_UNMARKED_SENSITIVE', 'ACTIVITY_REVIEWED', 'SUPPORT_TICKET_UPDATED', 'ANNOUNCEMENT_SENT', 'USER_SUSPENDED', 'USER_UNSUSPENDED', 'GROUP_APPROVED', 'GROUP_REJECTED', 'GROUP_REMOVED', 'GROUP_RESTORED', 'TEACHER_PROFILE_REVIEWED', 'TEACHER_PROFILE_REVERTED') NOT NULL;

-- AlterTable
ALTER TABLE `course_attendance` ADD COLUMN `handRaisedAt` DATETIME(3) NULL,
    ADD COLUMN `lastSeenAt` DATETIME(3) NULL,
    ADD COLUMN `mutedAt` DATETIME(3) NULL,
    ADD COLUMN `removedAt` DATETIME(3) NULL,
    ADD COLUMN `removedReason` VARCHAR(300) NULL;

-- AlterTable
ALTER TABLE `course_materials` ADD COLUMN `videoAssetId` VARCHAR(191) NULL,
    MODIFY `kind` ENUM('FILE', 'LINK', 'VIDEO') NOT NULL;

-- AlterTable
ALTER TABLE `course_sessions` ADD COLUMN `enrollmentId` VARCHAR(191) NULL,
    ADD COLUMN `moduleId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `courses` ADD COLUMN `bookable` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `bookingMinutes` INTEGER NULL,
    ADD COLUMN `pacing` ENUM('SCHEDULED', 'SELF_PACED') NOT NULL DEFAULT 'SCHEDULED';

-- AlterTable
ALTER TABLE `student_profiles` ADD COLUMN `planShared` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `teacher_profiles` ADD COLUMN `changedAt` DATETIME(3) NULL,
    ADD COLUMN `previousVersion` JSON NULL,
    ADD COLUMN `reviewPending` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `reviewedAt` DATETIME(3) NULL,
    ADD COLUMN `reviewedById` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `course_modules` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `summary` TEXT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `course_modules_courseId_sortOrder_idx`(`courseId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `course_lessons` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `moduleId` VARCHAR(191) NULL,
    `title` VARCHAR(160) NOT NULL,
    `body` TEXT NULL,
    `materialId` VARCHAR(191) NULL,
    `durationMin` INTEGER NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `course_lessons_courseId_sortOrder_idx`(`courseId`, `sortOrder`),
    INDEX `course_lessons_moduleId_idx`(`moduleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lesson_completions` (
    `id` VARCHAR(191) NOT NULL,
    `lessonId` VARCHAR(191) NOT NULL,
    `enrollmentId` VARCHAR(191) NOT NULL,
    `completedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `lesson_completions_enrollmentId_idx`(`enrollmentId`),
    UNIQUE INDEX `lesson_completions_lessonId_enrollmentId_key`(`lessonId`, `enrollmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `teacher_availability` (
    `id` VARCHAR(191) NOT NULL,
    `teacherId` VARCHAR(191) NOT NULL,
    `weekday` INTEGER NOT NULL,
    `startMinute` INTEGER NOT NULL,
    `endMinute` INTEGER NOT NULL,
    `timezone` VARCHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `teacher_availability_teacherId_idx`(`teacherId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_requests` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `teacherId` VARCHAR(191) NOT NULL,
    `enrollmentId` VARCHAR(191) NOT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `durationMin` INTEGER NOT NULL,
    `note` VARCHAR(500) NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `reply` VARCHAR(500) NULL,
    `sessionId` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `booking_requests_sessionId_key`(`sessionId`),
    INDEX `booking_requests_teacherId_status_startsAt_idx`(`teacherId`, `status`, `startsAt`),
    INDEX `booking_requests_enrollmentId_status_idx`(`enrollmentId`, `status`),
    INDEX `booking_requests_courseId_status_idx`(`courseId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `learning_plans` (
    `userId` VARCHAR(191) NOT NULL,
    `goals` TEXT NULL,
    `subjects` VARCHAR(300) NULL,
    `hoursPerWeek` INTEGER NULL,
    `notes` TEXT NULL,
    `shared` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `course_attendance_sessionId_lastSeenAt_idx` ON `course_attendance`(`sessionId`, `lastSeenAt`);

-- CreateIndex
CREATE UNIQUE INDEX `course_materials_videoAssetId_key` ON `course_materials`(`videoAssetId`);

-- CreateIndex
CREATE INDEX `course_sessions_enrollmentId_idx` ON `course_sessions`(`enrollmentId`);

-- AddForeignKey
ALTER TABLE `course_sessions` ADD CONSTRAINT `course_sessions_moduleId_fkey` FOREIGN KEY (`moduleId`) REFERENCES `course_modules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_modules` ADD CONSTRAINT `course_modules_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_lessons` ADD CONSTRAINT `course_lessons_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_lessons` ADD CONSTRAINT `course_lessons_moduleId_fkey` FOREIGN KEY (`moduleId`) REFERENCES `course_modules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lesson_completions` ADD CONSTRAINT `lesson_completions_lessonId_fkey` FOREIGN KEY (`lessonId`) REFERENCES `course_lessons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_requests` ADD CONSTRAINT `booking_requests_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

