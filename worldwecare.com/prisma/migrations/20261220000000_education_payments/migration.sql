-- Education, part 3: paid courses and donations to teachers
-- (docs/features/education.md). Courses get a price and a donations switch;
-- donations get a purpose (donation or course fee), the course and the
-- learner; enrolments remember the fee that paid for them. Nothing existing
-- changes: every course is free, every donation stays a donation.

-- AlterTable
ALTER TABLE `donations` ADD COLUMN `courseId` VARCHAR(191) NULL,
    ADD COLUMN `courseLearnerKey` VARCHAR(40) NULL,
    ADD COLUMN `purpose` ENUM('DONATION', 'COURSE_FEE') NOT NULL DEFAULT 'DONATION';

-- AlterTable
ALTER TABLE `courses` ADD COLUMN `acceptsDonations` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `priceCents` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `course_enrollments` ADD COLUMN `paidDonationId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `donations_courseId_status_idx` ON `donations`(`courseId`, `status`);

