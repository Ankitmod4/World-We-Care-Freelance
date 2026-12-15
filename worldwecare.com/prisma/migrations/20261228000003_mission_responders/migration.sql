-- AlterTable
ALTER TABLE `campaigns` ADD COLUMN `meetingPlace` VARCHAR(200) NULL,
    ADD COLUMN `responderCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `respondersNeeded` INTEGER NULL;

-- CreateTable
CREATE TABLE `mission_responses` (
    `campaignId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `verified` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `mission_responses_campaignId_createdAt_idx`(`campaignId`, `createdAt`),
    INDEX `mission_responses_userId_idx`(`userId`),
    PRIMARY KEY (`campaignId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `mission_responses` ADD CONSTRAINT `mission_responses_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mission_responses` ADD CONSTRAINT `mission_responses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

