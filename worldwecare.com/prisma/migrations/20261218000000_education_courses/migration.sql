-- Education, part 1: course categories, teacher profiles, courses, class
-- sessions and enrolments (docs/features/education.md). New tables and new
-- values in three lists. Nothing existing changes.

-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_DOCUMENT_VIEWED', 'CONFESSION_REMOVED', 'CONFESSION_RESTORED', 'CONFESSION_COMMENT_REMOVED', 'CONFESSION_COMMENT_RESTORED', 'CONFESSION_AUTHOR_REVEALED', 'CONFESSION_POSTING_BLOCKED', 'CONFESSION_POSTING_UNBLOCKED', 'AID_REQUEST_APPROVED', 'AID_REQUEST_REMOVED', 'AID_REQUEST_RESTORED', 'AID_REQUEST_STATUS_CHANGED', 'AID_UPDATE_REMOVED', 'AID_REPORT_CLOSED', 'COURSE_APPROVED', 'COURSE_REJECTED', 'COURSE_REMOVED', 'COURSE_RESTORED') NOT NULL;

-- AlterTable
ALTER TABLE `admin_notifications` MODIFY `type` ENUM('USER_SIGNED_UP', 'USER_EMAIL_VERIFIED', 'USER_BANNED', 'USER_DELETED', 'POST_REPORTED', 'POST_REMOVED', 'CONFESSION_PENDING', 'EVENT_PENDING', 'PLACE_PENDING', 'PLACE_REPORTED', 'PETITION_PENDING', 'CAMPAIGN_PENDING', 'VERIFICATION_PENDING', 'CONFESSION_REPORTED', 'AID_REQUEST_PENDING', 'AID_REQUEST_REPORTED', 'COURSE_PENDING') NOT NULL;

