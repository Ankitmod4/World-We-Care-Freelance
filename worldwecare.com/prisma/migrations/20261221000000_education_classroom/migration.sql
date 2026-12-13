-- Education, part 4: joining classes (docs/features/education.md). The
-- two-way classroom (LiveKit) needs a server and is pending; until then a class
-- links one of the teacher's broadcasts or a meeting link, and attendance is
-- recorded when a learner joins. Adds the Classes live category for teachers.

-- AlterTable
ALTER TABLE `live_categories` MODIFY `broadcastRule` ENUM('ANYONE', 'VERIFIED', 'VERIFIED_RESPONDER', 'VERIFIED_RESPONDER_OR_ORGANIZATION', 'VERIFIED_ORGANIZATION', 'VERIFIED_TEACHER') NOT NULL DEFAULT 'ANYONE';

-- AlterTable
ALTER TABLE `course_sessions` ADD COLUMN `liveStreamId` VARCHAR(191) NULL,
    ADD COLUMN `meetingUrl` VARCHAR(500) NULL;

-- CreateTable
CREATE TABLE `course_attendance` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `enrollmentId` VARCHAR(191) NOT NULL,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `course_attendance_enrollmentId_idx`(`enrollmentId`),
    UNIQUE INDEX `course_attendance_sessionId_enrollmentId_key`(`sessionId`, `enrollmentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `course_attendance` ADD CONSTRAINT `course_attendance_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `course_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_attendance` ADD CONSTRAINT `course_attendance_enrollmentId_fkey` FOREIGN KEY (`enrollmentId`) REFERENCES `course_enrollments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- The Classes live category: only verified teachers broadcast in it.
INSERT INTO `live_categories` (`id`, `name`, `slug`, `description`, `emoji`, `color`, `sortOrder`, `isActive`, `section`, `broadcastRule`, `safetyNotice`, `donationsVerifiedOnly`, `createdAt`, `updatedAt`)
SELECT 'livecat_classes', 'Classes', 'classes',
  'Live lessons from verified teachers on World We Care.',
  '🎓', '#6366f1', 7, true, NULL, 'VERIFIED_TEACHER',
  'You are teaching on World We Care. If children are watching, keep to the lesson, never ask for personal details, and talk to parents, not children, outside the class.',
  false, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `live_categories` WHERE `slug` = 'classes');
