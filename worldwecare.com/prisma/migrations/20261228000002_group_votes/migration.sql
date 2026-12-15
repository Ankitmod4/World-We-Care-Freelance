-- AlterTable
ALTER TABLE `group_petitions` ADD COLUMN `endorsedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `group_petition_votes` (
    `groupId` VARCHAR(191) NOT NULL,
    `petitionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `support` BOOLEAN NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `group_petition_votes_groupId_petitionId_support_idx`(`groupId`, `petitionId`, `support`),
    INDEX `group_petition_votes_userId_idx`(`userId`),
    PRIMARY KEY (`groupId`, `petitionId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `group_removed_members` (
    `groupId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `nameSnapshot` VARCHAR(120) NOT NULL,
    `removedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `group_removed_members_groupId_createdAt_idx`(`groupId`, `createdAt`),
    PRIMARY KEY (`groupId`, `userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `group_petitions_groupId_endorsedAt_idx` ON `group_petitions`(`groupId`, `endorsedAt`);

-- AddForeignKey
ALTER TABLE `group_petition_votes` ADD CONSTRAINT `group_petition_votes_groupId_petitionId_fkey` FOREIGN KEY (`groupId`, `petitionId`) REFERENCES `group_petitions`(`groupId`, `petitionId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `group_petition_votes` ADD CONSTRAINT `group_petition_votes_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `group_removed_members` ADD CONSTRAINT `group_removed_members_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `member_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