-- AlterTable
ALTER TABLE `user_notifications` MODIFY `type` ENUM('CHAT_REPLY', 'CHAT_MENTION', 'CHAT_REACTION', 'CRISIS_ALERT', 'POST_LIKE', 'POST_COMMENT', 'FOLLOW', 'DIRECT_MESSAGE', 'EVENT_APPROVED', 'EVENT_REJECTED', 'EVENT_CANCELLED', 'EVENT_UPDATED', 'EVENT_REMINDER', 'COMMENT_REPLY', 'PLACE_APPROVED', 'PLACE_REJECTED', 'PETITION_APPROVED', 'PETITION_REJECTED', 'CAMPAIGN_APPROVED', 'CAMPAIGN_REJECTED', 'DONATION_RECEIVED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'TOWN_HERO_APPROVED', 'TOWN_HERO_REJECTED', 'VERIFICATION_UPDATE', 'CONFESSION_UPDATE', 'AID_UPDATE', 'COURSE_UPDATE', 'SYSTEM') NOT NULL;

-- CreateTable
CREATE TABLE `course_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `description` VARCHAR(300) NULL,
    `emoji` VARCHAR(16) NULL,
    `color` VARCHAR(7) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `course_categories_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `teacher_profiles` (
    `userId` VARCHAR(191) NOT NULL,
    `headline` VARCHAR(160) NOT NULL DEFAULT '',
    `bio` TEXT NULL,
    `subjects` VARCHAR(300) NULL,
    `languages` VARCHAR(200) NULL,
    `timezone` VARCHAR(64) NULL,
    `website` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `courses` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `teacherId` VARCHAR(191) NOT NULL,
    `teacherNameSnapshot` VARCHAR(120) NOT NULL,
    `categoryId` VARCHAR(191) NULL,
    `title` VARCHAR(160) NOT NULL,
    `summary` VARCHAR(300) NOT NULL,
    `description` TEXT NOT NULL,
    `language` VARCHAR(40) NOT NULL,
    `level` ENUM('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ALL_LEVELS') NOT NULL DEFAULT 'ALL_LEVELS',
    `audience` ENUM('ADULTS', 'TEENS', 'CHILDREN', 'ALL_AGES') NOT NULL DEFAULT 'ADULTS',
    `coverUrl` TEXT NULL,
    `maxStudents` INTEGER NULL,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `status` ENUM('DRAFT', 'PENDING', 'PUBLISHED', 'REJECTED', 'ARCHIVED', 'REMOVED') NOT NULL DEFAULT 'DRAFT',
    `reviewNote` TEXT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `submittedAt` DATETIME(3) NULL,
    `publishedAt` DATETIME(3) NULL,
    `enrollmentCount` INTEGER NOT NULL DEFAULT 0,
    `sessionCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `courses_slug_key`(`slug`),
    INDEX `courses_status_publishedAt_idx`(`status`, `publishedAt`),
    INDEX `courses_teacherId_status_idx`(`teacherId`, `status`),
    INDEX `courses_categoryId_status_idx`(`categoryId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `course_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `description` TEXT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `durationMin` INTEGER NOT NULL,
    `status` ENUM('SCHEDULED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'SCHEDULED',
    `cancelledReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `course_sessions_courseId_startsAt_idx`(`courseId`, `startsAt`),
    INDEX `course_sessions_status_startsAt_idx`(`status`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `course_enrollments` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `studentId` VARCHAR(191) NOT NULL,
    `studentNameSnapshot` VARCHAR(120) NOT NULL,
    `status` ENUM('ACTIVE', 'CANCELLED', 'REMOVED') NOT NULL DEFAULT 'ACTIVE',
    `enrolledAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `cancelledAt` DATETIME(3) NULL,
    `removedReason` TEXT NULL,

    INDEX `course_enrollments_studentId_status_idx`(`studentId`, `status`),
    INDEX `course_enrollments_courseId_status_idx`(`courseId`, `status`),
    UNIQUE INDEX `course_enrollments_courseId_studentId_key`(`courseId`, `studentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `teacher_profiles` ADD CONSTRAINT `teacher_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `courses` ADD CONSTRAINT `courses_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `courses` ADD CONSTRAINT `courses_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `course_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_sessions` ADD CONSTRAINT `course_sessions_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_enrollments` ADD CONSTRAINT `course_enrollments_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_enrollments` ADD CONSTRAINT `course_enrollments_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- The launch subject categories (question 5.11: Robert's examples), only
-- when there are none yet.
INSERT INTO `course_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `createdAt`, `updatedAt`)
SELECT * FROM (
  SELECT 'coursecat_homeschooling' AS id, 'Homeschooling' AS name, 'homeschooling' AS slug, 'School subjects for children and teenagers learning at home.' AS description, '🏡' AS emoji, '#f59e0b' AS color, 1 AS sortOrder, true AS isActive, CURRENT_TIMESTAMP(3) AS createdAt, CURRENT_TIMESTAMP(3) AS updatedAt
  UNION ALL SELECT 'coursecat_traditional_medicine', 'Traditional Medicine', 'traditional-medicine', 'Traditional and herbal medicine from around the world.', '🌿', '#16a34a', 2, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_arts_history', 'Arts and History', 'arts-and-history', 'Art, music, culture and history.', '🎨', '#a855f7', 3, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_agriculture', 'Agriculture and Farming', 'agriculture-and-farming', 'Growing food, keeping animals, working the land.', '🌾', '#84cc16', 4, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_literature', 'Literature', 'literature', 'Reading, writing and poetry.', '📚', '#0ea5e9', 5, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_math_engineering', 'Mathematics and Engineering', 'mathematics-and-engineering', 'Maths, physics and engineering.', '📐', '#6366f1', 6, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_programming', 'Programming', 'programming', 'Software development and computing.', '💻', '#0f766e', 7, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_nutrition', 'Nutrition', 'nutrition', 'Food, cooking and healthy eating.', '🥗', '#ef4444', 8, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_business', 'Business', 'business', 'Running a business, money and professional skills.', '💼', '#64748b', 9, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  UNION ALL SELECT 'coursecat_other', 'Other', 'other', 'Everything else.', '✨', '#94a3b8', 99, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM `course_categories`);
