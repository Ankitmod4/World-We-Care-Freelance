-- Education, the rest of module 4 (docs/features/education.md, parts 7-12):
-- reviews, assignments and quizzes, the class chat and Q&A, recorded classes
-- with consent, teachers' public qualifications, the course curriculum and
-- children's learning plans. All additive.

-- AlterTable
ALTER TABLE `admin_action_logs` MODIFY `action` ENUM('USER_UPDATED', 'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_BANNED', 'USER_UNBANNED', 'USER_DELETED', 'USER_PASSWORD_RESET_SENT', 'USER_EMAIL_SENT', 'USER_CREATED', 'POST_REMOVED', 'POST_RESTORED', 'POST_FEATURED', 'POST_UNFEATURED', 'COMMENT_REMOVED', 'COMMENT_RESTORED', 'REPORT_RESOLVED', 'REPORT_DISMISSED', 'PAYOUT_APPROVED', 'PAYOUT_PAID', 'PAYOUT_REJECTED', 'PAYOUT_REVERSED', 'PAYOUT_DETAILS_VIEWED', 'PAYMENT_SETTINGS_UPDATED', 'DONATION_REFUNDED', 'LIVE_STREAM_ENDED', 'STREAMING_PERMISSION_CHANGED', 'CHAT_MESSAGE_MODERATED', 'CHAT_MESSAGE_DELETED', 'CONTENT_APPROVED', 'CONTENT_REJECTED', 'SETTINGS_UPDATED', 'ADMIN_ROLE_CREATED', 'ADMIN_ROLE_UPDATED', 'ADMIN_ROLE_DELETED', 'ADMIN_ACCESS_CHANGED', 'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_INFO_REQUESTED', 'VERIFICATION_SUSPENDED', 'VERIFICATION_REINSTATED', 'VERIFICATION_DOCUMENT_VIEWED', 'CONFESSION_REMOVED', 'CONFESSION_RESTORED', 'CONFESSION_COMMENT_REMOVED', 'CONFESSION_COMMENT_RESTORED', 'CONFESSION_AUTHOR_REVEALED', 'CONFESSION_POSTING_BLOCKED', 'CONFESSION_POSTING_UNBLOCKED', 'AID_REQUEST_APPROVED', 'AID_REQUEST_REMOVED', 'AID_REQUEST_RESTORED', 'AID_REQUEST_STATUS_CHANGED', 'AID_UPDATE_REMOVED', 'AID_REPORT_CLOSED', 'COURSE_APPROVED', 'COURSE_REJECTED', 'COURSE_REMOVED', 'COURSE_RESTORED', 'COURSE_MATERIAL_REMOVED', 'COURSE_REVIEW_HIDDEN', 'COURSE_REVIEW_RESTORED', 'CONTENT_MARKED_SENSITIVE', 'CONTENT_UNMARKED_SENSITIVE', 'ACTIVITY_REVIEWED', 'SUPPORT_TICKET_UPDATED', 'ANNOUNCEMENT_SENT', 'USER_SUSPENDED', 'USER_UNSUSPENDED', 'GROUP_APPROVED', 'GROUP_REJECTED', 'GROUP_REMOVED', 'GROUP_RESTORED') NOT NULL;

-- AlterTable
ALTER TABLE `course_attendance` ADD COLUMN `recordingConsentAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `course_materials` ADD COLUMN `isRecording` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `course_sessions` ADD COLUMN `chatClosed` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `recorded` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `courses` ADD COLUMN `outcomes` TEXT NULL,
    ADD COLUMN `ratingCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `ratingSum` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `student_profiles` ADD COLUMN `planGoals` TEXT NULL,
    ADD COLUMN `planHoursPerWeek` INTEGER NULL,
    ADD COLUMN `planNotes` TEXT NULL,
    ADD COLUMN `planSubjects` VARCHAR(300) NULL,
    ADD COLUMN `planUpdatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `teacher_profiles` ADD COLUMN `experienceYears` INTEGER NULL,
    ADD COLUMN `qualifications` TEXT NULL;

-- CreateTable
CREATE TABLE `course_reviews` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `teacherId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `rating` INTEGER NOT NULL,
    `body` TEXT NULL,
    `reply` TEXT NULL,
    `repliedAt` DATETIME(3) NULL,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `course_reviews_courseId_hiddenAt_createdAt_idx`(`courseId`, `hiddenAt`, `createdAt`),
    INDEX `course_reviews_teacherId_hiddenAt_idx`(`teacherId`, `hiddenAt`),
    UNIQUE INDEX `course_reviews_courseId_userId_key`(`courseId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `course_assignments` (
    `id` VARCHAR(191) NOT NULL,
    `courseId` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NULL,
    `kind` ENUM('ASSIGNMENT', 'QUIZ') NOT NULL DEFAULT 'ASSIGNMENT',
    `title` VARCHAR(160) NOT NULL,
    `instructions` TEXT NOT NULL,
    `dueAt` DATETIME(3) NULL,
    `maxPoints` INTEGER NULL,
    `questions` JSON NULL,
    `allowFile` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `course_assignments_courseId_createdAt_idx`(`courseId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `assignment_submissions` (
    `id` VARCHAR(191) NOT NULL,
    `assignmentId` VARCHAR(191) NOT NULL,
    `enrollmentId` VARCHAR(191) NOT NULL,
    `text` TEXT NULL,
    `answers` JSON NULL,
    `originalName` VARCHAR(200) NULL,
    `mime` VARCHAR(120) NULL,
    `bytes` INTEGER NULL,
    `storageKey` VARCHAR(191) NULL,
    `status` ENUM('SUBMITTED', 'REVIEWED') NOT NULL DEFAULT 'SUBMITTED',
    `score` INTEGER NULL,
    `feedback` TEXT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,

    UNIQUE INDEX `assignment_submissions_storageKey_key`(`storageKey`),
    INDEX `assignment_submissions_enrollmentId_idx`(`enrollmentId`),
    UNIQUE INDEX `assignment_submissions_assignmentId_enrollmentId_key`(`assignmentId`, `enrollmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `class_messages` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `authorName` VARCHAR(160) NOT NULL,
    `isTeacher` BOOLEAN NOT NULL DEFAULT false,
    `kind` ENUM('CHAT', 'QUESTION') NOT NULL DEFAULT 'CHAT',
    `body` VARCHAR(1000) NOT NULL,
    `answeredAt` DATETIME(3) NULL,
    `hiddenAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `class_messages_sessionId_createdAt_idx`(`sessionId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `course_reviews` ADD CONSTRAINT `course_reviews_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_reviews` ADD CONSTRAINT `course_reviews_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_assignments` ADD CONSTRAINT `course_assignments_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_assignments` ADD CONSTRAINT `course_assignments_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `course_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assignment_submissions` ADD CONSTRAINT `assignment_submissions_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `course_assignments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `assignment_submissions` ADD CONSTRAINT `assignment_submissions_enrollmentId_fkey` FOREIGN KEY (`enrollmentId`) REFERENCES `course_enrollments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_messages` ADD CONSTRAINT `class_messages_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `course_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_messages` ADD CONSTRAINT `class_messages_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

