-- Education, part 2: parents enrol their children (docs/features/education.md).
-- A new table for children's profiles; enrolments get the child, a learner
-- key and the parent's consent time. Existing enrolments become "self".

-- DropForeignKey
ALTER TABLE `course_enrollments` DROP FOREIGN KEY `course_enrollments_courseId_fkey`;

-- DropIndex
DROP INDEX `course_enrollments_courseId_studentId_key` ON `course_enrollments`;

-- AlterTable
ALTER TABLE `course_enrollments` ADD COLUMN `learnerKey` VARCHAR(40) NOT NULL DEFAULT 'self',
    ADD COLUMN `parentConsentAt` DATETIME(3) NULL,
    ADD COLUMN `studentProfileId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `student_profiles` (
    `id` VARCHAR(191) NOT NULL,
    `parentId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `birthYear` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `student_profiles_parentId_idx`(`parentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `course_enrollments_studentProfileId_idx` ON `course_enrollments`(`studentProfileId`);

-- CreateIndex
CREATE UNIQUE INDEX `course_enrollments_courseId_studentId_learnerKey_key` ON `course_enrollments`(`courseId`, `studentId`, `learnerKey`);

-- AddForeignKey
ALTER TABLE `course_enrollments` ADD CONSTRAINT `course_enrollments_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `course_enrollments` ADD CONSTRAINT `course_enrollments_studentProfileId_fkey` FOREIGN KEY (`studentProfileId`) REFERENCES `student_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_profiles` ADD CONSTRAINT `student_profiles_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

